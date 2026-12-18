import React, { useState, useEffect } from 'react';
import { Upload, MapPin, AlertTriangle, Camera } from './PixelIcons';
import confetti from 'canvas-confetti';
import { api } from '../api';
import { PixelArrowDown, PawCoinGlyph } from './BadgeGlyph';
import { getPostPawPoints, getResolvePawPoints, getPhotoPostPawPoints } from '../../shared/pawPoints';
import { fx, createSwipeDownHandlers } from '../utils/retroFeedback';
import { compressImageFile } from '../utils/imageCompress';
import { requestCurrentLocation } from '../utils/geolocation';

const POST_MODES = [
  { id: 'request', label: 'NEED HELP' },
  { id: 'deed', label: 'DEED DONE' },
  { id: 'photo', label: 'PHOTO ONLY' }
];

const HELP_TYPES = [
  { id: 'feed', label: 'FEED' },
  { id: 'shelter', label: 'SHELTER' },
  { id: 'vaccine', label: 'VACCINE' },
  { id: 'clothes', label: 'CLOTHES' },
  { id: 'rescue', label: 'RESCUE' },
  { id: 'adoption', label: 'ADOPT' }
];

const URGENCY_LEVELS = [
  { id: 'low', label: 'LOW' },
  { id: 'normal', label: 'NORMAL' },
  { id: 'urgent', label: 'URGENT' },
  { id: 'critical', label: 'CRITICAL' }
];

