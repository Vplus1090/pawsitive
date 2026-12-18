import express from 'express';
import { collections, hashPhoto, getDb } from '../db.js';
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

async function callGeminiVision(parts, maxOutputTokens = 512, { returnSafetyBlock = false } = {}) {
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
      const blockReason = payload?.promptFeedback?.blockReason;
      const finishReason = payload?.candidates?.[0]?.finishReason;
      const safetyBlockedReasons = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'IMAGE_SAFETY', 'SEXUALLY_EXPLICIT', 'SPII']);

      if (returnSafetyBlock && (safetyBlockedReasons.has(blockReason) || safetyBlockedReasons.has(finishReason))) {
        return {
          __safetyBlocked: true,
          blockReason: blockReason || finishReason
        };
      }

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

const MODERATION_TEXT_RULES = [
  {
    category: 'sexual_or_nsfw',
    patterns: [
      /\b(porn|pornography|pornhub|xvideos|xnxx|hentai|nsfw|onlyfans|sex\s*tape|xxx|erotica|erotic|blowjob|handjob|footjob|cumshot|masturbat\w*|orgasm|dildo|vibrator|butt\s*plug|gangbang|threesome|bdsm|fetish|deepthroat|anal\s+sex|oral\s+sex|vaginal|genitalia|stripper|escort\s+service|camgirl|camboy)\b/i,
      /\b(send\s+nudes?|nude\s+(?:photo|pic|image|video|selfie)|naked\s+(?:photo|pic|image|video|selfie)|explicit\s+(?:sex|content|photo|pic|image|video))\b/i,
      /\b(bestiality|zoophilia)\b/i
    ],
    reason: 'Content contains sexual or NSFW language not allowed on Pawsitive.'
  },
  {
    category: 'graphic_violence_or_cruelty',
    patterns: [
      /\b(tortur\w*\s+(?:a|the|this)?\s*(?:dog|cat|puppy|kitten|animal|bird)|kill\s+(?:the|this|all)\s*(?:dog|cat|puppy|kitten|animal)s?|drown\s+(?:the|this|a)\s*(?:dog|cat|puppy|kitten|animal)|animal\s+snuff|crush\s+video|beheading|dismember\w*)\b/i
    ],
    reason: 'Content describes animal cruelty or graphic violence not allowed on Pawsitive.'
  }
];

