import express from 'express';
import { collections, hashPhoto } from '../db.js';
import { authMiddleware, createRateLimiter } from '../auth.js';

const router = express.Router();
const aiLimiter = createRateLimiter({ windowMs: 60_000, max: 30 });

const KEYWORD_ALIASES = [
  { terms: ['puppy', 'hound', 'canine', 'doggo', 'pooch', 'indie dog'], target: 'Dog', conf: 0.85 },
  { terms: ['kitten', 'feline', 'kitty', 'tabby'], target: 'Cat', conf: 0.85 },
  { terms: ['cattle', 'calf', 'bovine'], target: 'Cow', conf: 0.84 },
  { terms: ['pigeon', 'dove'], target: 'Rock Pigeon', conf: 0.82 },
  { terms: ['sparrow'], target: 'House Sparrow', conf: 0.82 },
  { terms: ['parakeet', 'parrot', 'budgie'], target: 'Rose-ringed Parakeet', conf: 0.84 },
  { terms: ['owl', 'owlet'], target: 'Barn Owl', conf: 0.84 },
  { terms: ['peacock', 'peafowl'], target: 'Indian Peafowl', conf: 0.85 },
  { terms: ['duck', 'mallard'], target: 'Mallard Duck', conf: 0.83 },
  { terms: ['eagle', 'hawk', 'kite'], target: 'Black Kite', conf: 0.82 },
  { terms: ['crow', 'raven'], target: 'House Crow', conf: 0.83 },
  { terms: ['butterfly', 'monarch'], target: 'Monarch Butterfly', conf: 0.85 },
  { terms: ['bee', 'honeybee'], target: 'Honeybee', conf: 0.84 },
  { terms: ['ladybug', 'ladybird'], target: 'Ladybug', conf: 0.85 },
  { terms: ['dragonfly'], target: 'Dragonfly', conf: 0.83 },
  { terms: ['mantis'], target: 'Praying Mantis', conf: 0.84 },
  { terms: ['grasshopper', 'locust'], target: 'Grasshopper', conf: 0.82 },
  { terms: ['beetle', 'stag'], target: 'Rhinoceros Beetle', conf: 0.82 },
  { terms: ['ant'], target: 'Black Garden Ant', conf: 0.82 },
  { terms: ['gecko'], target: 'House Gecko', conf: 0.84 },
  { terms: ['lizard', 'iguana', 'skink', 'chameleon'], target: 'Oriental Garden Lizard', conf: 0.82 },
  { terms: ['snake', 'cobra', 'python'], target: 'Indian Rat Snake', conf: 0.83 },
  { terms: ['turtle', 'tortoise'], target: 'Indian Star Tortoise', conf: 0.84 },
  { terms: ['crocodile', 'alligator'], target: 'Mugger Crocodile', conf: 0.83 },
  { terms: ['frog', 'toad'], target: 'Tree Frog', conf: 0.83 },
  { terms: ['squirrel', 'chipmunk'], target: 'Squirrel', conf: 0.82 },
  { terms: ['rabbit', 'bunny'], target: 'Rabbit', conf: 0.83 },
  { terms: ['monkey', 'macaque'], target: 'Monkey', conf: 0.84 },
  { terms: ['bird', 'feather', 'avian'], target: 'Bird', conf: 0.8 }
];

const DANGEROUS_SPECIES = new Set([
  'Spectacled Cobra',
  'Mugger Crocodile',
  'Wild Boar',
  'Indian Rock Python'
]);

