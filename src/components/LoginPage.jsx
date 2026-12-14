import React, { useState, useEffect, useRef } from 'react';
import { AlertTriangle, Globe, Camera, Radar, Sparkles } from 'lucide-react';
import { PixelAnimalSprite, PixelHabitatBg } from './PixelSprites';
import { api } from '../api';
import { fx } from '../utils/retroFeedback';

function PixelGoogleIcon({ className = 'w-4 h-4' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      <rect x="5" y="1" width="6" height="2" fill="#d7ee96" />
      <rect x="3" y="3" width="2" height="2" fill="#d7ee96" />
      <rect x="11" y="3" width="2" height="2" fill="#d7ee96" />
      <rect x="1" y="5" width="2" height="6" fill="#d7ee96" />
      <rect x="3" y="11" width="2" height="2" fill="#d7ee96" />
      <rect x="5" y="13" width="6" height="2" fill="#d7ee96" />
      <rect x="11" y="11" width="2" height="2" fill="#d7ee96" />
      <rect x="13" y="7" width="2" height="4" fill="#d7ee96" />
      <rect x="8" y="7" width="5" height="2" fill="#edf7c8" />
    </svg>
  );
}

export default function LoginPage({ onSuccess }) {
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [googleClientId, setGoogleClientId] = useState(null);
  const [gsiReady, setGsiReady] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);

  const tokenClientRef = useRef(null);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  useEffect(() => {
    let cancelled = false;
    api.getAuthConfig()
      .then((cfg) => {
        if (!cancelled) {
          setGoogleClientId(cfg?.googleClientId || null);
          setConfigLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setConfigLoaded(true);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!googleClientId) return;

    let cancelled = false;
    const initTokenClient = () => {
      if (cancelled || !window.google?.accounts?.oauth2) return;
      tokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: 'openid email profile',
        callback: async (tokenResponse) => {
          if (tokenResponse?.error || !tokenResponse?.access_token) {
            setIsSubmitting(false);
            if (tokenResponse?.error && tokenResponse.error !== 'popup_closed_by_user') {
              fx.error();
              setErrorMsg(tokenResponse.error_description || 'Google sign-in was cancelled.');
            }
            return;
          }

          try {
            const data = await api.loginWithGoogle({ access_token: tokenResponse.access_token });
            fx.success();
            onSuccessRef.current?.(data.user);
          } catch (err) {
            fx.error();
            setErrorMsg(err.message || 'Google sign-in failed');
          } finally {
            setIsSubmitting(false);
          }
        },
        error_callback: () => {
          setIsSubmitting(false);
          fx.error();
          setErrorMsg('Popup closed or blocked. Please allow popups and try again.');
        }
      });
      setGsiReady(true);
    };

    if (window.google?.accounts?.oauth2) {
      initTokenClient();
      return () => { cancelled = true; };
    }

    const existingScript = document.querySelector('script[data-pawsitive-gsi="1"]');
    if (existingScript) {
      existingScript.addEventListener('load', initTokenClient);
      return () => {
        cancelled = true;
        existingScript.removeEventListener('load', initTokenClient);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.pawsitiveGsi = '1';
    script.onload = initTokenClient;
    script.onerror = () => {
      if (!cancelled) setErrorMsg('Could not load Google Sign-In script.');
    };
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [googleClientId]);

  const handleGoogleSignIn = () => {
    setErrorMsg('');
    fx.tap();
    if (!tokenClientRef.current) {
      fx.error();
      setErrorMsg('Google Sign-In is still initializing. Please try again in a moment.');
      return;
    }
    setIsSubmitting(true);
    tokenClientRef.current.requestAccessToken({ prompt: 'select_account' });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col font-silkscreen anim-tab-enter">
      {/* Upper Habitat Hero */}
      <div className="flex-1 min-h-[180px] bg-[#e3f4ae] px-4 pt-5 pb-6 relative overflow-hidden flex flex-col justify-between">
        <PixelHabitatBg className="absolute inset-0 w-full h-full pointer-events-none" />
        <div className="relative z-10 space-y-2.5 text-[#142211]">
          <span className="inline-flex items-center gap-1 bg-[#142211] text-[#d7ee96] px-2.5 py-0.5 rounded-lg text-[8px] font-bold">
            <Globe className="w-2.5 h-2.5" /> GLOBAL ANIMAL DEX
          </span>
          <h1 className="font-press-start text-lg leading-snug text-[#142211]">
            TRAINER GATE
          </h1>
          <p className="text-xs font-pixelify text-[#22381c] leading-snug max-w-[250px]">
            Spot wildlife anywhere, coordinate local care, and earn verified PawPoints.
          </p>
        </div>

        <div className="relative z-10 flex items-end justify-end gap-2 pt-4">
          <PixelAnimalSprite species="Cat" className="w-20 h-20 flex-shrink-0 opacity-95 anim-sprite-idle" />
          <PixelAnimalSprite species="Dog" className="w-28 h-28 flex-shrink-0 anim-sprite-idle" />
        </div>
      </div>

      {/* Bottom 16-Bit Beveled Auth Sheet */}
      <div className="flex-shrink-0 flex flex-col bg-[#142211] pt-[2px] sheet-16bit-clip">
        <div className="flex flex-col bg-[#7d9b3b] pt-[3px] sheet-16bit-clip">
          <div className="flex flex-col bg-[#2b4220] pt-[3px] sheet-16bit-clip">
            <div className="bg-[#142211] px-3 pt-4 pb-5 flex flex-col sheet-16bit-clip">
              <div className="gb-card p-4 space-y-3.5 anim-sheet-up">
                {/* 3-Chip 8-Bit Highlight Strip */}
                <div className="grid grid-cols-3 gap-1.5 text-[8px] text-[#142211]">
                  <div className="gb-input py-1.5 px-1 flex flex-col items-center gap-1 text-center">
                    <Camera className="w-3.5 h-3.5 text-[#306230]" />
                    <span>SCAN DEX</span>
                  </div>
                  <div className="gb-input py-1.5 px-1 flex flex-col items-center gap-1 text-center">
                    <Radar className="w-3.5 h-3.5 text-[#306230]" />
                    <span>AID FEED</span>
                  </div>
                  <div className="gb-input py-1.5 px-1 flex flex-col items-center gap-1 text-center">
                    <Sparkles className="w-3.5 h-3.5 text-[#306230]" />
                    <span>EARN PAW</span>
                  </div>
                </div>

                {errorMsg && (
                  <div className="bg-[#142211] border-2 border-[#7d9b3b] rounded-xl px-2.5 py-2 flex items-center gap-2 text-[9px] text-[#f7c873]">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span className="font-pixelify text-xs leading-tight">{errorMsg}</span>
                  </div>
                )}

                {!configLoaded ? (
                  <div className="gb-btn-dark w-full py-3 text-[10px] text-center opacity-70">
                    CONNECTING...
                  </div>
                ) : !googleClientId ? (
                  <div className="bg-[#142211] border-2 border-[#7d9b3b] rounded-xl px-3 py-2.5 text-[9px] text-[#f7c873] text-center font-pixelify">
                    Google Sign-In is not configured on the server (`GOOGLE_CLIENT_ID` missing).
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={isSubmitting || !gsiReady}
                    className="gb-btn-dark w-full py-3 px-4 text-[11px] font-bold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-55 hover:brightness-110 transition"
                  >
                    <PixelGoogleIcon className="w-4 h-4 flex-shrink-0" />
                    <span>
                      {isSubmitting
                        ? 'SIGNING IN...'
                        : (!gsiReady ? 'LOADING GOOGLE...' : 'CONTINUE WITH GOOGLE')}
                    </span>
                  </button>
                )}

                <p className="text-[9px] text-[#306230] text-center font-pixelify">
                  One-tap Google access · Instant trainer card
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
