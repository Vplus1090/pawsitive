import express from 'express';
import { collections, toObjectId, hashPhoto, haversineKm } from '../db.js';
import { authMiddleware } from '../auth.js';
import { recordDeed } from '../badgeService.js';
import { recordSpeciesCapture } from './captures.js';
import { classifySpeciesQuery, classifyPostIntent, verifyDeedPhoto, moderateContent } from './ai.js';
import {
  SIGHTING_PAW_POINTS,
  POST_PAW_POINTS_BY_HELP,
  RESOLVE_PAW_POINTS_BY_HELP,
  COMMENT_PAW_POINTS,
  ENDORSEMENT_PAW_POINTS,
  getPostPawPoints,
  getResolvePawPoints,
  getPhotoPostPawPoints,
  getSelfResolveDelta
} from '../../shared/pawPoints.js';

const router = express.Router();

const VALID_HELP_TYPES = ['shelter', 'feed', 'clothes', 'vaccine', 'rescue', 'adoption'];
const VALID_URGENCIES = ['low', 'normal', 'urgent', 'critical'];
const URGENCY_WEIGHT = { critical: 4, urgent: 3, normal: 2, low: 1 };

function startOfUtcDay(date = new Date()) {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function enrichListingDoc(doc, { userMap, animalMap, speciesMap, commentCountMap, endorsedSet, viewerLat, viewerLng }) {
  const poster = userMap.get(String(doc.user_id));
  const resolver = doc.resolved_by ? userMap.get(String(doc.resolved_by)) : null;
  const claimer = doc.claimed_by ? userMap.get(String(doc.claimed_by)) : null;
  const animal = doc.animal_id ? animalMap.get(String(doc.animal_id)) : null;
  const speciesId = doc.species_id || animal?.species_id;
  const species = speciesId ? speciesMap.get(speciesId) : null;

  const isResolved = doc.status === 'resolved';
  const postKind = doc.post_kind || (isResolved ? 'deed' : 'request');
  const resolvePawPoints = doc.resolved_paw_points || getResolvePawPoints(doc.help_type);
  const postPawPoints = doc.post_paw_points || (
    postKind === 'photo' ? getPhotoPostPawPoints(false) : getPostPawPoints(doc.help_type)
  );
  const rewardPawPoints = isResolved
    ? resolvePawPoints
    : (postKind === 'photo' ? postPawPoints : resolvePawPoints);

  const distance_km = (viewerLat != null && viewerLng != null && doc.latitude != null && doc.longitude != null)
    ? haversineKm(viewerLat, viewerLng, doc.latitude, doc.longitude)
    : null;

  return {
    listing_id: String(doc._id),
    user_id: String(doc.user_id),
    animal_id: doc.animal_id ? String(doc.animal_id) : null,
    species_id: speciesId || null,
    help_type: doc.help_type,
    urgency: doc.urgency || 'normal',
    description: doc.description,
    photo_url: doc.photo_url,
    latitude: doc.latitude ?? null,
    longitude: doc.longitude ?? null,
    location_name: doc.location_name || poster?.location || '',
    distance_km,
    status: doc.status,
    claimed_by: doc.claimed_by ? String(doc.claimed_by) : null,
    claimer_name: claimer?.name || null,
    claimed_at: doc.claimed_at || null,
    resolved_photo_url: doc.resolved_photo_url || null,
    resolved_by: doc.resolved_by ? String(doc.resolved_by) : null,
    post_kind: postKind,
    post_paw_points: postPawPoints,
    resolve_paw_points: resolvePawPoints,
    reward_paw_points: rewardPawPoints,
    ai_verified: Boolean(doc.ai_verified),
    verification_mode: doc.verification_mode || (doc.ai_verified ? 'gemini_vision' : 'pending'),
    ai_verification_score: doc.ai_verification_score ?? null,
    ai_verification_note: doc.ai_verification_note || null,
    resolved_paw_points: doc.resolved_paw_points || 0,
    endorsement_count: doc.endorsement_count || 0,
    is_endorsed_by_me: endorsedSet ? endorsedSet.has(String(doc._id)) : false,
    report_count: doc.report_count || 0,
    created_at: doc.created_at,
    poster_name: poster?.name || 'Community Helper',
    poster_avatar: poster?.avatar_url || null,
    poster_location: poster?.location || '',
    animal_nickname: animal?.nickname || null,
    species_name: species?.name || null,
    species_icon: species?.icon || '🐾',
    species_category: species?.category || null,
    species_rarity: species?.rarity || 'common',
    resolver_name: resolver?.name || null,
    resolver_avatar: resolver?.avatar_url || null,
    comment_count: commentCountMap ? (commentCountMap.get(String(doc._id)) || 0) : 0
  };
}

async function hydrateListings(cols, docs, { viewerUserId, viewerLat = null, viewerLng = null }) {
  if (docs.length === 0) return [];

  const userIds = new Set();
  const animalIds = new Set();
  const listingIds = docs.map((d) => d._id);

  for (const d of docs) {
    if (d.user_id) userIds.add(d.user_id);
    if (d.resolved_by) userIds.add(d.resolved_by);
    if (d.claimed_by) userIds.add(d.claimed_by);
    if (d.animal_id) animalIds.add(d.animal_id);
  }

  const viewerOid = toObjectId(viewerUserId);

  const [users, animals, speciesList, commentAgg, myEndorsements] = await Promise.all([
    cols.users.find({ _id: { $in: [...userIds] } }, { projection: { name: 1, avatar_url: 1, location: 1 } }).toArray(),
    animalIds.size > 0 ? cols.animals.find({ _id: { $in: [...animalIds] } }).toArray() : Promise.resolve([]),
    cols.species.find({}).toArray(),
    cols.comments.aggregate([
      { $match: { listing_id: { $in: listingIds } } },
      { $group: { _id: '$listing_id', count: { $sum: 1 } } }
    ]).toArray(),
    viewerOid
      ? cols.listing_endorsements.find({ user_id: viewerOid, listing_id: { $in: listingIds } }).toArray()
      : Promise.resolve([])
  ]);

  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const animalMap = new Map(animals.map((a) => [String(a._id), a]));
  const speciesMap = new Map(speciesList.map((s) => [s.species_id, s]));
  const commentCountMap = new Map(commentAgg.map((c) => [String(c._id), c.count]));
  const endorsedSet = new Set(myEndorsements.map((e) => String(e.listing_id)));

  return docs.map((doc) =>
    enrichListingDoc(doc, { userMap, animalMap, speciesMap, commentCountMap, endorsedSet, viewerLat, viewerLng })
  );
}

// GET all listings with scope, proximity, search, summary counts, and pagination
router.get('/', authMiddleware, async (req, res) => {
  try {
    const {
      help_type = 'all',
      status = 'all',
      search = '',
      scope = 'global',
      lat,
      lng,
      radius_km = '25',
      sort = 'newest',
      limit = '30',
      offset = '0'
    } = req.query;

    const cols = await collections();
    const viewerLat = lat !== undefined && lat !== '' && Number.isFinite(Number(lat)) ? Number(lat) : null;
    const viewerLng = lng !== undefined && lng !== '' && Number.isFinite(Number(lng)) ? Number(lng) : null;
    const radiusKm = Math.min(500, Math.max(1, Number(radius_km) || 25));
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
    const safeOffset = Math.max(0, Number(offset) || 0);

    const baseFilter = {};
    if (help_type && help_type !== 'all') {
      baseFilter.help_type = help_type;
    }

    const cleanSearch = String(search || '').trim();
    if (cleanSearch) {
      const escaped = cleanSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      const [matchedAnimals, matchedSpecies] = await Promise.all([
        cols.animals.find({ nickname: regex }, { projection: { _id: 1 } }).toArray(),
        cols.species.find({ name: regex }, { projection: { species_id: 1 } }).toArray()
      ]);
      const animalOids = matchedAnimals.map((a) => a._id);
      const spIds = matchedSpecies.map((s) => s.species_id);
      baseFilter.$or = [
        { description: regex },
        { location_name: regex },
        ...(animalOids.length ? [{ animal_id: { $in: animalOids } }] : []),
        ...(spIds.length ? [{ species_id: { $in: spIds } }] : [])
      ];
    }

    // Fetch matching docs for baseFilter (without status) so summary counts stay accurate across tabs
    let docs = await cols.listings.find(baseFilter).sort({ created_at: -1 }).limit(500).toArray();

    if (scope === 'nearby' && viewerLat != null && viewerLng != null) {
      docs = docs.filter((d) => {
        const dist = haversineKm(viewerLat, viewerLng, d.latitude, d.longitude);
        return dist !== null && dist <= radiusKm;
      });
    }

    const counts = {
      all: docs.length,
      open: docs.filter((d) => d.status === 'open').length,
      in_progress: docs.filter((d) => d.status === 'in_progress').length,
      resolved: docs.filter((d) => d.status === 'resolved').length
    };

    let filtered = docs;
    if (status && status !== 'all') {
      if (status === 'open') {
        filtered = docs.filter((d) => d.status === 'open' || d.status === 'in_progress');
      } else {
        filtered = docs.filter((d) => d.status === status);
      }
    }

    let hydrated = await hydrateListings(cols, filtered, {
      viewerUserId: req.user.user_id,
      viewerLat,
      viewerLng
    });

    if (sort === 'nearest' && viewerLat != null && viewerLng != null) {
      hydrated.sort((a, b) => (a.distance_km ?? 999999) - (b.distance_km ?? 999999));
    } else if (sort === 'urgent') {
      hydrated.sort((a, b) => {
        const diff = (URGENCY_WEIGHT[b.urgency] || 2) - (URGENCY_WEIGHT[a.urgency] || 2);
        return diff !== 0 ? diff : new Date(b.created_at) - new Date(a.created_at);
      });
    } else if (sort === 'reward') {
      hydrated.sort((a, b) => (b.reward_paw_points || 0) - (a.reward_paw_points || 0));
    }

    const total = hydrated.length;
    const paged = hydrated.slice(safeOffset, safeOffset + safeLimit);

    return res.json({
      listings: paged,
      counts,
      total,
      hasMore: safeOffset + paged.length < total
    });
  } catch (err) {
    console.error('Listings fetch error:', err);
    return res.status(500).json({ error: 'Failed to fetch listings' });
  }
});

// GET single listing + comments
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const listingOid = toObjectId(req.params.id);
    if (!listingOid) return res.status(400).json({ error: 'Invalid listing id' });

    const doc = await cols.listings.findOne({ _id: listingOid });
    if (!doc) return res.status(404).json({ error: 'Listing not found' });

    const [hydrated] = await hydrateListings(cols, [doc], { viewerUserId: req.user.user_id });

    const commentDocs = await cols.comments.find({ listing_id: listingOid }).sort({ timestamp: 1 }).toArray();
    const commentUserIds = [...new Set(commentDocs.map((c) => c.user_id))];
    const commentUsers = commentUserIds.length > 0
      ? await cols.users.find({ _id: { $in: commentUserIds } }, { projection: { name: 1, avatar_url: 1 } }).toArray()
      : [];
    const cuMap = new Map(commentUsers.map((u) => [String(u._id), u]));

    const comments = commentDocs.map((c) => {
      const cu = cuMap.get(String(c.user_id));
      return {
        comment_id: String(c._id),
        listing_id: String(c.listing_id),
        user_id: String(c.user_id),
        text: c.text,
        timestamp: c.timestamp,
        user_name: cu?.name || 'Community Helper',
        user_avatar: cu?.avatar_url || null
      };
    });

    return res.json({ listing: hydrated, comments });
  } catch (err) {
    console.error('Fetch listing error:', err);
    return res.status(500).json({ error: 'Failed to fetch listing' });
  }
});

