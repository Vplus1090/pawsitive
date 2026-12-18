import express from 'express';
import { collections, toObjectId, hashPhoto } from '../db.js';
import { authMiddleware } from '../auth.js';
import { recordDeed } from '../badgeService.js';
import { moderateContent } from './ai.js';
import {
  SCAN_PAW_POINTS,
  computeSpeciesLevel,
  computeSpeciesProgress,
  getScanPawPoints,
  getFirstDiscoveryBonus
} from '../../shared/pawPoints.js';

const router = express.Router();

export { computeSpeciesLevel, computeSpeciesProgress };

function startOfUtcDay(date = new Date()) {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

export async function recordSpeciesCapture({
  userId,
  speciesId,
  nickname,
  photoUrl,
  latitude = null,
  longitude = null,
  locationName = '',
  predictedSpecies,
  confidence = 0.95,
  basePawPoints = null,
  logDeed = true,
  skipCooldown = false
}) {
  const cols = await collections();
  const userOid = toObjectId(userId);
  if (!userOid) throw new Error('Invalid user');

  const numericSpeciesId = Number(speciesId);
  const species = await cols.species.findOne({ species_id: numericSpeciesId });
  if (!species) {
    throw new Error('Invalid species');
  }

  const photoHash = hashPhoto(photoUrl);
  if (logDeed && photoHash) {
    const duplicate = await cols.captures.findOne(
      { user_id: userOid, photo_hash: photoHash },
      { projection: { _id: 1 } }
    );
    if (duplicate) {
      const err = new Error('You already scanned this exact photo.');
      err.statusCode = 409;
      throw err;
    }
  }

  const prevSpeciesScans = await cols.captures.countDocuments({
    user_id: userOid,
    species_id: numericSpeciesId
  });

  if (logDeed && !skipCooldown && prevSpeciesScans > 0) {
    const latestScan = await cols.captures.findOne(
      { user_id: userOid, species_id: numericSpeciesId },
      { sort: { timestamp: -1 }, projection: { timestamp: 1 } }
    );
    if (latestScan?.timestamp) {
      const elapsed = Date.now() - new Date(latestScan.timestamp).getTime();
      if (elapsed < SCAN_PAW_POINTS.sameSpeciesCooldownMs) {
        const waitSec = Math.ceil((SCAN_PAW_POINTS.sameSpeciesCooldownMs - elapsed) / 1000);
        const mins = Math.floor(waitSec / 60);
        const secs = waitSec % 60;
        const err = new Error(`Please wait ${mins}m ${secs}s before scanning ${species.name} again.`);
        err.statusCode = 429;
        throw err;
      }
    }
  }

  const todayStart = startOfUtcDay();
  const todaySpeciesScans = await cols.captures.countDocuments({
    user_id: userOid,
    species_id: numericSpeciesId,
    timestamp: { $gte: todayStart }
  });
  const isDailyCapped = logDeed && todaySpeciesScans >= SCAN_PAW_POINTS.dailyFullCapPerSpecies;

  const isNewSpecies = prevSpeciesScans === 0;
  const dexStatus = isNewSpecies ? 'new_animal' : 'new_version';
  const rarity = species.rarity || 'common';
  const finalNickname = nickname?.trim() || `${species.name} #${prevSpeciesScans + 1}`;
  const lat = Number.isFinite(Number(latitude)) && latitude !== null && latitude !== '' ? Number(latitude) : null;
  const lng = Number.isFinite(Number(longitude)) && longitude !== null && longitude !== '' ? Number(longitude) : null;
  const cleanLocation = String(locationName || '').trim().slice(0, 150);

  const pawPointsAwarded = basePawPoints != null
    ? Number(basePawPoints) + (isNewSpecies ? getFirstDiscoveryBonus(rarity) : 0)
    : getScanPawPoints(isNewSpecies, rarity, isDailyCapped);

  const now = new Date();
  const animalInsert = await cols.animals.insertOne({
    species_id: numericSpeciesId,
    nickname: finalNickname,
    photo_url: photoUrl,
    latitude: lat,
    longitude: lng,
    location_name: cleanLocation,
    first_captured_by: userOid,
    created_at: now
  });

  const captureInsert = await cols.captures.insertOne({
    user_id: userOid,
    animal_id: animalInsert.insertedId,
    species_id: numericSpeciesId,
    photo_url: photoUrl,
    photo_hash: photoHash,
    predicted_species: predictedSpecies || species.name,
    confidence: Number(confidence || 0.9),
    latitude: lat,
    longitude: lng,
    location_name: cleanLocation,
    points_awarded: pawPointsAwarded,
    is_first_discovery: isNewSpecies,
    timestamp: now
  });

  const deedRes = logDeed
    ? await recordDeed(userOid, 'capture_animal', pawPointsAwarded, {
        captureId: captureInsert.insertedId,
        meta: { species_id: numericSpeciesId, rarity, isNewSpecies, isDailyCapped }
      })
    : null;

  const prevProgress = computeSpeciesProgress(prevSpeciesScans);
  const newScanCount = prevSpeciesScans + 1;
  const speciesProgress = computeSpeciesProgress(newScanCount);
  const updatedUser = await cols.users.findOne(
    { _id: userOid },
    { projection: { points_total: 1, paw_points: 1 } }
  );

  return {
    animalId: String(animalInsert.insertedId),
    captureId: String(captureInsert.insertedId),
    species,
    rarity,
    finalNickname,
    isNewSpecies,
    isDailyCapped,
    dexStatus,
    prevSpeciesScans,
    speciesScanCount: newScanCount,
    prevLevel: prevProgress.level,
    speciesLevel: speciesProgress.level,
    speciesProgress,
    pawPointsAwarded,
    streakBonus: deedRes?.streakBonus || 0,
    currentStreak: deedRes?.currentStreak || 0,
    prevTrainerLevel: deedRes?.prevTrainerLevel,
    newTrainerLevel: deedRes?.newTrainerLevel,
    trainerProgress: deedRes?.trainerProgress,
    newTotalPoints: updatedUser?.points_total ?? 0,
    newPawPoints: updatedUser?.paw_points ?? 0,
    newlyUnlockedBadges: deedRes?.newlyUnlockedBadges || []
  };
}

router.post('/', authMiddleware, async (req, res) => {
  try {
    const {
      nickname,
      species_id,
      photo_url,
      latitude,
      longitude,
      location_name,
      predicted_species,
      confidence
    } = req.body || {};

    if (!species_id || !photo_url) {
      return res.status(400).json({ error: 'species_id and photo_url are required' });
    }

    const moderation = await moderateContent({
      text: `${nickname || ''} ${location_name || ''}`.trim(),
      imageUrl: photo_url,
      context: 'animal_capture'
    });
    if (!moderation.allowed) {
      return res.status(422).json({
        error: moderation.reason || 'This image or label violates our community safety guidelines.',
        moderation
      });
    }

    const captureMeta = await recordSpeciesCapture({
      userId: req.user.user_id,
      speciesId: species_id,
      nickname,
      photoUrl: photo_url,
      latitude,
      longitude,
      locationName: location_name || '',
      predictedSpecies: predicted_species,
      confidence: confidence ?? 0.9
    });

    const fullCapture = {
      capture_id: captureMeta.captureId,
      timestamp: new Date(),
      predicted_species: predicted_species || captureMeta.species.name,
      confidence: Number(confidence ?? 0.9),
      animal_id: captureMeta.animalId,
      nickname: captureMeta.finalNickname,
      photo_url,
      latitude: latitude ?? null,
      longitude: longitude ?? null,
      location_name: location_name || '',
      points_awarded: captureMeta.pawPointsAwarded,
      species_id: captureMeta.species.species_id,
      species_name: captureMeta.species.name,
      species_category: captureMeta.species.category,
      species_rarity: captureMeta.rarity,
      species_icon: captureMeta.species.icon
    };

    return res.status(201).json({
      capture: fullCapture,
      reward: {
        pawPointsAwarded: captureMeta.pawPointsAwarded,
        streakBonus: captureMeta.streakBonus,
        currentStreak: captureMeta.currentStreak,
        prevTrainerLevel: captureMeta.prevTrainerLevel,
        newTrainerLevel: captureMeta.newTrainerLevel,
        trainerProgress: captureMeta.trainerProgress,
        newTotalPoints: captureMeta.newTotalPoints,
        newPawPoints: captureMeta.newPawPoints,
        isNewSpecies: captureMeta.isNewSpecies,
        isDailyCapped: captureMeta.isDailyCapped,
        rarity: captureMeta.rarity,
        dexStatus: captureMeta.dexStatus,
        speciesScanCount: captureMeta.speciesScanCount,
        prevLevel: captureMeta.prevLevel,
        speciesLevel: captureMeta.speciesLevel,
        speciesProgress: captureMeta.speciesProgress,
        newlyUnlockedBadges: captureMeta.newlyUnlockedBadges
      }
    });
  } catch (err) {
    if (err.message === 'Invalid species') {
      return res.status(404).json({ error: 'Invalid species' });
    }
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    console.error('Capture animal error:', err);
    return res.status(500).json({ error: 'Failed to record capture' });
  }
});

router.get('/pokedex', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const userOid = toObjectId(req.user.user_id);
    if (!userOid) return res.status(401).json({ error: 'Invalid user session' });

    const [allSpecies, userCaptures, animals] = await Promise.all([
      cols.species.find({}).sort({ species_id: 1 }).toArray(),
      cols.captures.find({ user_id: userOid }).sort({ timestamp: -1 }).toArray(),
      cols.animals.find({ first_captured_by: userOid }).toArray()
    ]);

    const animalMap = new Map(animals.map((a) => [String(a._id), a]));
    const speciesMap = new Map(allSpecies.map((s) => [s.species_id, s]));

    const capturesBySpecies = new Map();
    for (const c of userCaptures) {
      const animal = animalMap.get(String(c.animal_id));
      const sp = speciesMap.get(c.species_id);
      const specimen = {
        capture_id: String(c._id),
        timestamp: c.timestamp,
        animal_id: String(c.animal_id),
        nickname: animal?.nickname || c.predicted_species || sp?.name || 'Specimen',
        photo_url: c.photo_url,
        latitude: c.latitude ?? animal?.latitude ?? null,
        longitude: c.longitude ?? animal?.longitude ?? null,
        location_name: c.location_name || animal?.location_name || '',
        points_awarded: c.points_awarded ?? getScanPawPoints(Boolean(c.is_first_discovery), sp?.rarity || 'common'),
        species_id: c.species_id,
        species_name: sp?.name || c.predicted_species,
        species_icon: sp?.icon || '🐾'
      };
      if (!capturesBySpecies.has(c.species_id)) {
        capturesBySpecies.set(c.species_id, []);
      }
      capturesBySpecies.get(c.species_id).push(specimen);
    }

    const pokedex = allSpecies.map((sp) => {
      const specimens = capturesBySpecies.get(sp.species_id) || [];
      const isCaptured = specimens.length > 0;
      const progress = computeSpeciesProgress(specimens.length);
      return {
        species_id: sp.species_id,
        name: sp.name,
        category: sp.category,
        rarity: sp.rarity || 'common',
        icon: sp.icon,
        silhouette_icon: sp.silhouette_icon,
        description: sp.description,
        isCaptured,
        captureCount: specimens.length,
        level: progress.level,
        nextLevelScans: progress.nextLevelScans,
        progress,
        specimens
      };
    });

    const totalSpecies = allSpecies.length;
    const capturedSpeciesCount = pokedex.filter((p) => p.isCaptured).length;
    const completionPercentage = totalSpecies > 0
      ? Math.round((capturedSpeciesCount / totalSpecies) * 100)
      : 0;

    return res.json({
      completionPercentage,
      totalSpecies,
      capturedSpeciesCount,
      pokedex
    });
  } catch (err) {
    console.error('Pokedex error:', err);
    return res.status(500).json({ error: 'Failed to fetch pokedex' });
  }
});

