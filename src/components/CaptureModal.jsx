import React, { useState, useEffect } from 'react';
import { X, Upload, RefreshCw, MapPin, AlertTriangle, Sparkles } from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '../api';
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
  const [isClassifying, setIsClassifying] = useState(false);
  const [prediction, setPrediction] = useState(null);
  const [pokedexBySpecies, setPokedexBySpecies] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const runAiClassification = async (url, hint = '') => {
    if (!url) return;
    setIsClassifying(true);
    setPrediction(null);
    try {
      const result = await api.classifySpecies(hint, '', url);
      setPrediction(result);
      if (result.species_id) {
        setSelectedSpeciesId(String(result.species_id));
      }
    } catch (err) {
      console.error('Classification error:', err);
      notify?.({ type: 'error', title: 'Classifier Error', message: err.message || 'Could not classify image' });
    } finally {
      setIsClassifying(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setPhotoUrl('');
    setNickname('');
    setPrediction(null);
    setSelectedSpeciesId('');
    setLocationName(userLocation?.locationName || '');
    setCoords({ lat: userLocation?.lat ?? null, lng: userLocation?.lng ?? null });

    api.getPokedex().then((data) => {
      const map = {};
      (data?.pokedex || []).forEach((s) => {
        map[s.species_id] = s;
      });
      setPokedexBySpecies(map);
    }).catch(() => {});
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
    try {
      const loc = await requestCurrentLocation();
      setCoords({ lat: loc.lat, lng: loc.lng });
      if (loc.locationName) setLocationName(loc.locationName);
      onLocationResolved?.(loc);
    } catch (err) {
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
      <div className="gb-card w-full flex flex-col max-h-[90%] overflow-hidden p-3.5 space-y-2.5 anim-sheet-up">
        <div {...swipeHandlers} className="flex items-center justify-between touch-pan-y">
          <span className="text-xs text-[#142211]">Scan to Dex</span>
          <button
            onClick={onClose}
            className="gb-btn w-6 h-6 flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-y-auto space-y-2.5">
          {/* Camera / Photo Preview */}
          <label className="block relative aspect-video rounded-xl border-2 border-[#142211] overflow-hidden bg-[#142211] cursor-pointer">
            {photoUrl ? (
              <img src={photoUrl} alt="Capture" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#d7ee96] p-4 text-center">
                <Upload className="w-7 h-7" />
                <span className="text-[10px]">TAP TO SNAP OR UPLOAD ANIMAL PHOTO</span>
              </div>
            )}
            {isClassifying && (
              <div className="absolute inset-0 bg-[#142211]/80 flex items-center justify-center overflow-hidden">
                <div className="absolute inset-x-0 h-5 bg-[#9bbc0f]/35 anim-radar-sweep pointer-events-none" />
                <span className="relative z-10 text-[10px] text-[#d7ee96]">Scanning with Vision AI...</span>
              </div>
            )}
            <input type="file" accept="image/*" capture="environment" onChange={handleFileUpload} className="hidden" />
          </label>

          {photoUrl && (
            <label className="gb-btn w-full py-1.5 px-3 text-[10px] cursor-pointer flex items-center justify-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              <span>Change Photo</span>
              <input type="file" accept="image/*" capture="environment" onChange={handleFileUpload} className="hidden" />
            </label>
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

          <div className="grid grid-cols-2 gap-1.5">
            <div className="space-y-0.5">
              <label className="text-[9px] text-[#142211] block">Species</label>
              <select
                value={selectedSpeciesId}
                onChange={(e) => setSelectedSpeciesId(e.target.value)}
                className="gb-input w-full px-2 py-1.5 text-[10px] focus:outline-none"
              >
                <option value="" disabled>Select species</option>
                {speciesList.map((sp) => (
                  <option key={sp.species_id} value={sp.species_id}>
                    {sp.name} ({sp.rarity || 'common'})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-0.5">
              <label className="text-[9px] text-[#142211] block">Nickname (optional)</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. Sunny"
                className="gb-input w-full px-2 py-1.5 text-[10px] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-0.5">
            <label className="text-[9px] text-[#142211] block">Location</label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="City, neighborhood, or park"
                className="gb-input flex-1 px-2.5 py-1.5 text-[10px] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleDetectGps}
                disabled={detectingLoc}
                className="gb-btn px-2 py-1.5 text-[9px] flex items-center gap-1 cursor-pointer"
              >
                <MapPin className="w-3 h-3" />
                <span>{detectingLoc ? '...' : 'GPS'}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            onClick={onClose}
            className="gb-btn flex-1 py-1.5 text-[10px] cursor-pointer"
          >
            CANCEL
          </button>
          <button
            onClick={handleCaptureSubmit}
            disabled={isSubmitting || !selectedSpeciesId || !photoUrl}
            className="gb-btn-dark flex-[2] py-1.5 text-[10px] flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <span>SCAN +{pawGain} PAW</span>}
          </button>
        </div>
      </div>
    </div>
  );
}
