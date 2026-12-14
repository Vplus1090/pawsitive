import React, { useState, useEffect, useRef } from 'react';
import {
  MapPin,
  MessageSquare,
  Plus,
  List,
  Map as MapIcon,
  ShieldCheck,
  Globe,
  Navigation,
  ThumbsUp,
  AlertTriangle,
  Clock
} from 'lucide-react';
import MapView from './MapView';
import { api } from '../api';
import { fx } from '../utils/retroFeedback';
import { formatDistance } from '../utils/geolocation';

const HELP_FILTERS = [
  { id: 'all', label: 'ALL' },
  { id: 'feed', label: 'FEED' },
  { id: 'shelter', label: 'SHELTER' },
  { id: 'rescue', label: 'RESCUE' },
  { id: 'clothes', label: 'CLOTHES' },
  { id: 'vaccine', label: 'VACCINE' },
  { id: 'adoption', label: 'ADOPT' }
];

const RADIUS_OPTIONS = [5, 25, 100];

export default function FeedTab({
  onOpenCreateListing,
  onSelectListing,
  onOpenProfile,
  userLocation,
  onRequestLocation,
  notify
}) {
  const [listings, setListings] = useState([]);
  const [counts, setCounts] = useState({ all: 0, open: 0, in_progress: 0, resolved: 0 });
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [activeHelpType, setActiveHelpType] = useState('all');
  const [activeStatus, setActiveStatus] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [scope, setScope] = useState('global'); // 'global' | 'nearby'
  const [radiusKm, setRadiusKm] = useState(25);
  const [sortBy, setSortBy] = useState('newest');
  const [viewMode, setViewMode] = useState('list');

  const debounceRef = useRef(null);

  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [searchInput]);

  const fetchListings = async (offset = 0, append = false) => {
    if (append) setLoadingMore(true);
    else setLoading(true);

    try {
      const res = await api.getListings({
        helpType: activeHelpType,
        status: activeStatus,
        search: debouncedSearch,
        scope,
        lat: userLocation?.lat ?? null,
        lng: userLocation?.lng ?? null,
        radiusKm,
        sort: sortBy,
        limit: 25,
        offset
      });
      const rows = Array.isArray(res?.listings) ? res.listings : (Array.isArray(res) ? res : []);
      setListings((prev) => (append ? [...prev, ...rows] : rows));
      if (res?.counts) setCounts(res.counts);
      setHasMore(Boolean(res?.hasMore));
    } catch (err) {
      console.error('Failed to load listings:', err);
      notify?.({ type: 'error', title: 'Feed Error', message: err.message || 'Could not load feed' });
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    fetchListings(0, false);
  }, [activeHelpType, activeStatus, debouncedSearch, scope, radiusKm, sortBy, userLocation?.lat, userLocation?.lng]);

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

  const openCount = (counts.open || 0) + (counts.in_progress || 0);

  return (
    <div className="p-3 space-y-2.5 font-silkscreen">
      {/* Search + Map Toggle + New */}
      <div className="flex items-center gap-1.5">
        <div className="gb-input flex-1 px-2.5 py-1.5 flex items-center">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search species, area, aid..."
            className="w-full text-[11px] text-[#142211] bg-transparent focus:outline-none placeholder:text-[#658432]"
          />
        </div>

        <button
          onClick={() => { fx.tap(); setViewMode(viewMode === 'list' ? 'map' : 'list'); }}
          className={`p-2 cursor-pointer ${viewMode === 'map' ? 'gb-btn-active' : 'gb-btn'}`}
          title={viewMode === 'list' ? 'Map View' : 'List View'}
        >
          {viewMode === 'list' ? <MapIcon className="w-3.5 h-3.5" /> : <List className="w-3.5 h-3.5" />}
        </button>

        <button
          onClick={onOpenCreateListing}
          className="gb-btn-active px-2.5 py-1.5 text-[10px] flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> NEW
        </button>
      </div>

      {/* Scope (Global vs Nearby) + Radius + Sort */}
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
            <Navigation className="w-2.5 h-2.5" /> NEARBY
          </button>
          {scope === 'nearby' && (
            <select
              value={radiusKm}
              onChange={(e) => { fx.tap(); setRadiusKm(Number(e.target.value)); }}
              className="gb-input px-1.5 py-0.5 text-[9px] focus:outline-none"
              aria-label="Radius"
            >
              {RADIUS_OPTIONS.map((r) => (
                <option key={r} value={r}>{r}km</option>
              ))}
            </select>
          )}
        </div>

        <select
          value={sortBy}
          onChange={(e) => { fx.tap(); setSortBy(e.target.value); }}
          className="gb-input px-1.5 py-1 text-[9px] focus:outline-none"
          aria-label="Sort listings"
        >
          <option value="newest">Newest</option>
          {userLocation?.lat != null && <option value="nearest">Nearest</option>}
          <option value="urgent">Urgent</option>
          <option value="reward">Top PAW</option>
        </select>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {HELP_FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => { fx.tap(); setActiveHelpType(f.id); }}
            className={`px-2.5 py-1 text-[9px] whitespace-nowrap cursor-pointer ${
              activeHelpType === f.id ? 'gb-btn-active' : 'gb-btn'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Status Filter Strip (Accurate Server Totals) */}
      <div className="flex items-center gap-1.5 text-[9px]">
        <button
          onClick={() => { fx.tap(); setActiveStatus('all'); }}
          className={`flex-1 py-1 cursor-pointer ${activeStatus === 'all' ? 'gb-btn-active' : 'gb-btn'}`}
        >
          ALL ({counts.all})
        </button>
        <button
          onClick={() => { fx.tap(); setActiveStatus('open'); }}
          className={`flex-1 py-1 cursor-pointer ${activeStatus === 'open' ? 'gb-btn-active' : 'gb-btn'}`}
        >
          OPEN ({openCount})
        </button>
        <button
          onClick={() => { fx.tap(); setActiveStatus('resolved'); }}
          className={`flex-1 py-1 cursor-pointer ${activeStatus === 'resolved' ? 'gb-btn-active' : 'gb-btn'}`}
        >
          DEEDS ({counts.resolved})
        </button>
      </div>

      {/* Map or Cards */}
      {viewMode === 'map' ? (
        <div className="gb-card p-1.5">
          <MapView
            listings={listings}
            userLocation={userLocation}
            onRequestLocation={onRequestLocation}
            onSelectListing={onSelectListing}
          />
        </div>
      ) : (
        <div className="space-y-3">
          {loading ? (
            <div className="py-10 text-center text-[#9bbc0f] text-[10px]">Loading...</div>
          ) : listings.length === 0 ? (
            <div className="gb-card p-5 text-center space-y-2">
              <p className="text-[11px] text-[#142211]">
                {scope === 'nearby' ? `No listings within ${radiusKm}km` : 'No requests found'}
              </p>
              <div className="flex items-center justify-center gap-2">
                {scope === 'nearby' && (
                  <button
                    onClick={() => setScope('global')}
                    className="gb-btn px-3 py-1.5 text-[10px] cursor-pointer"
                  >
                    VIEW GLOBAL
                  </button>
                )}
                <button
                  onClick={onOpenCreateListing}
                  className="gb-btn-active px-3 py-1.5 text-[10px] cursor-pointer"
                >
                  NEW POST
                </button>
              </div>
            </div>
          ) : (
            <>
              {listings.map((item) => {
                const isResolved = item.status === 'resolved';
                const isInProgress = item.status === 'in_progress';
                const displayPhoto = isResolved
                  ? (item.resolved_photo_url || item.photo_url)
                  : item.photo_url;
                const matchPct = item.ai_verification_score ? Math.round(item.ai_verification_score * 100) : null;
                const pawReward = item.reward_paw_points || 100;
                const distLabel = formatDistance(item.distance_km);
                const locLabel = item.location_name || (distLabel ? `${distLabel} away` : 'Global');
                const isUrgent = !isResolved && (item.urgency === 'urgent' || item.urgency === 'critical');

                return (
                  <div
                    key={item.listing_id}
                    onClick={() => onSelectListing(item)}
                    className="gb-card p-3 cursor-pointer space-y-2 hover:brightness-95 transition"
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex-1 min-w-0 space-y-1">
                        {isResolved ? (
                          <>
                            <div className="flex items-center gap-1 text-[9px] text-[#306230] font-bold">
                              <ShieldCheck className="w-3 h-3 flex-shrink-0" />
                              <span className="truncate uppercase">
                                {item.animal_nickname || item.species_name || 'Animal'} · DEED
                              </span>
                            </div>
                            <p className="text-[11px] text-[#142211] font-pixelify leading-snug line-clamp-3">
                              {item.ai_verification_note ||
                                (matchPct
                                  ? `AI confirmed ${item.help_type} deed (${matchPct}% match).`
                                  : `Community verified ${item.help_type} deed.`)}
                            </p>
                          </>
                        ) : (
                          <>
                            {(isUrgent || isInProgress) && (
                              <div className="flex items-center gap-1 flex-wrap">
                                {isUrgent && (
                                  <span className="inline-flex items-center gap-0.5 bg-[#7a1e1e] text-[#ffd6d6] px-1.5 py-0.5 rounded text-[8px] uppercase font-bold">
                                    <AlertTriangle className="w-2.5 h-2.5" /> {item.urgency}
                                  </span>
                                )}
                                {isInProgress && (
                                  <span className="inline-flex items-center gap-0.5 bg-[#2b4220] text-[#d7ee96] px-1.5 py-0.5 rounded text-[8px] uppercase font-bold">
                                    <Clock className="w-2.5 h-2.5" /> ON THE WAY
                                  </span>
                                )}
                              </div>
                            )}
                            <p className="text-[11px] text-[#142211] font-pixelify line-clamp-3 leading-snug">
                              {item.description}
                            </p>
                          </>
                        )}
                      </div>

                      <div className="w-20 h-20 flex-shrink-0 rounded-xl border-2 border-[#142211] overflow-hidden bg-[#142211]">
                        <img
                          src={displayPhoto}
                          alt={isResolved ? 'Verified deed' : 'Listing'}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    </div>

                    {/* Location, Comments, Endorsements, PAW Pill */}
                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 bg-[#edf7c8] border border-[#142211] rounded-lg px-2 py-0.5 text-[9px] text-[#142211] max-w-[140px]">
                          <MapPin className="w-2.5 h-2.5 flex-shrink-0" />
                          <span className="truncate">
                            {locLabel}{distLabel && item.location_name ? ` · ${distLabel}` : ''}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 bg-[#edf7c8] border border-[#142211] rounded-lg px-2 py-0.5 text-[9px] text-[#142211]">
                          <MessageSquare className="w-2.5 h-2.5" />
                          <span>{item.comment_count || 0}</span>
                        </span>
                        {isResolved && (item.endorsement_count || 0) > 0 && (
                          <span className="inline-flex items-center gap-1 bg-[#edf7c8] border border-[#142211] rounded-lg px-2 py-0.5 text-[9px] text-[#306230]">
                            <ThumbsUp className="w-2.5 h-2.5" />
                            <span>{item.endorsement_count}</span>
                          </span>
                        )}
                      </div>

                      <span className="inline-flex items-center bg-[#142211] text-[#d7ee96] rounded-lg px-2 py-0.5 text-[9px] font-bold">
                        +{pawReward} PAW {isResolved || item.post_kind === 'photo' ? 'EARNED' : 'BOUNTY'}
                      </span>
                    </div>

                    {/* Bottom Attribution Bar */}
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#9bbc0f] text-[9px]">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const targetId = isResolved ? (item.resolved_by || item.user_id) : item.user_id;
                          if (targetId && onOpenProfile) onOpenProfile(targetId);
                        }}
                        className="flex items-center gap-1.5 min-w-0 cursor-pointer hover:underline text-left"
                      >
                        <img
                          src={isResolved ? (item.resolver_avatar || item.poster_avatar) : item.poster_avatar}
                          alt={isResolved ? (item.resolver_name || item.poster_name) : item.poster_name}
                          className="w-4 h-4 rounded object-cover border border-[#142211] flex-shrink-0"
                        />
                        <span className="text-[#142211] truncate">
                          {isResolved
                            ? `Deed by ${item.resolver_name || item.poster_name}`
                            : item.poster_name}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        {isResolved && (
                          <span className="bg-[#306230] text-[#ecf7c6] px-1.5 py-0.5 rounded-md text-[8px] uppercase">
                            {item.ai_verified ? 'AI VERIFIED' : 'COMMUNITY'}
                          </span>
                        )}
                        <span className="bg-[#7d9b3b] text-[#ecf7c6] px-2 py-0.5 rounded-md text-[8px] uppercase">
                          {!isResolved && item.post_kind === 'photo' ? 'PHOTO' : item.help_type}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}

              {hasMore && (
                <button
                  onClick={() => fetchListings(listings.length, true)}
                  disabled={loadingMore}
                  className="gb-btn w-full py-2 text-[10px] cursor-pointer disabled:opacity-50"
                >
                  {loadingMore ? 'LOADING MORE...' : 'LOAD MORE'}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
