import React from 'react';
import { X, Sparkles, AlertTriangle, CheckCircle2 } from './PixelIcons';

export default function ToastBanner({ toasts = [], onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div className="absolute top-14 left-3 right-3 z-[60] space-y-1.5 pointer-events-none font-silkscreen">
      {toasts.map((toast) => {
        const isError = toast.type === 'error';
        const isReward = toast.type === 'reward';
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto px-3 py-2 rounded-xl border-2 shadow-xl flex items-start gap-2 anim-pop-in ${
              isError
                ? 'bg-[#2a1212] border-[#f77373] text-[#ffd6d6]'
                : isReward
                  ? 'bg-[#142211] border-[#d7ee96] text-[#ecf7c6]'
                  : 'bg-[#d7ee96] border-[#142211] text-[#142211]'
            }`}
          >
            <div className="flex-shrink-0 mt-0.5">
              {isError ? (
                <AlertTriangle className="w-3.5 h-3.5 text-[#f77373]" />
              ) : isReward ? (
                <Sparkles className="w-3.5 h-3.5 text-[#d7ee96]" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#306230]" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              {toast.title && (
                <p className="text-[10px] font-bold leading-tight truncate">{toast.title}</p>
              )}
              {toast.message && (
                <p className="text-[10px] font-pixelify leading-snug opacity-95">{toast.message}</p>
              )}
            </div>
            <button
              onClick={() => onDismiss && onDismiss(toast.id)}
              className="opacity-70 hover:opacity-100 cursor-pointer flex-shrink-0"
              aria-label="Dismiss"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