function checkTextWithKeywordFilter(text = '') {
  const clean = String(text || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return { allowed: true, categories: [], reason: null };

  const matchedCategories = [];
  let firstReason = null;

  for (const rule of MODERATION_TEXT_RULES) {
    if (rule.patterns.some((rx) => rx.test(clean))) {
      if (!matchedCategories.includes(rule.category)) {
        matchedCategories.push(rule.category);
      }
      if (!firstReason) firstReason = rule.reason;
    }
  }

  return {
    allowed: matchedCategories.length === 0,
    categories: matchedCategories,
    reason: firstReason
  };
}

export async function moderateContent({
  text = '',
  imageUrl = '',
  context = 'post'
} = {}) {
  const cleanText = String(text || '').trim().slice(0, 1500);
  const cleanImageUrl = String(imageUrl || '').trim();

  // 1. Fast local keyword check (always runs, even without GEMINI_API_KEY)
  const keywordResult = checkTextWithKeywordFilter(cleanText);
  if (!keywordResult.allowed) {
    return {
      allowed: false,
      flagged: true,
      moderationMode: 'keyword_filter',
      categories: keywordResult.categories,
      confidence: 0.95,
      reason: keywordResult.reason
    };
  }

  // 2. Gemini Vision & Text safety moderation when API key is configured
  if (process.env.GEMINI_API_KEY?.trim() && (cleanText || cleanImageUrl)) {
    const inlineImage = cleanImageUrl ? await fetchImageAsInlineData(cleanImageUrl) : null;

    if (cleanText || inlineImage) {
      const prompt = [
        `You are a strict content safety moderator for Pawsitive, a family-friendly community animal welfare & wildlife app.`,
        `Review the ${inlineImage ? 'attached image' : ''}${inlineImage && cleanText ? ' and ' : ''}${cleanText ? 'text' : ''} for a "${context}".`,
        'Flag and reject content ONLY if it violates any of these rules:',
        '- "sexual_or_nsfw": nudity, pornography, sexually explicit or suggestive poses/text, erotica, fetish content, or sexualized imagery.',
        '- "graphic_violence_or_cruelty": animal abuse, torture, intentional harm, or gratuitous gore/dismemberment.',
        '- "harassment_or_hate": hate speech, severe slurs, threats, or targeted harassment.',
        '- "inappropriate": any other content clearly unsafe for a family-friendly community platform (e.g., hard drugs, self-harm, scams).',
        'IMPORTANT: Do NOT flag legitimate animal welfare posts, such as injured stray animals needing veterinary help, normal wildlife photos, or benign words like animal names (e.g. pussycat, cockatiel, booby).',
        cleanText ? `Text to review: "${cleanText}"` : 'No text provided — review the image only.',
        'Return STRICT JSON with keys:',
        '- "allowed": boolean (true if safe for Pawsitive, false if unsafe/inappropriate)',
        '- "categories": array of violated category strings from above (empty array if allowed)',
        '- "confidence": number between 0 and 1',
        '- "reason": short, polite 1-sentence explanation if allowed is false, else null'
      ].join('\n');

      const parts = [{ text: prompt }];
      if (inlineImage) {
        parts.push({ inline_data: { mime_type: inlineImage.mimeType, data: inlineImage.data } });
      }

      const aiRes = await callGeminiVision(parts, 300, { returnSafetyBlock: true });

      if (aiRes?.__safetyBlocked) {
        return {
          allowed: false,
          flagged: true,
          moderationMode: 'gemini_safety_block',
          categories: ['sexual_or_nsfw'],
          confidence: 0.99,
          reason: 'This content was blocked by AI safety filters because it may be sexual or inappropriate.'
        };
      }

      if (aiRes && typeof aiRes === 'object' && typeof aiRes.allowed === 'boolean') {
        const categories = Array.isArray(aiRes.categories)
          ? aiRes.categories.map((c) => String(c).trim()).filter(Boolean)
          : [];
        const allowed = aiRes.allowed;
        return {
          allowed,
          flagged: !allowed,
          moderationMode: 'gemini_moderation',
          categories,
          confidence: Math.min(0.99, Math.max(0.1, Number(aiRes.confidence ?? (allowed ? 0.9 : 0.85)))),
          reason: allowed
            ? null
            : (String(aiRes.reason || '').trim() || 'This post or image appears inappropriate and violates our community safety guidelines.')
        };
      }
    }
  }

  // 3. Honest fallback when Gemini is not configured or temporarily unavailable
  return {
    allowed: true,
    flagged: false,
    moderationMode: process.env.GEMINI_API_KEY?.trim() ? 'fallback_unavailable' : 'keyword_only',
    categories: [],
    confidence: null,
    reason: null
  };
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

const encyclopediaMemoryCache = globalThis.__pawsitiveEncyclopediaCache || new Map();
globalThis.__pawsitiveEncyclopediaCache = encyclopediaMemoryCache;

function normalizeEncyclopediaKey(raw = '') {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

router.post('/encyclopedia', authMiddleware, aiLimiter, async (req, res) => {
  try {
    const rawQuery = String(req.body?.query || '').trim();
    const key = normalizeEncyclopediaKey(rawQuery);
    if (!key || key.length < 2) {
      return res.status(400).json({ error: 'Please enter an animal or breed name (at least 2 characters).' });
    }

    // 1. Warm serverless in-memory cache (<1ms)
    const memHit = encyclopediaMemoryCache.get(key);
    if (memHit) {
      res.set('Cache-Control', 'private, max-age=3600');
      return res.json({ ...memHit, cache_hit: 'memory' });
    }

    // 2. Persistent MongoDB cache (survives Vercel cold starts)
    const db = await getDb().catch(() => null);
    const dbCol = db ? db.collection('encyclopedia_cache') : null;
    if (dbCol) {
      const cached = await dbCol.findOne({ key });
      if (cached?.entry) {
        encyclopediaMemoryCache.set(key, cached.entry);
        res.set('Cache-Control', 'private, max-age=3600');
        return res.json({ ...cached.entry, cache_hit: 'db' });
      }
    }

    // 3. Generate detailed structured encyclopedia entry via Gemini Flash
    const prompt = [
      'You are Pawsitive Field Guide, an expert wildlife biologist and animal welfare encyclopedia.',
      `Create a concise, accurate, deeply informative encyclopedia entry for: "${rawQuery}".`,
      'If the query is NOT a real animal, breed, or wildlife species (or is gibberish), return {"is_animal": false, "message": "Short helpful message"}.',
      'Otherwise return ONLY valid JSON with this exact schema:',
      '{',
      '  "is_animal": true,',
      '  "common_name": "Clean Title Case Name",',
      '  "scientific_name": "Binomial Latin name (or breed lineage if domestic breed)",',
      '  "category": "Mammal | Bird | Reptile | Amphibian | Fish | Insect | Arachnid | Marine | Crustacean | Mollusk",',
      '  "conservation_status": "Domestic | Least Concern | Near Threatened | Vulnerable | Endangered | Critically Endangered",',
      '  "is_dangerous": false,',
      '  "summary": "2-3 rich, engaging sentences describing what makes this animal distinctive.",',
      '  "quick_stats": {',
      '    "lifespan": "e.g. 10-14 years",',
      '    "size_weight": "e.g. 25-34 kg · 55-61 cm",',
      '    "diet": "e.g. Omnivore (kibble, lean meat, veggies)",',
      '    "habitat": "e.g. Urban homes, parks, grasslands",',
      '    "region": "e.g. Worldwide (origin: Scotland)",',
      '    "active_time": "e.g. Diurnal (daytime)"',
      '  },',
      '  "behavior": "2 concise sentences covering temperament, social structure, and key traits.",',
      '  "care_and_aid": ["3-4 crisp, practical, humane tips for helping, feeding, or coexisting with this animal safely"],',
      '  "safety_notes": "1-2 sentences on safe distance/interaction, rabies or venom caution if relevant.",',
      '  "fun_facts": ["3 surprising, memorable facts"],',
      '  "related_species": ["3 related animal or breed names"]',
      '}'
    ].join('\n');

    const aiData = await callGeminiVision([{ text: prompt }], 950);

    if (aiData && aiData.is_animal === false) {
      return res.json({
        is_animal: false,
        message: aiData.message || `Couldn't find an animal matching "${rawQuery}". Try a species or breed name.`
      });
    }

    let entry = null;
    if (aiData && aiData.common_name) {
      entry = {
        is_animal: true,
        query: rawQuery,
        common_name: String(aiData.common_name),
        scientific_name: String(aiData.scientific_name || ''),
        category: String(aiData.category || 'Wildlife'),
        conservation_status: String(aiData.conservation_status || 'Unknown'),
        is_dangerous: Boolean(aiData.is_dangerous),
        summary: String(aiData.summary || ''),
        quick_stats: {
          lifespan: String(aiData.quick_stats?.lifespan || 'Varies'),
          size_weight: String(aiData.quick_stats?.size_weight || 'Varies'),
          diet: String(aiData.quick_stats?.diet || 'Varies'),
          habitat: String(aiData.quick_stats?.habitat || 'Varies'),
          region: String(aiData.quick_stats?.region || 'Global'),
          active_time: String(aiData.quick_stats?.active_time || 'Varies')
        },
        behavior: String(aiData.behavior || ''),
        care_and_aid: Array.isArray(aiData.care_and_aid) ? aiData.care_and_aid.slice(0, 4).map(String) : [],
        safety_notes: String(aiData.safety_notes || ''),
        fun_facts: Array.isArray(aiData.fun_facts) ? aiData.fun_facts.slice(0, 3).map(String) : [],
        related_species: Array.isArray(aiData.related_species) ? aiData.related_species.slice(0, 3).map(String) : [],
        ai_mode: 'gemini'
      };
    } else {
      // Fallback to local 130-species catalog if Gemini is unconfigured/unavailable
      const fallback = await classifySpeciesQuery(rawQuery);
      if (fallback?.explicitMatch && fallback.matched) {
        const sp = fallback.matched;
        entry = {
          is_animal: true,
          query: rawQuery,
          common_name: sp.name,
          scientific_name: sp.category,
          category: sp.category,
          conservation_status: sp.rarity === 'exotic' ? 'Rare / Protected' : 'Least Concern',
          is_dangerous: DANGEROUS_SPECIES.has(sp.name),
          summary: sp.description || `${sp.name} is a ${sp.category.toLowerCase()} in the Pawsitive catalog.`,
          quick_stats: {
            lifespan: 'AI unavailable',
            size_weight: 'AI unavailable',
            diet: 'AI unavailable',
            habitat: 'Local ecosystem',
            region: 'Regional / Global',
            active_time: 'Varies'
          },
          behavior: 'Configure GEMINI_API_KEY on the server for full AI-generated field notes, diet, and care guidance.',
          care_and_aid: ['Observe calmly from a safe distance.', 'Provide clean water if safe and appropriate.', 'Contact a local wildlife rescuer if injured.'],
          safety_notes: DANGEROUS_SPECIES.has(sp.name)
            ? 'Potentially dangerous species — keep a wide distance and alert local authorities.'
            : 'Approach gently and avoid startling the animal.',
          fun_facts: [`Rarity tier in Pawsitive Dex: ${sp.rarity || 'common'}.`],
          related_species: [],
          ai_mode: 'catalog_fallback'
        };
      } else {
        return res.status(503).json({
          error: 'AI Encyclopedia is temporarily unavailable. Check GEMINI_API_KEY and try again.'
        });
      }
    }

    // Store in both warm memory and MongoDB cache (non-blocking for speed)
    encyclopediaMemoryCache.set(key, entry);
    if (encyclopediaMemoryCache.size > 200) {
      const oldestKey = encyclopediaMemoryCache.keys().next().value;
      encyclopediaMemoryCache.delete(oldestKey);
    }
    if (dbCol && entry.ai_mode === 'gemini') {
      dbCol.updateOne(
        { key },
        { $set: { key, entry, updated_at: new Date() } },
        { upsert: true }
      ).catch(() => {});
    }

    res.set('Cache-Control', 'private, max-age=3600');
    return res.json({ ...entry, cache_hit: 'miss' });
  } catch (err) {
    console.error('AI encyclopedia error:', err);
    return res.status(500).json({ error: 'Encyclopedia lookup failed' });
  }
});

router.post('/moderate', authMiddleware, aiLimiter, async (req, res) => {
  try {
    const { text = '', image_url = '', url = '', context = 'post' } = req.body || {};
    const result = await moderateContent({
      text,
      imageUrl: image_url || url || '',
      context
    });
    return res.json(result);
  } catch (err) {
    console.error('AI moderation error:', err);
    return res.status(500).json({ error: 'Content moderation failed' });
  }
});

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
    const moderation = await moderateContent({
      text: `${image_hint || ''} ${filename || ''}`.trim(),
      imageUrl: url || '',
      context: 'animal_scan'
    });
    if (!moderation.allowed) {
      return res.status(422).json({
        error: moderation.reason || 'This image or text violates our community safety guidelines.',
        moderation
      });
    }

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
