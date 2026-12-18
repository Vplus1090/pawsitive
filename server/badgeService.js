import { collections, toObjectId } from './db.js';
import { computeTrainerProgress, getStreakBonus } from '../shared/pawPoints.js';

const STREAK_ACTION_TYPES = new Set([
  'capture_animal',
  'photo_sighting',
  'create_listing',
  'resolve_listing',
  'self_resolve_listing'
]);

function getUtcDateString(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function getPreviousUtcDateString(dateStr) {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

async function updateStreakIfQualifying(cols, userOid, actionType) {
  if (!STREAK_ACTION_TYPES.has(actionType)) {
    const user = await cols.users.findOne(
      { _id: userOid },
      { projection: { current_streak: 1, longest_streak: 1 } }
    );
    return { streakBonus: 0, currentStreak: user?.current_streak || 0 };
  }

  const today = getUtcDateString();
  const yesterday = getPreviousUtcDateString(today);
  const user = await cols.users.findOne(
    { _id: userOid },
    { projection: { current_streak: 1, longest_streak: 1, last_active_date: 1 } }
  );
  if (!user) return { streakBonus: 0, currentStreak: 0 };

  if (user.last_active_date === today) {
    return { streakBonus: 0, currentStreak: user.current_streak || 1 };
  }

  const nextStreak = user.last_active_date === yesterday
    ? (user.current_streak || 0) + 1
    : 1;
  const nextLongest = Math.max(user.longest_streak || 0, nextStreak);
  const streakBonus = getStreakBonus(nextStreak);

  await cols.users.updateOne(
    { _id: userOid },
    {
      $set: {
        current_streak: nextStreak,
        longest_streak: nextLongest,
        last_active_date: today
      },
      $inc: {
        points_total: streakBonus,
        paw_points: streakBonus
      }
    }
  );

  await cols.deeds.insertOne({
    user_id: userOid,
    listing_id: null,
    capture_id: null,
    action_type: 'daily_streak',
    points_awarded: streakBonus,
    meta: { streakDay: nextStreak },
    timestamp: new Date()
  });

  return { streakBonus, currentStreak: nextStreak };
}

export async function recordDeed(
  userId,
  actionType,
  points,
  { listingId = null, captureId = null, meta = null, countForStreak = true } = {}
) {
  const cols = await collections();
  const userOid = toObjectId(userId);
  if (!userOid) throw new Error('Invalid user id');

  const listingOid = listingId ? toObjectId(listingId) : null;
  const captureOid = captureId ? toObjectId(captureId) : null;

  const beforeUser = await cols.users.findOne(
    { _id: userOid },
    { projection: { paw_points: 1, points_total: 1 } }
  );
  const prevTrainerLevel = computeTrainerProgress(beforeUser?.paw_points ?? 0).level;

  const numericPoints = Math.max(0, Number(points || 0));
  const deedInsert = await cols.deeds.insertOne({
    user_id: userOid,
    listing_id: listingOid,
    capture_id: captureOid,
    action_type: actionType,
    points_awarded: numericPoints,
    ...(meta ? { meta } : {}),
    timestamp: new Date()
  });

  if (numericPoints > 0) {
    await cols.users.updateOne(
      { _id: userOid },
      { $inc: { points_total: numericPoints, paw_points: numericPoints } }
    );
  }

  let streakRes = { streakBonus: 0, currentStreak: 0 };
  if (countForStreak) {
    streakRes = await updateStreakIfQualifying(cols, userOid, actionType);
  }

  const newlyUnlocked = await checkAndAwardBadges(userOid);

  const updatedUser = await cols.users.findOne(
    { _id: userOid },
    { projection: { password_hash: 0 } }
  );
  const trainerProgress = computeTrainerProgress(updatedUser?.paw_points ?? 0);

  return {
    deed_id: String(deedInsert.insertedId),
    actionType,
    pointsAwarded: numericPoints,
    streakBonus: streakRes.streakBonus,
    currentStreak: streakRes.currentStreak,
    prevTrainerLevel,
    newTrainerLevel: trainerProgress.level,
    trainerProgress,
    newTotalPoints: updatedUser?.points_total ?? 0,
    newPawPoints: updatedUser?.paw_points ?? 0,
    newlyUnlockedBadges: newlyUnlocked
  };
}

export async function checkAndAwardBadges(userId) {
  const cols = await collections();
  const userOid = toObjectId(userId);
  if (!userOid) return [];

  const [allBadges, earnedRows, userDoc, captures, listingsCount, resolvedDocs, commentsCount] = await Promise.all([
    cols.badges.find({}).toArray(),
    cols.user_badges.find({ user_id: userOid }).toArray(),
    cols.users.findOne(
      { _id: userOid },
      { projection: { paw_points: 1, points_total: 1, longest_streak: 1 } }
    ),
    cols.captures.find({ user_id: userOid }, { projection: { species_id: 1 } }).toArray(),
    cols.listings.countDocuments({ user_id: userOid }),
    cols.listings.find({ resolved_by: userOid }, { projection: { help_type: 1 } }).toArray(),
    cols.comments.countDocuments({ user_id: userOid })
  ]);

  const earnedSlugs = new Set(earnedRows.map((r) => r.badge_slug));
  const distinctSpeciesIds = [...new Set(captures.map((c) => c.species_id).filter(Boolean))];

  let distinctCategories = 0;
  let rareOrExoticCount = 0;
  const categoryCounts = {
    Mammal: 0,
    Bird: 0,
    Insect: 0,
    Reptile: 0,
    Amphibian: 0,
    Critter: 0
  };
  const rarityCounts = {
    common: 0,
    uncommon: 0,
    rare: 0,
    exotic: 0
  };
  if (distinctSpeciesIds.length > 0) {
    const capturedSpecies = await cols.species
      .find({ species_id: { $in: distinctSpeciesIds } }, { projection: { category: 1, rarity: 1 } })
      .toArray();
    const categories = new Set(capturedSpecies.map((s) => s.category));
    distinctCategories = categories.size;
    rareOrExoticCount = capturedSpecies.filter((s) => s.rarity === 'rare' || s.rarity === 'exotic').length;
    for (const s of capturedSpecies) {
      if (s.category in categoryCounts) categoryCounts[s.category] += 1;
      if (s.rarity in rarityCounts) rarityCounts[s.rarity] += 1;
    }
  }

  const helpTypeCounts = {
    rescue: 0,
    feed: 0,
    shelter: 0,
    clothes: 0,
    vaccine: 0,
    adoption: 0
  };
  const resolvedHelpTypes = new Set();
  for (const d of resolvedDocs) {
    if (d.help_type) {
      resolvedHelpTypes.add(d.help_type);
      if (d.help_type in helpTypeCounts) helpTypeCounts[d.help_type] += 1;
    }
  }

  const metrics = {
    distinct_species: distinctSpeciesIds.length,
    total_captures: captures.length,
    distinct_categories: distinctCategories,
    rare_or_exotic_species: rareOrExoticCount,
    mammal_species: categoryCounts.Mammal,
    bird_species: categoryCounts.Bird,
    insect_species: categoryCounts.Insect,
    reptile_species: categoryCounts.Reptile,
    amphibian_species: categoryCounts.Amphibian,
    critter_species: categoryCounts.Critter,
    common_species: rarityCounts.common,
    uncommon_species: rarityCounts.uncommon,
    rare_species: rarityCounts.rare,
    exotic_species: rarityCounts.exotic,
    listings_created: listingsCount,
    deeds_resolved: resolvedDocs.length,
    rescues_resolved: helpTypeCounts.rescue,
    feeds_resolved: helpTypeCounts.feed,
    shelters_resolved: helpTypeCounts.shelter,
    clothes_resolved: helpTypeCounts.clothes,
    vaccines_resolved: helpTypeCounts.vaccine,
    adoptions_resolved: helpTypeCounts.adoption,
    distinct_help_types_resolved: resolvedHelpTypes.size,
    comments_posted: commentsCount,
    longest_streak: userDoc?.longest_streak || 0,
    paw_points: userDoc?.paw_points ?? userDoc?.points_total ?? 0
  };

  const newlyAwarded = [];

  for (const badge of allBadges) {
    if (earnedSlugs.has(badge.slug)) continue;
    const currentValue = metrics[badge.metric] ?? 0;
    if (currentValue >= badge.threshold) {
      try {
        await cols.user_badges.insertOne({
          user_id: userOid,
          badge_slug: badge.slug,
          earned_at: new Date()
        });
        newlyAwarded.push({
          ...badge,
          badge_id: badge.slug
        });
      } catch (err) {
        // Ignore duplicate insert race
        if (err?.code !== 11000) throw err;
      }
    }
  }

  return newlyAwarded;
}
