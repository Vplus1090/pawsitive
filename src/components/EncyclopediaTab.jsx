import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Clock,
  Ruler,
  Utensils,
  Trees,
  Globe,
  Sun,
  HeartHandshake,
  ShieldAlert,
  Sparkles,
  Compass,
  PawPrint,
  X,
  ChevronLeft,
  RefreshCw
} from './PixelIcons';
import { api } from '../api';
import { fx } from '../utils/retroFeedback';
import { PixelAnimalSprite } from './PixelSprites';

const CACHE_KEY = 'pawsitive_encyclopedia_cache_v1';
const RECENT_KEY = 'pawsitive_encyclopedia_recent_v1';
const MAX_CACHE_ITEMS = 40;
const MAX_RECENT_ITEMS = 6;

const DISCOVER_POOL = [
  'Golden Retriever',
  'Indian Pariah',
  'Red Fox',
  'Barn Owl',
  'Monarch Butterfly',
  'King Cobra',
  'Snow Leopard',
  'Bengal Cat',
  'German Shepherd',
  'Siberian Husky',
  'Indian Peafowl',
  'Sea Otter',
  'Praying Mantis',
  'Hedgehog',
  'Chameleon',
  'Red Panda',
  'Arctic Wolf',
  'Rose-ringed Parakeet',
  'Blue Whale',
  'Axolotl',
  'Fennec Fox',
  'Spotted Deer',
  'Honeybee',
  'Shiba Inu'
];

