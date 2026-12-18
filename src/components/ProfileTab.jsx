import React, { useState, useEffect, useMemo } from 'react';
import {
  Check,
  Heart,
  Shield,
  PawPrint,
  LogOut,
  Flame,
  Edit3,
  Upload,
  MapPin,
  Trophy,
  User,
  Award,
  Lock,
  ChevronDown
} from './PixelIcons';
import { api } from '../api';
import LeaderboardTab from './LeaderboardTab';
import BadgeGlyph, { PawCoinGlyph } from './BadgeGlyph';
import { fx } from '../utils/retroFeedback';
import { TRAINER_SPRITE_PRESETS } from '../../shared/trainerSprites';
import { computeTrainerProgress } from '../../shared/pawPoints';
import { compressImageFile } from '../utils/imageCompress';
import { requestCurrentLocation } from '../utils/geolocation';

const TIER_PILL = {
  bronze: 'bg-[#a86432] text-[#fff4e6] border border-[#6e3d1a]',
  silver: 'bg-[#4f6d63] text-[#eef8f2] border border-[#2c443c]',
  gold: 'bg-[#c4971a] text-[#fffbe6] border border-[#735608]',
  legend: 'bg-[#142211] text-[#ffd166] border border-[#ffd166]/60',
  easy: 'bg-[#6f8f34] text-[#f4fbe0] border border-[#3e5418]',
  medium: 'bg-[#2b5b36] text-[#e8f6e2] border border-[#1a3a21]',
  hard: 'bg-[#142211] text-[#f7c873] border border-[#d69e3d]/60'
};

