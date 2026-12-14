import express from 'express';
import { collections } from '../db.js';
import { authMiddleware } from '../auth.js';

const router = express.Router();

router.get('/', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const species = await cols.species.find({}).sort({ species_id: 1 }).toArray();
    return res.json(species);
  } catch (err) {
    console.error('Species error:', err);
    return res.status(500).json({ error: 'Failed to fetch species' });
  }
});

export default router;