function pickRandomAnimals(count = 6) {
  const copy = [...DISCOVER_POOL];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

const STATUS_STYLE = {
  domestic: 'bg-[#6f8f34] text-[#f4fbe0] border-[#2e4414]',
  'least concern': 'bg-[#2b5b36] text-[#e8f6e2] border-[#1a3a21]',
  'near threatened': 'bg-[#8f7a24] text-[#fffbe6] border-[#4f420c]',
  vulnerable: 'bg-[#a86432] text-[#fff4e6] border-[#6e3d1a]',
  endangered: 'bg-[#7a1e1e] text-[#ffd6d6] border-[#420d0d]',
  'critically endangered': 'bg-[#5c1212] text-[#ffcccc] border-[#2e0707]'
};

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function writeCache(map) {
  try {
    const keys = Object.keys(map);
    if (keys.length > MAX_CACHE_ITEMS) {
      keys.slice(0, keys.length - MAX_CACHE_ITEMS).forEach((k) => delete map[k]);
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {}
}

function readRecent() {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(raw) ? raw.slice(0, MAX_RECENT_ITEMS) : [];
  } catch {
    return [];
  }
}

function saveRecent(name) {
  try {
    const list = readRecent().filter((item) => item.toLowerCase() !== name.toLowerCase());
    const next = [name, ...list].slice(0, MAX_RECENT_ITEMS);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export default function EncyclopediaTab({ notify }) {
  const [query, setQuery] = useState('');
  const [entry, setEntry] = useState(null);
  const [notFoundMsg, setNotFoundMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState(() => readRecent());
  const [randomPicks, setRandomPicks] = useState(() => pickRandomAnimals(6));

  useEffect(() => {
    // Always open on the fresh centered search screen with randomized pills
    setRandomPicks(pickRandomAnimals(6));
  }, []);

  const runSearch = useCallback(async (rawInput) => {
    const clean = String(rawInput || '').trim();
    if (clean.length < 2) return;

    const key = clean.toLowerCase();
    setQuery(clean);
    setNotFoundMsg('');
    fx.tap();

    // Instant 0ms client cache hit
    const localCache = readCache();
    if (localCache[key]) {
      setEntry(localCache[key]);
      setRecent(saveRecent(localCache[key].common_name || clean));
      return;
    }

    setLoading(true);
    try {
      const data = await api.lookupEncyclopedia(clean);
      if (data?.is_animal === false) {
        setEntry(null);
        setNotFoundMsg(data.message || `No animal found for "${clean}".`);
        fx.error();
        return;
      }

      setEntry(data);
      const nextCache = { ...localCache, [key]: data };
      if (data.common_name) {
        nextCache[data.common_name.toLowerCase()] = data;
      }
      writeCache(nextCache);
      setRecent(saveRecent(data.common_name || clean));
      fx.success();
    } catch (err) {
      fx.error();
      notify?.({
        type: 'error',
        title: 'Encyclopedia Error',
        message: err.message || 'Could not look up this animal.'
      });
    } finally {
      setLoading(false);
    }
  }, [notify]);

  const handleBackToSearch = () => {
    fx.tap();
    setEntry(null);
    setNotFoundMsg('');
    setQuery('');
    setRandomPicks(pickRandomAnimals(6));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  const statusKey = String(entry?.conservation_status || '').toLowerCase();
  const statusCls = STATUS_STYLE[statusKey] || 'bg-[#142211] text-[#d7ee96] border-[#142211]';

  const statTiles = entry
    ? [
        { label: 'Lifespan', value: entry.quick_stats?.lifespan, Icon: Clock },
        { label: 'Size', value: entry.quick_stats?.size_weight, Icon: Ruler },
        { label: 'Diet', value: entry.quick_stats?.diet, Icon: Utensils },
        { label: 'Habitat', value: entry.quick_stats?.habitat, Icon: Trees },
        { label: 'Region', value: entry.quick_stats?.region, Icon: Globe },
        { label: 'Active', value: entry.quick_stats?.active_time, Icon: Sun }
      ]
    : [];

  const isHomeView = !loading && !entry && !notFoundMsg;

  return (
    <div className={`relative font-silkscreen ${isHomeView ? 'min-h-[calc(100vh-190px)] flex flex-col justify-center overflow-hidden p-3' : 'p-3 pt-1 space-y-3'}`}>
      {/* Subtle Low-Opacity 8-Bit Super Mario–style Landscape Background (matches logo!) */}
      {isHomeView && (
        <svg
          viewBox="0 0 160 220"
          preserveAspectRatio="xMidYMax slice"
          shapeRendering="crispEdges"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-80"
          aria-hidden="true"
        >
          {/* Faint Clouds */}
          <rect x="14" y="28" width="22" height="4" fill="#1d3218" />
          <rect x="18" y="24" width="14" height="4" fill="#1d3218" />
          <rect x="116" y="42" width="26" height="4" fill="#1d3218" />
          <rect x="122" y="38" width="14" height="4" fill="#1d3218" />
          <rect x="64" y="64" width="18" height="3" fill="#1b2e16" />
          <rect x="68" y="61" width="10" height="3" fill="#1b2e16" />

          {/* Far Stepped Hills */}
          <rect x="0" y="168" width="160" height="52" fill="#1a2c15" />
          <rect x="8" y="160" width="46" height="8" fill="#1a2c15" />
          <rect x="18" y="152" width="26" height="8" fill="#1a2c15" />
          <rect x="92" y="156" width="54" height="12" fill="#1a2c15" />
          <rect x="106" y="148" width="26" height="8" fill="#1a2c15" />

          {/* Near Bushes */}
          <rect x="16" y="176" width="20" height="6" fill="#22381c" />
          <rect x="20" y="172" width="12" height="4" fill="#22381c" />
          <rect x="120" y="174" width="22" height="6" fill="#22381c" />
          <rect x="125" y="170" width="12" height="4" fill="#22381c" />

          {/* Pixel Ground Line */}
          <rect x="0" y="182" width="160" height="3" fill="#253f1e" />
          <rect x="0" y="185" width="160" height="35" fill="#172713" />
          <rect x="22" y="191" width="4" height="2" fill="#22381c" />
          <rect x="74" y="195" width="6" height="2" fill="#22381c" />
          <rect x="132" y="192" width="5" height="2" fill="#22381c" />
        </svg>
      )}

      {/* Centered Hero Search View */}
      {isHomeView && (
        <div className="relative z-10 space-y-5 my-auto py-4 anim-tab-enter">
          <div className="flex flex-col items-center text-center">
            <h1 className="font-press-start text-[16px] text-[#d7ee96] tracking-wider leading-tight drop-shadow-[0_3px_0_#070d06]">
              FIELD GUIDE
            </h1>
          </div>

          {/* Unified Sleek Pill Search Bar */}
          <form onSubmit={handleSubmit} className="max-w-[304px] mx-auto">
            <div className="flex items-center gap-1.5 bg-[#1b2d16] border-2 border-[#7d9b3b] rounded-2xl p-1.5 shadow-[inset_0_2px_6px_rgba(0,0,0,0.4),0_4px_0_0_#070d06] focus-within:border-[#d7ee96] transition-colors">
              <Search className="w-4 h-4 text-[#9bbc0f] ml-2 flex-shrink-0 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search animal..."
                className="flex-1 min-w-0 bg-transparent text-[#ecf7c6] placeholder-[#6d8a34] py-2 font-pixelify text-[13.5px] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={handleBackToSearch}
                  aria-label="Clear search"
                  className="text-[#7d9b3b] hover:text-[#ecf7c6] p-1 cursor-pointer flex-shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                disabled={loading || query.trim().length < 2}
                className="bg-[#d7ee96] hover:bg-[#edf7c8] text-[#142211] border-2 border-[#142211] rounded-xl px-3.5 py-2 text-[9px] font-bold tracking-wider cursor-pointer flex-shrink-0 shadow-[0_2px_0_0_#070d06,inset_0_1px_0_rgba(255,255,255,0.65)] active:translate-y-[1px] active:shadow-none disabled:bg-[#2c4221] disabled:text-[#7d9b3b] disabled:border-[#2e4822] disabled:shadow-none disabled:cursor-not-allowed transition-all"
              >
                SEARCH
              </button>
            </div>
          </form>

          {/* Randomized Suggestion Pills + Shuffle */}
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center justify-center gap-1.5 font-pixelify text-[11px]">
              {randomPicks.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => runSearch(label)}
                  className="px-3 py-1.5 rounded-full bg-[#1b2d16] text-[#d7ee96] border-2 border-[#2e4822] hover:border-[#7d9b3b] hover:bg-[#253e1e] hover:text-[#f4fbe0] cursor-pointer transition-all active:scale-95 shadow-[0_2px_0_0_rgba(7,13,6,0.55)]"
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  fx.tap();
                  setRandomPicks(pickRandomAnimals(6));
                }}
                className="inline-flex items-center gap-1.5 text-[8.5px] font-bold tracking-wider text-[#7d9b3b] hover:text-[#d7ee96] px-2.5 py-1 rounded-full cursor-pointer transition-colors"
              >
                <RefreshCw className="w-2.5 h-2.5 stroke-[2.5]" />
                <span>SHUFFLE</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Top Search Bar when Viewing Entry / Loading */}
      {!isHomeView && (
        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-[#7d9b3b] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search animal..."
              className="w-full bg-[#1b2d16] text-[#ecf7c6] placeholder-[#7d9b3b] border-2 border-[#2e4822] rounded-xl pl-8 pr-7 py-2 font-pixelify text-xs shadow-[inset_0_2px_4px_rgba(0,0,0,0.3)] focus:outline-none focus:border-[#9bbc0f]"
            />
            {query && (
              <button
                type="button"
                onClick={handleBackToSearch}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7d9b3b] hover:text-[#ecf7c6] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={loading || query.trim().length < 2}
            className="bg-[#d7ee96] hover:bg-[#edf7c8] text-[#142211] border-2 border-[#142211] rounded-xl px-3 py-2 text-[9.5px] font-bold flex items-center gap-1 cursor-pointer flex-shrink-0 shadow-[0_2px_0_0_#7d9b3b] active:translate-y-[1px] disabled:opacity-55 disabled:cursor-not-allowed transition-all"
          >
            <Sparkles className="w-3 h-3 stroke-[2.4]" />
            <span>{loading ? '...' : 'ASK'}</span>
          </button>
        </form>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="gb-card gb-card-textured p-4 space-y-3 relative overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-1.5 bg-[#7d9b3b]/60" />
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl bg-[#bdd674] border-2 border-[#7d9b3b]/50 animate-pulse" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 w-2/3 bg-[#bdd674] rounded animate-pulse" />
              <div className="h-2.5 w-1/2 bg-[#c8e084] rounded animate-pulse" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-[#edf7c8]/75 border border-[#7d9b3b]/40 rounded-xl animate-pulse" />
            ))}
          </div>
          <p className="text-center text-[9px] font-bold text-[#2d5824] tracking-wider animate-pulse">
            CONSULTING FIELD GUIDE AI...
          </p>
        </div>
      )}

      {/* Not Found State */}
      {!loading && notFoundMsg && (
        <div className="gb-card gb-card-textured p-5 text-center space-y-2.5">
          <Compass className="w-6 h-6 text-[#4f6d2c] mx-auto" />
          <p className="text-[11px] font-bold text-[#142211]">No Match Found</p>
          <p className="text-[10px] font-pixelify text-[#4f6d2c]">{notFoundMsg}</p>
          <button
            type="button"
            onClick={handleBackToSearch}
            className="gb-btn px-3 py-1.5 text-[9px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-3 h-3 stroke-[2.6]" />
            <span>BACK TO SEARCH</span>
          </button>
        </div>
      )}

      {/* Rich Encyclopedia Entry Card */}
      {!loading && entry && (
        <div className="gb-card gb-card-textured p-4 space-y-3.5 relative overflow-hidden anim-tab-enter">
          <div className="absolute top-0 inset-x-0 h-1.5 bg-[#7d9b3b]/60 border-b border-[#142211]/20" />

          {/* Top Back Action */}
          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={handleBackToSearch}
              className="gb-btn px-2 py-1 text-[8.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
            >
              <ChevronLeft className="w-3 h-3 stroke-[2.6]" />
              <span>BACK</span>
            </button>
            {entry.cache_hit && entry.cache_hit !== 'miss' && (
              <span className="text-[7px] font-bold tracking-wider uppercase text-[#4f6d2c] bg-[#edf7c8] px-1.5 py-0.5 rounded border border-[#7d9b3b]/50">
                CACHED
              </span>
            )}
          </div>

          {/* Header */}
          <div className="flex items-center gap-3">
            <div className="w-15 h-15 rounded-2xl bg-[#fffbe6] border-2 border-[#142211] shadow-[0_2px_0_0_#142211,inset_0_-2px_0_rgba(125,155,59,0.25)] flex items-center justify-center flex-shrink-0 overflow-hidden">
              <PixelAnimalSprite species={entry.common_name} category={entry.category} className="w-12 h-12" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[7px] font-bold uppercase tracking-wider bg-[#142211] text-[#d7ee96] px-1.5 py-0.5 rounded">
                  {entry.category}
                </span>
                <span className={`text-[7px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border ${statusCls}`}>
                  {entry.conservation_status}
                </span>
              </div>
              <h2 className="text-[14px] font-bold text-[#142211] leading-tight truncate">
                {entry.common_name}
              </h2>
              {entry.scientific_name && (
                <p className="text-[10px] font-pixelify italic text-[#4f6d2c] truncate leading-none">
                  {entry.scientific_name}
                </p>
              )}
            </div>
          </div>

          {/* Summary */}
          {entry.summary && (
            <p className="text-[11px] font-pixelify text-[#1e3318] bg-[#edf7c8] border border-[#7d9b3b]/60 rounded-xl px-3 py-2.5 leading-snug shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]">
              {entry.summary}
            </p>
          )}

          {/* 6 Quick Stats Grid */}
          <div className="grid grid-cols-2 gap-1.5">
            {statTiles.map(({ label, value, Icon }) => (
              <div
                key={label}
                className="bg-[#edf7c8] border border-[#142211]/70 rounded-xl px-2.5 py-2 flex items-start gap-2 shadow-[0_2px_0_0_rgba(20,34,17,0.12)]"
              >
                <div className="w-6 h-6 rounded-lg bg-[#d7ee96] border border-[#7d9b3b]/60 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Icon className="w-3.5 h-3.5 text-[#224219] stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <span className="block text-[7px] font-bold tracking-wider uppercase text-[#4f6d2c] leading-none">
                    {label}
                  </span>
                  <span className="block text-[10px] font-pixelify font-bold text-[#142211] leading-tight mt-0.5">
                    {value || 'Varies'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Behavior */}
          {entry.behavior && (
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-[9px] font-bold tracking-wider text-[#2d5824] uppercase">
                <PawPrint className="w-3 h-3 stroke-[2.4]" />
                <span>Behavior &amp; Traits</span>
              </div>
              <p className="text-[10.5px] font-pixelify text-[#1e3318] leading-snug">
                {entry.behavior}
              </p>
            </div>
          )}

          {/* Care & Aid Tips */}
          {entry.care_and_aid?.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#142211]/15">
              <div className="flex items-center gap-1.5 text-[9px] font-bold tracking-wider text-[#2d5824] uppercase">
                <HeartHandshake className="w-3.5 h-3.5 stroke-[2.3]" />
                <span>How to Help &amp; Care</span>
              </div>
              <ul className="space-y-1.5">
                {entry.care_and_aid.map((tip, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 bg-[#edf7c8]/90 border border-[#7d9b3b]/50 rounded-lg px-2.5 py-1.5 text-[10px] font-pixelify text-[#142211] leading-snug"
                  >
                    <span className="w-4 h-4 rounded bg-[#142211] text-[#d7ee96] text-[7.5px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Safety Notes */}
          {entry.safety_notes && (
            <div
              className={`rounded-xl border-2 px-3 py-2 flex items-start gap-2 text-[10px] font-pixelify leading-snug ${
                entry.is_dangerous
                  ? 'bg-[#2a1212] border-[#7a1e1e] text-[#ffd6d6]'
                  : 'bg-[#c9e382]/75 border-[#5d8126]/60 text-[#1e3318]'
              }`}
            >
              <ShieldAlert className={`w-4 h-4 flex-shrink-0 mt-0.5 ${entry.is_dangerous ? 'text-[#ff8a8a]' : 'text-[#2d5824]'}`} />
              <span>{entry.safety_notes}</span>
            </div>
          )}

          {/* Fun Facts */}
          {entry.fun_facts?.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#142211]/15">
              <div className="flex items-center gap-1.5 text-[9px] font-bold tracking-wider text-[#2d5824] uppercase">
                <Sparkles className="w-3.5 h-3.5 stroke-[2.3]" />
                <span>Did You Know?</span>
              </div>
              <div className="space-y-1">
                {entry.fun_facts.map((fact, idx) => (
                  <p key={idx} className="text-[10px] font-pixelify text-[#1e3318] flex items-start gap-1.5 leading-snug">
                    <span className="text-[#c4971a] font-bold flex-shrink-0">★</span>
                    <span>{fact}</span>
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* Related Species */}
          {entry.related_species?.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#142211]/15">
              <span className="block text-[8px] font-bold tracking-wider text-[#4f6d2c] uppercase">
                Explore Related
              </span>
              <div className="flex flex-wrap gap-1.5">
                {entry.related_species.map((rel) => (
                  <button
                    key={rel}
                    type="button"
                    onClick={() => runSearch(rel)}
                    className="gb-btn px-2.5 py-1 text-[9px] font-bold cursor-pointer"
                  >
                    {rel} →
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
