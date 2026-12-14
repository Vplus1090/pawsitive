import express from 'express';
import { collections } from '../db.js';
import { authMiddleware } from '../auth.js';

const router = express.Router();

router.get('/', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const [animals, speciesList, users, captureAgg] = await Promise.all([
      cols.animals.find({}).sort({ created_at: -1 }).limit(200).toArray(),
      cols.species.find({}).toArray(),
      cols.users.find({}, { projection: { name: 1 } }).toArray(),
      cols.captures.aggregate([
        { $group: { _id: '$animal_id', count: { $sum: 1 } } }
      ]).toArray()
    ]);

    const spMap = new Map(speciesList.map((s) => [s.species_id, s]));
    const userMap = new Map(users.map((u) => [String(u._id), u]));
    const capMap = new Map(captureAgg.map((c) => [String(c._id), c.count]));

    const result = animals.map((a) => {
      const sp = spMap.get(a.species_id);
      const u = a.first_captured_by ? userMap.get(String(a.first_captured_by)) : null;
      return {
        animal_id: String(a._id),
        species_id: a.species_id,
        nickname: a.nickname,
        photo_url: a.photo_url,
        latitude: a.latitude ?? null,
        longitude: a.longitude ?? null,
        location_name: a.location_name || '',
        created_at: a.created_at,
        species_name: sp?.name || 'Animal',
        species_category: sp?.category || 'Mammal',
        species_rarity: sp?.rarity || 'common',
        species_icon: sp?.icon || '🐾',
        first_captured_by_name: u?.name || 'Explorer',
        capture_count: capMap.get(String(a._id)) || 1
      };
    });

    return res.json(result);
  } catch (err) {
    console.error('Animals error:', err);
    return res.status(500).json({ error: 'Failed to fetch animals' });
  }
});

export default router;
