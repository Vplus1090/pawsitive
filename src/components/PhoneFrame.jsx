import React, { useState } from 'react';
import { Monitor, Smartphone } from './PixelIcons';
import { PawCoinGlyph } from './BadgeGlyph';

export default function PhoneFrame({
  children,
  bottomNav,
  overlay,
  currentUser
}) {
  const [fullView, setFullView] = useState(() => {
    try {
      return localStorage.getItem('pawsitive_full_view') === '1';
    } catch {
      return false;
    }
  });

  const toggleFullView = () => {
    const next = !fullView;
    setFullView(next);
    try {
      localStorage.setItem('pawsitive_full_view', next ? '1' : '0');
    } catch {}
  };

  return (
    <div className="min-h-[100dvh] bg-[#e3f4ae] sm:bg-[#0c140a] flex flex-col items-center justify-center p-0 sm:py-4 sm:px-4 font-silkscreen select-none overflow-x-hidden">
      {/* Desktop Handheld / Full View Switcher */}
      <button
        onClick={toggleFullView}
        className="hidden sm:inline-flex fixed top-3 right-3 z-50 bg-[#142211] text-[#d7ee96] border-2 border-[#7d9b3b] rounded-xl px-2.5 py-1.5 text-[9px] items-center gap-1.5 cursor-pointer hover:brightness-110 transition shadow-lg"
        title={fullView ? 'Switch to Handheld Frame' : 'Switch to Full View'}
      >
        {fullView ? <Smartphone className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
        <span>{fullView ? 'HANDHELD' : 'FULL VIEW'}</span>
      </button>

      {/* Phone Bezel Container (or Expanded View on Desktop) */}
      <main className={`w-full flex justify-center transition-all ${fullView ? 'max-w-[560px]' : 'max-w-[396px]'}`}>
        <div
          className={`w-full ${currentUser ? 'bg-[#e3f4ae]' : 'bg-[#142211]'} flex flex-col relative overflow-hidden h-[100dvh] ${
            fullView
              ? 'sm:rounded-2xl sm:border-[3px] sm:border-[#2a3d24] sm:h-[calc(100vh-32px)]'
              : 'sm:rounded-[32px] sm:shadow-[0_24px_60px_rgba(0,0,0,0.85),0_0_0_8px_#0c140a] sm:border-[5px] sm:border-[#2a3d24] sm:h-[min(810px,calc(100vh-32px))]'
          }`}
        >
          {/* Top Bar (only when signed in, floating & transparent) */}
          {currentUser && (
            <div className="absolute top-0 inset-x-0 bg-transparent px-4 pt-[max(1.375rem,env(safe-area-inset-top))] pb-3.5 flex items-center justify-between pointer-events-none z-20">
              <img
                src="/icon-192.png"
                alt="Pawsitive"
                className="w-9 h-9 rounded-xl border-2 border-[#142211] shadow-[0_2px_0_0_rgba(20,34,17,0.3)] block pointer-events-auto"
              />

              <span className="h-9 bg-[#142211]/85 backdrop-blur-sm text-[#d7ee96] border-2 border-[#142211] rounded-xl px-3 text-[11px] font-bold inline-flex items-center gap-1.5 shadow-[0_2px_0_0_rgba(20,34,17,0.3)] leading-none pointer-events-auto">
                <PawCoinGlyph size={15} className="flex-shrink-0" />
                <span>{currentUser.paw_points ?? currentUser.points_total ?? 0}</span>
              </span>
            </div>
          )}

          {/* Screen Body */}
          <div className="flex-1 min-h-0 relative overflow-hidden flex flex-col bg-[#142211]">
            <div className="flex-1 min-h-0 flex flex-col relative z-0">
              {children}
            </div>
          </div>

          {/* Floating Nav + Full-Screen Overlays */}
          {bottomNav}
          {overlay}
        </div>
      </main>
    </div>
  );
}