// CREATE listing
router.post('/', authMiddleware, async (req, res) => {
  try {
    const {
      animal_id,
      species_id,
      nickname,
      predicted_species,
      confidence,
      help_type = 'feed',
      urgency = 'normal',
      post_kind,
      description = '',
      photo_url,
      latitude,
      longitude,
      location_name = ''
    } = req.body || {};

    if (!photo_url) {
      return res.status(400).json({ error: 'photo_url is required' });
    }

    const safeHelpType = VALID_HELP_TYPES.includes(help_type) ? help_type : 'feed';
    const safeUrgency = VALID_URGENCIES.includes(urgency) ? urgency : 'normal';
    const resolvedPostKind = classifyPostIntent(description, post_kind);

    if (resolvedPostKind === 'request' && !description.trim()) {
      return res.status(400).json({ error: 'description is required for aid requests' });
    }

    const cols = await collections();
    const userOid = toObjectId(req.user.user_id);
    if (!userOid) return res.status(401).json({ error: 'Invalid user session' });

    const lat = Number.isFinite(Number(latitude)) && latitude !== null && latitude !== '' ? Number(latitude) : null;
    const lng = Number.isFinite(Number(longitude)) && longitude !== null && longitude !== '' ? Number(longitude) : null;
    const cleanLocation = String(location_name || '').trim().slice(0, 150);

    const moderation = await moderateContent({
      text: `${description || ''} ${nickname || ''} ${cleanLocation}`.trim(),
      imageUrl: photo_url,
      context: resolvedPostKind === 'deed' ? 'welfare_deed_post' : 'community_post'
    });
    if (!moderation.allowed) {
      return res.status(422).json({
        error: moderation.reason || 'This post or image violates our community safety guidelines.',
        moderation
      });
    }

    let linkedAnimalOid = animal_id ? toObjectId(animal_id) : null;
    let resolvedSpeciesName = predicted_species || '';
    let resolvedSpeciesId = species_id ? Number(species_id) : null;
    let detectedConf = Number(confidence || 0.9);

    if (!linkedAnimalOid && !resolvedSpeciesId) {
      const aiResult = await classifySpeciesQuery(`${description} ${nickname || ''} ${photo_url.startsWith('http') ? photo_url : ''}`);
      resolvedSpeciesId = aiResult?.matched?.species_id;
      resolvedSpeciesName = resolvedSpeciesName || aiResult?.matched?.name;
      detectedConf = aiResult?.confidence || detectedConf;
    }

    let deedVerification = null;
    if (resolvedPostKind === 'deed') {
      deedVerification = await verifyDeedPhoto({
        originalPhotoUrl: photo_url,
        originalSpeciesName: resolvedSpeciesName,
        originalDescription: description,
        proofPhotoUrl: photo_url,
        proofHint: `${nickname || ''} ${description}`,
        helpType: safeHelpType,
        isDirectDeed: true
      });
      if (!deedVerification.verified) {
        return res.status(422).json({
          error: deedVerification.reason || 'Could not verify deed photo',
          verification: deedVerification
        });
      }
    }

    const basePawPoints =
      resolvedPostKind === 'deed'
        ? (RESOLVE_PAW_POINTS_BY_HELP[safeHelpType] ?? 100)
        : resolvedPostKind === 'photo'
          ? SIGHTING_PAW_POINTS
          : (POST_PAW_POINTS_BY_HELP[safeHelpType] ?? 40);

    let dexUpdate = null;
    if (!linkedAnimalOid && resolvedSpeciesId) {
      dexUpdate = await recordSpeciesCapture({
        userId: userOid,
        speciesId: resolvedSpeciesId,
        nickname,
        photoUrl: photo_url,
        latitude: lat,
        longitude: lng,
        locationName: cleanLocation,
        predictedSpecies: resolvedSpeciesName,
        confidence: detectedConf,
        basePawPoints,
        logDeed: false
      });
      linkedAnimalOid = toObjectId(dexUpdate.animalId);
      resolvedSpeciesName = dexUpdate.species?.name || resolvedSpeciesName;
    }

    const areaSuffix = cleanLocation ? ` in ${cleanLocation}` : '';
    const finalDescription = description.trim() || (
      resolvedPostKind === 'deed'
        ? `Completed ${safeHelpType} deed for ${nickname?.trim() || resolvedSpeciesName || 'animal'}${areaSuffix}`
        : `Spotted ${nickname?.trim() || resolvedSpeciesName || 'animal'}${areaSuffix}`
    );

    const postPawAwarded = dexUpdate?.pawPointsAwarded ?? basePawPoints;
    const isDirectDeed = resolvedPostKind === 'deed';
    const photoHash = hashPhoto(photo_url);

    const doc = {
      user_id: userOid,
      animal_id: linkedAnimalOid,
      species_id: resolvedSpeciesId || null,
      help_type: safeHelpType,
      urgency: safeUrgency,
      description: finalDescription,
      photo_url,
      photo_hash: photoHash,
      latitude: lat,
      longitude: lng,
      ...(lat != null && lng != null ? { geo: { type: 'Point', coordinates: [lng, lat] } } : {}),
      location_name: cleanLocation,
      status: isDirectDeed ? 'resolved' : 'open',
      claimed_by: null,
      claimed_at: null,
      resolved_photo_url: isDirectDeed ? photo_url : null,
      resolved_photo_hash: isDirectDeed ? photoHash : null,
      resolved_by: isDirectDeed ? userOid : null,
      post_kind: resolvedPostKind,
      post_paw_points: postPawAwarded,
      ai_verified: isDirectDeed ? Boolean(deedVerification?.aiVerified) : false,
      verification_mode: isDirectDeed ? (deedVerification?.verificationMode || 'community') : 'pending',
      ai_verification_score: isDirectDeed ? (deedVerification?.confidence ?? null) : null,
      ai_verification_note: isDirectDeed ? (deedVerification?.reason || null) : null,
      resolved_paw_points: isDirectDeed ? postPawAwarded : 0,
      endorsement_count: 0,
      rewarded_endorsements: 0,
      report_count: 0,
      created_at: new Date()
    };

    const insertRes = await cols.listings.insertOne(doc);
    doc._id = insertRes.insertedId;

    const deedAction = isDirectDeed
      ? 'resolve_listing'
      : (resolvedPostKind === 'photo' ? 'photo_sighting' : 'create_listing');
    const deedResult = await recordDeed(userOid, deedAction, postPawAwarded, { listingId: insertRes.insertedId });

    const [created] = await hydrateListings(cols, [doc], { viewerUserId: req.user.user_id });

    return res.status(201).json({
      listing: created,
      postKind: resolvedPostKind,
      verification: deedVerification,
      dexUpdate,
      reward: {
        ...deedResult,
        pawPointsAwarded: postPawAwarded,
        newPawPoints: deedResult.newPawPoints,
        ...(dexUpdate
          ? {
              isNewSpecies: dexUpdate.isNewSpecies,
              rarity: dexUpdate.rarity,
              dexStatus: dexUpdate.dexStatus,
              speciesScanCount: dexUpdate.speciesScanCount,
              prevLevel: dexUpdate.prevLevel,
              speciesLevel: dexUpdate.speciesLevel,
              speciesProgress: dexUpdate.speciesProgress,
              speciesName: dexUpdate.species?.name
            }
          : {})
      }
    });
  } catch (err) {
    console.error('Create listing error:', err);
    return res.status(500).json({ error: 'Failed to create listing' });
  }
});

