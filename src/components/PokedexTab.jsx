import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Shield, Drumstick, Star } from 'lucide-react';
import AnimalCard from './AnimalCard';
import { PixelAnimalSprite, PixelHabitatBg } from './PixelSprites';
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
    <div className="flex-1 min-h-0 flex flex-col font-silkscreen">
      {/* Upper Habitat Hero */}
      <div className="bg-[#e3f4ae] px-4 pt-3 pb-4 flex-shrink-0 relative overflow-hidden">
        <PixelHabitatBg className="absolute inset-0 w-full h-full pointer-events-none" />
        {!loading && focusedSpecies && (
          <div className="text-[#142211] space-y-3 relative z-10">
            <div
              onClick={() => {
                if (focusedSpecies.isCaptured) {
                  onInspectAnimal(focusedSpecies);
                } else {
                  onOpenCapture();
                }
              }}
              className="flex items-end justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="bg-[#142211] text-[#d7ee96] px-1.5 py-0.5 rounded text-[8px] uppercase">
                    {focusedSpecies.rarity || 'common'}
                  </span>
                </div>
                <div className="font-press-start text-3xl text-[#142211] leading-none tracking-tight">
                  {focusedSpecies.isCaptured ? String(focusedSpecies.level).padStart(2, '0') : '00'}
                  <span className="text-xs font-silkscreen ml-1">
                    {focusedSpecies.isCaptured ? 'LV' : '?'}
                  </span>
                </div>
                <p className="text-[11px] text-[#142211] mt-1.5 truncate uppercase">
                  {focusedSpecies.isCaptured
                    ? `${focusedSpecies.name} · ${focusedSpecies.captureCount} scanned`
                    : `unknown · ${focusedSpecies.category}`}
                </p>
              </div>

              <PixelAnimalSprite
                species={focusedSpecies.name}
                className={`w-24 h-24 flex-shrink-0 ${focusedSpecies.isCaptured ? 'anim-sprite-idle' : 'silhouette-8bit opacity-85'}`}
              />
            </div>

            <div className="flex items-center justify-between text-[10px] text-[#142211] pt-1">
              <div className="flex items-center gap-2.5">
                <span className="flex items-center gap-1">
                  <Drumstick className="w-3 h-3" /> {focusedSpecies.captureCount || 0}x
                </span>
                <span className="flex items-center gap-1">
                  <Shield className="w-3 h-3" /> #{String(focusedSpecies.species_id).padStart(3, '0')}
                </span>
                <span className="flex items-center gap-1">
                  <Star className="w-3 h-3 fill-[#306230]" /> {capturedCount}/{totalSpecies}
                </span>
              </div>

              <div className="flex items-center gap-1">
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
          </div>
        )}
      </div>

      {/* Bottom 16-Bit Beveled Grid Sheet */}
      <div className="flex-1 min-h-0 flex flex-col bg-[#142211] pt-[2px] sheet-16bit-clip">
        <div className="flex-1 min-h-0 flex flex-col bg-[#7d9b3b] pt-[3px] sheet-16bit-clip">
          <div className="flex-1 min-h-0 flex flex-col bg-[#2b4220] pt-[3px] sheet-16bit-clip">
            <div className="flex-1 min-h-0 overflow-y-auto bg-[#142211] px-3 pt-4 pb-24 space-y-2.5 sheet-16bit-clip">
              {/* Search + Sort Row */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setActiveIndex(0); }}
                  placeholder="Search 130 species..."
                  className="gb-input flex-1 px-2.5 py-1 text-[10px] focus:outline-none"
                />
                <select
                  value={sortBy}
                  onChange={(e) => { fx.tap(); setSortBy(e.target.value); setActiveIndex(0); }}
                  className="gb-input px-2 py-1 text-[9px] focus:outline-none"
                  aria-label="Sort Dex"
                >
                  <option value="dex">Dex #</option>
                  <option value="captured">Owned</option>
                  <option value="level">Level</option>
                  <option value="rarity">Rarity</option>
                </select>
              </div>

              {/* Filter Row */}
              <div className="flex items-center gap-1.5 text-[10px]">
                {[
                  { id: 'all', label: `ALL ${list.length}` },
                  { id: 'captured', label: `OWN ${capturedCount}` },
                  { id: 'silhouettes', label: `??? ${totalSpecies - capturedCount}` }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => { setFilterMode(tab.id); setActiveIndex(0); }}
                    className={`flex-1 py-1.5 cursor-pointer ${
                      filterMode === tab.id ? 'gb-btn-active' : 'gb-btn'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Category Filter Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar text-[9px]">
                {CATEGORY_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => { setCategoryFilter(cat); setActiveIndex(0); }}
                    className={`px-2.5 py-1 whitespace-nowrap cursor-pointer ${
                      categoryFilter === cat ? 'gb-btn-active' : 'gb-btn'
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
        </div>
      </div>
    </div>
  );
}
