import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, PawPrint, Star, Search } from './PixelIcons';
import AnimalCard from './AnimalCard';
import { PixelAnimalSprite, PixelHabitatBg } from './PixelSprites';
import { PixelArrowDown } from './BadgeGlyph';
import { api } from '../api';
import { fx } from '../utils/retroFeedback';
import { RARITY_ORDER } from '../../shared/pawPoints';

const CATEGORY_FILTERS = ['ALL', 'Mammal', 'Bird', 'Insect', 'Reptile', 'Amphibian'];

export default function PokedexTab({ onOpenCapture, onInspectAnimal }) {
  const [pokedexData, setPokedexData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('dex'); // 'dex' | 'captured' | 'level' | 'rarity'
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHeroCollapsed, setIsHeroCollapsed] = useState(false);
  const scrollContainerRef = useRef(null);

  const handleGridScroll = (e) => {
    const top = e.currentTarget.scrollTop;
    if (!isHeroCollapsed && top > 28) {
      setIsHeroCollapsed(true);
    } else if (isHeroCollapsed && top < 8) {
      setIsHeroCollapsed(false);
    }
  };

  const fetchPokedex = async () => {
    setLoading(true);
    try {
      const data = await api.getPokedex();
      setPokedexData(data);
    } catch (err) {
      console.error('Failed to fetch pokedex:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPokedex();
  }, []);

  const totalSpecies = pokedexData?.totalSpecies || 130;
  const capturedCount = pokedexData?.capturedSpeciesCount || 0;
  const list = pokedexData?.pokedex || [];

  const filteredList = list
    .filter((item) => {
      if (filterMode === 'captured' && !item.isCaptured) return false;
      if (filterMode === 'silhouettes' && item.isCaptured) return false;
      if (categoryFilter !== 'ALL') {
        if (categoryFilter === 'Amphibian') {
          if (item.category !== 'Amphibian' && item.category !== 'Critter') return false;
        } else if (item.category !== categoryFilter) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return item.name.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'captured') {
        if (a.isCaptured !== b.isCaptured) return a.isCaptured ? -1 : 1;
        return a.species_id - b.species_id;
      }
      if (sortBy === 'level') {
        if ((b.level || 0) !== (a.level || 0)) return (b.level || 0) - (a.level || 0);
        return a.species_id - b.species_id;
      }
      if (sortBy === 'rarity') {
        const diff = (RARITY_ORDER[b.rarity] || 1) - (RARITY_ORDER[a.rarity] || 1);
        return diff !== 0 ? diff : a.species_id - b.species_id;
      }
      return a.species_id - b.species_id;
    });

  const safeIndex = filteredList.length > 0 ? Math.min(activeIndex, filteredList.length - 1) : 0;
  const focusedSpecies = filteredList[safeIndex] || null;

  const handlePrev = () => {
    if (filteredList.length === 0) return;
    fx.tap();
    setActiveIndex((prev) => (prev - 1 + filteredList.length) % filteredList.length);
  };

  const handleNext = () => {
    if (filteredList.length === 0) return;
    fx.tap();
    setActiveIndex((prev) => (prev + 1) % filteredList.length);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col font-silkscreen bg-[#142211]">
      {/* Upper Habitat Hero (collapses smoothly on scroll) */}
      <div
        className={`bg-[#e3f4ae] px-4 flex-shrink-0 relative z-10 overflow-hidden rounded-b-[22px] border-b-2 border-[#142211] shadow-[0_4px_12px_rgba(7,13,6,0.5)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isHeroCollapsed
            ? 'pt-[calc(max(1.375rem,env(safe-area-inset-top))+2.75rem)] pb-2'
            : 'pt-[calc(max(1.375rem,env(safe-area-inset-top))+3rem)] pb-4'
        }`}
      >
        <PixelHabitatBg className="absolute inset-0 w-full h-full pointer-events-none" />

        {!loading && focusedSpecies && (
          <div className="relative z-10 text-[#142211]">
            {/* Compact Collapsed Header */}
            <div
              className={`flex items-center justify-between gap-2 overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isHeroCollapsed
                  ? 'max-h-14 pb-1 opacity-100 translate-y-0'
                  : 'max-h-0 opacity-0 -translate-y-2 pointer-events-none'
              }`}
            >
              <div
                onClick={() => {
                  if (focusedSpecies.isCaptured) {
                    onInspectAnimal(focusedSpecies);
                  } else {
                    onOpenCapture();
                  }
                }}
                className="flex items-center gap-2.5 min-w-0 cursor-pointer"
              >
                <PixelAnimalSprite
                  species={focusedSpecies.name}
                  className={`w-9 h-9 flex-shrink-0 ${focusedSpecies.isCaptured ? '' : 'silhouette-8bit opacity-85'}`}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-pixelify font-bold text-sm leading-none uppercase truncate">
                      {focusedSpecies.isCaptured ? focusedSpecies.name : 'Unknown'}
                    </span>
                    <span className="bg-[#142211] text-[#d7ee96] px-1.5 py-0.5 rounded text-[8px] leading-none">
                      #{String(focusedSpecies.species_id).padStart(3, '0')}
                    </span>
                  </div>
                  <p className="font-pixelify text-[11px] text-[#2a4522] leading-tight mt-0.5">
                    {capturedCount}/{totalSpecies} Discovered
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 flex-shrink-0">
                <button
                  onClick={handlePrev}
                  className="gb-btn w-6 h-6 flex items-center justify-center cursor-pointer"
                  title="Previous"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handleNext}
                  className="gb-btn w-6 h-6 flex items-center justify-center cursor-pointer"
                  title="Next"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Full Habitat Hero */}
            <div
              className={`space-y-2 overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isHeroCollapsed
                  ? 'max-h-0 opacity-0 -translate-y-3 pointer-events-none'
                  : 'max-h-[240px] pb-1 opacity-100 translate-y-0'
              }`}
            >
              {/* Top Meta Row */}
              <div className="flex items-center justify-between pt-0.5">
                <span className="bg-[#142211] text-[#d7ee96] border border-[#142211] px-2.5 py-1 rounded-lg text-[8px] font-bold uppercase tracking-wider shadow-[0_2px_0_0_rgba(20,34,17,0.35),inset_0_1px_0_rgba(215,238,150,0.2)]">
                  {focusedSpecies.rarity || 'common'}
                </span>
                <span className="bg-[#edf7c8] border-2 border-[#142211] text-[#142211] px-2.5 py-0.5 rounded-lg text-[9px] font-pixelify font-bold inline-flex items-center gap-1 shadow-[0_2px_0_0_#142211,inset_0_1px_0_rgba(255,255,255,0.7)]">
                  <Star className="w-2.5 h-2.5 fill-[#d4a017] text-[#142211]" /> {capturedCount}/{totalSpecies}
                </span>
              </div>

              {/* Focal Species + Sprite */}
              <div
                onClick={() => {
                  if (focusedSpecies.isCaptured) {
                    onInspectAnimal(focusedSpecies);
                  } else {
                    onOpenCapture();
                  }
                }}
                className="flex items-end justify-between gap-2 cursor-pointer group pt-1"
              >
                <div className="min-w-0 pb-1.5 space-y-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-press-start text-[24px] text-[#142211] leading-none tracking-tight drop-shadow-[0_2px_0_rgba(237,247,200,0.9)]">
                      {focusedSpecies.isCaptured ? String(focusedSpecies.level).padStart(2, '0') : '00'}
                    </span>
                    <span className="text-[9px] font-bold bg-[#142211]/12 text-[#24441a] px-1.5 py-0.5 rounded border border-[#142211]/20 leading-none tracking-wider">
                      {focusedSpecies.isCaptured ? 'LV' : 'WILD'}
                    </span>
                  </div>
                  <p className="font-pixelify font-bold text-[17px] text-[#142211] truncate uppercase leading-tight tracking-wide drop-shadow-[0_1px_0_rgba(237,247,200,0.8)]">
                    {focusedSpecies.isCaptured ? focusedSpecies.name : 'Unknown'}
                  </p>
                  <p className="font-pixelify font-semibold text-[11px] text-[#2a4522] leading-tight">
                    {focusedSpecies.isCaptured
                      ? `${focusedSpecies.captureCount} scanned · ${focusedSpecies.category}`
                      : focusedSpecies.category}
                  </p>
                </div>

                <div className="flex flex-col items-center flex-shrink-0 pr-1">
                  <PixelAnimalSprite
                    species={focusedSpecies.name}
                    className={`w-22 h-22 transition-transform duration-150 group-hover:scale-105 ${focusedSpecies.isCaptured ? 'anim-sprite-idle' : 'silhouette-8bit opacity-85'}`}
                  />
                  <div className="w-16 h-2 bg-[#142211]/20 rounded-full -mt-1 blur-[0.5px]" />
                </div>
              </div>

              {/* Bottom Controls Row */}
              <div className="flex items-center justify-between text-[10px] font-pixelify font-bold text-[#142211] pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="bg-[#edf7c8] border-2 border-[#142211] rounded-lg px-2 h-7 inline-flex items-center gap-1 shadow-[0_2px_0_0_#142211,inset_0_1px_0_rgba(255,255,255,0.7)]">
                    <PawPrint className="w-3 h-3 text-[#2d5824] stroke-[2.3]" /> {focusedSpecies.captureCount || 0}x
                  </span>
                  <span className="bg-[#edf7c8] border-2 border-[#142211] rounded-lg px-2 h-7 inline-flex items-center gap-1 shadow-[0_2px_0_0_#142211,inset_0_1px_0_rgba(255,255,255,0.7)] font-press-start text-[8px]">
                    #{String(focusedSpecies.species_id).padStart(3, '0')}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handlePrev}
                    className="gb-btn w-7 h-7 flex items-center justify-center cursor-pointer"
                    title="Previous"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 stroke-[2.6]" />
                  </button>
                  <button
                    onClick={handleNext}
                    className="gb-btn w-7 h-7 flex items-center justify-center cursor-pointer"
                    title="Next"
                  >
                    <ChevronRight className="w-3.5 h-3.5 stroke-[2.6]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom 16-Bit Rounded Grid Sheet */}
      <div
        ref={scrollContainerRef}
        onScroll={handleGridScroll}
        className="flex-1 min-h-0 relative z-10 overflow-y-auto bg-[#142211] px-3 pt-3 pb-24 space-y-2.5"
      >
              {/* Search + Sort Row */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[#7d9b3b] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setActiveIndex(0); }}
                    placeholder={`Search ${totalSpecies} species...`}
                    className="w-full bg-[#1b2d16] text-[#ecf7c6] placeholder-[#7d9b3b] border-2 border-[#2e4822] rounded-xl pl-8 pr-2.5 py-1.5 font-pixelify text-xs shadow-[inset_0_2px_4px_rgba(0,0,0,0.3)] focus:outline-none focus:border-[#9bbc0f]"
                  />
                </div>
                <div className="relative flex-shrink-0">
                  <select
                    value={sortBy}
                    onChange={(e) => { fx.tap(); setSortBy(e.target.value); setActiveIndex(0); }}
                    className="appearance-none bg-[#1b2d16] text-[#d7ee96] border-2 border-[#2e4822] rounded-xl pl-2.5 pr-6 py-1.5 font-pixelify font-semibold text-xs shadow-[inset_0_2px_4px_rgba(0,0,0,0.25)] focus:outline-none focus:border-[#9bbc0f] cursor-pointer"
                    aria-label="Sort Dex"
                  >
                    <option value="dex">Dex #</option>
                    <option value="captured">Owned</option>
                    <option value="level">Level</option>
                    <option value="rarity">Rarity</option>
                  </select>
                  <PixelArrowDown
                    size={8}
                    className="text-[#d7ee96] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                </div>
              </div>

              {/* Segmented Filter Row */}
              <div className="grid grid-cols-3 gap-1 bg-[#1b2d16] p-1 rounded-xl border-2 border-[#2e4822] shadow-[inset_0_2px_4px_rgba(0,0,0,0.35)] font-pixelify font-semibold text-xs">
                {[
                  { id: 'all', label: `All (${list.length})` },
                  { id: 'captured', label: `Owned (${capturedCount})` },
                  { id: 'silhouettes', label: `Wild (${totalSpecies - capturedCount})` }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => { fx.tap(); setFilterMode(tab.id); setActiveIndex(0); }}
                    className={`py-1 rounded-lg cursor-pointer transition-all active:scale-[0.97] ${
                      filterMode === tab.id
                        ? 'bg-[#d7ee96] text-[#142211] shadow-[0_2px_0_0_#7d9b3b,inset_0_1px_0_0_rgba(255,255,255,0.65)]'
                        : 'text-[#a8c66c] hover:text-[#ecf7c6]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Category Filter Grid (non-scrollable) */}
              <div className="grid grid-cols-3 gap-1.5 font-pixelify text-xs">
                {CATEGORY_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => { fx.tap(); setCategoryFilter(cat); setActiveIndex(0); }}
                    className={`py-1 px-2 rounded-lg border-2 text-center truncate cursor-pointer transition-all active:scale-[0.97] ${
                      categoryFilter === cat
                        ? 'bg-[#7d9b3b] text-[#f4fbe0] border-[#a8d149] font-bold shadow-[0_2px_0_0_#0b1409]'
                        : 'bg-[#1b2d16] text-[#a8c66c] border-[#2e4822] hover:border-[#7d9b3b] hover:text-[#ecf7c6]'
                    }`}
                  >
                    {cat === 'ALL' ? 'All Types' : `${cat}s`}
                  </button>
                ))}
              </div>

              {loading ? (
                <div className="py-8 text-center text-[#9bbc0f] text-[10px]">Loading...</div>
              ) : filteredList.length === 0 ? (
                <div className="gb-card p-4 text-center text-[10px] text-[#142211]">
                  No matching species in Dex
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {filteredList.map((species) => (
                    <AnimalCard
                      key={species.species_id}
                      isSilhouette={!species.isCaptured}
                      speciesInfo={species}
                      onSelect={(item) => {
                        if (item.isCaptured) {
                          onInspectAnimal(item);
                        } else {
                          onOpenCapture();
                        }
                      }}
                    />
                  ))}
                </div>
              )}
      </div>
    </div>
  );
}
