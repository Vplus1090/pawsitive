import React, { useState, useEffect } from 'react';
import { Upload, RefreshCw, MapPin, AlertTriangle, Sparkles, Camera } from './PixelIcons';
import confetti from 'canvas-confetti';
import { api } from '../api';
import { PawCoinGlyph, PixelArrowDown } from './BadgeGlyph';
import { getScanPawPoints } from '../../shared/pawPoints';
import { fx, createSwipeDownHandlers } from '../utils/retroFeedback';
import { compressImageFile } from '../utils/imageCompress';
import { requestCurrentLocation } from '../utils/geolocation';

export default function CaptureModal({
  isOpen,
  onClose,
  onCaptured,
  speciesList = [],
  userLocation,
  onLocationResolved,
  notify
}) {
  const [photoUrl, setPhotoUrl] = useState('');
  const [nickname, setNickname] = useState('');
  const [selectedSpeciesId, setSelectedSpeciesId] = useState('');
  const [locationName, setLocationName] = useState('');
  const [coords, setCoords] = useState({ lat: null, lng: null });
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [autoLocStatus, setAutoLocStatus] = useState(''); // '' | 'detecting' | 'auto' | 'manual'
  const [isClassifying, setIsClassifying] = useState(false);
  const [prediction, setPrediction] = useState(null);
  const [pokedexBySpecies, setPokedexBySpecies] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const matchSpeciesIdFromResult = (result) => {
    if (result?.species_id) return String(result.species_id);
    const predName = String(result?.predicted_species || '').trim().toLowerCase();
    if (!predName || predName === 'unknown' || predName === 'animal') return '';
    const exact = speciesList.find((s) => s.name.toLowerCase() === predName);
    if (exact) return String(exact.species_id);
    const partial = speciesList.find(
      (s) => s.name.toLowerCase().includes(predName) || predName.includes(s.name.toLowerCase())
    );
    return partial ? String(partial.species_id) : '';
  };

  const runAiClassification = async (url, hint = '') => {
    if (!url) return;
    setIsClassifying(true);
    setPrediction(null);
    try {
      const result = await api.classifySpecies(hint, '', url);
      setPrediction(result);
      const matchedId = matchSpeciesIdFromResult(result);
      if (matchedId) {
        setSelectedSpeciesId(matchedId);
      }
    } catch (err) {
      if (err?.status === 422 && err?.data?.moderation?.flagged) {
        fx.error();
        setPhotoUrl('');
        setPrediction(null);
        setSelectedSpeciesId('');
        notify?.({
          type: 'error',
          title: 'Image Blocked',
          message: err.message || 'This image violates our community safety guidelines.'
        });
      } else {
        console.error('Classification error:', err);
        notify?.({ type: 'error', title: 'Classifier Error', message: err.message || 'Could not classify image' });
      }
    } finally {
      setIsClassifying(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    setPhotoUrl('');
    setNickname('');
    setPrediction(null);
    setSelectedSpeciesId('');
    setLocationName(userLocation?.locationName || '');
    setCoords({ lat: userLocation?.lat ?? null, lng: userLocation?.lng ?? null });
    setAutoLocStatus(userLocation?.locationName ? 'auto' : '');

    api.getPokedex().then((data) => {
      if (cancelled) return;
      const map = {};
      (data?.pokedex || []).forEach((s) => {
        map[s.species_id] = s;
      });
      setPokedexBySpecies(map);
    }).catch(() => {});

    // Auto-catch GPS location when opening the scanner
    if (!userLocation?.locationName || userLocation?.lat == null) {
      setDetectingLoc(true);
      setAutoLocStatus('detecting');
      requestCurrentLocation()
        .then((loc) => {
          if (cancelled) return;
          setCoords({ lat: loc.lat, lng: loc.lng });
          if (loc.locationName) {
            setLocationName(loc.locationName);
            setAutoLocStatus('auto');
          } else {
            setAutoLocStatus('');
          }
          onLocationResolved?.(loc);
        })
        .catch(() => {
          if (cancelled) return;
          setAutoLocStatus('');
        })
        .finally(() => {
          if (!cancelled) setDetectingLoc(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const selectedSpeciesObj = speciesList.find((s) => String(s.species_id) === String(selectedSpeciesId));
  const existingSpecies = selectedSpeciesId ? pokedexBySpecies[Number(selectedSpeciesId)] : null;
  const isNewAnimal = !existingSpecies || !existingSpecies.isCaptured;
  const rarity = selectedSpeciesObj?.rarity || existingSpecies?.rarity || prediction?.rarity || 'common';
  const currentLevel = existingSpecies?.level || 0;
  const nextScans = (existingSpecies?.captureCount || 0) + 1;
  const nextLevel = Math.min(50, Math.ceil(nextScans / 2));
  const pawGain = getScanPawPoints(isNewAnimal, rarity);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    fx.scanTick();
    try {
      const compressed = await compressImageFile(file);
      setPhotoUrl(compressed);
      runAiClassification(compressed, file.name);
    } catch {
      notify?.({ type: 'error', title: 'Photo Error', message: 'Could not process selected photo.' });
    }
  };

  const handleDetectGps = async () => {
    fx.tap();
    setDetectingLoc(true);
    setAutoLocStatus('detecting');
    try {
      const loc = await requestCurrentLocation();
      setCoords({ lat: loc.lat, lng: loc.lng });
      if (loc.locationName) {
        setLocationName(loc.locationName);
        setAutoLocStatus('auto');
      } else {
        setAutoLocStatus('');
      }
      onLocationResolved?.(loc);
    } catch (err) {
      setAutoLocStatus('');
      notify?.({ type: 'error', title: 'GPS Unavailable', message: err.message || 'Enter city/area manually.' });
    } finally {
      setDetectingLoc(false);
    }
  };

  const handleCaptureSubmit = async () => {
    if (!photoUrl) {
      fx.error();
      notify?.({ type: 'error', title: 'Photo Required', message: 'Snap or upload an animal photo first.' });
      return;
    }
    if (!selectedSpeciesId) {
      fx.error();
      notify?.({ type: 'error', title: 'Species Required', message: 'Confirm the animal species.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await api.captureAnimal({
        nickname: nickname.trim() || undefined,
        species_id: Number(selectedSpeciesId),
        photo_url: photoUrl,
        latitude: coords.lat,
        longitude: coords.lng,
        location_name: locationName.trim(),
        predicted_species: prediction?.predicted_species || selectedSpeciesObj?.name || 'Animal',
        confidence: prediction?.confidence || 0.9
      });

      fx.success();
      confetti({ particleCount: 60, spread: 60, origin: { y: 0.6 } });
      if (onCaptured) {
        onCaptured(result);
      } else {
        onClose();
      }
    } catch (err) {
      fx.error();
      notify?.({ type: 'error', title: 'Scan Blocked', message: err.message || 'Capture failed' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const swipeHandlers = createSwipeDownHandlers(onClose);

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="absolute inset-0 bg-black/75 z-50 flex items-end justify-center p-2.5 pb-3 font-silkscreen anim-backdrop-in"
    >
      <div className="gb-card gb-card-textured w-full flex flex-col max-h-[90%] overflow-hidden p-4 space-y-3 relative anim-sheet-up">
        {/* Top Accent Ribbon */}
        <div {...swipeHandlers} className="absolute top-0 inset-x-0 h-1.5 bg-[#7d9b3b]/60 border-b border-[#142211]/20 touch-pan-y" />

        <div className="overflow-y-auto space-y-3 pr-0.5 pt-0.5">
          {/* Camera / Photo Viewfinder */}
          <div className="relative aspect-video rounded-2xl border-2 border-[#142211] overflow-hidden bg-[#142211] shadow-[inset_0_2px_10px_rgba(0,0,0,0.45),0_2px_0_0_rgba(20,34,17,0.25)]">
            {photoUrl ? (
              <img src={photoUrl} alt="Capture" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-[#d7ee96] p-4 text-center relative">
                {/* Viewfinder Corner Brackets */}
                <span className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-[#9bbc0f]/75 rounded-tl-sm pointer-events-none" />
                <span className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-[#9bbc0f]/75 rounded-tr-sm pointer-events-none" />
                <span className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-[#9bbc0f]/75 rounded-bl-sm pointer-events-none" />
                <span className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-[#9bbc0f]/75 rounded-br-sm pointer-events-none" />

                <div className="flex items-center gap-2.5">
                  <label className="bg-[#1f3319] hover:bg-[#2a4522] border-2 border-[#7d9b3b] text-[#ecf7c6] rounded-xl px-4 py-2.5 flex flex-col items-center gap-1.5 cursor-pointer transition-all active:scale-95 shadow-sm">
                    <Camera className="w-5 h-5 text-[#d7ee96] stroke-[2.2]" />
                    <span className="text-[9px] font-bold tracking-wider">CAMERA</span>
                    <input type="file" accept="image/*" capture="environment" onChange={handleFileUpload} className="hidden" />
                  </label>

                  <label className="bg-[#1f3319] hover:bg-[#2a4522] border-2 border-[#7d9b3b] text-[#ecf7c6] rounded-xl px-4 py-2.5 flex flex-col items-center gap-1.5 cursor-pointer transition-all active:scale-95 shadow-sm">
                    <Upload className="w-5 h-5 text-[#d7ee96] stroke-[2.2]" />
                    <span className="text-[9px] font-bold tracking-wider">UPLOAD</span>
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>

                <span className="block text-[9px] font-pixelify text-[#9bbc0f]">
                  Snap a photo or choose from gallery
                </span>
              </div>
            )}
            {isClassifying && (
              <div className="absolute inset-0 bg-[#142211]/85 flex items-center justify-center overflow-hidden">
                <div className="absolute inset-x-0 h-5 bg-[#9bbc0f]/35 anim-radar-sweep pointer-events-none" />
                <span className="relative z-10 text-[10px] text-[#d7ee96] font-bold tracking-wide">
                  SCANNING WITH VISION AI...
                </span>
              </div>
            )}
          </div>

          {photoUrl && (
            <div className="grid grid-cols-3 gap-1.5">
              <label className="gb-btn w-full py-1.5 px-2 text-[9px] font-bold cursor-pointer flex items-center justify-center gap-1">
                <Camera className="w-3.5 h-3.5" />
                <span>CAMERA</span>
                <input type="file" accept="image/*" capture="environment" onChange={handleFileUpload} className="hidden" />
              </label>
              <label className="gb-btn w-full py-1.5 px-2 text-[9px] font-bold cursor-pointer flex items-center justify-center gap-1">
                <Upload className="w-3.5 h-3.5" />
                <span>UPLOAD</span>
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
              <button
                type="button"
                disabled={isClassifying}
                onClick={() => {
                  fx.scanTick();
                  runAiClassification(photoUrl);
                }}
                className="gb-btn w-full py-1.5 px-2 text-[9px] font-bold cursor-pointer flex items-center justify-center gap-1 disabled:opacity-50"
              >
                <Sparkles className={`w-3.5 h-3.5 ${isClassifying ? 'animate-pulse' : ''}`} />
                <span>{isClassifying ? 'SCAN...' : 'AI SCAN'}</span>
              </button>
            </div>
          )}

          {/* Vision AI / Heuristic Result */}
          {prediction && !isClassifying && (
            <div className="space-y-1.5">
              {prediction.is_animal === false && (
                <div className="bg-[#2a1212] border-2 border-[#f77373] rounded-xl px-2.5 py-1.5 flex items-center gap-2 text-[9px] text-[#ffd6d6]">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span>No clear animal detected — pick species manually if needed.</span>
                </div>
              )}

              {prediction.is_dangerous && (
                <div className="bg-[#2a1a08] border-2 border-[#f7c873] rounded-xl px-2.5 py-1.5 flex items-center gap-2 text-[9px] text-[#f7c873]">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="font-pixelify text-xs">{prediction.welfare_tip}</span>
                </div>
              )}

              <div className="gb-pill-track h-6 flex items-center justify-between px-2.5 text-[9px]">
                <div
                  className="absolute inset-y-0 left-0 bg-[#7d9b3b]"
                  style={{ width: `${Math.round((prediction.confidence || 0.35) * 100)}%` }}
                />
                <span className="relative z-10 text-[#ecf7c6] flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5" />
                  {prediction.ai_mode === 'gemini_vision' ? 'Gemini' : 'Hint'}: {prediction.predicted_species}
                </span>
                <span className="relative z-10 text-[#142211] font-bold">
                  {prediction.needs_manual_confirm ? 'CONFIRM' : `${Math.round(prediction.confidence * 100)}%`}
                </span>
              </div>

              {prediction.welfare_tip && !prediction.is_dangerous && (
                <p className="text-[10px] font-pixelify text-[#22381c] bg-[#edf7c8] border border-[#142211] rounded-lg px-2.5 py-1.5">
                  {prediction.welfare_tip}
                </p>
              )}
            </div>
          )}

          {selectedSpeciesId && (
            <div className="gb-panel-dark px-2.5 py-1.5 flex items-center justify-between text-[9px]">
              <span className="text-[#d7ee96] font-bold uppercase">
                {isNewAnimal
                  ? `NEW ${rarity}! · LV.${nextLevel}`
                  : `${rarity} · LV.${currentLevel}->${nextLevel}`}
              </span>
              <span className="text-[#ecf7c6]">+{pawGain} PAW</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[7.5px] font-bold tracking-wider uppercase text-[#2d5824] flex items-center justify-between gap-1">
                <span>Species</span>
                {isClassifying ? (
                  <span className="text-[6.5px] text-[#306230] animate-pulse">AI SCAN...</span>
                ) : prediction?.predicted_species ? (
                  <span className="text-[6.5px] bg-[#142211] text-[#d7ee96] px-1 py-0.2 rounded">AI</span>
                ) : null}
              </label>
              <div className="relative">
                <select
                  value={selectedSpeciesId}
                  onChange={(e) => setSelectedSpeciesId(e.target.value)}
                  className="gb-input appearance-none w-full pl-2.5 pr-6 py-2 text-[10px] font-pixelify font-semibold cursor-pointer"
                >
                  <option value="" disabled>
                    {isClassifying ? 'Recognizing...' : 'Select species'}
                  </option>
                  {speciesList.map((sp) => (
                    <option key={sp.species_id} value={sp.species_id}>
                      {sp.name} ({sp.rarity || 'common'})
                    </option>
                  ))}
                </select>
                <PixelArrowDown
                  size={8}
                  className="text-[#142211] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-[7.5px] font-bold tracking-wider uppercase text-[#2d5824] block">
                Nickname <span className="text-[#5b7a2c]">(opt)</span>
              </label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. Sunny"
                className="gb-input w-full px-2.5 py-2 text-[10px] font-pixelify"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[7.5px] font-bold tracking-wider uppercase text-[#2d5824] flex items-center justify-between gap-1">
              <span>Location</span>
              {autoLocStatus === 'detecting' ? (
                <span className="text-[6.5px] text-[#306230] animate-pulse">DETECTING GPS...</span>
              ) : autoLocStatus === 'auto' ? (
                <span className="text-[6.5px] bg-[#142211] text-[#d7ee96] px-1 rounded">AUTO GPS</span>
              ) : null}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={locationName}
                onChange={(e) => {
                  setLocationName(e.target.value);
                  setAutoLocStatus('manual');
                }}
                placeholder={detectingLoc ? 'Detecting your location...' : 'City, neighborhood, or park'}
                className="gb-input flex-1 px-2.5 py-2 text-[10px] font-pixelify"
              />
              <button
                type="button"
                onClick={handleDetectGps}
                disabled={detectingLoc}
                className="gb-btn px-3 py-2 text-[9px] font-bold flex items-center gap-1 cursor-pointer flex-shrink-0"
              >
                <MapPin className={`w-3 h-3 stroke-[2.4] ${detectingLoc ? 'animate-pulse' : ''}`} />
                <span>{detectingLoc ? '...' : 'GPS'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-[#142211]/15">
          <button
            type="button"
            onClick={onClose}
            className="gb-btn flex-1 py-2.5 text-[10px] font-bold cursor-pointer"
          >
            CANCEL
          </button>
          <button
            type="button"
            onClick={handleCaptureSubmit}
            disabled={isSubmitting || !selectedSpeciesId || !photoUrl}
            className="gb-btn-dark flex-[2] py-2.5 text-[10px] font-bold tracking-wide flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSubmitting ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <>
                <PawCoinGlyph size={14} className="flex-shrink-0" />
                <span>SCAN +{pawGain} PAW</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