// UPDATE own listing (while open/in_progress)
router.patch('/:id', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const listingOid = toObjectId(req.params.id);
    const userOid = toObjectId(req.user.user_id);
    if (!listingOid || !userOid) return res.status(400).json({ error: 'Invalid id' });

    const existing = await cols.listings.findOne({ _id: listingOid });
    if (!existing) return res.status(404).json({ error: 'Listing not found' });
    if (String(existing.user_id) !== String(userOid)) {
      return res.status(403).json({ error: 'Only the poster can edit this listing' });
    }
    if (existing.status === 'resolved') {
      return res.status(400).json({ error: 'Resolved deeds cannot be edited' });
    }

    const updates = {};
    const { description, help_type, urgency, location_name } = req.body || {};
    if (description !== undefined && String(description).trim()) {
      updates.description = String(description).trim();
    }
    if (help_type !== undefined && VALID_HELP_TYPES.includes(help_type)) {
      updates.help_type = help_type;
    }
    if (urgency !== undefined && VALID_URGENCIES.includes(urgency)) {
      updates.urgency = urgency;
    }
    if (location_name !== undefined) {
      updates.location_name = String(location_name).trim().slice(0, 150);
    }

    if (Object.keys(updates).length > 0) {
      const modText = `${updates.description ?? ''} ${updates.location_name ?? ''}`.trim();
      if (modText) {
        const moderation = await moderateContent({
          text: modText,
          context: 'listing_update'
        });
        if (!moderation.allowed) {
          return res.status(422).json({
            error: moderation.reason || 'Updated text violates our community safety guidelines.',
            moderation
          });
        }
      }
      await cols.listings.updateOne({ _id: listingOid }, { $set: updates });
    }

    const updatedDoc = await cols.listings.findOne({ _id: listingOid });
    const [listing] = await hydrateListings(cols, [updatedDoc], { viewerUserId: req.user.user_id });
    return res.json({ listing });
  } catch (err) {
    console.error('Patch listing error:', err);
    return res.status(500).json({ error: 'Failed to update listing' });
  }
});