export default function ProfileTab({
  currentUser,
  onUserUpdated,
  onSignOut,
  notify,
  userLocation,
  onRequestLocation,
  onOpenProfile
}) {
  const [subTab, setSubTab] = useState('profile'); // 'profile' | 'ranks'
  const [badgeFilter, setBadgeFilter] = useState('all'); // 'all' | 'earned' | 'locked'
  const [badgesExpanded, setBadgesExpanded] = useState(false);
  const [profileData, setProfileData] = useState(null);
  const [allBadges, setAllBadges] = useState([]);

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editCoords, setEditCoords] = useState({ lat: null, lng: null });
  const [savingProfile, setSavingProfile] = useState(false);

  const fetchProfile = async () => {
    try {
      const [meRes, badgesRes] = await Promise.all([
        currentUser ? api.getMe() : Promise.resolve(null),
        api.getBadges()
      ]);
      setProfileData(meRes);
      setAllBadges(Array.isArray(badgesRes) ? badgesRes : []);
    } catch (err) {
      console.error('Failed to load profile:', err);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, [currentUser?.user_id, currentUser?.paw_points]);

  const user = profileData?.user || currentUser;
  const stats = profileData?.stats || { captures: 0, distinctSpecies: 0, listings: 0, resolved: 0, deeds: 0 };
  const earnedBadges = profileData?.badges || [];
  const earnedBadgeSlugs = useMemo(
    () => new Set(earnedBadges.map((b) => b.slug || b.badge_id)),
    [earnedBadges]
  );

  const badgeProgressPct = allBadges.length > 0
    ? Math.round((earnedBadges.length / allBadges.length) * 100)
    : 0;

  const visibleBadges = useMemo(() => {
    const filtered = allBadges.filter((b) => {
      const unlocked = earnedBadgeSlugs.has(b.slug || b.badge_id);
      if (badgeFilter === 'earned') return unlocked;
      if (badgeFilter === 'locked') return !unlocked;
      return true;
    });
    // Sort unlocked badges to the top while preserving backend tier/threshold order
    return filtered.sort((a, b) => {
      const aUnlocked = earnedBadgeSlugs.has(a.slug || a.badge_id) ? 1 : 0;
      const bUnlocked = earnedBadgeSlugs.has(b.slug || b.badge_id) ? 1 : 0;
      return bUnlocked - aUnlocked;
    });
  }, [allBadges, earnedBadgeSlugs, badgeFilter]);

  const pawPoints = user?.paw_points ?? 0;
  const trainerProgress = user?.trainerProgress || computeTrainerProgress(pawPoints);

  const openEditor = () => {
    fx.tap();
    setEditName(user?.name || '');
    setEditBio(user?.bio || '');
    setEditLocation(user?.location || '');
    setEditAvatar(user?.avatar_url || TRAINER_SPRITE_PRESETS[0].url);
    setEditCoords({ lat: user?.home_lat ?? null, lng: user?.home_lng ?? null });
    setIsEditing(true);
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    fx.tap();
    try {
      const compressed = await compressImageFile(file, { maxWidth: 320, maxHeight: 320, quality: 0.8 });
      setEditAvatar(compressed);
    } catch {
      notify?.({ type: 'error', title: 'Photo Error', message: 'Could not read avatar file.' });
    }
  };

  const handleDetectLocation = async () => {
    fx.tap();
    try {
      const loc = await requestCurrentLocation();
      setEditCoords({ lat: loc.lat, lng: loc.lng });
      if (loc.locationName) setEditLocation(loc.locationName);
    } catch (err) {
      notify?.({ type: 'error', title: 'GPS Unavailable', message: err.message });
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.updateMe({
        name: editName,
        bio: editBio,
        location: editLocation,
        home_lat: editCoords.lat,
        home_lng: editCoords.lng,
        avatar_url: editAvatar
      });
      if (res?.user) {
        onUserUpdated?.(res.user);
        setProfileData((prev) => (prev ? { ...prev, user: res.user } : prev));
      }
      setIsEditing(false);
      fx.success();
      notify?.({ type: 'info', title: 'Profile Saved', message: 'Your trainer card was updated.' });
    } catch (err) {
      fx.error();
      notify?.({ type: 'error', title: 'Update Failed', message: err.message });
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-2 font-silkscreen">
      {/* Profile / Ranks Switcher */}
      <div className="px-3 pt-1">
        <div className="grid grid-cols-2 gap-1 bg-[#1b2d16] p-1 rounded-xl border-2 border-[#2e4822] shadow-[inset_0_2px_4px_rgba(0,0,0,0.35)] font-pixelify font-semibold text-xs">
          <button
            type="button"
            onClick={() => { fx.tap(); setSubTab('profile'); }}
            className={`py-1.5 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
              subTab === 'profile'
                ? 'bg-[#d7ee96] text-[#142211] shadow-[0_2px_0_0_#7d9b3b,inset_0_1px_0_0_rgba(255,255,255,0.65)]'
                : 'text-[#a8c66c] hover:text-[#ecf7c6]'
            }`}
          >
            <User className="w-3.5 h-3.5 stroke-[2.3]" />
            <span>Profile</span>
          </button>
          <button
            type="button"
            onClick={() => { fx.tap(); setSubTab('ranks'); }}
            className={`py-1.5 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
              subTab === 'ranks'
                ? 'bg-[#d7ee96] text-[#142211] shadow-[0_2px_0_0_#7d9b3b,inset_0_1px_0_0_rgba(255,255,255,0.65)]'
                : 'text-[#a8c66c] hover:text-[#ecf7c6]'
            }`}
          >
            <Trophy className="w-3.5 h-3.5 stroke-[2.3]" />
            <span>Ranks</span>
          </button>
        </div>
      </div>

      {subTab === 'ranks' ? (
        <LeaderboardTab
          currentUser={currentUser}
          userLocation={userLocation}
          onRequestLocation={onRequestLocation}
          onOpenProfile={onOpenProfile}
        />
      ) : (
        <div className="p-3 pt-1 space-y-3">
      {/* Collectible Trainer & Account Card */}
      {user ? (
        <div className="gb-card gb-card-textured p-4 space-y-3.5 relative overflow-hidden">
          {/* Top Accent Ribbon */}
          <div className="absolute top-0 inset-x-0 h-1.5 bg-[#7d9b3b]/60 border-b border-[#142211]/20" />

          {/* Identity Header */}
          <div className="flex items-center gap-3.5 pt-0.5">
            <div className="relative flex-shrink-0">
              <div className="p-[3px] bg-[#142211] rounded-2xl shadow-[0_2px_0_0_rgba(20,34,17,0.35)]">
                <div className="p-[2px] bg-[#edf7c8] rounded-[13px]">
                  <img
                    src={user?.avatar_url || TRAINER_SPRITE_PRESETS[0].url}
                    alt={user?.name}
                    className="w-16 h-16 rounded-[10px] object-cover block"
                  />
                </div>
              </div>
              <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 bg-[#142211] text-[#d7ee96] px-2 py-0.5 rounded-md text-[8px] font-bold tracking-wider leading-none border border-[#d7ee96] shadow-sm whitespace-nowrap">
                LV.{trainerProgress.level}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-[#142211] leading-tight truncate tracking-tight">
                    {user?.name || 'Trainer'}
                  </p>
                  {user?.email && (
                    <p className="text-[8.5px] font-pixelify text-[#4f6d2c] truncate leading-tight mt-0.5">
                      {user.email}
                    </p>
                  )}
                </div>

                <div className="flex-shrink-0 bg-[#142211] text-[#d7ee96] px-2 py-1 rounded-lg border border-[#142211] shadow-[inset_0_1px_0_rgba(215,238,150,0.2)] flex items-center gap-1.5">
                  <PawCoinGlyph size={14} className="flex-shrink-0" />
                  <span className="font-press-start text-[10px] leading-none">{pawPoints}</span>
                </div>
              </div>
            </div>
          </div>

          {user?.bio && (
            <p className="text-[10.5px] font-pixelify text-[#1e3318] bg-[#edf7c8]/90 border border-[#7d9b3b]/60 rounded-xl px-3 py-2 leading-snug shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
              {user.bio}
            </p>
          )}

          {/* Stat Tiles */}
          <div className="grid grid-cols-3 gap-2 pt-0.5">
            <div className="bg-[#edf7c8] border-2 border-[#142211]/85 rounded-xl py-2 px-1.5 flex flex-col items-center justify-center shadow-[0_2px_0_0_rgba(20,34,17,0.22),inset_0_1px_0_rgba(255,255,255,0.75)]">
              <div className="w-6 h-6 rounded-lg bg-[#d7ee96] border border-[#7d9b3b]/60 flex items-center justify-center mb-1">
                <PawPrint className="w-3.5 h-3.5 text-[#224219] stroke-[2.2]" />
              </div>
              <span className="font-press-start text-[11px] text-[#142211] leading-none">
                {stats.distinctSpecies ?? stats.captures}
              </span>
              <span className="text-[7px] font-bold tracking-wider text-[#4f6d2c] uppercase mt-1">Species</span>
            </div>

            <div className="bg-[#edf7c8] border-2 border-[#142211]/85 rounded-xl py-2 px-1.5 flex flex-col items-center justify-center shadow-[0_2px_0_0_rgba(20,34,17,0.22),inset_0_1px_0_rgba(255,255,255,0.75)]">
              <div className="w-6 h-6 rounded-lg bg-[#d7ee96] border border-[#7d9b3b]/60 flex items-center justify-center mb-1">
                <Shield className="w-3.5 h-3.5 text-[#224219] stroke-[2.2]" />
              </div>
              <span className="font-press-start text-[11px] text-[#142211] leading-none">
                {stats.resolved}
              </span>
              <span className="text-[7px] font-bold tracking-wider text-[#4f6d2c] uppercase mt-1">Aided</span>
            </div>

            <div className="bg-[#edf7c8] border-2 border-[#142211]/85 rounded-xl py-2 px-1.5 flex flex-col items-center justify-center shadow-[0_2px_0_0_rgba(20,34,17,0.22),inset_0_1px_0_rgba(255,255,255,0.75)]">
              <div className="w-6 h-6 rounded-lg bg-[#d7ee96] border border-[#7d9b3b]/60 flex items-center justify-center mb-1">
                <Flame className="w-3.5 h-3.5 text-[#224219] stroke-[2.2]" />
              </div>
              <span className="font-press-start text-[11px] text-[#142211] leading-none">
                {user.current_streak || 0}D
              </span>
              <span className="text-[7px] font-bold tracking-wider text-[#4f6d2c] uppercase mt-1">Streak</span>
            </div>
          </div>

          {/* RPG XP Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[8px] font-bold tracking-wide text-[#2d5824]">
              <span className="flex items-center gap-1">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#306230]" />
                LV.{trainerProgress.level} → LV.{trainerProgress.level + 1}
              </span>
              <span>{trainerProgress.neededXp} PAW TO GO</span>
            </div>
            <div className="gb-pill-track h-7 flex items-center justify-between px-2.5 text-[9px] shadow-[inset_0_2px_3px_rgba(20,34,17,0.18)]">
              <div
                className="absolute inset-y-0 left-0 gb-xp-fill transition-all duration-500 border-r border-[#142211]/30"
                style={{ width: `${Math.max(trainerProgress.progressPct, 0)}%` }}
              />
              <span className="relative z-10 flex items-center gap-1.5 text-[#142211] font-bold">
                <Heart className="w-3 h-3 fill-[#142211] text-[#142211]" /> {trainerProgress.title}
              </span>
              <span className="relative z-10 text-[#142211] font-press-start text-[8px] bg-[#edf7c8]/80 px-1.5 py-0.5 rounded border border-[#142211]/30">
                {trainerProgress.progressPct}%
              </span>
            </div>
          </div>

          {/* Account Actions */}
          <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-[#142211]/15">
            <button
              onClick={openEditor}
              className="gb-btn py-2 px-2.5 flex items-center justify-center gap-1.5 text-[10px] font-bold cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 stroke-[2.3]" />
              <span>EDIT PROFILE</span>
            </button>
            <button
              onClick={() => onSignOut && onSignOut()}
              className="gb-btn-dark py-2 px-2.5 flex items-center justify-center gap-1.5 text-[10px] font-bold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 stroke-[2.3]" />
              <span>SIGN OUT</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="gb-card p-3.5">
          <button
            onClick={() => onSignOut && onSignOut()}
            className="gb-btn-dark w-full py-2 px-2.5 flex items-center justify-center gap-1.5 text-[10px] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>SIGN OUT</span>
          </button>
        </div>
      )}

      {/* Inline Profile Editor */}
      {isEditing && (
        <form onSubmit={handleSaveProfile} className="gb-card gb-card-textured p-4 space-y-3 relative overflow-hidden anim-pop-in">
          {/* Top Accent Ribbon */}
          <div className="absolute top-0 inset-x-0 h-1.5 bg-[#7d9b3b]/60 border-b border-[#142211]/20" />

          {/* Header */}
          <div className="flex items-center justify-between pt-0.5">
            <div className="flex items-center gap-1.5 text-[#142211]">
              <Edit3 className="w-3.5 h-3.5 text-[#2d5824] stroke-[2.4]" />
              <span className="text-xs font-bold tracking-wide">EDIT TRAINER CARD</span>
            </div>
            <button
              type="button"
              onClick={() => { fx.tap(); setIsEditing(false); }}
              className="text-[8.5px] font-bold text-[#2d5824] hover:text-[#142211] bg-[#edf7c8]/80 hover:bg-[#edf7c8] border border-[#7d9b3b]/60 px-2 py-0.5 rounded-md cursor-pointer transition"
            >
              CANCEL
            </button>
          </div>

          {/* Avatar Picker */}
          <div className="space-y-1.5">
            <span className="block text-[7.5px] font-bold tracking-wider text-[#2d5824] uppercase">
              Avatar
            </span>
            <div className="bg-[#c9e382]/70 border border-[#7d9b3b]/60 rounded-xl p-2 flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                {TRAINER_SPRITE_PRESETS.map((preset) => {
                  const selected = editAvatar === preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => { fx.tap(); setEditAvatar(preset.url); }}
                      title={preset.label}
                      className={`relative w-9 h-9 rounded-lg p-[2px] cursor-pointer transition-all active:scale-95 ${
                        selected
                          ? 'bg-[#142211] shadow-[0_2px_0_0_#142211] scale-105'
                          : 'bg-[#7d9b3b]/70 hover:bg-[#5f7b29]'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        className="w-full h-full object-cover rounded-[6px] bg-[#edf7c8]"
                      />
                      {selected && (
                        <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#142211] text-[#d7ee96] border border-[#edf7c8] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <label className="gb-btn px-2.5 py-2 text-[8.5px] font-bold cursor-pointer flex items-center gap-1 ml-auto flex-shrink-0">
                <Upload className="w-3 h-3 stroke-[2.4]" />
                <span>PHOTO</span>
                <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
              </label>
            </div>
          </div>

          {/* Name */}
          <div className="space-y-1">
            <label className="block text-[7.5px] font-bold tracking-wider text-[#2d5824] uppercase">
              Display Name
            </label>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Your trainer name"
              className="gb-input w-full px-3 py-2 text-xs font-pixelify font-semibold"
              required
            />
          </div>

          {/* Bio */}
          <div className="space-y-1">
            <label className="block text-[7.5px] font-bold tracking-wider text-[#2d5824] uppercase">
              Bio
            </label>
            <textarea
              rows={2}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              placeholder="Short trainer bio..."
              className="gb-input w-full px-3 py-2 text-xs font-pixelify resize-none leading-snug"
            />
          </div>

          {/* Location */}
          <div className="space-y-1">
            <label className="block text-[7.5px] font-bold tracking-wider text-[#2d5824] uppercase">
              Location
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                placeholder="City or neighborhood"
                className="gb-input flex-1 px-3 py-2 text-xs font-pixelify"
              />
              <button
                type="button"
                onClick={handleDetectLocation}
                className="gb-btn px-3 py-2 text-[9px] font-bold flex items-center gap-1 cursor-pointer flex-shrink-0"
              >
                <MapPin className="w-3 h-3 stroke-[2.4]" />
                <span>GPS</span>
              </button>
            </div>
          </div>

          {/* Actions */}
          <div className="pt-1.5 border-t border-[#142211]/15">
            <button
              type="submit"
              disabled={savingProfile}
              className="gb-btn-dark w-full py-2.5 text-[10px] font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>{savingProfile ? 'SAVING...' : 'SAVE CHANGES'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Tiered Badges Showcase Card (Collapsible) */}
      <div className="gb-card gb-card-textured p-4 space-y-3">
        <button
          type="button"
          onClick={() => {
            setBadgesExpanded((prev) => !prev);
            fx.tap();
          }}
          aria-expanded={badgesExpanded}
          className="w-full text-left space-y-2 cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[#142211]">
              <Award className="w-4 h-4 text-[#2d5824] stroke-[2.3]" />
              <span className="text-xs font-bold tracking-wide">BADGES</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-press-start text-[9px] text-[#142211]">
                {earnedBadges.length}/{allBadges.length}
              </span>
              <span className="text-[8px] font-bold bg-[#edf7c8] text-[#2d5824] px-1.5 py-0.5 rounded border border-[#7d9b3b]/60">
                {badgeProgressPct}%
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#142211] stroke-[2.5] transition-transform duration-200 ${
                  badgesExpanded ? 'rotate-180' : 'rotate-0'
                }`}
              />
            </div>
          </div>

          {/* Mini Completion Progress Bar */}
          <div className="h-2 w-full bg-[#edf7c8] rounded-full border border-[#142211]/70 overflow-hidden">
            <div
              className="h-full gb-xp-fill transition-all duration-500"
              style={{ width: `${badgeProgressPct}%` }}
            />
          </div>
        </button>

        <div className="space-y-3 pt-0.5">
          {/* Filter Pills */}
          <div className="grid grid-cols-3 gap-1 bg-[#c5df7d] p-0.5 rounded-lg border border-[#142211]/25 text-[8.5px] font-bold">
            {[
              { id: 'all', label: `ALL (${allBadges.length})` },
              { id: 'earned', label: `EARNED (${earnedBadges.length})` },
              { id: 'locked', label: `LOCKED (${Math.max(allBadges.length - earnedBadges.length, 0)})` }
            ].map((tab) => {
              const active = badgeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setBadgeFilter(tab.id);
                    fx.tap();
                  }}
                  className={`py-1 rounded-md cursor-pointer transition-all active:scale-[0.97] ${
                    active
                      ? 'bg-[#142211] text-[#d7ee96] shadow-sm'
                      : 'text-[#2d5824] hover:text-[#142211] hover:bg-[#edf7c8]/60'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-2">
            {visibleBadges.length === 0 ? (
              <div className="bg-[#edf7c8]/70 border border-dashed border-[#7d9b3b] rounded-xl py-6 px-3 text-center space-y-1">
                <p className="text-[10px] font-bold text-[#2d5824]">
                  {badgeFilter === 'earned' ? 'No badges earned yet' : 'Every badge unlocked!'}
                </p>
                <p className="text-[9px] font-pixelify text-[#4f6d2c]">
                  {badgeFilter === 'earned'
                    ? 'Discover species or aid animals to earn your first badge.'
                    : 'You are a true Pawsitive legend.'}
                </p>
              </div>
            ) : (
              (badgesExpanded ? visibleBadges : visibleBadges.slice(0, 5)).map((badge) => {
                const slug = badge.slug || badge.badge_id;
                const isUnlocked = earnedBadgeSlugs.has(slug);
                const tierCls = TIER_PILL[badge.tier] || TIER_PILL.bronze;
                return (
                  <div
                    key={slug}
                    title={badge.criteria}
                    className={`flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl border-2 transition-all ${
                      isUnlocked
                        ? 'bg-[#edf7c8] border-[#142211] shadow-[0_2px_0_0_#142211]'
                        : 'bg-[#cde486]/75 border-[#6d8a31]/60 hover:bg-[#d8ed97]/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {/* Icon Medallion */}
                      <div
                        className={`relative w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center border-2 ${
                          isUnlocked
                            ? 'bg-[#fffbe6] border-[#142211] shadow-[inset_0_-2px_0_rgba(125,155,59,0.35)]'
                            : 'bg-[#bdd674] border-[#5f7b29]/70'
                        }`}
                      >
                        <BadgeGlyph badge={badge} unlocked={isUnlocked} size={22} />
                        {isUnlocked ? (
                          <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#142211] text-[#d7ee96] border border-[#edf7c8] flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                          </span>
                        ) : (
                          <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#3f5920] text-[#d7ee96] border border-[#cde486] flex items-center justify-center">
                            <Lock className="w-2 h-2 stroke-[2.5]" />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div
                          className={`text-[10.5px] leading-tight truncate ${
                            isUnlocked ? 'text-[#142211] font-bold' : 'text-[#283f18] font-bold'
                          }`}
                        >
                          {badge.name}
                        </div>
                        <div
                          className={`text-[9.5px] font-pixelify leading-snug truncate mt-0.5 ${
                            isUnlocked ? 'text-[#2d5824]' : 'text-[#476627]'
                          }`}
                        >
                          {badge.criteria}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[7px] font-bold tracking-wider uppercase flex-shrink-0 shadow-sm ${tierCls}`}
                    >
                      {badge.tier || 'bronze'}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {visibleBadges.length > 5 && (
            <button
              type="button"
              onClick={() => {
                setBadgesExpanded((prev) => !prev);
                fx.tap();
              }}
              className="gb-btn w-full py-2 flex items-center justify-center gap-1.5 text-[9.5px] font-bold cursor-pointer"
            >
              <span>
                {badgesExpanded ? 'SHOW LESS' : `SHOW ALL ${visibleBadges.length} BADGES`}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 stroke-[2.5] transition-transform duration-200 ${
                  badgesExpanded ? 'rotate-180' : 'rotate-0'
                }`}
              />
            </button>
          )}
        </div>
      </div>
        </div>
      )}
    </div>
  );
}
