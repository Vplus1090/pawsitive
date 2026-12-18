import React, { useState, useEffect, useRef } from 'react';
import {
  MapPin,
  MessageSquare,
  Plus,
  List,
  Map as MapIcon,
  ShieldCheck,
  ThumbsUp,
  AlertTriangle,
  Clock,
  Search,
  PawPrint
} from './PixelIcons';
import MapView from './MapView';
import { PawCoinGlyph, PixelArrowDown } from './BadgeGlyph';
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

export default function FeedTab({
  currentUser,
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
        scope: 'global',
        lat: userLocation?.lat ?? null,
        lng: userLocation?.lng ?? null,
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
  }, [activeHelpType, activeStatus, debouncedSearch, sortBy, userLocation?.lat, userLocation?.lng]);

  const openCount = (counts.open || 0) + (counts.in_progress || 0);

  return (
    <div className="p-3 pt-1 space-y-2.5 font-silkscreen">
      {/* Search + Sort + Map Toggle */}
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-[#7d9b3b] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search species, area..."
            className="w-full bg-[#1b2d16] text-[#ecf7c6] placeholder-[#7d9b3b] border-2 border-[#2e4822] rounded-xl pl-8 pr-2.5 py-1.5 font-pixelify text-xs shadow-[inset_0_2px_4px_rgba(0,0,0,0.3)] focus:outline-none focus:border-[#9bbc0f]"
          />
        </div>

        <div className="relative flex-shrink-0">
          <select
            value={sortBy}
            onChange={(e) => { fx.tap(); setSortBy(e.target.value); }}
            className="appearance-none bg-[#1b2d16] text-[#d7ee96] border-2 border-[#2e4822] rounded-xl pl-2.5 pr-6 py-1.5 font-pixelify font-semibold text-xs shadow-[inset_0_2px_4px_rgba(0,0,0,0.25)] focus:outline-none focus:border-[#9bbc0f] cursor-pointer"
            aria-label="Sort listings"
          >
            <option value="newest">Newest</option>
            {userLocation?.lat != null && <option value="nearest">Nearest</option>}
            <option value="urgent">Urgent</option>
            <option value="reward">Top PAW</option>
          </select>
          <PixelArrowDown
            size={8}
            className="text-[#d7ee96] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
          />
        </div>

        <button
          type="button"
          onClick={() => { fx.tap(); setViewMode(viewMode === 'list' ? 'map' : 'list'); }}
          className={`p-2 rounded-xl border-2 cursor-pointer flex-shrink-0 transition-all active:scale-95 ${
            viewMode === 'map'
              ? 'bg-[#d7ee96] text-[#142211] border-[#d7ee96] shadow-[0_2px_0_0_#7d9b3b]'
              : 'bg-[#1b2d16] text-[#a8c66c] border-[#2e4822] hover:border-[#7d9b3b] hover:text-[#ecf7c6]'
          }`}
          title={viewMode === 'list' ? 'Map View' : 'List View'}
          aria-label={viewMode === 'list' ? 'Map View' : 'List View'}
        >
          {viewMode === 'list' ? <MapIcon className="w-3.5 h-3.5" /> : <List className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Status Segmented Switcher */}
      <div className="grid grid-cols-3 gap-1 bg-[#1b2d16] p-1 rounded-xl border-2 border-[#2e4822] shadow-[inset_0_2px_4px_rgba(0,0,0,0.35)] font-pixelify font-semibold text-xs">
        {[
          { id: 'all', label: `All (${counts.all})` },
          { id: 'open', label: `Open (${openCount})` },
          { id: 'resolved', label: `Deeds (${counts.resolved})` }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => { fx.tap(); setActiveStatus(tab.id); }}
            className={`py-1 rounded-lg cursor-pointer transition-all active:scale-[0.97] ${
              activeStatus === tab.id
                ? 'bg-[#d7ee96] text-[#142211] shadow-[0_2px_0_0_#7d9b3b,inset_0_1px_0_0_rgba(255,255,255,0.65)]'
                : 'text-[#a8c66c] hover:text-[#ecf7c6]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Help-Type Filter Grid (non-scrollable) */}
      <div className="flex flex-wrap gap-1.5 font-pixelify text-[11px]">
        {HELP_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => { fx.tap(); setActiveHelpType(f.id); }}
            className={`flex-1 min-w-[22%] py-1 px-2 rounded-lg border-2 text-center cursor-pointer transition-all active:scale-[0.97] ${
              activeHelpType === f.id
                ? 'bg-[#7d9b3b] text-[#f4fbe0] border-[#a8d149] font-bold shadow-[0_2px_0_0_#0b1409]'
                : 'bg-[#1b2d16] text-[#a8c66c] border-[#2e4822] hover:border-[#7d9b3b] hover:text-[#ecf7c6]'
            }`}
          >
            {f.label === 'ALL' ? 'All' : f.label.charAt(0) + f.label.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {/* Map or Cards */}
      {viewMode === 'map' ? (
        <div className="gb-card gb-card-textured p-1.5">
          <MapView
            listings={listings}
            currentUser={currentUser}
            userLocation={userLocation}
            onRequestLocation={onRequestLocation}
            onSelectListing={onSelectListing}
          />
        </div>
      ) : (
        <div className="space-y-3 pt-0.5">
          {loading ? (
            <div className="py-10 text-center text-[#9bbc0f] text-[10px]">Loading...</div>
          ) : listings.length === 0 ? (
            <div className="gb-card gb-card-textured p-6 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#edf7c8] border-2 border-[#142211] shadow-[0_2px_0_0_#142211] flex items-center justify-center">
                <PawPrint className="w-6 h-6 text-[#2d5824] stroke-[2.2]" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#142211] tracking-wide">
                  NO REQUESTS FOUND
                </p>
                <p className="text-[10.5px] font-pixelify text-[#4f6d2c] max-w-[220px] mx-auto leading-snug">
                  Share a sighting or post an animal care request for your community.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCreateListing}
                className="gb-btn-dark px-4 py-2 text-[10px] font-bold tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
                <span>NEW POST</span>
              </button>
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
                    className="gb-card gb-card-textured p-3.5 cursor-pointer space-y-2.5 hover:brightness-[1.02] active:translate-y-[1px] transition-all"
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

                      <span className="inline-flex items-center gap-1 bg-[#142211] text-[#d7ee96] rounded-lg px-2 py-0.5 text-[9px] font-bold">
                        <PawCoinGlyph size={12} className="flex-shrink-0" />
                        <span>+{pawReward} {isResolved || item.post_kind === 'photo' ? 'EARNED' : 'BOUNTY'}</span>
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
