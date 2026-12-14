import { MongoClient, ObjectId } from 'mongodb';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { SPECIES_CATALOG } from './speciesCatalog.js';
import { BADGE_CATALOG } from './badgeCatalog.js';
import { TRAINER_SPRITE_PRESETS } from '../shared/trainerSprites.js';

// Load .env from project root if present
const __dbDir = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dbDir, '..', '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
      if (!(key in process.env)) process.env[key] = val;
    }
  }
}

const g = globalThis;
if (!g.__pawsitiveMongo) {
  g.__pawsitiveMongo = { client: null, db: null, dbName: null, uri: null };
}

function resolveMongoConfig() {
  const uri = (process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pawsitive').trim();
  let dbName = (process.env.MONGODB_DB || '').trim();
  if (!dbName) {
    try {
      const parsed = new URL(uri);
      const fromPath = parsed.pathname.replace(/^\//, '').trim();
      if (fromPath) dbName = fromPath;
    } catch {}
  }
  return { uri, dbName: dbName || 'pawsitive' };
}

export async function getDb() {
  const { uri, dbName } = resolveMongoConfig();
  const state = g.__pawsitiveMongo;

  if (state.db && state.uri === uri && state.dbName === dbName) {
    return state.db;
  }

  if (state.client && state.uri !== uri) {
    await state.client.close().catch(() => {});
    state.client = null;
    state.db = null;
  }

  if (!state.client) {
    state.client = new MongoClient(uri, {
      maxPoolSize: 15,
      serverSelectionTimeoutMS: 8000
    });
    await state.client.connect();
  }

  state.uri = uri;
  state.dbName = dbName;
  state.db = state.client.db(dbName);
  return state.db;
}

export async function collections() {
  const database = await getDb();
  return {
    users: database.collection('users'),
    species: database.collection('species'),
    badges: database.collection('badges'),
    user_badges: database.collection('user_badges'),
    animals: database.collection('animals'),
    captures: database.collection('captures'),
    listings: database.collection('listings'),
    comments: database.collection('comments'),
    deeds: database.collection('deeds'),
    listing_endorsements: database.collection('listing_endorsements'),
    listing_reports: database.collection('listing_reports')
  };
}

export function toObjectId(id) {
  if (!id) return null;
  if (id instanceof ObjectId) return id;
  const s = String(id).trim();
  if (!ObjectId.isValid(s)) return null;
  return new ObjectId(s);
}

export function hashPhoto(photoStr = '') {
  const normalized = String(photoStr || '').trim();
  if (!normalized) return null;
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const aLat = Number(lat1);
  const aLng = Number(lng1);
  const bLat = Number(lat2);
  const bLng = Number(lng2);
  if (
    lat1 == null || lng1 == null || lat2 == null || lng2 == null ||
    !Number.isFinite(aLat) || !Number.isFinite(aLng) ||
    !Number.isFinite(bLat) || !Number.isFinite(bLng)
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * sinDLng * sinDLng;
  const dist = 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(dist * 100) / 100;
}

async function ensureIndexes(cols) {
  await Promise.all([
    cols.users.createIndex({ email: 1 }, { unique: true }),
    cols.users.createIndex({ google_id: 1 }, { unique: true, sparse: true }),
    cols.species.createIndex({ species_id: 1 }, { unique: true }),
    cols.species.createIndex({ name: 1 }, { unique: true }),
    cols.badges.createIndex({ slug: 1 }, { unique: true }),
    cols.user_badges.createIndex({ user_id: 1, badge_slug: 1 }, { unique: true }),
    cols.animals.createIndex({ species_id: 1 }),
    cols.animals.createIndex({ first_captured_by: 1 }),
    cols.captures.createIndex({ user_id: 1, species_id: 1, timestamp: -1 }),
    cols.captures.createIndex({ user_id: 1, photo_hash: 1 }),
    cols.captures.createIndex({ animal_id: 1 }),
    cols.listings.createIndex({ geo: '2dsphere' }, { sparse: true }),
    cols.listings.createIndex({ status: 1, created_at: -1 }),
    cols.listings.createIndex({ help_type: 1, status: 1, created_at: -1 }),
    cols.listings.createIndex({ user_id: 1, created_at: -1 }),
    cols.comments.createIndex({ listing_id: 1, timestamp: 1 }),
    cols.comments.createIndex({ user_id: 1, timestamp: -1 }),
    cols.deeds.createIndex({ user_id: 1, timestamp: -1 }),
    cols.deeds.createIndex({ timestamp: -1 }),
    cols.deeds.createIndex({ user_id: 1, action_type: 1, timestamp: -1 }),
    cols.listing_endorsements.createIndex({ listing_id: 1, user_id: 1 }, { unique: true }),
    cols.listing_reports.createIndex({ listing_id: 1, user_id: 1 }, { unique: true })
  ]);
}

async function syncSpeciesCatalog(cols) {
  const ops = SPECIES_CATALOG.map((sp) => ({
    updateOne: {
      filter: { species_id: sp.species_id },
      update: {
        $set: {
          species_id: sp.species_id,
          name: sp.name,
          category: sp.category,
          rarity: sp.rarity,
          icon: sp.icon,
          silhouette_icon: sp.silhouette_icon,
          description: sp.description
        }
      },
      upsert: true
    }
  }));
  if (ops.length > 0) {
    await cols.species.bulkWrite(ops, { ordered: false });
  }
}

async function syncBadgeCatalog(cols) {
  const ops = BADGE_CATALOG.map((b) => ({
    updateOne: {
      filter: { slug: b.slug },
      update: {
        $set: {
          slug: b.slug,
          name: b.name,
          criteria: b.criteria,
          icon: b.icon,
          metric: b.metric,
          threshold: b.threshold,
          tier: b.tier,
          points_required: b.points_required
        }
      },
      upsert: true
    }
  }));
  if (ops.length > 0) {
    await cols.badges.bulkWrite(ops, { ordered: false });
  }
}

async function seedDemoDataIfEnabled(cols) {
  if (process.env.SEED_DEMO_DATA !== 'true') return;
  const existingUsers = await cols.users.countDocuments();
  if (existingUsers > 0) return;

  console.log('🌱 Seeding global demo data (SEED_DEMO_DATA=true)...');
  const hashPass = bcrypt.hashSync('pawsitive123', 10);
  const now = new Date();
  const minsAgo = (m) => new Date(now.getTime() - m * 60 * 1000);

  const demoUsers = [
    {
      name: 'Maya Lin',
      email: 'maya@pawsitive.app',
      password_hash: hashPass,
      bio: 'Neighborhood cat feeder & urban birdwatcher.',
      location: 'Austin, TX',
      home_lat: 30.2672,
      home_lng: -97.7431,
      points_total: 155,
      paw_points: 155,
      current_streak: 2,
      longest_streak: 2,
      last_active_date: now.toISOString().slice(0, 10),
      avatar_url: TRAINER_SPRITE_PRESETS[1].url,
      created_at: minsAgo(2400)
    },
    {
      name: 'Liam Patel',
      email: 'liam@pawsitive.app',
      password_hash: hashPass,
      bio: 'Weekend rescuer & wildlife spotter.',
      location: 'London, UK',
      home_lat: 51.5074,
      home_lng: -0.1278,
      points_total: 135,
      paw_points: 135,
      current_streak: 1,
      longest_streak: 1,
      last_active_date: now.toISOString().slice(0, 10),
      avatar_url: TRAINER_SPRITE_PRESETS[0].url,
      created_at: minsAgo(2000)
    }
  ];

  const userRes = await cols.users.insertMany(demoUsers);
  const u1 = userRes.insertedIds[0];
  const u2 = userRes.insertedIds[1];

  const [dogSp, catSp] = await Promise.all([
    cols.species.findOne({ name: 'Dog' }),
    cols.species.findOne({ name: 'Cat' })
  ]);

  const dogPhoto = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/The_Indian_Pariah_Dog.jpg/960px-The_Indian_Pariah_Dog.jpg';
  const catPhoto = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Stray_cat_standing_in_the_street.JPG/960px-Stray_cat_standing_in_the_street.JPG';

  const animalRes = await cols.animals.insertMany([
    {
      species_id: dogSp.species_id,
      nickname: 'Sunny',
      photo_url: dogPhoto,
      latitude: 30.2672,
      longitude: -97.7431,
      location_name: 'Austin, TX',
      first_captured_by: u1,
      created_at: minsAgo(180)
    },
    {
      species_id: catSp.species_id,
      nickname: 'Mochi',
      photo_url: catPhoto,
      latitude: 51.5074,
      longitude: -0.1278,
      location_name: 'London, UK',
      first_captured_by: u2,
      created_at: minsAgo(120)
    }
  ]);

  const a1 = animalRes.insertedIds[0];
  const a2 = animalRes.insertedIds[1];

  await cols.captures.insertMany([
    {
      user_id: u1,
      animal_id: a1,
      species_id: dogSp.species_id,
      photo_url: dogPhoto,
      photo_hash: hashPhoto(dogPhoto),
      predicted_species: 'Dog',
      confidence: 0.96,
      latitude: 30.2672,
      longitude: -97.7431,
      location_name: 'Austin, TX',
      points_awarded: 35,
      is_first_discovery: true,
      timestamp: minsAgo(180)
    },
    {
      user_id: u2,
      animal_id: a2,
      species_id: catSp.species_id,
      photo_url: catPhoto,
      photo_hash: hashPhoto(catPhoto),
      predicted_species: 'Cat',
      confidence: 0.95,
      latitude: 51.5074,
      longitude: -0.1278,
      location_name: 'London, UK',
      points_awarded: 35,
      is_first_discovery: true,
      timestamp: minsAgo(120)
    }
  ]);

  const listingRes = await cols.listings.insertMany([
    {
      user_id: u1,
      animal_id: a1,
      species_id: dogSp.species_id,
      help_type: 'feed',
      urgency: 'normal',
      description: 'Friendly community dog Sunny resting near the park bench, could use fresh water and kibble.',
      photo_url: dogPhoto,
      photo_hash: hashPhoto(dogPhoto),
      latitude: 30.2672,
      longitude: -97.7431,
      geo: { type: 'Point', coordinates: [-97.7431, 30.2672] },
      location_name: 'Austin, TX',
      status: 'open',
      claimed_by: null,
      resolved_photo_url: null,
      resolved_photo_hash: null,
      resolved_by: null,
      post_kind: 'request',
      post_paw_points: 40,
      ai_verified: false,
      verification_mode: 'pending',
      ai_verification_score: null,
      ai_verification_note: null,
      resolved_paw_points: 0,
      endorsement_count: 0,
      report_count: 0,
      created_at: minsAgo(90)
    },
    {
      user_id: u2,
      animal_id: a2,
      species_id: catSp.species_id,
      help_type: 'adoption',
      urgency: 'normal',
      description: 'Gentle neighborhood cat Mochi is looking for a warm foster or forever home.',
      photo_url: catPhoto,
      photo_hash: hashPhoto(catPhoto),
      latitude: 51.5074,
      longitude: -0.1278,
      geo: { type: 'Point', coordinates: [-0.1278, 51.5074] },
      location_name: 'London, UK',
      status: 'open',
      claimed_by: null,
      resolved_photo_url: null,
      resolved_photo_hash: null,
      resolved_by: null,
      post_kind: 'request',
      post_paw_points: 70,
      ai_verified: false,
      verification_mode: 'pending',
      ai_verification_score: null,
      ai_verification_note: null,
      resolved_paw_points: 0,
      endorsement_count: 0,
      report_count: 0,
      created_at: minsAgo(45)
    }
  ]);

  await cols.deeds.insertMany([
    { user_id: u1, listing_id: null, action_type: 'capture_animal', points_awarded: 35, timestamp: minsAgo(180) },
    { user_id: u1, listing_id: listingRes.insertedIds[0], action_type: 'create_listing', points_awarded: 40, timestamp: minsAgo(90) },
    { user_id: u2, listing_id: null, action_type: 'capture_animal', points_awarded: 35, timestamp: minsAgo(120) },
    { user_id: u2, listing_id: listingRes.insertedIds[1], action_type: 'create_listing', points_awarded: 70, timestamp: minsAgo(45) }
  ]);
}

export async function initDatabase() {
  const cols = await collections();
  await ensureIndexes(cols);
  await Promise.all([syncSpeciesCatalog(cols), syncBadgeCatalog(cols)]);
  await seedDemoDataIfEnabled(cols);
  return cols;
}

export async function closeDatabase() {
  const state = g.__pawsitiveMongo;
  if (state.client) {
    await state.client.close();
    state.client = null;
    state.db = null;
  }
}
