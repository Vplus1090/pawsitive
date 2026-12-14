import React, { useState, useEffect } from 'react';
import { X, Upload, MapPin } from 'lucide-react';
import confetti from 'canvas-confetti';
import { api } from '../api';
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
      console.error('Classification error:', err);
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
      <div className="gb-card w-full flex flex-col max-h-[90%] overflow-hidden p-3.5 space-y-2.5 anim-sheet-up">
        <div {...swipeHandlers} className="flex items-center justify-between touch-pan-y">
          <span className="text-xs text-[#142211]">Post to Feed &amp; Dex</span>
          <button
            onClick={onClose}
            className="gb-btn w-6 h-6 flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto space-y-2">
          {/* Post Mode Switcher */}
          <div className="grid grid-cols-3 gap-1.5">
            {POST_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => { fx.tap(); setPostMode(mode.id); }}
                className={`py-1.5 text-[9px] font-bold cursor-pointer ${
                  postMode === mode.id ? 'gb-btn-dark' : 'gb-btn'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {postMode !== 'photo' && (
            <div className="grid grid-cols-3 gap-1.5">
              {HELP_TYPES.map((type) => (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => { fx.tap(); setHelpType(type.id); }}
                  className={`py-1.5 text-[9px] cursor-pointer ${
                    helpType === type.id ? 'gb-btn-active' : 'gb-btn'
                  }`}
                >
                  {type.label}
                </button>
              ))}
            </div>
          )}

          {postMode === 'request' && (
            <div className="grid grid-cols-4 gap-1">
              {URGENCY_LEVELS.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => { fx.tap(); setUrgency(u.id); }}
                  className={`py-1 text-[8px] cursor-pointer ${
                    urgency === u.id ? 'gb-btn-dark' : 'gb-btn'
                  }`}
                >
                  {u.label}
                </button>
              ))}
            </div>
          )}

          <label className="block relative aspect-video rounded-xl border-2 border-[#142211] overflow-hidden bg-[#142211] cursor-pointer">
            {photoUrl ? (
              <img src={photoUrl} alt="Listing preview" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#d7ee96] p-3 text-center">
                <Upload className="w-6 h-6" />
                <span className="text-[10px]">TAP TO SNAP OR UPLOAD PHOTO</span>
              </div>
            )}
            {isClassifying && (
              <div className="absolute inset-0 bg-[#142211]/75 flex items-center justify-center overflow-hidden">
                <div className="absolute inset-x-0 h-5 bg-[#9bbc0f]/35 anim-radar-sweep pointer-events-none" />
                <span className="relative z-10 text-[10px] text-[#d7ee96]">Detecting species...</span>
              </div>
            )}
            <input type="file" accept="image/*" capture="environment" onChange={handleFileUpload} className="hidden" />
          </label>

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
            <div>
              <label className="text-[9px] text-[#142211] block mb-0.5">Species</label>
              <select
                value={selectedSpeciesId}
                onChange={(e) => setSelectedSpeciesId(e.target.value)}
                className="gb-input w-full px-2 py-1 text-[10px] focus:outline-none"
              >
                <option value="">Auto detect</option>
                {speciesList.map((sp) => (
                  <option key={sp.species_id} value={sp.species_id}>
                    {sp.name} ({sp.rarity || 'common'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[9px] text-[#142211] block mb-0.5">Animal Name</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. Sunny"
                className="gb-input w-full px-2 py-1 text-[10px] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-0.5">
            <label className="text-[9px] text-[#142211] block">
              {postMode === 'photo'
                ? 'Caption (optional)'
                : postMode === 'deed'
                  ? 'Deed Summary (optional)'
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
              className="gb-input w-full px-2.5 py-1.5 text-xs font-pixelify focus:outline-none"
              required={postMode === 'request'}
            />
          </div>

          <div className="space-y-0.5">
            <label className="text-[9px] text-[#142211] block">Location</label>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="Neighborhood, city, or landmark"
                className="gb-input flex-1 px-2.5 py-1 text-[10px] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleDetectGps}
                disabled={detectingLoc}
                className="gb-btn px-2 py-1 text-[9px] flex items-center gap-1 cursor-pointer"
              >
                <MapPin className="w-3 h-3" />
                <span>{detectingLoc ? '...' : 'GPS'}</span>
              </button>
            </div>
          </div>
        </form>

        <div className="flex items-center gap-2 pt-1">
          <button
            onClick={onClose}
            className="gb-btn flex-1 py-1.5 text-[10px] cursor-pointer"
          >
            CANCEL
          </button>
          <button
            onClick={handleSubmit}
            disabled={isSubmitting || !photoUrl}
            className="gb-btn-dark flex-[2] py-1.5 text-[10px] disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? 'POSTING...' : `POST +${pawGain} PAW`}
          </button>
        </div>
      </div>
    </div>
  );
}
