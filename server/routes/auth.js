import express from 'express';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { collections, toObjectId } from '../db.js';
import { signToken, authMiddleware, createRateLimiter } from '../auth.js';
import { TRAINER_SPRITE_PRESETS } from '../../shared/trainerSprites.js';
import { computeTrainerProgress } from '../../shared/pawPoints.js';

const router = express.Router();

const authLimiter = createRateLimiter({ windowMs: 60_000, max: 25 });

export function formatUserResponse(user) {
  if (!user) return null;
  const pawPoints = user.paw_points ?? user.points_total ?? 0;
  return {
    user_id: String(user._id),
    name: user.name,
    email: user.email,
    auth_provider: user.auth_provider || (user.password_hash ? 'password' : 'google'),
    bio: user.bio || '',
    location: user.location || '',
    home_lat: user.home_lat ?? null,
    home_lng: user.home_lng ?? null,
    points_total: user.points_total ?? pawPoints,
    paw_points: pawPoints,
    current_streak: user.current_streak || 0,
    longest_streak: user.longest_streak || 0,
    last_active_date: user.last_active_date || null,
    avatar_url: user.avatar_url || TRAINER_SPRITE_PRESETS[0].url,
    trainerProgress: computeTrainerProgress(pawPoints),
    created_at: user.created_at
  };
}

export async function findOrCreateGoogleUser({ googleId, email, name, picture }) {
  const cols = await collections();
  const cleanEmail = String(email || '').toLowerCase().trim();
  const cleanGoogleId = String(googleId || '').trim();
  const cleanName = String(name || '').trim() || cleanEmail.split('@')[0] || 'Trainer';

  let existing = await cols.users.findOne({
    $or: [{ google_id: cleanGoogleId }, { email: cleanEmail }]
  });

  if (existing) {
    const updates = {};
    if (!existing.google_id && cleanGoogleId) {
      updates.google_id = cleanGoogleId;
      updates.auth_provider = existing.password_hash ? 'hybrid' : 'google';
    }
    if (!existing.avatar_url && picture) {
      updates.avatar_url = picture;
    }
    if (Object.keys(updates).length > 0) {
      await cols.users.updateOne({ _id: existing._id }, { $set: updates });
      existing = await cols.users.findOne({ _id: existing._id });
    }
    return existing;
  }

  const doc = {
    google_id: cleanGoogleId,
    auth_provider: 'google',
    name: cleanName.slice(0, 120),
    email: cleanEmail,
    password_hash: null,
    bio: '',
    location: '',
    home_lat: null,
    home_lng: null,
    points_total: 0,
    paw_points: 0,
    current_streak: 0,
    longest_streak: 0,
    last_active_date: null,
    avatar_url: String(picture || '').trim() || TRAINER_SPRITE_PRESETS[0].url,
    created_at: new Date()
  };

  const insertRes = await cols.users.insertOne(doc);
  return cols.users.findOne({ _id: insertRes.insertedId });
}

router.get('/config', (req, res) => {
  res.json({
    googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || null
  });
});

