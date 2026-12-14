import React, { useState, useEffect } from 'react';
import { Globe, Navigation, Flame } from 'lucide-react';
import { api } from '../api';
import { fx } from '../utils/retroFeedback';

export default function LeaderboardTab({
  currentUser,
  userLocation,
  onRequestLocation,
  onOpenProfile
}) {
  const [leaderboard, setLeaderboard] = useState([]);
  const [activity, setActivity] = useState([]);
  const [activeSubTab, setActiveSubTab] = useState('ranks');
  const [scope, setScope] = useState('global');
  const [timeframe, setTimeframe] = useState('all');
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [boardRes, actRes] = await Promise.all([
        api.getLeaderboard({
          scope,
          timeframe,
          lat: userLocation?.lat ?? null,
          lng: userLocation?.lng ?? null,
          radiusKm: 50
        }),
        api.getActivityStream()
      ]);
      setLeaderboard(Array.isArray(boardRes) ? boardRes : []);
      setActivity(Array.isArray(actRes) ? actRes : []);
    } catch (err) {
      console.error('Failed to load leaderboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [scope, timeframe, userLocation?.lat, userLocation?.lng]);

  const handleToggleNearby = async () => {
    fx.tap();
    if (scope === 'nearby') {
      setScope('global');
      return;
    }
    if (!userLocation?.lat || !userLocation?.lng) {
      const loc = await onRequestLocation?.();
      if (!loc) return;
    }
    setScope('nearby');
  };

  const maxPoints = leaderboard[0]?.total_points || 100;

  const getActionLabel = (actionType) => {
    switch (actionType) {
      case 'resolve_listing': return 'Resolved Aid';
      case 'self_resolve_listing': return 'Completed Own Aid';
      case 'create_listing': return 'Posted Request';
      case 'photo_sighting': return 'Animal Sighting';
      case 'capture_animal': return 'Dex Capture';
      case 'post_comment': return 'Coordinated Care';
      case 'daily_streak': return 'Daily Streak Bonus';
      case 'community_endorsement': return 'Community Paw Up';
      default: return 'Deed';
    }
  };

  return (
    <div className="p-3 space-y-2.5 font-silkscreen">
      <div className="flex items-center justify-between">
        <h2 className="text-xs text-[#ecf7c6]">Leaderboard</h2>
        <div className="flex items-center gap-1.5 text-[9px]">
          <button
            onClick={() => { fx.tap(); setActiveSubTab('ranks'); }}
            className={`px-2.5 py-1 cursor-pointer ${activeSubTab === 'ranks' ? 'gb-btn-active' : 'gb-btn'}`}
          >
            RANKS
          </button>
          <button
            onClick={() => { fx.tap(); setActiveSubTab('activity'); }}
            className={`px-2.5 py-1 cursor-pointer ${activeSubTab === 'activity' ? 'gb-btn-active' : 'gb-btn'}`}
          >
            LOG
          </button>
        </div>
      </div>

      {activeSubTab === 'ranks' && (
        <div className="flex items-center justify-between gap-1.5 text-[9px]">
          <div className="flex items-center gap-1">
            <button
              onClick={() => { fx.tap(); setScope('global'); }}
              className={`px-2 py-1 flex items-center gap-1 cursor-pointer ${scope === 'global' ? 'gb-btn-active' : 'gb-btn'}`}
            >
              <Globe className="w-2.5 h-2.5" /> GLOBAL
            </button>
            <button
              onClick={handleToggleNearby}
              className={`px-2 py-1 flex items-center gap-1 cursor-pointer ${scope === 'nearby' ? 'gb-btn-active' : 'gb-btn'}`}
            >
              <Navigation className="w-2.5 h-2.5" /> LOCAL
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => { fx.tap(); setTimeframe('all'); }}
              className={`px-2 py-1 cursor-pointer ${timeframe === 'all' ? 'gb-btn-active' : 'gb-btn'}`}
            >
              ALL
            </button>
            <button
              onClick={() => { fx.tap(); setTimeframe('week'); }}
              className={`px-2 py-1 cursor-pointer ${timeframe === 'week' ? 'gb-btn-active' : 'gb-btn'}`}
            >
              WEEK
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-[#9bbc0f] text-[10px]">Loading...</div>
      ) : activeSubTab === 'ranks' ? (
        leaderboard.length === 0 ? (
          <div className="gb-card p-4 text-center text-[10px] text-[#142211]">
            {scope === 'nearby' ? 'No nearby trainers with saved home coordinates yet.' : 'No trainers ranked yet.'}
          </div>
        ) : (
          <div className="gb-card p-3.5 space-y-3">
            {leaderboard.map((user) => {
              const isMe = currentUser?.user_id === user.user_id;
              const pct = Math.max(8, Math.round((user.total_points / Math.max(1, maxPoints)) * 100));
              return (
                <button
                  key={user.user_id}
                  type="button"
                  onClick={() => onOpenProfile?.(user.user_id)}
                  className="w-full text-left space-y-1 cursor-pointer hover:brightness-95 transition"
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[#306230] w-5">#{user.rank}</span>
                      <span className="text-[#142211] truncate">{user.name}</span>
                      <span className="text-[8px] text-[#306230] flex-shrink-0">
                        Lv.{user.trainerProgress?.level || 1}
                      </span>
                      {user.current_streak > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[8px] text-[#142211] flex-shrink-0">
                          <Flame className="w-2.5 h-2.5" />{user.current_streak}
                        </span>
                      )}
                      {isMe && (
                        <span className="bg-[#142211] text-[#d7ee96] px-1.5 py-0.2 rounded text-[8px]">You</span>
                      )}
                    </div>
                    <span className="text-[#142211] flex-shrink-0">{user.total_points} PAW</span>
                  </div>
                  <div className="gb-pill-track h-3">
                    <div
                      className={`h-full transition-all duration-300 ${user.rank === 1 ? 'bg-[#306230]' : 'bg-[#7d9b3b]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : (
        <div className="gb-card p-2 divide-y divide-[#9bbc0f]">
          {activity.length === 0 ? (
            <div className="p-4 text-center text-[10px] text-[#306230]">No recent deeds yet.</div>
          ) : (
            activity.map((act) => (
              <div key={act.deed_id} className="px-2 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => act.user_id && onOpenProfile?.(act.user_id)}
                    className="text-[10px] text-[#142211] truncate cursor-pointer hover:underline text-left"
                  >
                    {act.user_name}
                  </button>
                  <p className="text-[9px] text-[#306230] mt-0.5 truncate">
                    {getActionLabel(act.action_type)} · {new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <span className="bg-[#7d9b3b] text-[#ecf7c6] px-2 py-0.5 rounded-lg text-[9px] flex-shrink-0">
                  +{act.points_awarded}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