// DELETE own non-resolved listing
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const listingOid = toObjectId(req.params.id);
    const userOid = toObjectId(req.user.user_id);
    if (!listingOid || !userOid) return res.status(400).json({ error: 'Invalid id' });

    const existing = await cols.listings.findOne({ _id: listingOid });
    if (!existing) return res.status(404).json({ error: 'Listing not found' });
    if (String(existing.user_id) !== String(userOid)) {
      return res.status(403).json({ error: 'Only the poster can delete this listing' });
    }
    if (existing.status === 'resolved') {
      return res.status(400).json({ error: 'Resolved deeds cannot be deleted' });
    }

    await Promise.all([
      cols.listings.deleteOne({ _id: listingOid }),
      cols.comments.deleteMany({ listing_id: listingOid })
    ]);

    return res.json({ deleted: true, listing_id: req.params.id });
  } catch (err) {
    console.error('Delete listing error:', err);
    return res.status(500).json({ error: 'Failed to delete listing' });
  }
});

// CLAIM / UNCLAIM an open listing ("I'm On My Way")
router.post('/:id/claim', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const listingOid = toObjectId(req.params.id);
    const userOid = toObjectId(req.user.user_id);
    if (!listingOid || !userOid) return res.status(400).json({ error: 'Invalid id' });

    const existing = await cols.listings.findOne({ _id: listingOid });
    if (!existing) return res.status(404).json({ error: 'Listing not found' });
    if (existing.status === 'resolved') {
      return res.status(400).json({ error: 'Listing is already resolved' });
    }
    if (String(existing.user_id) === String(userOid)) {
      return res.status(400).json({ error: 'You cannot claim your own request' });
    }

    if (existing.status === 'in_progress' && String(existing.claimed_by) === String(userOid)) {
      await cols.listings.updateOne(
        { _id: listingOid },
        { $set: { status: 'open', claimed_by: null, claimed_at: null } }
      );
    } else if (existing.status === 'open') {
      const claimRes = await cols.listings.updateOne(
        { _id: listingOid, status: 'open' },
        { $set: { status: 'in_progress', claimed_by: userOid, claimed_at: new Date() } }
      );
      if (claimRes.matchedCount === 0) {
        return res.status(409).json({ error: 'Listing was just claimed by another helper' });
      }
    } else {
      return res.status(409).json({ error: 'Another helper is already on the way' });
    }

    const updatedDoc = await cols.listings.findOne({ _id: listingOid });
    const [listing] = await hydrateListings(cols, [updatedDoc], { viewerUserId: req.user.user_id });
    return res.json({ listing });
  } catch (err) {
    console.error('Claim listing error:', err);
    return res.status(500).json({ error: 'Failed to update claim status' });
  }
});

