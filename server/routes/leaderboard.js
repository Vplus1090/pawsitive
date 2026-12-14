import express from 'express';
import { collections, haversineKm } from '../db.js';
import { authMiddleware } from '../auth.js';
import { computeTrainerProgress } from '../../shared/pawPoints.js';

const router = express.Router();

router.get('/', authMiddleware, async (req, res) => {
  try {
    const {
      scope = 'global',
      timeframe = 'all',
      lat,
      lng,
      radius_km = '50'
    } = req.query;

    const cols = await collections();
    const viewerLat = lat !== undefined && lat !== '' && Number.isFinite(Number(lat)) ? Number(lat) : null;
    const viewerLng = lng !== undefined && lng !== '' && Number.isFinite(Number(lng)) ? Number(lng) : null;
    const radiusKm = Math.min(500, Math.max(1, Number(radius_km) || 50));

    let users = await cols.users
      .find(
        {},
        {
          projection: {
            name: 1,
            avatar_url: 1,
            location: 1,
            home_lat: 1,
            home_lng: 1,
            paw_points: 1,
            points_total: 1,
            current_streak: 1,
            longest_streak: 1
          }
        }
      )
      .toArray();

    if (scope === 'nearby' && viewerLat != null && viewerLng != null) {
      users = users.filter((u) => {
        const dist = haversineKm(viewerLat, viewerLng, u.home_lat, u.home_lng);
        return dist !== null && dist <= radiusKm;
      });
    }

    const userIds = users.map((u) => u._id);
    const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const deedMatch = timeframe === 'week'
      ? { user_id: { $in: userIds }, timestamp: { $gte: weekStart } }
      : { user_id: { $in: userIds } };

    const [deedAgg, captureAgg, resolveAgg, badgeRows, allBadges] = await Promise.all([
      cols.deeds.aggregate([
        { $match: deedMatch },
        {
          $group: {
            _id: '$user_id',
            total_points: { $sum: '$points_awarded' },
            deeds_count: { $sum: 1 }
          }
        }
      ]).toArray(),
      cols.captures.aggregate([
        { $match: { user_id: { $in: userIds } } },
        { $group: { _id: '$user_id', speciesSet: { $addToSet: '$species_id' } } }
      ]).toArray(),
      cols.listings.aggregate([
        { $match: { resolved_by: { $in: userIds } } },
        { $group: { _id: '$resolved_by', count: { $sum: 1 } } }
      ]).toArray(),
      cols.user_badges.find({ user_id: { $in: userIds } }).toArray(),
      cols.badges.find({}).toArray()
    ]);

    const deedMap = new Map(deedAgg.map((d) => [String(d._id), d]));
    const captureMap = new Map(captureAgg.map((c) => [String(c._id), c.speciesSet.length]));
    const resolveMap = new Map(resolveAgg.map((r) => [String(r._id), r.count]));
    const badgeBySlug = new Map(allBadges.map((b) => [b.slug, b]));

    const userBadgesMap = new Map();
    for (const ub of badgeRows) {
      const key = String(ub.user_id);
      if (!userBadgesMap.has(key)) userBadgesMap.set(key, []);
      const b = badgeBySlug.get(ub.badge_slug);
      if (b) userBadgesMap.get(key).push({ badge_id: b.slug, name: b.name, icon: b.icon, tier: b.tier });
    }

    const rows = users.map((u) => {
      const uid = String(u._id);
      const d = deedMap.get(uid);
      const totalPoints = timeframe === 'week'
        ? Number(d?.total_points || 0)
        : Number(u.paw_points ?? u.points_total ?? d?.total_points ?? 0);
      const earnedBadges = userBadgesMap.get(uid) || [];

      return {
        user_id: uid,
        name: u.name,
        avatar_url: u.avatar_url,
        location: u.location || 'Global Community',
        total_points: totalPoints,
        deeds_count: d?.deeds_count || 0,
        captures_count: captureMap.get(uid) || 0,
        rescues_resolved: resolveMap.get(uid) || 0,
        badges_count: earnedBadges.length,
        current_streak: u.current_streak || 0,
        trainerProgress: computeTrainerProgress(u.paw_points ?? u.points_total ?? 0),
        topBadges: earnedBadges.slice(0, 3)
      };
    });

    rows.sort((a, b) => b.total_points - a.total_points);

    const ranked = rows.map((row, idx) => ({
      rank: idx + 1,
      ...row
    }));

    return res.json(ranked);
  } catch (err) {
    console.error('Leaderboard error:', err);
    return res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

router.get('/activity', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const deeds = await cols.deeds.find({}).sort({ timestamp: -1 }).limit(30).toArray();

    const userIds = [...new Set(deeds.map((d) => d.user_id).filter(Boolean))];
    const listingIds = [...new Set(deeds.map((d) => d.listing_id).filter(Boolean))];

    const [users, listings] = await Promise.all([
      userIds.length > 0
        ? cols.users.find({ _id: { $in: userIds } }, { projection: { name: 1, avatar_url: 1 } }).toArray()
        : Promise.resolve([]),
      listingIds.length > 0
        ? cols.listings.find({ _id: { $in: listingIds } }, { projection: { help_type: 1, description: 1, location_name: 1 } }).toArray()
        : Promise.resolve([])
    ]);

    const userMap = new Map(users.map((u) => [String(u._id), u]));
    const listingMap = new Map(listings.map((l) => [String(l._id), l]));

    const activity = deeds.map((d) => {
      const u = userMap.get(String(d.user_id));
      const l = d.listing_id ? listingMap.get(String(d.listing_id)) : null;
      return {
        deed_id: String(d._id),
        action_type: d.action_type,
        points_awarded: d.points_awarded,
        timestamp: d.timestamp,
        user_id: String(d.user_id),
        user_name: u?.name || 'Community Helper',
        user_avatar: u?.avatar_url || null,
        listing_id: d.listing_id ? String(d.listing_id) : null,
        help_type: l?.help_type || null,
        listing_desc: l?.description || null,
        location_name: l?.location_name || null
      };
    });

    return res.json(activity);
  } catch (err) {
    console.error('Activity error:', err);
    return res.status(500).json({ error: 'Failed to fetch activity stream' });
  }
});

export default router;
