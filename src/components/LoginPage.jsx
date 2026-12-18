import React, { useState, useEffect, useRef } from 'react';
import { AlertTriangle } from './PixelIcons';
import { PixelAnimalSprite } from './PixelSprites';
import { api } from '../api';
import { fx } from '../utils/retroFeedback';

function PixelTitleScene({ className = '' }) {
  return (
    <svg
      viewBox="0 0 160 190"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      className={className}
      aria-hidden="true"
    >
      {/* Sky gradient bands */}
      <rect x="0" y="0" width="160" height="48" fill="#e3f4ae" />
      <rect x="0" y="48" width="160" height="36" fill="#d9ef9c" />
      <rect x="0" y="84" width="160" height="24" fill="#cfe98c" />

      {/* Pixel Sun */}
      <rect x="122" y="14" width="16" height="16" fill="#edf7c8" />
      <rect x="124" y="12" width="12" height="20" fill="#edf7c8" />
      <rect x="120" y="16" width="20" height="12" fill="#edf7c8" />
      <rect x="125" y="17" width="10" height="10" fill="#f7e38d" />

      {/* Clouds */}
      <rect x="12" y="20" width="22" height="4" fill="#f2fade" />
      <rect x="16" y="17" width="14" height="3" fill="#f2fade" />
      <rect x="10" y="22" width="26" height="2" fill="#f2fade" />

      <rect x="64" y="54" width="24" height="4" fill="#f2fade" />
      <rect x="69" y="51" width="14" height="3" fill="#f2fade" />
      <rect x="61" y="56" width="30" height="2" fill="#f2fade" />

      <rect x="118" y="42" width="18" height="3" fill="#f2fade" />
      <rect x="122" y="40" width="10" height="2" fill="#f2fade" />

      {/* Distant Rolling Hills */}
      <rect x="0" y="96" width="160" height="24" fill="#c2df7b" />
      <rect x="6" y="90" width="44" height="6" fill="#c2df7b" />
      <rect x="16" y="86" width="24" height="4" fill="#c2df7b" />
      <rect x="92" y="88" width="58" height="8" fill="#c2df7b" />
      <rect x="108" y="83" width="28" height="5" fill="#c2df7b" />

      {/* Midground Ridge */}
      <rect x="0" y="112" width="160" height="20" fill="#b4d569" />
      <rect x="44" y="106" width="56" height="6" fill="#b4d569" />
      <rect x="58" y="102" width="28" height="4" fill="#b4d569" />

      {/* Left Pixel Tree */}
      <rect x="14" y="104" width="4" height="16" fill="#5b6e30" />
      <rect x="8" y="94" width="16" height="10" fill="#7d9b3b" />
      <rect x="10" y="88" width="12" height="6" fill="#7d9b3b" />
      <rect x="12" y="85" width="8" height="3" fill="#95b54b" />
      <rect x="10" y="91" width="8" height="4" fill="#95b54b" />

      {/* Left Small Bush */}
      <rect x="28" y="114" width="14" height="6" fill="#7d9b3b" />
      <rect x="31" y="111" width="8" height="3" fill="#95b54b" />

      {/* Right Pixel Tree */}
      <rect x="140" y="100" width="4" height="18" fill="#5b6e30" />
      <rect x="133" y="88" width="18" height="12" fill="#7d9b3b" />
      <rect x="136" y="82" width="12" height="6" fill="#7d9b3b" />
      <rect x="138" y="79" width="8" height="3" fill="#95b54b" />
      <rect x="135" y="86" width="8" height="4" fill="#95b54b" />

      {/* Right Small Bush */}
      <rect x="118" y="113" width="14" height="6" fill="#7d9b3b" />
      <rect x="121" y="110" width="8" height="3" fill="#95b54b" />

      {/* Foreground Meadow */}
      <rect x="0" y="120" width="160" height="3" fill="#9ec052" />
      <rect x="0" y="123" width="160" height="67" fill="#c1de79" />

      {/* Grass Tufts */}
      <rect x="12" y="132" width="2" height="3" fill="#9ec052" />
      <rect x="15" y="133" width="2" height="2" fill="#9ec052" />
      <rect x="46" y="128" width="2" height="3" fill="#9ec052" />
      <rect x="49" y="129" width="2" height="2" fill="#9ec052" />
      <rect x="106" y="127" width="2" height="3" fill="#9ec052" />
      <rect x="138" y="136" width="2" height="3" fill="#9ec052" />
      <rect x="141" y="137" width="2" height="2" fill="#9ec052" />
      <rect x="26" y="164" width="3" height="2" fill="#add05c" />
      <rect x="128" y="168" width="4" height="2" fill="#add05c" />
      <rect x="78" y="176" width="5" height="2" fill="#add05c" />

      {/* Pixel Wildflowers */}
      <rect x="22" y="146" width="2" height="2" fill="#f7e38d" />
      <rect x="22" y="148" width="2" height="2" fill="#7d9b3b" />

      <rect x="54" y="152" width="2" height="2" fill="#edf7c8" />
      <rect x="54" y="154" width="2" height="2" fill="#7d9b3b" />

      <rect x="114" y="144" width="2" height="2" fill="#f7e38d" />
      <rect x="114" y="146" width="2" height="2" fill="#7d9b3b" />

      <rect x="144" y="156" width="2" height="2" fill="#edf7c8" />
      <rect x="144" y="158" width="2" height="2" fill="#7d9b3b" />
    </svg>
  );
}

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
      <div className="flex-1 min-h-[240px] bg-[#e3f4ae] px-5 pt-[max(3.25rem,env(safe-area-inset-top))] pb-9 relative overflow-hidden flex flex-col justify-between">
        <PixelTitleScene className="absolute inset-0 w-full h-full pointer-events-none" />

        {/* Title Lockup */}
        <div className="relative z-10 flex flex-col items-center text-center mt-1 space-y-5">
          <div className="p-[3px] bg-[#edf7c8] rounded-[20px] border-2 border-[#142211] shadow-[0_4px_0_0_rgba(20,34,17,0.35)]">
            <img
              src="/icon-192.png"
              alt="Pawsitive"
              className="w-16 h-16 rounded-[15px] block border-2 border-[#142211]"
            />
          </div>
          <div className="space-y-2.5">
            <h1 className="font-press-start text-[24px] leading-none text-[#142211] tracking-wider drop-shadow-[0_2px_0_#edf7c8]">
              PAWSITIVE
            </h1>
            <p className="inline-block bg-[#edf7c8]/85 border border-[#142211]/25 px-3 py-0.5 rounded-full text-[13px] font-pixelify font-bold text-[#1f3618] tracking-wide shadow-sm">
              Spot · Care · Earn
            </p>
          </div>
        </div>

        {/* Midground Flying Critter */}
        <div className="relative z-10 flex justify-center -my-2">
          <div className="translate-x-14 -translate-y-2">
            <PixelAnimalSprite
              species="Butterfly"
              className="w-10 h-10 anim-sprite-idle [animation-delay:200ms]"
            />
          </div>
        </div>

        {/* Foreground Meadow Companions */}
        <div className="relative z-10 flex items-end justify-center gap-3 pb-1">
          <div className="flex flex-col items-center -mr-1">
            <PixelAnimalSprite
              species="Rabbit"
              className="w-16 h-16 flex-shrink-0 anim-sprite-idle [animation-delay:650ms]"
            />
            <div className="w-10 h-1.5 bg-[#142211]/18 rounded-full -mt-1 blur-[0.5px]" />
          </div>
          <div className="flex flex-col items-center">
            <PixelAnimalSprite
              species="Cat"
              className="w-22 h-22 flex-shrink-0 anim-sprite-idle"
            />
            <div className="w-14 h-1.5 bg-[#142211]/18 rounded-full -mt-1 blur-[0.5px]" />
          </div>
          <div className="flex flex-col items-center">
            <PixelAnimalSprite
              species="Dog"
              className="w-28 h-28 flex-shrink-0 anim-sprite-idle [animation-delay:400ms]"
            />
            <div className="w-18 h-2 bg-[#142211]/18 rounded-full -mt-1 blur-[0.5px]" />
          </div>
        </div>
      </div>

      {/* Bottom 16-Bit Beveled Auth Sheet */}
      <div className="flex-shrink-0 -mt-5 relative z-10 flex flex-col bg-[#142211] pt-[2px] sheet-16bit-clip">
        <div className="flex flex-col bg-[#7d9b3b] pt-[3px] sheet-16bit-clip">
          <div className="flex flex-col bg-[#2b4220] pt-[3px] sheet-16bit-clip">
            <div className="bg-[#142211] px-3.5 pt-4 pb-5 flex flex-col sheet-16bit-clip">
              <div className="gb-card gb-card-textured p-3.5 space-y-2.5 anim-sheet-up">
                <div className="flex items-center justify-center gap-2 text-[8px] font-bold tracking-widest text-[#2d5824]">
                  <span className="h-[1px] flex-1 bg-[#142211]/15" />
                  <span>SIGN IN TO PLAY</span>
                  <span className="h-[1px] flex-1 bg-[#142211]/15" />
                </div>

                {errorMsg && (
                  <div className="bg-[#142211] border-2 border-[#7d9b3b] rounded-xl px-2.5 py-2 flex items-center gap-2 text-[9px] text-[#f7c873]">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span className="font-pixelify text-xs leading-tight">{errorMsg}</span>
                  </div>
                )}

                {!configLoaded ? (
                  <div className="gb-btn-dark w-full py-3.5 font-pixelify font-bold text-[15px] tracking-wider text-center opacity-70">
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
                    className="gb-btn-dark w-full py-3.5 px-4 font-pixelify font-bold text-[15px] tracking-wider flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-55 hover:brightness-110 transition"
                  >
                    <PixelGoogleIcon className="w-4 h-4 flex-shrink-0" />
                    <span>
                      {isSubmitting
                        ? 'SIGNING IN...'
                        : (!gsiReady ? 'LOADING GOOGLE...' : 'CONTINUE WITH GOOGLE')}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
