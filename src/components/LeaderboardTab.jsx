import React, { useState, useEffect } from 'react';
import { Flame, Trophy } from './PixelIcons';
import { api } from '../api';
import { PawCoinGlyph } from './BadgeGlyph';
import { TRAINER_SPRITE_PRESETS } from '../../shared/trainerSprites';
import { fx } from '../utils/retroFeedback';

const RANK_MEDAL = {
  1: 'bg-[#c4971a] text-[#fffbe6] border-[#735608]',
  2: 'bg-[#4f6d63] text-[#eef8f2] border-[#2c443c]',
  3: 'bg-[#a86432] text-[#fff4e6] border-[#6e3d1a]'
};

export default function LeaderboardTab({
  currentUser,
  userLocation,
  onRequestLocation,
  onOpenProfile
}) {
  const [leaderboard, setLeaderboard] = useState([]);
  const [timeframe, setTimeframe] = useState('all');
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const boardRes = await api.getLeaderboard({
        scope: 'global',
        timeframe,
        lat: userLocation?.lat ?? null,
        lng: userLocation?.lng ?? null,
        radiusKm: 50
      });
      setLeaderboard(Array.isArray(boardRes) ? boardRes : []);
    } catch (err) {
      console.error('Failed to load leaderboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [timeframe, userLocation?.lat, userLocation?.lng]);

  const maxPoints = leaderboard[0]?.total_points || 100;

  return (
    <div className="p-3 pt-1 space-y-3 font-silkscreen">
      {/* Timeframe Control Row */}
      <div className="flex items-center justify-end">
        <div className="grid grid-cols-2 w-full gap-1 bg-[#1b2d16] p-1 rounded-xl border-2 border-[#2e4822] shadow-[inset_0_2px_4px_rgba(0,0,0,0.35)] text-[9.5px] font-bold">
          <button
            type="button"
            onClick={() => { fx.tap(); setTimeframe('all'); }}
            className={`py-1 rounded-lg cursor-pointer transition-all active:scale-[0.97] ${
              timeframe === 'all'
                ? 'bg-[#d7ee96] text-[#142211] shadow-[0_2px_0_0_#7d9b3b]'
                : 'text-[#a8c66c] hover:text-[#ecf7c6]'
            }`}
          >
            ALL TIME
          </button>
          <button
            type="button"
            onClick={() => { fx.tap(); setTimeframe('week'); }}
            className={`py-1 rounded-lg cursor-pointer transition-all active:scale-[0.97] ${
              timeframe === 'week'
                ? 'bg-[#d7ee96] text-[#142211] shadow-[0_2px_0_0_#7d9b3b]'
                : 'text-[#a8c66c] hover:text-[#ecf7c6]'
            }`}
          >
            THIS WEEK
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-10 text-center text-[#9bbc0f] text-[10px]">Loading...</div>
      ) : leaderboard.length === 0 ? (
          <div className="gb-card gb-card-textured p-6 text-center space-y-2">
            <Trophy className="w-7 h-7 text-[#4f6d2c] mx-auto" />
            <p className="text-[11px] font-bold text-[#142211]">No trainers ranked yet</p>
            <p className="text-[9.5px] font-pixelify text-[#4f6d2c]">
              Scan species or complete care deeds to claim #1.
            </p>
          </div>
        ) : (
          <div className="gb-card gb-card-textured p-4 space-y-3 relative overflow-hidden">
            {/* Top Accent Ribbon */}
            <div className="absolute top-0 inset-x-0 h-1.5 bg-[#7d9b3b]/60 border-b border-[#142211]/20" />

            <div className="flex items-center justify-between pt-0.5">
              <div className="flex items-center gap-1.5 text-[#142211]">
                <Trophy className="w-4 h-4 text-[#2d5824] stroke-[2.3]" />
                <span className="text-xs font-bold tracking-wide">
                  {timeframe === 'week' ? 'WEEKLY STANDINGS' : 'GLOBAL STANDINGS'}
                </span>
              </div>
              <span className="text-[8.5px] font-bold bg-[#edf7c8] text-[#2d5824] px-1.5 py-0.5 rounded border border-[#7d9b3b]/60">
                {leaderboard.length} {leaderboard.length === 1 ? 'TRAINER' : 'TRAINERS'}
              </span>
            </div>

            <div className="space-y-2">
              {leaderboard.map((user) => {
                const isMe = currentUser?.user_id === user.user_id;
                const pct = user.total_points > 0
                  ? Math.max(8, Math.round((user.total_points / Math.max(1, maxPoints)) * 100))
                  : 0;
                const medalCls = RANK_MEDAL[user.rank] || 'bg-[#2d5824] text-[#edf7c8] border-[#142211]';
                const avatarUrl = user.avatar_url || TRAINER_SPRITE_PRESETS[0].url;

                return (
                  <button
                    key={user.user_id}
                    type="button"
                    onClick={() => onOpenProfile?.(user.user_id)}
                    className={`w-full text-left p-2.5 rounded-xl border-2 space-y-2 cursor-pointer transition-all active:translate-y-[1px] ${
                      isMe
                        ? 'bg-[#edf7c8] border-[#142211] shadow-[0_2px_0_0_#142211]'
                        : 'bg-[#d0e68d]/80 border-[#6d8a31]/65 hover:bg-[#dbf09b]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-lg border text-[9px] font-press-start flex items-center justify-center flex-shrink-0 shadow-sm ${medalCls}`}
                        >
                          {user.rank}
                        </span>

                        <img
                          src={avatarUrl}
                          alt={user.name}
                          className="w-8 h-8 rounded-lg object-cover border-2 border-[#142211] bg-[#fffbe6] flex-shrink-0"
                        />

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10.5px] font-bold text-[#142211] truncate leading-tight">
                              {user.name}
                            </span>
                            {isMe && (
                              <span className="bg-[#142211] text-[#d7ee96] px-1.5 py-0.5 rounded text-[6.5px] font-bold leading-none flex-shrink-0">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[8.5px] font-pixelify font-semibold text-[#4f6d2c] mt-0.5 leading-none">
                            <span>LV.{user.trainerProgress?.level || 1}</span>
                            {user.current_streak > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[#a86432]">
                                <Flame className="w-2.5 h-2.5" />{user.current_streak}d
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex-shrink-0 bg-[#142211] text-[#d7ee96] px-2 py-1 rounded-lg border border-[#142211] flex items-center gap-1 shadow-[inset_0_1px_0_rgba(215,238,150,0.2)]">
                        <PawCoinGlyph size={12} className="flex-shrink-0" />
                        <span className="font-press-start text-[8.5px] leading-none">
                          {user.total_points}
                        </span>
                      </div>
                    </div>

                    <div className="h-2.5 w-full bg-[#c4de7a] rounded-full border border-[#142211]/75 overflow-hidden shadow-[inset_0_1px_2px_rgba(20,34,17,0.2)]">
                      <div
                        className="h-full gb-xp-fill transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
      )}
    </div>
  );
}
