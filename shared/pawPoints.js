// Single source of truth for system-decided PawPoints, anti-abuse caps, rarity bonuses, streaks, and progression

export const SCAN_PAW_POINTS = {
  base: 15,
  reducedDailyBase: 3,
  dailyFullCapPerSpecies: 3,
  sameSpeciesCooldownMs: 5 * 60 * 1000
};

export const RARITY_FIRST_DISCOVERY_BONUS = {
  common: 20,
  uncommon: 35,
  rare: 60,
  exotic: 100
};

export const RARITY_ORDER = {
  common: 1,
  uncommon: 2,
  rare: 3,
  exotic: 4
};

export const SIGHTING_PAW_POINTS = 25;

export const POST_PAW_POINTS_BY_HELP = {
  feed: 40,
  clothes: 45,
  vaccine: 55,
  shelter: 60,
  adoption: 70,
  rescue: 80
};

export const RESOLVE_PAW_POINTS_BY_HELP = {
  feed: 100,
  clothes: 115,
  shelter: 140,
  vaccine: 150,
  adoption: 175,
  rescue: 200
};

export const COMMENT_PAW_POINTS = {
  amount: 5,
  minLength: 8,
  maxPerListingPerUser: 1,
  maxPerUserPerDay: 5
};

export const ENDORSEMENT_PAW_POINTS = {
  amount: 5,
  maxRewardedPerListing: 10
};

export const DAILY_STREAK_BONUS = [10, 15, 20, 25, 30, 40, 50];

export const MAX_SPECIES_LEVEL = 50;

export function getFirstDiscoveryBonus(rarity = 'common') {
  return RARITY_FIRST_DISCOVERY_BONUS[rarity] ?? RARITY_FIRST_DISCOVERY_BONUS.common;
}

export function getScanPawPoints(isNewSpecies = false, rarity = 'common', isDailyCapped = false) {
  const base = isDailyCapped ? SCAN_PAW_POINTS.reducedDailyBase : SCAN_PAW_POINTS.base;
  return base + (isNewSpecies ? getFirstDiscoveryBonus(rarity) : 0);
}

export function getPhotoPostPawPoints(isNewSpecies = false, rarity = 'common') {
  return SIGHTING_PAW_POINTS + (isNewSpecies ? getFirstDiscoveryBonus(rarity) : 0);
}

export function getPostPawPoints(helpType = 'feed', isNewSpecies = false, rarity = 'common') {
  const base = POST_PAW_POINTS_BY_HELP[helpType] ?? 40;
  return base + (isNewSpecies ? getFirstDiscoveryBonus(rarity) : 0);
}

export function getResolvePawPoints(helpType = 'feed', isNewSpecies = false, rarity = 'common') {
  const base = RESOLVE_PAW_POINTS_BY_HELP[helpType] ?? 100;
  return base + (isNewSpecies ? getFirstDiscoveryBonus(rarity) : 0);
}

export function getSelfResolveDelta(helpType = 'feed', alreadyAwardedPostPoints = 0) {
  const targetResolve = RESOLVE_PAW_POINTS_BY_HELP[helpType] ?? 100;
  return Math.max(0, targetResolve - Number(alreadyAwardedPostPoints || 0));
}

export function getStreakBonus(streakDay = 1) {
  const idx = Math.min(Math.max(1, Number(streakDay || 1)) - 1, DAILY_STREAK_BONUS.length - 1);
  return DAILY_STREAK_BONUS[idx];
}

export function computeSpeciesLevel(scanCount) {
  if (!scanCount || scanCount <= 0) return 0;
  return Math.min(MAX_SPECIES_LEVEL, Math.ceil(scanCount / 2));
}

export function computeSpeciesProgress(scanCount = 0) {
  const scans = Math.max(0, Number(scanCount || 0));
  if (scans <= 0) {
    return {
      level: 0,
      isMax: false,
      scansInLevel: 0,
      scansNeededForNext: 1,
      nextLevelScans: 1,
      progressPct: 0
    };
  }

  const level = computeSpeciesLevel(scans);
  if (level >= MAX_SPECIES_LEVEL) {
    return {
      level: MAX_SPECIES_LEVEL,
      isMax: true,
      scansInLevel: 2,
      scansNeededForNext: 0,
      nextLevelScans: MAX_SPECIES_LEVEL * 2,
      progressPct: 100
    };
  }

  const levelStart = (level - 1) * 2 + 1;
  const nextLevelScans = level * 2 + 1;
  const scansInLevel = Math.max(0, scans - levelStart);
  const scansNeededForNext = Math.max(0, nextLevelScans - scans);
  const progressPct = Math.round((scansInLevel / 2) * 100);

  return {
    level,
    isMax: false,
    scansInLevel,
    scansNeededForNext,
    nextLevelScans,
    progressPct
  };
}

export function xpForTrainerLevel(level = 1) {
  const lvl = Math.max(1, Math.floor(level));
  return 50 * (lvl - 1) * (lvl + 2);
}

export function getTrainerTitle(level = 1) {
  if (level >= 15) return 'Paws Legend';
  if (level >= 10) return 'Sanctuary Hero';
  if (level >= 7) return 'Wildlife Ranger';
  if (level >= 5) return 'Street Guardian';
  if (level >= 3) return 'Kind Walker';
  return 'Stray Scout';
}

export function computeTrainerProgress(pawPoints = 0) {
  const pts = Math.max(0, Number(pawPoints || 0));
  let level = 1;
  while (xpForTrainerLevel(level + 1) <= pts) {
    level += 1;
  }

  const currentLevelXp = xpForTrainerLevel(level);
  const nextLevelXp = xpForTrainerLevel(level + 1);
  const span = Math.max(1, nextLevelXp - currentLevelXp);
  const progressXp = pts - currentLevelXp;
  const neededXp = Math.max(0, nextLevelXp - pts);
  const progressPct = Math.min(100, Math.max(0, Math.round((progressXp / span) * 100)));

  return {
    level,
    title: getTrainerTitle(level),
    currentLevelXp,
    nextLevelXp,
    progressXp,
    neededXp,
    progressPct
  };
}
