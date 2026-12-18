import express from 'express';
import { collections } from '../db.js';
import { authMiddleware } from '../auth.js';

const router = express.Router();

const TIER_ORDER = {
  easy: 1,
  bronze: 2,
  medium: 3,
  silver: 4,
  hard: 5,
  gold: 6,
  legend: 7
};

router.get('/', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const [badges, earnerAgg] = await Promise.all([
      cols.badges.find({}).toArray(),
      cols.user_badges.aggregate([
        { $group: { _id: '$badge_slug', count: { $sum: 1 } } }
      ]).toArray()
    ]);

    const earnerMap = new Map(earnerAgg.map((e) => [e._id, e.count]));

    const result = badges
      .map((b) => ({
        ...b,
        badge_id: b.slug,
        total_earners: earnerMap.get(b.slug) || 0
      }))
      .sort((a, b) => {
        const tierDiff = (TIER_ORDER[a.tier] || 1) - (TIER_ORDER[b.tier] || 1);
        return tierDiff !== 0 ? tierDiff : (a.threshold || 0) - (b.threshold || 0);
      });

    return res.json(result);
  } catch (err) {
    console.error('Badges error:', err);
    return res.status(500).json({ error: 'Failed to fetch badges' });
  }
});

export default router;