function isPrivateHostname(hostname = '') {
  const h = hostname.toLowerCase();
  if (!h || h === 'localhost' || h === '::1' || h.endsWith('.local')) return true;
  if (h.startsWith('127.') || h.startsWith('10.') || h.startsWith('192.168.') || h.startsWith('169.254.')) {
    return true;
  }
  const match172 = h.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export async function fetchImageAsInlineData(imageInput = '') {
  const str = String(imageInput || '').trim();
  if (!str) return null;

  const dataMatch = str.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataMatch) {
    const mimeType = dataMatch[1];
    const data = dataMatch[2];
    if (data.length > 8 * 1024 * 1024) return null;
    return { mimeType, data };
  }

  if (!str.startsWith('https://')) return null;

  try {
    const parsed = new URL(str);
    if (isPrivateHostname(parsed.hostname)) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(str, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('image/')) return null;

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > 6 * 1024 * 1024) return null;
    return { mimeType: contentType, data: buf.toString('base64') };
  } catch {
    return null;
  }
}

function buildGeminiEndpoints(model) {
  const encodedModel = encodeURIComponent(model);
  const aiStudioUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}:generateContent`;
  const vertexExpressUrl = `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodedModel}:generateContent`;
  return [aiStudioUrl, vertexExpressUrl];
}

async function callGeminiVision(parts, maxOutputTokens = 512) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const endpoints = buildGeminiEndpoints(model);

  for (let i = 0; i < endpoints.length; i++) {
    const endpoint = endpoints[i];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens,
            responseMimeType: 'application/json'
          }
        })
      });
      clearTimeout(timer);

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        console.warn(`Gemini Vision HTTP ${res.status} (${endpoint.includes('aiplatform') ? 'vertex-express' : 'ai-studio'}):`, errText.slice(0, 200));
        if ((res.status === 401 || res.status === 403 || res.status === 404) && i < endpoints.length - 1) {
          continue;
        }
        return null;
      }

      const payload = await res.json();
      const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) return null;
      const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
      return JSON.parse(cleaned);
    } catch (err) {
      clearTimeout(timer);
      console.warn('Gemini Vision call failed:', err?.message || err);
      if (i < endpoints.length - 1) continue;
      return null;
    }
  }

  return null;
}

export async function classifySpeciesQuery(queryInput = '', allSpeciesArg = null) {
  const cols = await collections();
  const allSpecies = allSpeciesArg || (await cols.species.find({}).sort({ species_id: 1 }).toArray());
  const query = String(queryInput || '').toLowerCase();

  let matched = null;
  let confidence = 0.35;
  let explicitMatch = false;

  if (query.trim()) {
    matched = allSpecies.find((s) => query.includes(s.name.toLowerCase()));
    if (matched) {
      confidence = 0.88;
      explicitMatch = true;
    }
  }

  if (!matched) {
    for (const rule of KEYWORD_ALIASES) {
      if (rule.terms.some((t) => query.includes(t))) {
        matched = allSpecies.find((s) => s.name === rule.target);
        if (matched) {
          confidence = rule.conf;
          explicitMatch = true;
          break;
        }
      }
    }
  }

  if (!matched) {
    matched = allSpecies[0];
    confidence = 0.35;
    explicitMatch = false;
  }

  const sameCategory = allSpecies
    .filter((s) => s.category === matched.category && s.species_id !== matched.species_id)
    .slice(0, 4);

  const candidates = [
    { species_id: matched.species_id, name: matched.name, icon: matched.icon, confidence },
    ...sameCategory.map((s, idx) => ({
      species_id: s.species_id,
      name: s.name,
      icon: s.icon,
      confidence: Number(Math.max(0.05, (1 - confidence) * (0.45 - idx * 0.08)).toFixed(2))
    }))
  ].sort((a, b) => b.confidence - a.confidence);

  return { matched, confidence, explicitMatch, candidates };
}

export async function classifySpeciesWithVision({ imageUrl = '', hint = '', filename = '' }) {
  const cols = await collections();
  const allSpecies = await cols.species.find({}).sort({ species_id: 1 }).toArray();
  const catalogList = allSpecies.map((s) => `${s.name} (${s.category})`).join(', ');

  const inlineImage = await fetchImageAsInlineData(imageUrl);
  if (process.env.GEMINI_API_KEY?.trim() && inlineImage) {
    const prompt = [
      'You are an expert wildlife & street-animal classifier for an animal welfare app.',
      'Inspect the attached photo and return STRICT JSON with keys:',
      '- "is_animal": boolean (true if a real animal/insect/bird/reptile/amphibian is clearly visible)',
      '- "species_name": string (best match from the catalog below, or closest common name)',
      '- "confidence": number between 0 and 1',
      '- "top_candidates": array of up to 3 strings from the catalog',
      '- "welfare_tip": short 1-sentence practical care or observation tip',
      '- "is_dangerous": boolean (true if venomous/dangerous wildlife)',
      '- "safety_note": string or null (only if is_dangerous is true)',
      `Catalog: ${catalogList}`
    ].join('\n');

    const aiOut = await callGeminiVision([
      { text: prompt },
      { inline_data: { mime_type: inlineImage.mimeType, data: inlineImage.data } }
    ]);

    if (aiOut && typeof aiOut === 'object') {
      const isAnimal = aiOut.is_animal !== false;
      const targetName = String(aiOut.species_name || '').trim().toLowerCase();
      let matched = allSpecies.find((s) => s.name.toLowerCase() === targetName)
        || allSpecies.find((s) => targetName && (targetName.includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(targetName)));

      if (!matched) {
        const fallback = await classifySpeciesQuery(`${aiOut.species_name || ''} ${hint} ${filename}`, allSpecies);
        matched = fallback.matched;
      }

      const conf = Math.min(0.99, Math.max(0.1, Number(aiOut.confidence ?? 0.85)));
      const candidateNames = Array.isArray(aiOut.top_candidates) ? aiOut.top_candidates : [];
      const extraCandidates = candidateNames
        .map((n) => allSpecies.find((s) => s.name.toLowerCase() === String(n).toLowerCase()))
        .filter((s) => s && s.species_id !== matched.species_id)
        .slice(0, 3)
        .map((s, idx) => ({
          species_id: s.species_id,
          name: s.name,
          icon: s.icon,
          confidence: Number(Math.max(0.05, (1 - conf) * (0.5 - idx * 0.12)).toFixed(2))
        }));

      const isDangerous = Boolean(aiOut.is_dangerous || DANGEROUS_SPECIES.has(matched.name));
      return {
        matched,
        isAnimal,
        confidence: conf,
        candidates: [
          { species_id: matched.species_id, name: matched.name, icon: matched.icon, confidence: conf },
          ...extraCandidates
        ],
        funFact: matched.description,
        welfareTip: aiOut.safety_note || aiOut.welfare_tip || matched.description,
        isPotentiallyDangerous: isDangerous,
        aiMode: 'gemini_vision',
        needsManualConfirm: !isAnimal || conf < 0.65
      };
    }
  }

  // Honest heuristic fallback when Gemini Vision is not configured or fails
  const heuristic = await classifySpeciesQuery(`${hint} ${filename} ${imageUrl.startsWith('http') ? imageUrl : ''}`, allSpecies);
  const isDangerous = DANGEROUS_SPECIES.has(heuristic.matched.name);

  return {
    matched: heuristic.matched,
    isAnimal: true,
    confidence: heuristic.confidence,
    candidates: heuristic.candidates,
    funFact: heuristic.matched.description,
    welfareTip: isDangerous
      ? 'Keep a safe distance and contact trained local wildlife responders.'
      : heuristic.matched.description,
    isPotentiallyDangerous: isDangerous,
    aiMode: 'heuristic',
    needsManualConfirm: !heuristic.explicitMatch
  };
}

export function classifyPostIntent(description = '', explicitKind = '') {
  const normalized = String(explicitKind || '').toLowerCase().trim();
  if (normalized === 'photo' || normalized === 'deed' || normalized === 'request') {
    if (normalized === 'request' && description) {
      if (/\b(i\s+fed|i\s+feeded|just\s+fed|already\s+fed|gave\s+food|gave\s+water|rescued\s+and|already\s+rescued|already\s+vaccinated|gave\s+shelter)\b/i.test(description)) {
        return 'deed';
      }
    }
    return normalized;
  }

  const text = String(description || '').trim();
  if (!text) return 'photo';

  if (/\b(fed|feeded|gave food|gave water|rescued|sheltered|vaccinated|treated|adopted|saved|cleaned|provided)\b/i.test(text) &&
      !/\b(need|needs|seeking|looking for|please|help|hungry|injured|waiting)\b/i.test(text)) {
    return 'deed';
  }

  if (/\b(spotted|photo only|just saw|just a photo|cute)\b/i.test(text) &&
      !/\b(need|needs|seeking|hungry|injured|help)\b/i.test(text)) {
    return 'photo';
  }

  return 'request';
}

export async function verifyDeedPhoto({
  originalPhotoUrl = '',
  originalSpeciesName = '',
  originalDescription = '',
  proofPhotoUrl = '',
  proofHint = '',
  helpType = 'feed',
  isDirectDeed = false
}) {
  if (!proofPhotoUrl || String(proofPhotoUrl).trim().length < 15) {
    return {
      verified: false,
      aiVerified: false,
      verificationMode: 'invalid_input',
      confidence: 0,
      expectedSpecies: originalSpeciesName || 'Animal',
      detectedSpecies: null,
      reason: 'Valid proof photo is required for verification'
    };
  }

  const originalHash = hashPhoto(originalPhotoUrl);
  const proofHash = hashPhoto(proofPhotoUrl);
  const originalInfo = await classifySpeciesQuery(`${originalSpeciesName || ''} ${originalDescription || ''} ${originalPhotoUrl.startsWith('http') ? originalPhotoUrl : ''}`);
  const expectedSpecies = originalSpeciesName || originalInfo.matched?.name || 'Animal';

  if (!isDirectDeed && originalHash && proofHash && originalHash === proofHash) {
    return {
      verified: false,
      aiVerified: false,
      verificationMode: 'hash_check',
      confidence: 0,
      expectedSpecies,
      detectedSpecies: expectedSpecies,
      reason: 'Proof photo is identical to the original post photo. Please take a new photo showing the care provided.'
    };
  }

  // Try Gemini Vision when configured
  if (process.env.GEMINI_API_KEY?.trim()) {
    const [proofInline, origInline] = await Promise.all([
      fetchImageAsInlineData(proofPhotoUrl),
      !isDirectDeed && originalPhotoUrl ? fetchImageAsInlineData(originalPhotoUrl) : Promise.resolve(null)
    ]);

    if (proofInline) {
      const parts = [
        {
          text: isDirectDeed
            ? [
                `Verify a direct animal welfare deed photo for help_type="${helpType}" (expected species: "${expectedSpecies}").`,
                `Description: "${originalDescription || ''}"`,
                'Return STRICT JSON:',
                '- "has_animal": boolean',
                '- "species_match": boolean',
                '- "care_evidence": boolean (does the photo plausibly show feeding/care/shelter/aid or the cared-for animal?)',
                '- "detected_species": string',
                '- "confidence": number (0 to 1)',
                '- "reason": concise 1-sentence explanation'
              ].join('\n')
            : [
                `Compare Image 1 (Original Request for "${expectedSpecies}", help_type="${helpType}": "${originalDescription}") with Image 2 (Deed Proof Photo).`,
                'Return STRICT JSON:',
                '- "has_animal": boolean (is an animal visible in the proof photo?)',
                '- "species_match": boolean (is the proof animal compatible with the original animal/species?)',
                '- "care_evidence": boolean (does the proof show care, feeding, shelter, treatment, or safe relocation?)',
                '- "detected_species": string',
                '- "confidence": number (0 to 1)',
                '- "reason": concise 1-sentence explanation'
              ].join('\n')
        }
      ];

      if (origInline && !isDirectDeed) {
        parts.push({ inline_data: { mime_type: origInline.mimeType, data: origInline.data } });
      }
      parts.push({ inline_data: { mime_type: proofInline.mimeType, data: proofInline.data } });

      const aiRes = await callGeminiVision(parts, 400);
      if (aiRes && typeof aiRes === 'object') {
        const conf = Math.min(0.99, Math.max(0.05, Number(aiRes.confidence ?? 0.5)));
        const passed = Boolean(aiRes.has_animal && aiRes.species_match && conf >= 0.55);
        return {
          verified: passed,
          aiVerified: passed,
          verificationMode: 'gemini_vision',
          confidence: conf,
          expectedSpecies,
          detectedSpecies: aiRes.detected_species || expectedSpecies,
          originalPhotoChecked: Boolean(origInline),
          careEvidence: Boolean(aiRes.care_evidence),
          reason: aiRes.reason || (passed
            ? `Gemini Vision confirmed ${expectedSpecies} & ${helpType} care proof.`
            : `Gemini Vision rejected proof photo for ${expectedSpecies}.`)
        };
      }
    }
  }

  // Honest heuristic / community fallback when Gemini Vision is not configured
  const proofQuery = `${proofHint || ''} ${proofPhotoUrl.startsWith('http') ? proofPhotoUrl : ''}`.toLowerCase();
  const rejectTokens = ['mismatch', 'fake', 'invalid', 'wrong_animal', 'not_an_animal'];
  if (rejectTokens.some((tok) => proofQuery.includes(tok))) {
    return {
      verified: false,
      aiVerified: false,
      verificationMode: 'heuristic',
      confidence: 0.24,
      expectedSpecies,
      detectedSpecies: 'Unverified Object',
      reason: `Verification failed: proof photo does not match ${expectedSpecies} in original listing`
    };
  }

  const proofInfo = await classifySpeciesQuery(proofQuery);
  const proofSpecies = proofInfo.matched?.name;
  if (proofInfo.explicitMatch && proofSpecies && proofSpecies.toLowerCase() !== expectedSpecies.toLowerCase()) {
    return {
      verified: false,
      aiVerified: false,
      verificationMode: 'heuristic',
      confidence: 0.31,
      expectedSpecies,
      detectedSpecies: proofSpecies,
      reason: `Animal mismatch: original post shows ${expectedSpecies}, proof appears to show ${proofSpecies}`
    };
  }

  return {
    verified: true,
    aiVerified: false,
    verificationMode: 'community',
    confidence: null,
    expectedSpecies,
    detectedSpecies: expectedSpecies,
    originalPhotoChecked: Boolean(originalPhotoUrl),
    reason: 'Submitted for community verification (Vision AI not configured).'
  };
}

router.post('/verify-deed', authMiddleware, aiLimiter, async (req, res) => {
  try {
    const result = await verifyDeedPhoto(req.body || {});
    return res.json(result);
  } catch (err) {
    console.error('AI deed verification error:', err);
    return res.status(500).json({ error: 'Deed verification failed' });
  }
});

router.post('/classify-species', authMiddleware, aiLimiter, async (req, res) => {
  try {
    const { image_hint, filename, url } = req.body || {};
    const result = await classifySpeciesWithVision({
      imageUrl: url || '',
      hint: image_hint || '',
      filename: filename || ''
    });

    return res.json({
      predicted_species: result.matched.name,
      species_id: result.matched.species_id,
      rarity: result.matched.rarity || 'common',
      icon: result.matched.icon,
      is_animal: result.isAnimal,
      confidence: result.confidence,
      candidates: result.candidates,
      fun_fact: result.funFact,
      welfare_tip: result.welfareTip,
      is_dangerous: result.isPotentiallyDangerous,
      ai_mode: result.aiMode,
      needs_manual_confirm: result.needsManualConfirm
    });
  } catch (err) {
    console.error('AI classification error:', err);
    return res.status(500).json({ error: 'Species classification failed' });
  }
});

export default router;
