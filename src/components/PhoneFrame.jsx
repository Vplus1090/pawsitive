import React, { useState } from 'react';
import { Lock, Monitor, Smartphone } from 'lucide-react';
import { TRAINER_SPRITE_PRESETS } from '../../shared/trainerSprites';

export default function PhoneFrame({
  children,
  bottomNav,
  overlay,
  currentUser,
  onOpenSetup,
  activeTab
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
          className={`w-full bg-[#e3f4ae] flex flex-col relative overflow-hidden h-[100dvh] ${
            fullView
              ? 'sm:rounded-2xl sm:border-[3px] sm:border-[#2a3d24] sm:h-[calc(100vh-32px)]'
              : 'sm:rounded-[32px] sm:shadow-[0_24px_60px_rgba(0,0,0,0.85),0_0_0_8px_#0c140a] sm:border-[5px] sm:border-[#2a3d24] sm:h-[min(810px,calc(100vh-32px))]'
          }`}
        >
          {/* Top Bar */}
          <div className="bg-[#e3f4ae] px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between flex-shrink-0 z-20">
            <span className="font-press-start text-[#142211] text-sm tracking-wide">
              PAWSITIVE
            </span>

            {currentUser ? (
              <div className="flex items-center gap-2.5">
                <span className="bg-[#142211] text-[#d7ee96] rounded-lg px-2 py-0.5 text-[10px] font-bold">
                  {currentUser.paw_points ?? currentUser.points_total ?? 0} PAW
                </span>
                <button
                  onClick={onOpenSetup}
                  className={`w-10 h-10 p-[2px] pixel-circle flex-shrink-0 cursor-pointer transition hover:scale-105 ${
                    activeTab === 'profile' ? 'bg-[#ecf7c6]' : 'bg-[#142211]'
                  }`}
                  title="Open Profile & Settings"
                >
                  <img
                    src={currentUser.avatar_url || TRAINER_SPRITE_PRESETS[0].url}
                    alt="User"
                    className="w-full h-full object-cover pixel-circle"
                  />
                </button>
              </div>
            ) : (
              <span className="bg-[#142211] text-[#d7ee96] rounded-lg px-2 py-0.5 text-[10px] font-bold inline-flex items-center gap-1">
                <Lock className="w-3 h-3" /> SIGN IN
              </span>
            )}
          </div>

          {/* Screen Body */}
          <div className="flex-1 min-h-0 relative overflow-hidden flex flex-col bg-[#e3f4ae]">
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
