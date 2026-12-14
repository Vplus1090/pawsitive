import React, { useState, useEffect } from 'react';
import {
  Check,
  Heart,
  Shield,
  Drumstick,
  Volume2,
  VolumeX,
  Smartphone,
  LogOut,
  Flame,
  Edit3,
  Upload,
  MapPin
} from 'lucide-react';
import { api } from '../api';
import { fx, isSfxMuted, setSfxMuted, isHapticMuted, setHapticMuted } from '../utils/retroFeedback';
import { TRAINER_SPRITE_PRESETS } from '../../shared/trainerSprites';
import { computeTrainerProgress } from '../../shared/pawPoints';
import { compressImageFile } from '../utils/imageCompress';
import { requestCurrentLocation } from '../utils/geolocation';

const TIER_PILL = {
  bronze: 'bg-[#7d9b3b] text-[#ecf7c6]',
  silver: 'bg-[#306230] text-[#ecf7c6]',
  gold: 'bg-[#142211] text-[#d7ee96]',
  legend: 'bg-[#142211] text-[#f7c873]'
};

export default function ProfileTab({
  currentUser,
  onUserUpdated,
  onSignOut,
  notify
}) {
  const [profileData, setProfileData] = useState(null);
  const [allBadges, setAllBadges] = useState([]);
  const [sfxMuted, setSfxMutedState] = useState(() => isSfxMuted());
  const [hapticMuted, setHapticMutedState] = useState(() => isHapticMuted());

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
  const earnedBadgeSlugs = new Set(earnedBadges.map((b) => b.slug || b.badge_id));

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
    <div className="p-3 space-y-3 font-silkscreen">
      {/* Account Card */}
      <div className="gb-card p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs text-[#142211]">
          <span>Account</span>
          {user && (
            <span className="text-[9px] text-[#306230] truncate max-w-[170px]">{user.email}</span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={openEditor}
            className="gb-btn py-2 px-2.5 flex items-center justify-center gap-1.5 text-[10px] cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>EDIT PROFILE</span>
          </button>
          <button
            onClick={() => onSignOut && onSignOut()}
            className="gb-btn-dark py-2 px-2.5 flex items-center justify-center gap-1.5 text-[10px] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>SIGN OUT</span>
          </button>
        </div>
      </div>

      {/* Inline Profile Editor */}
      {isEditing && (
        <form onSubmit={handleSaveProfile} className="gb-card p-3.5 space-y-2.5 anim-pop-in">
          <div className="flex items-center justify-between text-xs text-[#142211]">
            <span>Edit Trainer Card</span>
            <button type="button" onClick={() => setIsEditing(false)} className="text-[9px] text-[#306230] cursor-pointer">
              Cancel
            </button>
          </div>

          <div className="flex items-center gap-2">
            {TRAINER_SPRITE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => { fx.tap(); setEditAvatar(preset.url); }}
                className={`w-9 h-9 p-[2px] pixel-circle cursor-pointer ${
                  editAvatar === preset.url ? 'bg-[#142211]' : 'bg-[#7d9b3b] opacity-80'
                }`}
              >
                <img src={preset.url} alt={preset.label} className="w-full h-full object-cover pixel-circle" />
              </button>
            ))}
            <label className="gb-btn px-2 py-1.5 text-[8px] cursor-pointer flex items-center gap-1 ml-auto">
              <Upload className="w-3 h-3" />
              <span>Photo</span>
              <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
            </label>
          </div>

          <input
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            placeholder="Name"
            className="gb-input w-full px-2.5 py-1.5 text-xs font-pixelify"
            required
          />

          <textarea
            rows={2}
            value={editBio}
            onChange={(e) => setEditBio(e.target.value)}
            placeholder="Short trainer bio..."
            className="gb-input w-full px-2.5 py-1.5 text-xs font-pixelify"
          />

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={editLocation}
              onChange={(e) => setEditLocation(e.target.value)}
              placeholder="City or neighborhood"
              className="gb-input flex-1 px-2.5 py-1.5 text-xs font-pixelify"
            />
            <button
              type="button"
              onClick={handleDetectLocation}
              className="gb-btn px-2 py-1.5 text-[9px] flex items-center gap-1 cursor-pointer"
            >
              <MapPin className="w-3 h-3" /> GPS
            </button>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="gb-btn-dark w-full py-2 text-[10px] cursor-pointer disabled:opacity-50"
          >
            {savingProfile ? 'SAVING...' : 'SAVE CHANGES'}
          </button>
        </form>
      )}

      {/* Trainer Stats & Progressive RPG Level */}
      {user && (
        <div className="gb-card p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-[10px] text-[#142211]">
            <div className="flex items-center gap-2.5">
              <span className="flex items-center gap-1"><Drumstick className="w-3 h-3" /> {stats.distinctSpecies ?? stats.captures} spp</span>
              <span className="flex items-center gap-1"><Shield className="w-3 h-3" /> {stats.resolved} aided</span>
              <span className="flex items-center gap-1"><Flame className="w-3 h-3" /> {user.current_streak || 0}d</span>
            </div>
            <span className="bg-[#142211] text-[#d7ee96] px-2 py-0.5 rounded-lg text-[9px]">
              Lv.{trainerProgress.level}
            </span>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <img
              src={user?.avatar_url || TRAINER_SPRITE_PRESETS[0].url}
              alt={user?.name}
              className="w-12 h-12 rounded-xl object-cover border-2 border-[#142211]"
            />
            <div className="min-w-0 flex-1">
              <div className="font-press-start text-lg text-[#142211] leading-none">
                {pawPoints}
                <span className="text-[9px] font-silkscreen ml-1">PAW</span>
              </div>
              <p className="text-[11px] text-[#142211] truncate mt-1">
                {user?.name || 'Trainer'} · <span className="text-[#306230]">{trainerProgress.title}</span>
              </p>
              <p className="text-[9px] text-[#306230] truncate">
                {user?.location || 'Global Community'}
              </p>
            </div>
          </div>

          {user?.bio && (
            <p className="text-[10px] font-pixelify text-[#22381c] bg-[#edf7c8] border border-[#142211] rounded-lg px-2.5 py-1.5">
              {user.bio}
            </p>
          )}

          <div className="space-y-1">
            <div className="flex justify-between text-[8px] text-[#306230]">
              <span>Next Lv.{trainerProgress.level + 1}</span>
              <span>{trainerProgress.neededXp} PAW needed</span>
            </div>
            <div className="gb-pill-track h-7 flex items-center justify-between px-2.5 text-[10px]">
              <div
                className="absolute inset-y-0 left-0 bg-[#7d9b3b]"
                style={{ width: `${Math.max(trainerProgress.progressPct, 8)}%` }}
              />
              <span className="relative z-10 flex items-center gap-1.5 text-[#ecf7c6]">
                <Heart className="w-3.5 h-3.5 fill-[#142211] text-[#142211]" /> {trainerProgress.title}
              </span>
              <span className="relative z-10 text-[#142211] font-bold">{trainerProgress.progressPct}%</span>
            </div>
          </div>
        </div>
      )}

      {/* Tiered Badges Checklist Card */}
      <div className="gb-card p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs text-[#142211]">
          <span>Badges</span>
          <span className="text-[10px] text-[#306230]">{earnedBadges.length}/{allBadges.length}</span>
        </div>

        <div className="grid grid-cols-1 gap-1.5">
          {allBadges.map((badge) => {
            const slug = badge.slug || badge.badge_id;
            const isUnlocked = earnedBadgeSlugs.has(slug);
            const tierCls = TIER_PILL[badge.tier] || TIER_PILL.bronze;
            return (
              <div
                key={slug}
                title={badge.criteria}
                className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border ${
                  isUnlocked ? 'bg-[#edf7c8] border-[#142211]' : 'bg-[#d7ee96]/60 border-[#7d9b3b] opacity-75'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`w-4 h-4 rounded flex-shrink-0 flex items-center justify-center border border-[#142211] ${
                    isUnlocked ? 'bg-[#142211] text-[#d7ee96]' : 'bg-[#edf7c8]'
                  }`}>
                    {isUnlocked && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <span className="text-xs flex-shrink-0">{badge.icon}</span>
                  <div className="min-w-0">
                    <div className={`text-[10px] truncate ${isUnlocked ? 'text-[#142211] font-bold' : 'text-[#5b7a2c]'}`}>
                      {badge.name}
                    </div>
                    <div className="text-[9px] font-pixelify text-[#306230] truncate">{badge.criteria}</div>
                  </div>
                </div>
                <span className={`px-1.5 py-0.5 rounded text-[7px] uppercase flex-shrink-0 ${tierCls}`}>
                  {badge.tier || 'bronze'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sound & Haptics Settings */}
      <div className="gb-card p-3.5 space-y-2">
        <h3 className="text-xs text-[#142211]">8-Bit SFX &amp; Haptics</h3>
        <div className="grid grid-cols-2 gap-2 text-[10px]">
          <button
            onClick={() => {
              const next = !sfxMuted;
              setSfxMuted(next);
              setSfxMutedState(next);
              if (!next) fx.open();
            }}
            className={`py-1.5 px-2.5 flex items-center justify-center gap-1.5 cursor-pointer ${
              !sfxMuted ? 'gb-btn-active' : 'gb-btn'
            }`}
          >
            {sfxMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>SFX: {sfxMuted ? 'OFF' : 'ON'}</span>
          </button>

          <button
            onClick={() => {
              const next = !hapticMuted;
              setHapticMuted(next);
              setHapticMutedState(next);
              if (!next) fx.tap();
            }}
            className={`py-1.5 px-2.5 flex items-center justify-center gap-1.5 cursor-pointer ${
              !hapticMuted ? 'gb-btn-active' : 'gb-btn'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>HAPTIC: {hapticMuted ? 'OFF' : 'ON'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