router.get('/my-cards', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const userOid = toObjectId(req.user.user_id);
    if (!userOid) return res.status(401).json({ error: 'Invalid user session' });

    const [captures, allSpecies, animals] = await Promise.all([
      cols.captures.find({ user_id: userOid }).sort({ timestamp: -1 }).toArray(),
      cols.species.find({}).toArray(),
      cols.animals.find({ first_captured_by: userOid }).toArray()
    ]);

    const spMap = new Map(allSpecies.map((s) => [s.species_id, s]));
    const anMap = new Map(animals.map((a) => [String(a._id), a]));

    const cards = captures.map((c) => {
      const sp = spMap.get(c.species_id);
      const an = anMap.get(String(c.animal_id));
      return {
        capture_id: String(c._id),
        timestamp: c.timestamp,
        predicted_species: c.predicted_species,
        confidence: c.confidence,
        animal_id: String(c.animal_id),
        nickname: an?.nickname || c.predicted_species,
        photo_url: c.photo_url,
        latitude: c.latitude ?? an?.latitude ?? null,
        longitude: c.longitude ?? an?.longitude ?? null,
        location_name: c.location_name || an?.location_name || '',
        points_awarded: c.points_awarded ?? 15,
        species_id: c.species_id,
        species_name: sp?.name || c.predicted_species,
        species_category: sp?.category || 'Mammal',
        species_rarity: sp?.rarity || 'common',
        species_icon: sp?.icon || '🐾'
      };
    });

    return res.json(cards);
  } catch (err) {
    console.error('My cards error:', err);
    return res.status(500).json({ error: 'Failed to fetch cards' });
  }
});

export default router;