export default function CreateListingModal({
  isOpen,
  onClose,
  onCreated,
  speciesList = [],
  userLocation,
  onLocationResolved,
  notify
}) {
  const [postMode, setPostMode] = useState('request');
  const [helpType, setHelpType] = useState('feed');
  const [urgency, setUrgency] = useState('normal');
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [nickname, setNickname] = useState('');
  const [selectedSpeciesId, setSelectedSpeciesId] = useState('');
  const [prediction, setPrediction] = useState(null);
  const [isClassifying, setIsClassifying] = useState(false);
  const [pokedexBySpecies, setPokedexBySpecies] = useState({});
  const [locationName, setLocationName] = useState('');
  const [coords, setCoords] = useState({ lat: null, lng: null });
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const runClassification = async (url, hint = '') => {
    if (!url) return;
    setIsClassifying(true);
    try {
      const result = await api.classifySpecies(hint, '', url);
      setPrediction(result);
      if (result.species_id) {
        setSelectedSpeciesId(String(result.species_id));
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
      }
    } finally {
      setIsClassifying(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setPostMode('request');
    setHelpType('feed');
    setUrgency('normal');
    setPhotoUrl('');
    setNickname('');
    setDescription('');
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

  const pawGain =
    postMode === 'deed'
      ? getResolvePawPoints(helpType, isNewAnimal, rarity)
      : postMode === 'photo'
        ? getPhotoPostPawPoints(isNewAnimal, rarity)
        : getPostPawPoints(helpType, isNewAnimal, rarity);

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    fx.scanTick();
    try {
      const compressed = await compressImageFile(file);
      setPhotoUrl(compressed);
      runClassification(compressed, file.name);
    } catch {
      notify?.({ type: 'error', title: 'Photo Error', message: 'Could not process image file.' });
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
      notify?.({ type: 'error', title: 'GPS Unavailable', message: err.message || 'Enter location manually.' });
    } finally {
      setDetectingLoc(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!photoUrl) {
      fx.error();
      notify?.({ type: 'error', title: 'Photo Required', message: 'Please upload or take a photo first.' });
      return;
    }
    if (postMode === 'request' && !description.trim()) {
      fx.error();
      notify?.({ type: 'error', title: 'Details Required', message: 'Describe what help is needed (or switch mode).' });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await api.createListing({
        post_kind: postMode,
        help_type: helpType,
        urgency: postMode === 'request' ? urgency : 'normal',
        description: description.trim(),
        photo_url: photoUrl,
        species_id: selectedSpeciesId ? Number(selectedSpeciesId) : undefined,
        nickname: nickname.trim() || undefined,
        predicted_species: prediction?.predicted_species || selectedSpeciesObj?.name,
        confidence: prediction?.confidence,
        latitude: coords.lat,
        longitude: coords.lng,
        location_name: locationName.trim()
      });

      fx.success();
      confetti({ particleCount: 60, spread: 60, origin: { y: 0.6 } });
      if (onCreated) onCreated(result);
      onClose();
    } catch (err) {
      fx.error();
      notify?.({ type: 'error', title: 'Post Failed', message: err.message || 'Failed to post' });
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

        <form onSubmit={handleSubmit} className="overflow-y-auto space-y-3 pr-0.5 pt-0.5">
          {/* Camera / Photo Viewfinder (Top) */}
          <div className="relative aspect-video rounded-2xl border-2 border-[#142211] overflow-hidden bg-[#142211] shadow-[inset_0_2px_10px_rgba(0,0,0,0.45),0_2px_0_0_rgba(20,34,17,0.25)]">
            {photoUrl ? (
              <img src={photoUrl} alt="Listing preview" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-[#d7ee96] p-4 text-center relative">
                {/* Viewfinder Corner Brackets */}
                <span className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-[#9bbc0f]/75 rounded-tl-sm pointer-events-none" />
                <span className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-[#9bbc0f]/75 rounded-tr-sm pointer-events-none" />
                <span className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-[#9bbc0f]/75 rounded-bl-sm pointer-events-none" />
                <span className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-[#9bbc0f]/75 rounded-br-sm pointer-events-none" />

                <div className="flex items-center justify-center gap-2.5">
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
                  DETECTING SPECIES...
                </span>
              </div>
            )}
          </div>

          {photoUrl && (
            <div className="grid grid-cols-2 gap-2">
              <label className="gb-btn w-full py-1.5 px-3 text-[9.5px] font-bold cursor-pointer flex items-center justify-center gap-1.5">
                <Camera className="w-3.5 h-3.5" />
                <span>CAMERA</span>
                <input type="file" accept="image/*" capture="environment" onChange={handleFileUpload} className="hidden" />
              </label>
              <label className="gb-btn w-full py-1.5 px-3 text-[9.5px] font-bold cursor-pointer flex items-center justify-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                <span>UPLOAD</span>
                <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          )}

          {/* Post Mode Segmented Switcher */}
          <div className="grid grid-cols-3 gap-1 bg-[#c5df7d] p-0.5 rounded-xl border border-[#142211]/25">
            {POST_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => { fx.tap(); setPostMode(mode.id); }}
                className={`py-1.5 rounded-lg text-[8.5px] font-bold cursor-pointer transition-all active:scale-[0.97] ${
                  postMode === mode.id
                    ? 'bg-[#142211] text-[#d7ee96] shadow-sm'
                    : 'text-[#2d5824] hover:text-[#142211] hover:bg-[#edf7c8]/60'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {postMode !== 'photo' && (
            <div className="space-y-1">
              <span className="block text-[7.5px] font-bold tracking-wider uppercase text-[#2d5824]">
                Help Type
              </span>
              <div className="grid grid-cols-3 gap-1 bg-[#c5df7d]/70 p-0.5 rounded-xl border border-[#142211]/20">
                {HELP_TYPES.map((type) => (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => { fx.tap(); setHelpType(type.id); }}
                    className={`py-1.5 rounded-lg text-[8.5px] font-bold cursor-pointer transition-all active:scale-[0.97] ${
                      helpType === type.id
                        ? 'bg-[#5d8126] text-[#f4fbe0] border border-[#142211]/40 shadow-sm'
                        : 'text-[#2d5824] hover:text-[#142211] hover:bg-[#edf7c8]/60'
                    }`}
                  >
                    {type.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {postMode === 'request' && (
            <button
              type="button"
              onClick={() => {
                fx.tap();
                setUrgency((prev) => (prev === 'critical' ? 'normal' : 'critical'));
              }}
              aria-pressed={urgency === 'critical'}
              className={`w-full py-2 px-3 rounded-xl border-2 text-[9.5px] font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] ${
                urgency === 'critical'
                  ? 'bg-[#7a1e1e] text-[#ffd6d6] border-[#420d0d] shadow-[0_2px_0_0_#420d0d]'
                  : 'bg-[#c5df7d]/70 text-[#2d5824] border-[#7d9b3b]/60 hover:bg-[#edf7c8]/80 hover:text-[#142211]'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 stroke-[2.4]" />
              <span>{urgency === 'critical' ? 'CRITICAL: ON' : 'MARK AS CRITICAL'}</span>
            </button>
          )}

          {selectedSpeciesId && (
            <div className="gb-panel-dark px-2.5 py-1.5 flex items-center justify-between text-[9px]">
              <span className="text-[#d7ee96] font-bold uppercase">
                {isNewAnimal
                  ? `NEW ${rarity}! · LV.${nextLevel}`
                  : `${rarity} · LV.${currentLevel}->${nextLevel}`}
              </span>
              <span className="text-[#ecf7c6] inline-flex items-center gap-1">
                <PawCoinGlyph size={12} /> +{pawGain} PAW
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[7.5px] font-bold tracking-wider uppercase text-[#2d5824] block">
                Species
              </label>
              <div className="relative">
                <select
                  value={selectedSpeciesId}
                  onChange={(e) => setSelectedSpeciesId(e.target.value)}
                  className="gb-input appearance-none w-full pl-2.5 pr-6 py-2 text-[10px] font-pixelify font-semibold cursor-pointer"
                >
                  <option value="">Auto detect</option>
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
                Animal Name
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
            <label className="text-[7.5px] font-bold tracking-wider uppercase text-[#2d5824] block">
              {postMode === 'photo'
                ? 'Caption (opt)'
                : postMode === 'deed'
                  ? 'Deed Summary (opt)'
                  : 'Details'}
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                postMode === 'photo'
                  ? 'Optional sighting note...'
                  : postMode === 'deed'
                    ? 'e.g. Provided clean water & kibble'
                    : 'Describe location landmark & what help is needed'
              }
              className="gb-input w-full px-2.5 py-2 text-xs font-pixelify resize-none leading-snug"
              required={postMode === 'request'}
            />
          </div>

          <div className="space-y-1">
            <label className="text-[7.5px] font-bold tracking-wider uppercase text-[#2d5824] block">
              Location
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="Neighborhood, city, or landmark"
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
        </form>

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
            onClick={handleSubmit}
            disabled={isSubmitting || !photoUrl}
            className="gb-btn-dark flex-[2] py-2.5 text-[10px] font-bold tracking-wide flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSubmitting ? (
              'POSTING...'
            ) : (
              <>
                <PawCoinGlyph size={14} className="flex-shrink-0" />
                <span>POST +{pawGain} PAW</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
