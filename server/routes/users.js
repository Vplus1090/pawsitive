import express from 'express';
import { collections, toObjectId } from '../db.js';
import { authMiddleware } from '../auth.js';
import { computeTrainerProgress } from '../../shared/pawPoints.js';

const router = express.Router();

router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const userOid = toObjectId(req.params.id);
    if (!userOid) return res.status(400).json({ error: 'Invalid user id' });

    const user = await cols.users.findOne(
      { _id: userOid },
      {
        projection: {
          name: 1,
          bio: 1,
          location: 1,
          avatar_url: 1,
          paw_points: 1,
          points_total: 1,
          current_streak: 1,
          longest_streak: 1,
          created_at: 1
        }
      }
    );
    if (!user) return res.status(404).json({ error: 'Trainer not found' });

    const [earnedRows, allBadges, distinctSpeciesIds, capturesCount, listingsCount, resolvedCount, recentDeeds] =
      await Promise.all([
        cols.user_badges.find({ user_id: userOid }).sort({ earned_at: -1 }).toArray(),
        cols.badges.find({}).toArray(),
        cols.captures.distinct('species_id', { user_id: userOid }),
        cols.captures.countDocuments({ user_id: userOid }),
        cols.listings.countDocuments({ user_id: userOid }),
        cols.listings.countDocuments({ resolved_by: userOid }),
        cols.deeds.find({ user_id: userOid }).sort({ timestamp: -1 }).limit(10).toArray()
      ]);

    const badgeBySlug = new Map(allBadges.map((b) => [b.slug, b]));
    const badges = earnedRows
      .map((er) => {
        const b = badgeBySlug.get(er.badge_slug);
        if (!b) return null;
        return {
          slug: b.slug,
          badge_id: b.slug,
          name: b.name,
          criteria: b.criteria,
          icon: b.icon,
          tier: b.tier,
          earned_at: er.earned_at
        };
      })
      .filter(Boolean);

    const pawPoints = user.paw_points ?? user.points_total ?? 0;

    return res.json({
      user: {
        user_id: String(user._id),
        name: user.name,
        bio: user.bio || '',
        location: user.location || 'Global Community',
        avatar_url: user.avatar_url,
        paw_points: pawPoints,
        current_streak: user.current_streak || 0,
        longest_streak: user.longest_streak || 0,
        trainerProgress: computeTrainerProgress(pawPoints),
        created_at: user.created_at
      },
      stats: {
        captures: capturesCount,
        distinctSpecies: distinctSpeciesIds.length,
        listings: listingsCount,
        resolved: resolvedCount
      },
      badges,
      recentDeeds: recentDeeds.map((d) => ({
        deed_id: String(d._id),
        action_type: d.action_type,
        points_awarded: d.points_awarded,
        timestamp: d.timestamp
      }))
    });
  } catch (err) {
    console.error('Public profile fetch error:', err);
    return res.status(500).json({ error: 'Failed to load trainer profile' });
  }
});

export default router;
