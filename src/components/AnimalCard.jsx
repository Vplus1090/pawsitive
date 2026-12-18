import React from 'react';
import { Star, PawPrint } from './PixelIcons';
import { PixelAnimalSprite } from './PixelSprites';

const RARITY_BADGE_STYLE = {
  common: 'bg-[#edf7c8] text-[#2d5824] border-[#5b7a2c]/70',
  uncommon: 'bg-[#6f8f34] text-[#f4fbe0] border-[#2e4414]',
  rare: 'bg-[#2b5b36] text-[#d7ee96] border-[#142211]',
  exotic: 'bg-[#142211] text-[#ffd166] border-[#ffd166]/60'
};

export default function AnimalCard({ isSilhouette = false, speciesInfo, onSelect }) {
  const rarity = speciesInfo?.rarity || 'common';
  const rarityClass = RARITY_BADGE_STYLE[rarity] || RARITY_BADGE_STYLE.common;

  if (isSilhouette) {
    return (
      <button
        type="button"
        onClick={() => onSelect && onSelect(speciesInfo)}
        className="gb-card-sm gb-card-textured text-left p-2.5 cursor-pointer flex flex-col justify-between gap-1.5 font-silkscreen hover:brightness-[1.03] active:translate-y-[1px] transition-all"
      >
        <div className="flex items-center justify-between gap-1">
          <span className="font-press-start text-[8px] text-[#3f5926] leading-none">
            #{speciesInfo?.species_id ? String(speciesInfo.species_id).padStart(3, '0') : '???'}
          </span>
          <span className={`px-1.5 py-0.5 rounded-md border text-[6.5px] font-bold uppercase leading-none tracking-wide ${rarityClass}`}>
            {rarity}
          </span>
        </div>

        <div className="flex items-end justify-between gap-1.5 pt-0.5">
          <div className="min-w-0 pb-0.5">
            <div className="font-press-start text-[12px] text-[#3f5926] leading-none tracking-tight">
              ???
            </div>
            <p className="font-pixelify font-semibold text-[11px] text-[#4f6d2c] truncate mt-1 leading-tight">
              {speciesInfo?.category || 'Wild'}
            </p>
          </div>

          <div className="w-13 h-13 rounded-xl bg-[#bfd878]/75 border border-[#7d9b3b]/45 flex items-center justify-center flex-shrink-0 shadow-[inset_0_1px_2px_rgba(20,34,17,0.12)]">
            <PixelAnimalSprite
              species={speciesInfo?.name || 'Dog'}
              className="w-11 h-11 silhouette-8bit opacity-75"
            />
          </div>
        </div>
      </button>
    );
  }

  const level = speciesInfo?.level || 1;
  const scans = speciesInfo?.captureCount || 1;

  return (
    <button
      type="button"
      onClick={() => onSelect && onSelect(speciesInfo)}
      className="gb-card-sm gb-card-textured text-left p-2.5 cursor-pointer flex flex-col justify-between gap-1.5 font-silkscreen bg-[#edf7c8] hover:brightness-[1.03] active:translate-y-[1px] transition-all"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-press-start text-[8px] text-[#2d5824] leading-none">
          #{String(speciesInfo?.species_id || 1).padStart(3, '0')}
        </span>
        <span className={`px-1.5 py-0.5 rounded-md border text-[6.5px] font-bold uppercase leading-none tracking-wide ${rarityClass}`}>
          {rarity}
        </span>
      </div>

      <div className="flex items-end justify-between gap-1.5 pt-0.5">
        <div className="min-w-0 pb-0.5">
          <div className="font-press-start text-[12px] text-[#142211] leading-none">
            {String(level).padStart(2, '0')}
            <span className="text-[8px] font-pixelify font-bold ml-0.5 text-[#306230]">LV</span>
          </div>
          <p className="font-pixelify font-bold text-[12.5px] text-[#142211] truncate mt-1 uppercase leading-tight">
            {speciesInfo?.name}
          </p>
        </div>

        <div className="w-13 h-13 rounded-xl bg-[#fffbe6] border border-[#7d9b3b]/60 flex items-center justify-center flex-shrink-0 shadow-[inset_0_-2px_0_rgba(125,155,59,0.25)]">
          <PixelAnimalSprite
            species={speciesInfo?.name || 'Dog'}
            className="w-11 h-11"
          />
        </div>
      </div>

      <div className="flex items-center justify-between text-[10px] font-pixelify font-bold text-[#2d5824] pt-1 border-t border-[#142211]/10">
        <span className="flex items-center gap-1">
          <PawPrint className="w-3 h-3 stroke-[2.2]" /> {scans}x
        </span>
        <Star className="w-3 h-3 fill-[#d4a017] text-[#142211]" />
      </div>
    </button>
  );
}