// POST comment (substantive comments earn +5 PAW, capped at 1/listing/user and 5/day)
router.post('/:id/comments', authMiddleware, async (req, res) => {
  try {
    const { text } = req.body || {};
    const cleanText = String(text || '').trim();
    if (!cleanText) {
      return res.status(400).json({ error: 'Comment text required' });
    }

    const cols = await collections();
    const listingOid = toObjectId(req.params.id);
    const userOid = toObjectId(req.user.user_id);
    if (!listingOid || !userOid) return res.status(400).json({ error: 'Invalid id' });

    const listing = await cols.listings.findOne({ _id: listingOid }, { projection: { _id: 1 } });
    if (!listing) return res.status(404).json({ error: 'Listing not found' });

    const moderation = await moderateContent({
      text: cleanText,
      context: 'comment'
    });
    if (!moderation.allowed) {
      return res.status(422).json({
        error: moderation.reason || 'This comment violates our community safety guidelines.',
        moderation
      });
    }

    const now = new Date();
    const commentInsert = await cols.comments.insertOne({
      listing_id: listingOid,
      user_id: userOid,
      text: cleanText,
      timestamp: now
    });

    const todayStart = startOfUtcDay(now);
    const [alreadyRewardedForListing, todayRewardedCount] = await Promise.all([
      cols.deeds.countDocuments({
        user_id: userOid,
        listing_id: listingOid,
        action_type: 'post_comment'
      }),
      cols.deeds.countDocuments({
        user_id: userOid,
        action_type: 'post_comment',
        timestamp: { $gte: todayStart }
      })
    ]);

    const qualifiesForPaw =
      cleanText.length >= COMMENT_PAW_POINTS.minLength &&
      alreadyRewardedForListing < COMMENT_PAW_POINTS.maxPerListingPerUser &&
      todayRewardedCount < COMMENT_PAW_POINTS.maxPerUserPerDay;

    let deedResult = null;
    if (qualifiesForPaw) {
      deedResult = await recordDeed(userOid, 'post_comment', COMMENT_PAW_POINTS.amount, {
        listingId: listingOid,
        countForStreak: false
      });
    } else {
      const u = await cols.users.findOne({ _id: userOid }, { projection: { paw_points: 1, points_total: 1 } });
      deedResult = {
        actionType: 'post_comment',
        pointsAwarded: 0,
        newTotalPoints: u?.points_total ?? 0,
        newPawPoints: u?.paw_points ?? 0,
        newlyUnlockedBadges: []
      };
    }

    const user = await cols.users.findOne({ _id: userOid }, { projection: { name: 1, avatar_url: 1 } });

    return res.status(201).json({
      comment: {
        comment_id: String(commentInsert.insertedId),
        listing_id: String(listingOid),
        user_id: String(userOid),
        text: cleanText,
        timestamp: now,
        user_name: user?.name || 'Community Helper',
        user_avatar: user?.avatar_url || null
      },
      reward: deedResult
    });
  } catch (err) {
    console.error('Post comment error:', err);
    return res.status(500).json({ error: 'Failed to add comment' });
  }
});