router.post('/google', authLimiter, async (req, res) => {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      return res.status(503).json({ error: 'Google Sign-In is not configured on the server' });
    }

    const { credential, access_token } = req.body || {};
    let googleProfile = null;

    if (credential && typeof credential === 'string') {
      const client = new OAuth2Client(clientId);
      let ticket;
      try {
        ticket = await client.verifyIdToken({
          idToken: credential,
          audience: clientId
        });
      } catch {
        return res.status(401).json({ error: 'Invalid or expired Google credential' });
      }
      const payload = ticket.getPayload();
      if (!payload?.email || !payload?.email_verified) {
        return res.status(401).json({ error: 'Google account email must be verified' });
      }
      googleProfile = {
        googleId: payload.sub,
        email: payload.email,
        name: payload.name,
        picture: payload.picture
      };
    } else if (access_token && typeof access_token === 'string') {
      const tokenInfoRes = await fetch(
        `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(access_token)}`
      );
      if (!tokenInfoRes.ok) {
        return res.status(401).json({ error: 'Invalid or expired Google access token' });
      }
      const tokenInfo = await tokenInfoRes.json();
      if (tokenInfo.aud !== clientId) {
        return res.status(401).json({ error: 'Google token audience mismatch' });
      }

      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${access_token}` }
      });
      if (!userInfoRes.ok) {
        return res.status(401).json({ error: 'Failed to fetch Google user profile' });
      }
      const profile = await userInfoRes.json();
      if (!profile?.sub || !profile?.email || !profile?.email_verified) {
        return res.status(401).json({ error: 'Verified Google email is required' });
      }
      googleProfile = {
        googleId: profile.sub,
        email: profile.email,
        name: profile.name,
        picture: profile.picture
      };
    } else {
      return res.status(400).json({ error: 'Google credential or access_token is required' });
    }

    const user = await findOrCreateGoogleUser(googleProfile);

    const safeUser = formatUserResponse(user);
    const token = signToken(safeUser);
    return res.json({ user: safeUser, token });
  } catch (err) {
    console.error('Google auth error:', err);
    return res.status(500).json({ error: 'Google sign-in failed' });
  }
});

router.post('/register', authLimiter, async (req, res) => {
  try {
    const { name, email, password, location, bio, home_lat, home_lng, avatar_url } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').toLowerCase().trim();
    const rawPassword = String(password || '');

    if (cleanName.length < 2 || !cleanEmail.includes('@') || rawPassword.length < 8) {
      return res.status(400).json({
        error: 'Enter a valid name (2+ chars), email, and password (8+ chars)'
      });
    }

    const cols = await collections();
    const existing = await cols.users.findOne({ email: cleanEmail }, { projection: { _id: 1 } });
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const password_hash = bcrypt.hashSync(rawPassword, 10);
    const avatar = String(avatar_url || '').trim() || TRAINER_SPRITE_PRESETS[0].url;
    const lat = Number.isFinite(Number(home_lat)) && home_lat !== null && home_lat !== '' ? Number(home_lat) : null;
    const lng = Number.isFinite(Number(home_lng)) && home_lng !== null && home_lng !== '' ? Number(home_lng) : null;

    const doc = {
      name: cleanName,
      email: cleanEmail,
      auth_provider: 'password',
      password_hash,
      bio: String(bio || '').trim().slice(0, 280),
      location: String(location || '').trim().slice(0, 150),
      home_lat: lat,
      home_lng: lng,
      points_total: 0,
      paw_points: 0,
      current_streak: 0,
      longest_streak: 0,
      last_active_date: null,
      avatar_url: avatar,
      created_at: new Date()
    };

    const insertRes = await cols.users.insertOne(doc);
    const created = await cols.users.findOne({ _id: insertRes.insertedId }, { projection: { password_hash: 0 } });
    const safeUser = formatUserResponse(created);
    const token = signToken(safeUser);

    return res.status(201).json({ user: safeUser, token });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'Email already registered' });
    }
    console.error('Registration error:', err);
    return res.status(500).json({ error: 'Failed to register user' });
  }
});

router.post('/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    const cols = await collections();
    const user = await cols.users.findOne({ email: String(email).toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({ error: 'Unregistered account. Please create an account.' });
    }

    if (!user.password_hash) {
      return res.status(401).json({
        error: 'This account uses Google Sign-In. Please click Sign in with Google.'
      });
    }

    const valid = bcrypt.compareSync(String(password), user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Incorrect password.' });
    }

    const safeUser = formatUserResponse(user);
    const token = signToken(safeUser);
    return res.json({ user: safeUser, token });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Failed to login' });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const userOid = toObjectId(req.user.user_id);
    if (!userOid) return res.status(401).json({ error: 'Invalid user session' });

    const user = await cols.users.findOne({ _id: userOid }, { projection: { password_hash: 0 } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const [earnedRows, allBadges, capturesCount, distinctSpeciesIds, listingsCount, resolvedCount, deedsCount, userListings] =
      await Promise.all([
        cols.user_badges.find({ user_id: userOid }).sort({ earned_at: -1 }).toArray(),
        cols.badges.find({}).toArray(),
        cols.captures.countDocuments({ user_id: userOid }),
        cols.captures.distinct('species_id', { user_id: userOid }),
        cols.listings.countDocuments({ user_id: userOid }),
        cols.listings.countDocuments({ resolved_by: userOid }),
        cols.deeds.countDocuments({ user_id: userOid }),
        cols.listings.find({ resolved_by: userOid }, { projection: { endorsement_count: 1 } }).toArray()
      ]);

    const badgeBySlug = new Map(allBadges.map((b) => [b.slug, b]));
    const badges = earnedRows
      .map((er) => {
        const b = badgeBySlug.get(er.badge_slug);
        if (!b) return null;
        return {
          ...b,
          badge_id: b.slug,
          earned_at: er.earned_at
        };
      })
      .filter(Boolean);

    const endorsementsReceived = userListings.reduce((sum, l) => sum + (l.endorsement_count || 0), 0);

    return res.json({
      user: formatUserResponse(user),
      badges,
      stats: {
        captures: capturesCount,
        distinctSpecies: distinctSpeciesIds.length,
        listings: listingsCount,
        resolved: resolvedCount,
        deeds: deedsCount,
        endorsementsReceived
      }
    });
  } catch (err) {
    console.error('Fetch me error:', err);
    return res.status(500).json({ error: 'Failed to fetch user' });
  }
});

router.patch('/me', authMiddleware, async (req, res) => {
  try {
    const cols = await collections();
    const userOid = toObjectId(req.user.user_id);
    if (!userOid) return res.status(401).json({ error: 'Invalid user session' });

    const existing = await cols.users.findOne({ _id: userOid });
    if (!existing) return res.status(404).json({ error: 'User not found' });

    const { name, bio, location, home_lat, home_lng, avatar_url, current_password, new_password } = req.body || {};
    const updates = {};

    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (cleanName.length < 2) {
        return res.status(400).json({ error: 'Name must be at least 2 characters' });
      }
      updates.name = cleanName.slice(0, 120);
    }

    if (bio !== undefined) {
      updates.bio = String(bio).trim().slice(0, 280);
    }

    if (location !== undefined) {
      updates.location = String(location).trim().slice(0, 150);
    }

    if (home_lat !== undefined && home_lng !== undefined) {
      updates.home_lat = home_lat === null || home_lat === '' ? null : Number(home_lat);
      updates.home_lng = home_lng === null || home_lng === '' ? null : Number(home_lng);
    }

    if (avatar_url !== undefined) {
      const cleanAvatar = String(avatar_url).trim();
      if (cleanAvatar) updates.avatar_url = cleanAvatar;
    }

    if (new_password !== undefined && String(new_password).length > 0) {
      if (existing.password_hash) {
        if (!current_password || !bcrypt.compareSync(String(current_password), existing.password_hash)) {
          return res.status(400).json({ error: 'Current password is incorrect' });
        }
      }
      if (String(new_password).length < 8) {
        return res.status(400).json({ error: 'New password must be at least 8 characters' });
      }
      updates.password_hash = bcrypt.hashSync(String(new_password), 10);
      updates.auth_provider = existing.google_id ? 'hybrid' : 'password';
    }

    if (Object.keys(updates).length > 0) {
      await cols.users.updateOne({ _id: userOid }, { $set: updates });
    }

    const updated = await cols.users.findOne({ _id: userOid }, { projection: { password_hash: 0 } });
    return res.json({ user: formatUserResponse(updated) });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Failed to update profile' });
  }
});

export default router;
