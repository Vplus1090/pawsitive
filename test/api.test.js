process.env.MONGODB_DB = 'pawsitive_test';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'pawsitive-test-secret';
process.env.SEED_DEMO_DATA = 'false';
delete process.env.GEMINI_API_KEY;

import assert from 'assert';
import http from 'http';
import jwt from 'jsonwebtoken';
import { getDb, initDatabase, closeDatabase, collections, haversineKm } from '../server/db.js';
import { signToken } from '../server/auth.js';
import { recordDeed } from '../server/badgeService.js';
import { computeSpeciesLevel, computeSpeciesProgress, recordSpeciesCapture } from '../server/routes/captures.js';
import { verifyDeedPhoto, classifyPostIntent, classifySpeciesWithVision } from '../server/routes/ai.js';
import {
  getScanPawPoints,
  getPhotoPostPawPoints,
  getPostPawPoints,
  getResolvePawPoints,
  getSelfResolveDelta,
  computeTrainerProgress
} from '../shared/pawPoints.js';

import express from 'express';
import authRoutes, { findOrCreateGoogleUser } from '../server/routes/auth.js';
import usersRoutes from '../server/routes/users.js';
import listingsRoutes from '../server/routes/listings.js';
import capturesRoutes from '../server/routes/captures.js';
import speciesRoutes from '../server/routes/species.js';
import animalsRoutes from '../server/routes/animals.js';
import leaderboardRoutes from '../server/routes/leaderboard.js';
import badgesRoutes from '../server/routes/badges.js';
import aiRoutes from '../server/routes/ai.js';

console.log('🧪 Running Pawsitive MongoDB & Economy Test Suite...\n');

let server = null;
let baseUrl = '';

