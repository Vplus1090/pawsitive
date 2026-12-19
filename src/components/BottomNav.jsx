import React, { useState, useEffect } from 'react';
import { Camera, Send } from './PixelIcons';
import { fx } from '../utils/retroFeedback';
import { TRAINER_SPRITE_PRESETS } from '../../shared/trainerSprites';

function PixelNavGlyph({ grid, className = '' }) {
  return (
    <svg
      viewBox={`0 0 ${grid[0].length} ${grid.length}`}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
      style={{ imageRendering: 'pixelated' }}
    >
      {grid.flatMap((row, y) =>
        [...row].map((ch, x) =>
          ch === '#' ? (
            <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />
          ) : null
        )
      )}
    </svg>
  );
}

const ICON_BOOK = [
  '.####.####.',
  '#....#....#',
  '#.##.#.##.#',
  '#....#....#',
  '#.##.#.##.#',
  '#....#....#',
  '#.##.#.##.#',
  '#....#....#',
  '.####.####.',
  '.....#.....',
];

const ICON_DEX = [
  '.########.',
  '#........#',
  '#.######.#',
  '#.######.#',
  '#........#',
  '#.#.##.#.#',
  '#...##...#',
  '#.#.##.#.#',
  '#........#',
  '.########.',
];

const ICON_HOME = [
  '....##....',
  '...####...',
  '..##..##..',
  '.##....##.',
  '##......##',
  '.#......#.',
  '.#..##..#.',
  '.#..##..#.',
  '.#..##..#.',
  '.########.',
];

const ICON_PLUS = [
  '....##....',
  '....##....',
  '....##....',
  '....##....',
  '##########',
  '##########',
  '....##....',
  '....##....',
  '....##....',
  '....##....',
];

const PixelBookIcon = ({ className }) => <PixelNavGlyph grid={ICON_BOOK} className={className} />;
const PixelDexIcon = ({ className }) => <PixelNavGlyph grid={ICON_DEX} className={className} />;
const PixelHomeIcon = ({ className }) => <PixelNavGlyph grid={ICON_HOME} className={className} />;
const PixelPlusIcon = ({ className }) => <PixelNavGlyph grid={ICON_PLUS} className={className} />;

