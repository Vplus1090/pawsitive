import React, { useState, useEffect, useRef } from 'react';
import { Eye, EyeOff, Upload, LogIn, UserPlus, AlertTriangle, Globe, MapPin } from 'lucide-react';
import { PixelAnimalSprite, PixelHabitatBg } from './PixelSprites';
import { TRAINER_SPRITE_PRESETS } from '../../shared/trainerSprites';
import { api } from '../api';
import { fx } from '../utils/retroFeedback';
import { compressImageFile } from '../utils/imageCompress';
import { requestCurrentLocation } from '../utils/geolocation';

export default function LoginPage({ onSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => localStorage.getItem('pawsitive_saved_email') || '');
  const [password, setPassword] = useState('');
  const [rememberLogin, setRememberLogin] = useState(true);
  const [location, setLocation] = useState('');
  const [homeCoords, setHomeCoords] = useState({ lat: null, lng: null });
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(TRAINER_SPRITE_PRESETS[0].url);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [googleClientId, setGoogleClientId] = useState(null);
  const [googleConfigLoaded, setGoogleConfigLoaded] = useState(false);
  const googleBtnRef = useRef(null);
  const onSuccessRef = useRef(onSuccess);
  onSuccessRef.current = onSuccess;

  useEffect(() => {
    let cancelled = false;
    api.getAuthConfig()
      .then((cfg) => {
        if (!cancelled) {
          setGoogleClientId(cfg?.googleClientId || null);
          setGoogleConfigLoaded(true);
        }
      })
      .catch(() => {
        if (!cancelled) setGoogleConfigLoaded(true);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;

    let cancelled = false;
    const renderGoogleButton = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          if (!response?.credential) return;
          setErrorMsg('');
          setIsSubmitting(true);
          try {
            const data = await api.loginWithGoogle(response.credential);
            fx.success();
            onSuccessRef.current?.(data.user);
          } catch (err) {
            fx.error();
            setErrorMsg(err.message || 'Google sign-in failed');
          } finally {
            setIsSubmitting(false);
          }
        }
      });

      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 310,
        shape: 'rectangular',
        text: 'continue_with'
      });
    };

    if (window.google?.accounts?.id) {
      renderGoogleButton();
      return () => { cancelled = true; };
    }

    const existingScript = document.querySelector('script[data-pawsitive-gsi="1"]');
    if (existingScript) {
      existingScript.addEventListener('load', renderGoogleButton);
      return () => {
        cancelled = true;
        existingScript.removeEventListener('load', renderGoogleButton);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.pawsitiveGsi = '1';
    script.onload = renderGoogleButton;
    document.head.appendChild(script);

    return () => {
      cancelled = true;
    };
  }, [googleClientId]);

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    fx.tap();
    try {
      const compressed = await compressImageFile(file, { maxWidth: 320, maxHeight: 320, quality: 0.8 });
      setAvatarUrl(compressed);
    } catch {
      setErrorMsg('Could not read avatar image.');
    }
  };

  const handleDetectLocation = async () => {
    fx.tap();
    setDetectingLoc(true);
    try {
      const loc = await requestCurrentLocation();
      setHomeCoords({ lat: loc.lat, lng: loc.lng });
      if (loc.locationName) setLocation(loc.locationName);
    } catch (err) {
      setErrorMsg(err.message || 'Could not detect location; enter your city manually.');
    } finally {
      setDetectingLoc(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (mode === 'login') {
      if (!email.trim() || !password) {
        fx.error();
        setErrorMsg('Enter registered email and password.');
        return;
      }
    } else {
      if (name.trim().length < 2) {
        fx.error();
        setErrorMsg('Name must be at least 2 characters.');
        return;
      }
      if (!email.includes('@')) {
        fx.error();
        setErrorMsg('Enter a valid email address.');
        return;
      }
      if (password.length < 8) {
        fx.error();
        setErrorMsg('Password must be at least 8 characters.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const data = mode === 'login'
        ? await api.login(email.trim(), password)
        : await api.register({
            name: name.trim(),
            email: email.trim(),
            password,
            location: location.trim(),
            home_lat: homeCoords.lat,
            home_lng: homeCoords.lng,
            avatarUrl
          });

      if (rememberLogin) {
        localStorage.setItem('pawsitive_saved_email', email.trim());
      } else {
        localStorage.removeItem('pawsitive_saved_email');
      }

      fx.success();
      if (onSuccess) onSuccess(data.user);
    } catch (err) {
      fx.error();
      setErrorMsg(err.message || (mode === 'login' ? 'Sign in failed' : 'Create account failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col font-silkscreen anim-tab-enter">
      {/* Upper Habitat Hero */}
      <div className="flex-1 min-h-[140px] bg-[#e3f4ae] px-4 pt-4 pb-5 relative overflow-hidden flex flex-col justify-between">
        <PixelHabitatBg className="absolute inset-0 w-full h-full pointer-events-none" />
        <div className="relative z-10 space-y-2 text-[#142211]">
          <span className="inline-flex items-center gap-1 bg-[#142211] text-[#d7ee96] px-2.5 py-0.5 rounded-lg text-[8px] font-bold">
            <Globe className="w-2.5 h-2.5" /> GLOBAL ANIMAL DEX
          </span>
          <h1 className="font-press-start text-base leading-snug text-[#142211]">
            TRAINER GATE
          </h1>
          <p className="text-xs font-pixelify text-[#22381c] leading-snug max-w-[240px]">
            Spot wildlife anywhere, help local animals, and earn verified PawPoints.
          </p>
        </div>

        <div className="relative z-10 flex items-end justify-end gap-2 pt-2">
          <PixelAnimalSprite species="Cat" className="w-16 h-16 flex-shrink-0 opacity-95 anim-sprite-idle" />
          <PixelAnimalSprite species="Dog" className="w-24 h-24 flex-shrink-0 anim-sprite-idle" />
        </div>
      </div>

      {/* Bottom Auth Sheet */}
      <div className="flex-shrink-0 max-h-[76%] flex flex-col bg-[#142211] pt-[2px] sheet-16bit-clip">
        <div className="flex-1 min-h-0 flex flex-col bg-[#7d9b3b] pt-[3px] sheet-16bit-clip">
          <div className="flex-1 min-h-0 flex flex-col bg-[#2b4220] pt-[3px] sheet-16bit-clip">
            <div className="flex-1 min-h-0 overflow-y-auto bg-[#142211] px-3 pt-4 pb-3 flex flex-col sheet-16bit-clip">
              <div className="gb-card p-3.5 space-y-3 anim-sheet-up">
                {/* Google Sign-In Block */}
                {googleClientId ? (
                  <div className="space-y-2">
                    <div ref={googleBtnRef} className="w-full flex justify-center min-h-[40px]" />
                    <div className="flex items-center gap-2 text-[8px] text-[#306230]">
                      <div className="flex-1 h-[1px] bg-[#9bbc0f]" />
                      <span>OR EMAIL</span>
                      <div className="flex-1 h-[1px] bg-[#9bbc0f]" />
                    </div>
                  </div>
                ) : googleConfigLoaded ? (
                  <div className="bg-[#edf7c8] border border-[#7d9b3b] rounded-xl px-2.5 py-1.5 text-[9px] text-[#306230] text-center font-pixelify">
                    Set <code className="font-bold">GOOGLE_CLIENT_ID</code> in <code className="font-bold">.env</code> to enable Google Sign-In
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => { fx.tap(); setMode('login'); setErrorMsg(''); }}
                    className={`py-2 text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      mode === 'login' ? 'gb-btn-dark' : 'gb-btn'
                    }`}
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>SIGN IN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { fx.tap(); setMode('register'); setErrorMsg(''); }}
                    className={`py-2 text-[10px] font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      mode === 'register' ? 'gb-btn-dark' : 'gb-btn'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>CREATE</span>
                  </button>
                </div>

                {errorMsg && (
                  <div className="bg-[#142211] border-2 border-[#7d9b3b] rounded-xl px-2.5 py-2 flex items-center gap-2 text-[9px] text-[#f7c873]">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span className="font-pixelify text-xs leading-tight">{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-2.5">
                  {mode === 'register' && (
                    <>
                      <div className="space-y-1">
                        <label className="text-[9px] text-[#142211] block">Trainer Sprite</label>
                        <div className="flex items-center gap-2">
                          {TRAINER_SPRITE_PRESETS.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => { fx.tap(); setAvatarUrl(preset.url); }}
                              title={preset.label}
                              className={`w-10 h-10 p-[2px] pixel-circle cursor-pointer transition ${
                                avatarUrl === preset.url ? 'bg-[#142211] scale-105' : 'bg-[#7d9b3b] opacity-80'
                              }`}
                            >
                              <img src={preset.url} alt={preset.label} className="w-full h-full object-cover pixel-circle" />
                            </button>
                          ))}
                          <label className="gb-btn px-2 py-1.5 text-[8px] cursor-pointer flex items-center gap-1 ml-auto">
                            <Upload className="w-3 h-3" />
                            <span>Photo</span>
                            <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
                          </label>
                        </div>
                      </div>

                      <div className="space-y-0.5">
                        <label className="text-[9px] text-[#142211] block">Full Name</label>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Enter your name"
                          className="gb-input w-full px-2.5 py-2 text-xs font-pixelify focus:outline-none"
                          required
                        />
                      </div>
                    </>
                  )}

                  <div className="space-y-0.5">
                    <label className="text-[9px] text-[#142211] block">Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="gb-input w-full px-2.5 py-2 text-xs font-pixelify focus:outline-none"
                      autoComplete="email"
                      required
                    />
                  </div>

                  <div className="space-y-0.5">
                    <label className="text-[9px] text-[#142211] block">Password</label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'login' ? 'Enter password' : 'Min 8 characters'}
                        className="gb-input w-full px-2.5 py-2 pr-9 text-xs font-pixelify focus:outline-none"
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => { fx.tap(); setShowPassword(p => !p); }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#306230] cursor-pointer"
                        aria-label="Toggle password"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {mode === 'register' && (
                    <div className="space-y-0.5">
                      <label className="text-[9px] text-[#142211] block">City / Area (optional)</label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          placeholder="e.g. Austin, London, Mumbai"
                          className="gb-input flex-1 px-2.5 py-2 text-xs font-pixelify focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleDetectLocation}
                          disabled={detectingLoc}
                          className="gb-btn px-2 py-2 text-[9px] flex items-center gap-1 cursor-pointer flex-shrink-0"
                          title="Detect my city"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>{detectingLoc ? '...' : 'GPS'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <label className="flex items-center gap-2 text-[9px] text-[#142211] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberLogin}
                      onChange={(e) => { fx.tap(); setRememberLogin(e.target.checked); }}
                      className="w-3.5 h-3.5 accent-[#142211] cursor-pointer"
                    />
                    <span>Remember email</span>
                  </label>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="gb-btn-dark w-full py-2.5 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmitting
                      ? 'VERIFYING...'
                      : (mode === 'login' ? 'ENTER PAWSITIVE' : 'CREATE TRAINER')}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