async function apiReq(path, { method = 'GET', token = null, body = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

try {
  // Clean test database before starting
  const testDb = await getDb();
  await testDb.dropDatabase();

  // Test 1: MongoDB Initialization, Species (130), Badges (116), and Idempotency
  const cols = await initDatabase();
  const [speciesCount, badgeCount] = await Promise.all([
    cols.species.countDocuments(),
    cols.badges.countDocuments()
  ]);
  assert.strictEqual(speciesCount, 130, `Expected 130 species, got ${speciesCount}`);
  assert.strictEqual(badgeCount, 116, `Expected 116 data-driven badges, got ${badgeCount}`);
  console.log('✓ Test 1: MongoDB initialized with 130 rarity-tiered species & 116 slug-based badges');

  // Spin up test HTTP server
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/listings', listingsRoutes);
  app.use('/api/captures', capturesRoutes);
  app.use('/api/species', speciesRoutes);
  app.use('/api/animals', animalsRoutes);
  app.use('/api/leaderboard', leaderboardRoutes);
  app.use('/api/badges', badgesRoutes);
  app.use('/api/ai', aiRoutes);

  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  // Test 2: Registration, JWT Lean Payload (no avatar_url), Profile PATCH, and Non-Wipe Re-Init
  const bigAvatar = 'data:image/jpeg;base64,' + 'A'.repeat(2000);
  const regA = await apiReq('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Alice Explorer',
      email: 'alice@example.com',
      password: 'password123',
      location: 'Austin, TX',
      home_lat: 30.2672,
      home_lng: -97.7431,
      avatar_url: bigAvatar
    }
  });
  assert.strictEqual(regA.status, 201, `Register failed: ${JSON.stringify(regA.data)}`);
  const decodedToken = jwt.decode(regA.data.token);
  assert.strictEqual(decodedToken.avatar_url, undefined, 'JWT must NEVER embed avatar_url');

  const regB = await apiReq('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Bob Rescuer',
      email: 'bob@example.com',
      password: 'password123',
      location: 'Round Rock, TX',
      home_lat: 30.5083,
      home_lng: -97.6789
    }
  });
  assert.strictEqual(regB.status, 201);

  const tokenA = regA.data.token;
  const tokenB = regB.data.token;
  const userAId = regA.data.user.user_id;
  const userBId = regB.data.user.user_id;

  const patchRes = await apiReq('/api/auth/me', {
    method: 'PATCH',
    token: tokenA,
    body: { bio: 'Global wildlife spotter!' }
  });
  assert.strictEqual(patchRes.status, 200);
  assert.strictEqual(patchRes.data.user.bio, 'Global wildlife spotter!');

  // Re-running initDatabase() must NOT wipe users or data
  await initDatabase();
  const userCountAfterReinit = await cols.users.countDocuments();
  assert.strictEqual(userCountAfterReinit, 2, 'initDatabase() must never wipe existing user data');
  console.log('✓ Test 2: Auth, lean JWT (no avatar_url), PATCH /api/auth/me, & non-destructive re-init verified');

  // Test 3: Rarity Scaling, Fixed Species Progress Math, & Progressive Trainer Leveling
  assert.strictEqual(computeSpeciesLevel(0), 0);
  assert.strictEqual(computeSpeciesLevel(1), 1);
  assert.strictEqual(computeSpeciesLevel(2), 1);
  assert.strictEqual(computeSpeciesLevel(3), 2);
  assert.strictEqual(computeSpeciesLevel(120), 50, 'Species level must cap at 50');

  assert.strictEqual(computeSpeciesProgress(1).progressPct, 0, '1 scan = Lv.1 at 0% toward Lv.2');
  assert.strictEqual(computeSpeciesProgress(2).progressPct, 50, '2 scans = Lv.1 at 50% toward Lv.2');
  assert.strictEqual(computeSpeciesProgress(3).level, 2);
  assert.strictEqual(computeSpeciesProgress(3).progressPct, 0, '3 scans = Lv.2 at 0% toward Lv.3');
  assert.strictEqual(computeSpeciesProgress(100).isMax, true);

  assert.strictEqual(getScanPawPoints(true, 'common'), 35);
  assert.strictEqual(getScanPawPoints(true, 'exotic'), 115, 'Exotic first discovery must award 15 + 100 PAW');
  assert.strictEqual(computeTrainerProgress(0).level, 1);
  assert.strictEqual(computeTrainerProgress(200).level, 2);
  assert.strictEqual(computeTrainerProgress(500).level, 3);
  console.log('✓ Test 3: Rarity bonuses, fixed species progress math, & progressive trainer curve verified');

  // Test 4: Duplicate Photo Hash Rejection & Daily Per-Species Scan Cap
  const exoticSpecies = await cols.species.findOne({ rarity: 'exotic' });
  const scan1 = await apiReq('/api/captures', {
    method: 'POST',
    token: tokenA,
    body: {
      species_id: exoticSpecies.species_id,
      nickname: 'River Otter',
      photo_url: 'data:image/jpeg;base64,UNIQUE_PHOTO_1',
      latitude: 30.2672,
      longitude: -97.7431,
      location_name: 'Austin, TX'
    }
  });
  assert.strictEqual(scan1.status, 201);
  assert.strictEqual(scan1.data.reward.pawPointsAwarded, 115, 'First exotic scan must award 115 PAW');
  assert.strictEqual(scan1.data.reward.streakBonus, 10, 'First action of day 1 must award +10 streak bonus');

  const dupScan = await apiReq('/api/captures', {
    method: 'POST',
    token: tokenA,
    body: {
      species_id: exoticSpecies.species_id,
      photo_url: 'data:image/jpeg;base64,UNIQUE_PHOTO_1'
    }
  });
  assert.strictEqual(dupScan.status, 409, 'Exact duplicate photo scan must be rejected with 409');

  // Test daily cap (3 full-PAW scans/species/day, 4th gets reduced 3 PAW)
  const dogSp = await cols.species.findOne({ name: 'Dog' });
  for (let i = 1; i <= 3; i++) {
    const r = await recordSpeciesCapture({
      userId: userBId,
      speciesId: dogSp.species_id,
      photoUrl: `data:image/jpeg;base64,DOG_CAP_${i}`,
      skipCooldown: true
    });
    assert.strictEqual(r.isDailyCapped, false);
  }
  const fourthScan = await recordSpeciesCapture({
    userId: userBId,
    speciesId: dogSp.species_id,
    photoUrl: 'data:image/jpeg;base64,DOG_CAP_4',
    skipCooldown: true
  });
  assert.strictEqual(fourthScan.isDailyCapped, true, '4th scan same species same day must hit daily cap');
  assert.strictEqual(fourthScan.pawPointsAwarded, 3, 'Capped scan must award reduced 3 PAW');
  console.log('✓ Test 4: Duplicate photo rejection, streak day 1 bonus, & daily species scan cap verified');

  // Test 5: Self-Resolve Anti-Double-Dip Delta vs Peer Resolve + Duplicate Proof Rejection
  const rescuePost = await apiReq('/api/listings', {
    method: 'POST',
    token: tokenA,
    body: {
      post_kind: 'request',
      help_type: 'rescue',
      urgency: 'urgent',
      species_id: dogSp.species_id,
      description: 'Dog with limp near downtown bridge',
      photo_url: 'data:image/jpeg;base64,RESCUE_ORIG_PHOTO',
      latitude: 30.2672,
      longitude: -97.7431,
      location_name: 'Austin, TX'
    }
  });
  assert.strictEqual(rescuePost.status, 201);
  const rescueId = rescuePost.data.listing.listing_id;

  // Reject identical photo as proof
  const sameProofRes = await apiReq(`/api/listings/${rescueId}/resolve`, {
    method: 'POST',
    token: tokenA,
    body: { resolved_photo_url: 'data:image/jpeg;base64,RESCUE_ORIG_PHOTO' }
  });
  assert.strictEqual(sameProofRes.status, 422, 'Identical original photo must be rejected as proof');

  // Self-resolve awards ONLY net delta (200 - postPoints)
  const expectedDelta = getSelfResolveDelta('rescue', rescuePost.data.listing.post_paw_points);
  const selfResolveRes = await apiReq(`/api/listings/${rescueId}/resolve`, {
    method: 'POST',
    token: tokenA,
    body: { resolved_photo_url: 'data:image/jpeg;base64,RESCUE_PROOF_PHOTO' }
  });
  assert.strictEqual(selfResolveRes.status, 200);
  assert.strictEqual(selfResolveRes.data.isSelfResolve, true);
  assert.strictEqual(
    selfResolveRes.data.reward.pawPointsAwarded,
    expectedDelta,
    `Self-resolve must award net delta ${expectedDelta}, got ${selfResolveRes.data.reward.pawPointsAwarded}`
  );
  console.log('✓ Test 5: Duplicate proof rejection & self-resolve anti-double-dip delta verified');

  // Test 6: Claim ("On My Way"), Peer Resolve, & Endorse PAW Cap
  const feedPost = await apiReq('/api/listings', {
    method: 'POST',
    token: tokenA,
    body: {
      post_kind: 'request',
      help_type: 'feed',
      species_id: dogSp.species_id,
      description: 'Hungry dog near the river trail',
      photo_url: 'data:image/jpeg;base64,FEED_ORIG_PHOTO',
      latitude: 30.2672,
      longitude: -97.7431,
      location_name: 'Austin, TX'
    }
  });
  const feedId = feedPost.data.listing.listing_id;

  const claimRes = await apiReq(`/api/listings/${feedId}/claim`, {
    method: 'POST',
    token: tokenB
  });
  assert.strictEqual(claimRes.status, 200);
  assert.strictEqual(claimRes.data.listing.status, 'in_progress');

  const peerResolve = await apiReq(`/api/listings/${feedId}/resolve`, {
    method: 'POST',
    token: tokenB,
    body: { resolved_photo_url: 'data:image/jpeg;base64,FEED_PROOF_PHOTO' }
  });
  assert.strictEqual(peerResolve.status, 200);
  assert.strictEqual(peerResolve.data.isSelfResolve, false);
  assert.strictEqual(peerResolve.data.reward.pawPointsAwarded, getResolvePawPoints('feed'));

  // Self-endorse must be blocked
  const selfEndorse = await apiReq(`/api/listings/${feedId}/endorse`, {
    method: 'POST',
    token: tokenB
  });
  assert.strictEqual(selfEndorse.status, 400);

  // Peer endorse rewards +5 PAW
  const peerEndorse = await apiReq(`/api/listings/${feedId}/endorse`, {
    method: 'POST',
    token: tokenA
  });
  assert.strictEqual(peerEndorse.status, 200);
  assert.strictEqual(peerEndorse.data.endorsed, true);
  assert.strictEqual(peerEndorse.data.bonusAwarded, 5);
  console.log('✓ Test 6: Claim workflow, peer resolve, & community endorsement verified');

  // Test 7: Comment Anti-Spam PAW Cap
  const shortComment = await apiReq(`/api/listings/${feedId}/comments`, {
    method: 'POST',
    token: tokenA,
    body: { text: 'ok' }
  });
  assert.strictEqual(shortComment.status, 201);
  assert.strictEqual(shortComment.data.reward.pointsAwarded, 0, 'Short (<8 char) comment must award 0 PAW');

  const validComment1 = await apiReq(`/api/listings/${feedId}/comments`, {
    method: 'POST',
    token: tokenA,
    body: { text: 'Thank you so much for feeding him!' }
  });
  assert.strictEqual(validComment1.status, 201);
  assert.strictEqual(validComment1.data.reward.pointsAwarded, 5, 'First substantive comment must award +5 PAW');

  const validComment2 = await apiReq(`/api/listings/${feedId}/comments`, {
    method: 'POST',
    token: tokenA,
    body: { text: 'Leaving a second follow up message here' }
  });
  assert.strictEqual(validComment2.status, 201);
  assert.strictEqual(validComment2.data.reward.pointsAwarded, 0, '2nd comment on same listing must award 0 PAW');
  console.log('✓ Test 7: Substantive comment +5 PAW & per-listing anti-spam cap verified');

  // Test 8: Daily Streak Advancement & Data-Driven Slug Badges
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  await cols.users.updateOne(
    { email: 'alice@example.com' },
    { $set: { last_active_date: yesterday, current_streak: 2, longest_streak: 2 } }
  );
  const streakDeed = await recordDeed(userAId, 'capture_animal', 15);
  assert.strictEqual(streakDeed.currentStreak, 3, 'Streak must advance to 3');
  assert.strictEqual(streakDeed.streakBonus, 20, 'Day 3 streak must award +20 PAW');

  const aliceBadges = await cols.user_badges.find({ user_id: (await cols.users.findOne({ email: 'alice@example.com' }))._id }).toArray();
  const slugs = new Set(aliceBadges.map((b) => b.badge_slug));
  assert(slugs.has('first_scout'), 'Should unlock first_scout');
  assert(slugs.has('rare_finder'), 'Should unlock rare_finder from exotic otter');
  assert(slugs.has('three_day_spark'), 'Should unlock three_day_spark at streak 3');
  console.log(`✓ Test 8: Daily streak progression & slug-based badges (${[...slugs].join(', ')}) verified`);

  // Test 9: Geolocation Haversine & Nearby Feed Filtering
  const farPost = await apiReq('/api/listings', {
    method: 'POST',
    token: tokenB,
    body: {
      post_kind: 'photo',
      species_id: dogSp.species_id,
      description: 'Dog spotted in London park',
      photo_url: 'data:image/jpeg;base64,LONDON_DOG_PHOTO',
      latitude: 51.5074,
      longitude: -0.1278,
      location_name: 'London, UK'
    }
  });
  assert.strictEqual(farPost.status, 201);

  const nearbyFeed = await apiReq('/api/listings?scope=nearby&lat=30.2672&lng=-97.7431&radius_km=25', {
    token: tokenA
  });
  assert.strictEqual(nearbyFeed.status, 200);
  assert(nearbyFeed.data.listings.every((l) => l.location_name !== 'London, UK'), 'Nearby 25km filter must exclude London');
  assert(nearbyFeed.data.counts.all >= 2, 'Summary counts must be populated');
  assert(haversineKm(30.2672, -97.7431, 51.5074, -0.1278) > 7000);
  console.log('✓ Test 9: Global vs Nearby Haversine filtering & accurate summary counts verified');

  // Test 10: Honest Fallback Verification When GEMINI_API_KEY Is Unset
  const fallbackVerify = await verifyDeedPhoto({
    originalPhotoUrl: 'data:image/jpeg;base64,A'.padEnd(40, 'X'),
    originalSpeciesName: 'Dog',
    originalDescription: 'Needs food',
    proofPhotoUrl: 'data:image/jpeg;base64,B'.padEnd(40, 'Y'),
    proofHint: 'fed_dog.jpg',
    helpType: 'feed'
  });
  assert.strictEqual(fallbackVerify.verified, true);
  assert.strictEqual(fallbackVerify.aiVerified, false, 'Must NOT claim aiVerified=true without Gemini key');
  assert.strictEqual(fallbackVerify.verificationMode, 'community');
  assert.strictEqual(fallbackVerify.confidence, null, 'Must NOT fabricate fake 94% AI confidence');

  const heuristicClassify = await classifySpeciesWithVision({ imageUrl: 'data:image/jpeg;base64,UNKNOWN', hint: '' });
  assert.strictEqual(heuristicClassify.aiMode, 'heuristic');
  assert.strictEqual(heuristicClassify.needsManualConfirm, true);
  console.log('✓ Test 10: Honest heuristic/community fallback (no fake AI confidence) verified');

  // Test 11: Google Sign-In Config, Account Linking, Passwordless Login Guard, & Validation
  delete process.env.GOOGLE_CLIENT_ID;
  const cfgOff = await apiReq('/api/auth/config');
  assert.strictEqual(cfgOff.status, 200);
  assert.strictEqual(cfgOff.data.googleClientId, null);

  process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';
  const cfgOn = await apiReq('/api/auth/config');
  assert.strictEqual(cfgOn.status, 200);
  assert.strictEqual(cfgOn.data.googleClientId, 'test-google-client-id.apps.googleusercontent.com');

  const missingCredRes = await apiReq('/api/auth/google', {
    method: 'POST',
    body: {}
  });
  assert.strictEqual(missingCredRes.status, 400, 'Missing Google credential must return 400');

  const googleNew = await findOrCreateGoogleUser({
    googleId: 'google-sub-999',
    email: 'googletrainer@example.com',
    name: 'Google Trainer',
    picture: 'https://example.com/pic.png'
  });
  assert.strictEqual(googleNew.auth_provider, 'google');
  assert.strictEqual(googleNew.password_hash, null);

  // Password login on Google-only account must return 401 guidance (not crash bcrypt)
  const pwOnGoogle = await apiReq('/api/auth/login', {
    method: 'POST',
    body: { email: 'googletrainer@example.com', password: 'somepassword' }
  });
  assert.strictEqual(pwOnGoogle.status, 401);
  assert(pwOnGoogle.data.error.includes('Google Sign-In'), 'Must guide user to Google Sign-In');

  // Linking existing email account preserves PawPoints
  const aliceBefore = await cols.users.findOne({ email: 'alice@example.com' });
  const aliceLinked = await findOrCreateGoogleUser({
    googleId: 'google-sub-alice',
    email: 'alice@example.com',
    name: 'Alice Explorer',
    picture: 'https://example.com/alice.png'
  });
  assert.strictEqual(aliceLinked.google_id, 'google-sub-alice');
  assert.strictEqual(aliceLinked.auth_provider, 'hybrid');
  assert.strictEqual(aliceLinked.paw_points, aliceBefore.paw_points, 'Linking Google must preserve existing PawPoints');
  delete process.env.GOOGLE_CLIENT_ID;
  console.log('✓ Test 11: Google Sign-In config, linking, & passwordless guard verified');

  // Test 12: AI Content Moderation (Keyword + Honest Fallback + Route Enforcement + No Animal-Name False Positives)
  const safeMod = await apiReq('/api/ai/moderate', {
    method: 'POST',
    token: tokenA,
    body: { text: 'Spotted a cute pussycat, cockatiel, booby seabird, and great tit near the park!' }
  });
  assert.strictEqual(safeMod.status, 200);
  assert.strictEqual(safeMod.data.allowed, true, 'Benign animal names must NOT be falsely flagged');
  assert.strictEqual(safeMod.data.flagged, false);
  assert.strictEqual(safeMod.data.moderationMode, 'keyword_only', 'Must honestly report keyword_only without GEMINI_API_KEY');

  const nsfwMod = await apiReq('/api/ai/moderate', {
    method: 'POST',
    token: tokenA,
    body: { text: 'Check out my explicit nsfw porn link here' }
  });
  assert.strictEqual(nsfwMod.status, 200);
  assert.strictEqual(nsfwMod.data.allowed, false);
  assert.strictEqual(nsfwMod.data.flagged, true);
  assert.strictEqual(nsfwMod.data.moderationMode, 'keyword_filter');
  assert(nsfwMod.data.categories.includes('sexual_or_nsfw'));

  const blockedPost = await apiReq('/api/listings', {
    method: 'POST',
    token: tokenA,
    body: {
      post_kind: 'photo',
      species_id: dogSp.species_id,
      description: 'send nudes please',
      photo_url: 'data:image/jpeg;base64,BLOCKED_POST_PHOTO'
    }
  });
  assert.strictEqual(blockedPost.status, 422, 'Inappropriate listing post must be rejected with 422');
  assert.strictEqual(blockedPost.data.moderation?.flagged, true);

  const blockedPatch = await apiReq(`/api/listings/${farPost.data.listing.listing_id}`, {
    method: 'PATCH',
    token: tokenB,
    body: { description: 'check my onlyfans link' }
  });
  assert.strictEqual(blockedPatch.status, 422, 'Inappropriate listing edit must be rejected with 422');

  const blockedComment = await apiReq(`/api/listings/${feedId}/comments`, {
    method: 'POST',
    token: tokenA,
    body: { text: 'this is pure pornography spam' }
  });
  assert.strictEqual(blockedComment.status, 422, 'Inappropriate comment must be rejected with 422');

  const blockedCapture = await apiReq('/api/captures', {
    method: 'POST',
    token: tokenA,
    body: {
      species_id: dogSp.species_id,
      nickname: 'nsfw dog xxx',
      photo_url: 'data:image/jpeg;base64,BLOCKED_CAP_PHOTO'
    }
  });
  assert.strictEqual(blockedCapture.status, 422, 'Inappropriate capture label must be rejected with 422');

  const blockedClassify = await apiReq('/api/ai/classify-species', {
    method: 'POST',
    token: tokenA,
    body: {
      filename: 'explicit_sex_video.jpg',
      url: 'data:image/jpeg;base64,BLOCKED_CLASSIFY_PHOTO'
    }
  });
  assert.strictEqual(blockedClassify.status, 422, 'Inappropriate classify-species request must be rejected with 422');
  console.log('✓ Test 12: AI content moderation, route enforcement, & animal-name safety verified');

  console.log('\n🎉 All 12 MongoDB & Economy test suites PASSED!\n');
  await testDb.dropDatabase();
  if (server) await new Promise((r) => server.close(r));
  await closeDatabase();
  process.exit(0);
} catch (err) {
  console.error('\n❌ Test failed:', err);
  if (server) await new Promise((r) => server.close(r));
  await closeDatabase().catch(() => {});
  process.exit(1);
}