export default function BottomNav({
  activeTab,
  setActiveTab,
  currentUser,
  isMenuOpen = false,
  onToggleMenu,
  onCloseMenu,
  onOpenCapture,
  onOpenCreateListing
}) {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    setIsScrolled(false);
  }, [activeTab]);

  useEffect(() => {
    const handleScroll = (e) => {
      const el = e.target;
      if (!(el instanceof HTMLElement)) return;
      if (el.scrollHeight <= el.clientHeight + 4) return;
      const top = el.scrollTop;
      setIsScrolled((prev) => {
        if (!prev && top > 24) return true;
        if (prev && top < 8) return false;
        return prev;
      });
    };

    document.addEventListener('scroll', handleScroll, true);
    return () => document.removeEventListener('scroll', handleScroll, true);
  }, []);

  const compact = isScrolled && !isMenuOpen;

  const navBtn = (id, label, Icon) => {
    const active = activeTab === id;
    return (
      <button
        onClick={() => {
          if (isMenuOpen && onCloseMenu) onCloseMenu();
          setActiveTab(id);
        }}
        title={label}
        aria-label={label}
        className={`flex-shrink-0 flex items-center justify-center cursor-pointer transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 whitespace-nowrap overflow-hidden ${
          active
            ? `bg-[#d7ee96] text-[#142211] pixel-pill-clip shadow-[inset_0_-2px_0_0_#9bbc0f] gap-1.5 ${
                compact ? 'h-8 px-2.5' : 'h-9 px-3'
              }`
            : `pixel-circle bg-[#233a1d]/60 text-[#a8c66c] hover:text-[#ecf7c6] hover:bg-[#2c4724]/80 ${
                compact ? 'w-8 h-8' : 'w-9 h-9'
              }`
        }`}
      >
        <Icon
          className={`flex-shrink-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] stroke-[2.2] ${
            compact ? 'w-4 h-4' : 'w-[18px] h-[18px]'
          }`}
        />
        {active && (
          <span
            className={`font-bold tracking-wider uppercase leading-none ${
              compact ? 'text-[8.5px]' : 'text-[9.5px]'
            }`}
          >
            {label}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="absolute inset-0 z-30 pointer-events-none font-silkscreen">
      {/* Click-outside scrim when action chooser is open */}
      {isMenuOpen && (
        <div
          onClick={onCloseMenu}
          className="absolute inset-0 bg-black/45 pointer-events-auto anim-backdrop-in"
        />
      )}

      {/* 2-Option Floating Chooser: POST vs SCAN */}
      {isMenuOpen && (
        <div className="absolute bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+58px)] left-1/2 -translate-x-1/2 pointer-events-auto bg-[#142211]/60 backdrop-blur-md p-[2px] pixel-pill-clip shadow-[0_14px_28px_rgba(0,0,0,0.6)] anim-pop-in">
          <div className="bg-[#7d9b3b]/65 p-[2px] pixel-pill-clip">
            <div className="bg-[#1b2d16]/50 backdrop-blur-md px-2.5 pt-2.5 pb-3 pixel-pill-clip flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  fx.tap();
                  onOpenCreateListing();
                }}
                className="w-[74px] bg-[#d7ee96] hover:bg-[#edf7c8] text-[#142211] border-2 border-[#142211] rounded-xl py-2.5 flex flex-col items-center justify-center gap-1 cursor-pointer shadow-[0_2px_0_0_#070d06,inset_0_1px_0_rgba(255,255,255,0.65)] active:translate-y-[2px] active:shadow-none transition-all"
              >
                <div className="w-7 h-7 rounded-lg bg-[#142211] text-[#d7ee96] flex items-center justify-center">
                  <Send className="w-3.5 h-3.5 stroke-[2.3]" />
                </div>
                <span className="text-[9.5px] font-bold tracking-wider">POST</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  fx.tap();
                  onOpenCapture();
                }}
                className="w-[74px] bg-[#d7ee96] hover:bg-[#edf7c8] text-[#142211] border-2 border-[#142211] rounded-xl py-2.5 flex flex-col items-center justify-center gap-1 cursor-pointer shadow-[0_2px_0_0_#070d06,inset_0_1px_0_rgba(255,255,255,0.65)] active:translate-y-[2px] active:shadow-none transition-all"
              >
                <div className="w-7 h-7 rounded-lg bg-[#142211] text-[#d7ee96] flex items-center justify-center">
                  <Camera className="w-3.5 h-3.5 stroke-[2.3]" />
                </div>
                <span className="text-[9.5px] font-bold tracking-wider">SCAN</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Floating Navigation (Active tab expands to show name) */}
      <div className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 flex items-end justify-center">
        <div className="pointer-events-auto w-fit max-w-full bg-[#142211]/60 p-[2px] pixel-pill-clip shadow-[0_12px_28px_rgba(0,0,0,0.45)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
          <div className="bg-[#7d9b3b]/65 p-[2px] pixel-pill-clip">
            <div
              className={`bg-[#1b2d16]/55 backdrop-blur-md pixel-pill-clip flex items-center justify-between gap-1.5 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                compact ? 'px-1.5 py-1' : 'px-2 py-1.5'
              }`}
            >
              {navBtn('encyclopedia', 'Guide', PixelBookIcon)}

              {navBtn('pokedex', 'Dex', PixelDexIcon)}

              {navBtn('feed', 'Home', PixelHomeIcon)}

              {/* Profile Avatar Button */}
              <button
                onClick={() => {
                  if (isMenuOpen && onCloseMenu) onCloseMenu();
                  setActiveTab('profile');
                }}
                title="Profile & Ranks"
                aria-label="Profile & Ranks"
                className={`flex-shrink-0 cursor-pointer flex items-center justify-center transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 whitespace-nowrap overflow-hidden ${
                  activeTab === 'profile'
                    ? `bg-[#d7ee96] text-[#142211] pixel-pill-clip shadow-[inset_0_-2px_0_0_#9bbc0f] gap-1.5 ${
                        compact ? 'h-8 pl-1 pr-2.5' : 'h-9 pl-1 pr-3'
                      }`
                    : `p-[2px] pixel-circle bg-[#7d9b3b] hover:bg-[#93b547] ${
                        compact ? 'w-8 h-8' : 'w-9 h-9'
                      }`
                }`}
              >
                <img
                  src={currentUser?.avatar_url || TRAINER_SPRITE_PRESETS[0].url}
                  alt="Profile"
                  className={`object-cover pixel-circle flex-shrink-0 ${
                    activeTab === 'profile'
                      ? (compact ? 'w-6 h-6 border border-[#142211]' : 'w-7 h-7 border border-[#142211]')
                      : 'w-full h-full'
                  }`}
                />
                {activeTab === 'profile' && (
                  <span
                    className={`font-bold tracking-wider uppercase leading-none ${
                      compact ? 'text-[8.5px]' : 'text-[9.5px]'
                    }`}
                  >
                    Profile
                  </span>
                )}
              </button>

              {/* Flush 8-Bit + Action Button (Most Right) */}
              <button
                onClick={onToggleMenu}
                className={`gb-pixel-scan-circle bg-[#d7ee96] p-[1.5px] pixel-circle flex-shrink-0 cursor-pointer group transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  compact ? 'w-8 h-8' : 'w-9 h-9'
                }`}
                title="Post or Scan"
                aria-label="Post or Scan"
              >
                <div
                  className={`w-full h-full pixel-circle flex items-center justify-center transition ${
                    isMenuOpen
                      ? 'bg-[#142211] text-[#d7ee96]'
                      : 'bg-[#7d9b3b] group-hover:bg-[#93b547] text-[#ecf7c6]'
                  }`}
                >
                  <PixelPlusIcon
                    className={`transition-transform duration-200 ${
                      compact ? 'w-3.5 h-3.5' : 'w-4 h-4'
                    } ${isMenuOpen ? 'rotate-45' : 'rotate-0'}`}
                  />
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