// DELETE own comment
router.delete('/:id/comments/:commentId', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const listingOid = toObjectId(req.params.id);
    const commentOid = toObjectId(req.params.commentId);
    const userOid = toObjectId(req.user.user_id);
    if (!listingOid || !commentOid || !userOid) return res.status(400).json({ error: 'Invalid id' });

    const comment = await cols.comments.findOne({ _id: commentOid, listing_id: listingOid });
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    if (String(comment.user_id) !== String(userOid)) {
      return res.status(403).json({ error: 'Only the author can delete this comment' });
    }

    await cols.comments.deleteOne({ _id: commentOid });
    return res.json({ deleted: true, comment_id: req.params.commentId });
  } catch (err) {
    console.error('Delete comment error:', err);
    return res.status(500).json({ error: 'Failed to delete comment' });
  }
});

// RESOLVE listing with duplicate photo hash check, Vision AI / community verification, & anti-double-dip delta
router.post('/:id/resolve', authMiddleware, async (req, res) => {
  try {
    const { resolved_photo_url, proof_hint } = req.body || {};
    if (!resolved_photo_url) {
      return res.status(400).json({ error: 'Photo proof required to resolve listing' });
    }

    const cols = await collections();
    const listingOid = toObjectId(req.params.id);
    const userOid = toObjectId(req.user.user_id);
    if (!listingOid || !userOid) return res.status(400).json({ error: 'Invalid id' });

    const listing = await cols.listings.findOne({ _id: listingOid });
    if (!listing) return res.status(404).json({ error: 'Listing not found' });
    if (listing.status === 'resolved') {
      return res.status(400).json({ error: 'Listing is already resolved' });
    }

    const moderation = await moderateContent({
      text: String(proof_hint || '').trim(),
      imageUrl: resolved_photo_url,
      context: 'deed_proof'
    });
    if (!moderation.allowed) {
      return res.status(422).json({
        error: moderation.reason || 'This proof photo violates our community safety guidelines.',
        moderation
      });
    }

    const animal = listing.animal_id ? await cols.animals.findOne({ _id: listing.animal_id }) : null;
    const speciesId = listing.species_id || animal?.species_id || null;
    const species = speciesId ? await cols.species.findOne({ species_id: speciesId }) : null;

    const verification = await verifyDeedPhoto({
      originalPhotoUrl: listing.photo_url,
      originalSpeciesName: species?.name || '',
      originalDescription: listing.description,
      proofPhotoUrl: resolved_photo_url,
      proofHint: proof_hint || '',
      helpType: listing.help_type,
      isDirectDeed: false
    });

    if (!verification.verified) {
      return res.status(422).json({
        error: verification.reason || 'Could not verify deed proof photo against original listing',
        verification
      });
    }

    const isSelfResolve = String(listing.user_id) === String(userOid);
    let pawPointsAwarded = 0;
    let dexUpdate = null;

    if (isSelfResolve) {
      pawPointsAwarded = getSelfResolveDelta(listing.help_type, listing.post_paw_points);
    } else {
      if (speciesId) {
        const resolverPrevScans = await cols.captures.countDocuments({ user_id: userOid, species_id: speciesId });
        const isNewForResolver = resolverPrevScans === 0;
        const rarity = species?.rarity || 'common';
        pawPointsAwarded = getResolvePawPoints(listing.help_type, isNewForResolver, rarity);

        // Credit the species sighting into the resolver's Dex without logging a second deed
        const proofHash = hashPhoto(resolved_photo_url);
        const alreadyScannedProof = proofHash
          ? await cols.captures.findOne({ user_id: userOid, photo_hash: proofHash }, { projection: { _id: 1 } })
          : null;
        if (!alreadyScannedProof) {
          dexUpdate = await recordSpeciesCapture({
            userId: userOid,
            speciesId,
            nickname: animal?.nickname || species?.name,
            photoUrl: resolved_photo_url,
            latitude: listing.latitude,
            longitude: listing.longitude,
            locationName: listing.location_name || '',
            predictedSpecies: species?.name,
            confidence: verification.confidence ?? 0.9,
            basePawPoints: RESOLVE_PAW_POINTS_BY_HELP[listing.help_type] ?? 100,
            logDeed: false,
            skipCooldown: true
          });
        }
      } else {
        pawPointsAwarded = getResolvePawPoints(listing.help_type);
      }
    }

    const proofHash = hashPhoto(resolved_photo_url);
    const updateRes = await cols.listings.findOneAndUpdate(
      { _id: listingOid, status: { $in: ['open', 'in_progress'] } },
      {
        $set: {
          status: 'resolved',
          resolved_photo_url,
          resolved_photo_hash: proofHash,
          resolved_by: userOid,
          ai_verified: Boolean(verification.aiVerified),
          verification_mode: verification.verificationMode || 'community',
          ai_verification_score: verification.confidence ?? null,
          ai_verification_note: verification.reason,
          resolved_paw_points: pawPointsAwarded
        }
      },
      { returnDocument: 'after' }
    );

    if (!updateRes) {
      return res.status(409).json({ error: 'Listing was already resolved' });
    }

    const deedAction = isSelfResolve ? 'self_resolve_listing' : 'resolve_listing';
    const deedResult = await recordDeed(userOid, deedAction, pawPointsAwarded, { listingId: listingOid });

    const [updated] = await hydrateListings(cols, [updateRes], { viewerUserId: req.user.user_id });

    return res.json({
      listing: updated,
      verification,
      dexUpdate,
      isSelfResolve,
      reward: {
        ...deedResult,
        pawPointsAwarded,
        newPawPoints: deedResult.newPawPoints
      }
    });
  } catch (err) {
    console.error('Resolve error:', err);
    return res.status(500).json({ error: 'Failed to resolve listing' });
  }
});

