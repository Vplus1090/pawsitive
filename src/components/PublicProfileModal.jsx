import React, { useState, useEffect } from 'react';
import { X, MapPin, Flame, Shield, Drumstick, Award } from 'lucide-react';
import { api } from '../api';
import { TRAINER_SPRITE_PRESETS } from '../../shared/trainerSprites';
import { createSwipeDownHandlers } from '../utils/retroFeedback';

export default function PublicProfileModal({ userId, onClose }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    api.getUserProfile(userId)
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Could not load trainer');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [userId]);

  if (!userId) return null;

  const swipeHandlers = createSwipeDownHandlers(onClose);
  const user = profile?.user;
  const stats = profile?.stats;
  const badges = profile?.badges || [];

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="absolute inset-0 bg-black/75 z-50 flex items-end justify-center p-2.5 pb-3 font-silkscreen anim-backdrop-in"
    >
      <div
        {...swipeHandlers}
        className="gb-card w-full flex flex-col max-h-[85%] overflow-hidden p-3.5 space-y-2.5 anim-sheet-up"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs text-[#142211]">Trainer Card</span>
          <button
            onClick={onClose}
            className="gb-btn w-6 h-6 flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-y-auto space-y-2.5">
          {loading ? (
            <div className="py-10 text-center text-[10px] text-[#306230]">Loading trainer...</div>
          ) : error ? (
            <div className="py-8 text-center text-[10px] text-[#7a1e1e]">{error}</div>
          ) : user ? (
            <>
              <div className="gb-input p-3 flex items-center gap-3">
                <img
                  src={user.avatar_url || TRAINER_SPRITE_PRESETS[0].url}
                  alt={user.name}
                  className="w-14 h-14 rounded-xl object-cover border-2 border-[#142211] flex-shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <h3 className="text-xs text-[#142211] font-bold truncate">{user.name}</h3>
                    <span className="bg-[#142211] text-[#d7ee96] px-2 py-0.5 rounded text-[8px] flex-shrink-0">
                      Lv.{user.trainerProgress?.level || 1}
                    </span>
                  </div>
                  <p className="text-[9px] text-[#306230] font-bold">
                    {user.trainerProgress?.title || 'Stray Scout'} · {user.paw_points || 0} PAW
                  </p>
                  <div className="flex items-center gap-2 text-[9px] text-[#306230]">
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="w-2.5 h-2.5" /> {user.location || 'Global Community'}
                    </span>
                    {user.current_streak > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[#142211] font-bold">
                        <Flame className="w-2.5 h-2.5" /> {user.current_streak}d
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {user.bio && (
                <p className="text-[11px] font-pixelify text-[#22381c] bg-[#edf7c8] border border-[#142211] rounded-xl p-2.5">
                  {user.bio}
                </p>
              )}

              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="gb-input p-2">
                  <div className="text-xs font-bold text-[#142211]">{stats?.distinctSpecies || 0}</div>
                  <div className="text-[8px] text-[#306230] flex items-center justify-center gap-0.5">
                    <Drumstick className="w-2.5 h-2.5" /> Species
                  </div>
                </div>
                <div className="gb-input p-2">
                  <div className="text-xs font-bold text-[#142211]">{stats?.resolved || 0}</div>
                  <div className="text-[8px] text-[#306230] flex items-center justify-center gap-0.5">
                    <Shield className="w-2.5 h-2.5" /> Deeds
                  </div>
                </div>
                <div className="gb-input p-2">
                  <div className="text-xs font-bold text-[#142211]">{badges.length}</div>
                  <div className="text-[8px] text-[#306230] flex items-center justify-center gap-0.5">
                    <Award className="w-2.5 h-2.5" /> Badges
                  </div>
                </div>
              </div>

              {badges.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-[10px] text-[#142211]">Earned Badges</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {badges.map((b) => (
                      <span
                        key={b.slug}
                        title={b.criteria}
                        className="inline-flex items-center gap-1 bg-[#142211] text-[#d7ee96] px-2 py-1 rounded-lg text-[9px]"
                      >
                        <span>{b.icon}</span>
                        <span>{b.name}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        <button
          onClick={onClose}
          className="gb-btn-dark w-full py-2 text-[10px] cursor-pointer"
        >
          CLOSE
        </button>
      </div>
    </div>
  );
}