// ENDORSE ("Paw Up" peer verification on a resolved deed)
router.post('/:id/endorse', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const listingOid = toObjectId(req.params.id);
    const userOid = toObjectId(req.user.user_id);
    if (!listingOid || !userOid) return res.status(400).json({ error: 'Invalid id' });

    const listing = await cols.listings.findOne({ _id: listingOid });
    if (!listing) return res.status(404).json({ error: 'Listing not found' });
    if (listing.status !== 'resolved') {
      return res.status(400).json({ error: 'Only completed deeds can be endorsed' });
    }

    const recipientOid = listing.resolved_by || listing.user_id;
    if (String(recipientOid) === String(userOid)) {
      return res.status(400).json({ error: 'You cannot endorse your own deed' });
    }

    const existing = await cols.listing_endorsements.findOne({ listing_id: listingOid, user_id: userOid });
    if (existing) {
      await cols.listing_endorsements.deleteOne({ _id: existing._id });
      const updatedDoc = await cols.listings.findOneAndUpdate(
        { _id: listingOid, endorsement_count: { $gt: 0 } },
        { $inc: { endorsement_count: -1 } },
        { returnDocument: 'after' }
      );
      return res.json({
        endorsed: false,
        endorsement_count: updatedDoc?.endorsement_count ?? 0,
        bonusAwarded: 0
      });
    }

    await cols.listing_endorsements.insertOne({
      listing_id: listingOid,
      user_id: userOid,
      created_at: new Date()
    });

    const canReward = (listing.rewarded_endorsements || 0) < ENDORSEMENT_PAW_POINTS.maxRewardedPerListing;
    const updatedDoc = await cols.listings.findOneAndUpdate(
      { _id: listingOid },
      {
        $inc: {
          endorsement_count: 1,
          ...(canReward ? { rewarded_endorsements: 1 } : {})
        }
      },
      { returnDocument: 'after' }
    );

    let bonusAwarded = 0;
    if (canReward) {
      bonusAwarded = ENDORSEMENT_PAW_POINTS.amount;
      await recordDeed(recipientOid, 'community_endorsement', bonusAwarded, {
        listingId: listingOid,
        countForStreak: false
      });
    }

    return res.json({
      endorsed: true,
      endorsement_count: updatedDoc?.endorsement_count ?? 1,
      bonusAwarded
    });
  } catch (err) {
    console.error('Endorse listing error:', err);
    return res.status(500).json({ error: 'Failed to endorse deed' });
  }
});

// REPORT listing
router.post('/:id/report', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const listingOid = toObjectId(req.params.id);
    const userOid = toObjectId(req.user.user_id);
    if (!listingOid || !userOid) return res.status(400).json({ error: 'Invalid id' });

    const listing = await cols.listings.findOne({ _id: listingOid }, { projection: { _id: 1 } });
    if (!listing) return res.status(404).json({ error: 'Listing not found' });

    const reason = String(req.body?.reason || 'other').trim().slice(0, 200);
    try {
      await cols.listing_reports.insertOne({
        listing_id: listingOid,
        user_id: userOid,
        reason,
        created_at: new Date()
      });
      await cols.listings.updateOne({ _id: listingOid }, { $inc: { report_count: 1 } });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({ error: 'You already reported this post' });
      }
      throw err;
    }

    return res.json({ reported: true });
  } catch (err) {
    console.error('Report listing error:', err);
    return res.status(500).json({ error: 'Failed to report listing' });
  }
});

export default router;
