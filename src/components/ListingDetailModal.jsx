import React, { useState, useEffect } from 'react';
import {
  X,
  Send,
  Upload,
  ShieldCheck,
  AlertTriangle,
  ThumbsUp,
  Flag,
  Trash2,
  Edit3,
  Clock,
  MapPin
} from './PixelIcons';
import confetti from 'canvas-confetti';
import { api } from '../api';
import { PixelArrowDown } from './BadgeGlyph';
import { fx, createSwipeDownHandlers } from '../utils/retroFeedback';
import { compressImageFile } from '../utils/imageCompress';
import { getSelfResolveDelta } from '../../shared/pawPoints';

export default function ListingDetailModal({
  listingId,
  isOpen,
  currentUser,
  onClose,
  onUpdated,
  onOpenProfile,
  notify
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);

  const [isResolving, setIsResolving] = useState(false);
  const [proofPhoto, setProofPhoto] = useState('');
  const [proofHint, setProofHint] = useState('');
  const [aiPreview, setAiPreview] = useState(null);
  const [isVerifyingAi, setIsVerifyingAi] = useState(false);
  const [isSubmittingResolve, setIsSubmittingResolve] = useState(false);

  const [isEditing, setIsEditing] = useState(false);
  const [editDesc, setEditDesc] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editUrgency, setEditUrgency] = useState('normal');
  const [busyAction, setBusyAction] = useState(false);

  const fetchDetails = async () => {
    if (!listingId) return;
    setLoading(true);
    try {
      const res = await api.getListingDetails(listingId);
      setData(res);
    } catch (err) {
      console.error('Fetch listing details error:', err);
      notify?.({ type: 'error', title: 'Load Failed', message: err.message || 'Could not load listing' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && listingId) {
      setIsResolving(false);
      setIsEditing(false);
      setAiPreview(null);
      setProofPhoto('');
      setProofHint('');
      fetchDetails();
    }
  }, [isOpen, listingId]);

  const listing = data?.listing;
  const comments = data?.comments || [];
  const isResolved = listing?.status === 'resolved';
  const isOwner = Boolean(currentUser && listing && String(currentUser.user_id) === String(listing.user_id));
  const isClaimedByMe = Boolean(currentUser && listing && String(currentUser.user_id) === String(listing.claimed_by));
  const resolvePaw = isOwner && listing
    ? getSelfResolveDelta(listing.help_type, listing.post_paw_points)
    : (listing?.reward_paw_points || 100);

  const runAiPreview = async (targetProofUrl, hint = '') => {
    if (!listing || !targetProofUrl) return;
    setIsVerifyingAi(true);
    try {
      const res = await api.verifyDeed({
        originalPhotoUrl: listing.photo_url,
        originalSpeciesName: listing.species_name,
        originalDescription: listing.description,
        proofPhotoUrl: targetProofUrl,
        proofHint: hint,
        helpType: listing.help_type
      });
      setAiPreview(res);
    } catch {
      setAiPreview(null);
    } finally {
      setIsVerifyingAi(false);
    }
  };

  if (!isOpen) return null;

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setIsSubmittingComment(true);
    try {
      const res = await api.addComment(listingId, commentText.trim());
      fx.tap();
      setData((prev) => ({
        ...prev,
        comments: [...(prev.comments || []), res.comment]
      }));
      setCommentText('');
      if (res.reward?.pointsAwarded > 0) {
        notify?.({
          type: 'reward',
          title: `+${res.reward.pointsAwarded} PAW`,
          message: 'Earned for coordinating care!'
        });
      }
      if (onUpdated) onUpdated(res.reward);
    } catch (err) {
      fx.error();
      notify?.({ type: 'error', title: 'Comment Failed', message: err.message });
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    fx.tap();
    try {
      await api.deleteComment(listingId, commentId);
      setData((prev) => ({
        ...prev,
        comments: (prev.comments || []).filter((c) => c.comment_id !== commentId)
      }));
      if (onUpdated) onUpdated();
    } catch (err) {
      fx.error();
      notify?.({ type: 'error', title: 'Delete Failed', message: err.message });
    }
  };

  const handleProofUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    fx.scanTick();
    try {
      const compressed = await compressImageFile(file);
      setProofPhoto(compressed);
      setProofHint(file.name);
      runAiPreview(compressed, file.name);
    } catch {
      notify?.({ type: 'error', title: 'Photo Error', message: 'Could not read proof photo.' });
    }
  };

  const handleResolveSubmit = async () => {
    if (!proofPhoto) {
      fx.error();
      notify?.({ type: 'error', title: 'Proof Needed', message: 'Take or upload a proof photo showing the care.' });
      return;
    }
    setIsSubmittingResolve(true);
    try {
      const res = await api.resolveListing(listingId, proofPhoto, proofHint);
      fx.success();
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.5 } });
      setIsResolving(false);
      await fetchDetails();
      if (onUpdated) onUpdated(res.reward);
    } catch (err) {
      fx.error();
      notify?.({ type: 'error', title: 'Verification Failed', message: err.message });
    } finally {
      setIsSubmittingResolve(false);
    }
  };

  const handleClaimToggle = async () => {
    fx.tap();
    setBusyAction(true);
    try {
      const res = await api.claimListing(listingId);
      setData((prev) => ({ ...prev, listing: res.listing }));
      if (onUpdated) onUpdated();
    } catch (err) {
      fx.error();
      notify?.({ type: 'error', title: 'Action Failed', message: err.message });
    } finally {
      setBusyAction(false);
    }
  };

  const handleEndorse = async () => {
    fx.tap();
    setBusyAction(true);
    try {
      const res = await api.endorseListing(listingId);
      setData((prev) => ({
        ...prev,
        listing: {
          ...prev.listing,
          is_endorsed_by_me: res.endorsed,
          endorsement_count: res.endorsement_count
        }
      }));
      if (res.endorsed) {
        notify?.({ type: 'info', title: 'Paw Up Sent', message: 'Community verification recorded!' });
      }
      if (onUpdated) onUpdated();
    } catch (err) {
      fx.error();
      notify?.({ type: 'error', title: 'Endorse Failed', message: err.message });
    } finally {
      setBusyAction(false);
    }
  };

  const handleReport = async () => {
    fx.tap();
    try {
      await api.reportListing(listingId, 'suspicious_or_fake');
      notify?.({ type: 'info', title: 'Report Logged', message: 'Thanks for helping keep Pawsitive trustworthy.' });
    } catch (err) {
      notify?.({ type: 'error', title: 'Report Notice', message: err.message });
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setBusyAction(true);
    try {
      const res = await api.updateListing(listingId, {
        description: editDesc,
        location_name: editLocation,
        urgency: editUrgency
      });
      setData((prev) => ({ ...prev, listing: res.listing }));
      setIsEditing(false);
      fx.success();
      if (onUpdated) onUpdated();
    } catch (err) {
      fx.error();
      notify?.({ type: 'error', title: 'Update Failed', message: err.message });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteListing = async () => {
    setBusyAction(true);
    try {
      await api.deleteListing(listingId);
      fx.back();
      if (onUpdated) onUpdated();
      onClose();
    } catch (err) {
      fx.error();
      notify?.({ type: 'error', title: 'Delete Failed', message: err.message });
      setBusyAction(false);
    }
  };

  const swipeHandlers = createSwipeDownHandlers(onClose);
  const locText = listing?.location_name || 'Community Area';

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="absolute inset-0 bg-black/75 z-50 flex items-end justify-center p-2.5 pb-3 font-silkscreen anim-backdrop-in"
    >
      <div className="gb-card w-full flex flex-col max-h-[90%] overflow-hidden p-3.5 space-y-2.5 anim-sheet-up">
        <div {...swipeHandlers} className="flex items-center justify-between touch-pan-y">
          <div className="min-w-0">
            <h3 className="text-xs text-[#142211] truncate">
              {isResolved
                ? `Deed: ${listing?.animal_nickname || listing?.species_name || 'Verified'}`
                : (listing?.animal_nickname || listing?.species_name || 'Aid Request')}
            </h3>
            <div className="flex items-center gap-1 mt-0.5 flex-wrap">
              <span className="inline-block bg-[#7d9b3b] text-[#ecf7c6] px-2 py-0.2 rounded text-[8px] uppercase">
                {!isResolved && listing?.post_kind === 'photo' ? 'PHOTO' : listing?.help_type}
              </span>
              {isResolved && (
                <span className="inline-block bg-[#306230] text-[#ecf7c6] px-2 py-0.2 rounded text-[8px] uppercase">
                  {listing.ai_verified ? 'AI VERIFIED' : 'COMMUNITY DEED'}
                </span>
              )}
              {!isResolved && listing?.status === 'in_progress' && (
                <span className="inline-block bg-[#142211] text-[#d7ee96] px-2 py-0.2 rounded text-[8px] uppercase">
                  IN PROGRESS · {listing.claimer_name || 'HELPER'}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0">
            {isOwner && !isResolved && (
              <>
                <button
                  onClick={() => {
                    fx.tap();
                    setEditDesc(listing.description || '');
                    setEditLocation(listing.location_name || '');
                    setEditUrgency(listing.urgency || 'normal');
                    setIsEditing((v) => !v);
                  }}
                  className="gb-btn w-6 h-6 flex items-center justify-center cursor-pointer"
                  title="Edit listing"
                >
                  <Edit3 className="w-3 h-3" />
                </button>
                <button
                  onClick={handleDeleteListing}
                  disabled={busyAction}
                  className="gb-btn w-6 h-6 flex items-center justify-center cursor-pointer text-[#7a1e1e]"
                  title="Delete listing"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </>
            )}
            <button
              onClick={onClose}
              className="gb-btn w-6 h-6 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5">
          {loading ? (
            <div className="py-10 text-center text-[#306230] text-[10px]">Loading...</div>
          ) : isEditing ? (
            <form onSubmit={handleSaveEdit} className="gb-input p-2.5 space-y-2">
              <div className="space-y-0.5">
                <label className="text-[9px] text-[#142211]">Description</label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="gb-input w-full px-2 py-1.5 text-xs font-pixelify"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="text-[9px] text-[#142211]">Location</label>
                  <input
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="gb-input w-full px-2 py-1 text-[10px]"
                  />
                </div>
                <div>
                  <label className="text-[9px] text-[#142211] block">Urgency</label>
                  <div className="relative">
                    <select
                      value={editUrgency}
                      onChange={(e) => setEditUrgency(e.target.value)}
                      className="gb-input appearance-none w-full pl-2 pr-6 py-1 text-[10px] cursor-pointer"
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="urgent">Urgent</option>
                      <option value="critical">Critical</option>
                    </select>
                    <PixelArrowDown
                      size={8}
                      className="text-[#142211] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                  </div>
                </div>
              </div>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => setIsEditing(false)} className="gb-btn flex-1 py-1.5 text-[9px] cursor-pointer">
                  CANCEL
                </button>
                <button type="submit" disabled={busyAction} className="gb-btn-dark flex-1 py-1.5 text-[9px] cursor-pointer">
                  SAVE
                </button>
              </div>
            </form>
          ) : isResolved ? (
            <>
              <div className="rounded-xl border-2 border-[#142211] aspect-video overflow-hidden bg-[#142211]">
                <img
                  src={listing.resolved_photo_url || listing.photo_url}
                  alt="Verified Deed Proof"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="gb-panel-dark p-2.5 space-y-1">
                <div className="flex items-center justify-between text-[9px]">
                  <span className="text-[#d7ee96] flex items-center gap-1 font-bold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {listing.ai_verified && listing.ai_verification_score
                      ? `AI MATCH ${Math.round(listing.ai_verification_score * 100)}%`
                      : 'COMMUNITY VERIFIED'}
                  </span>
                  <span className="text-[#ecf7c6] font-bold">+{listing.reward_paw_points || 100} PAW</span>
                </div>
                <p className="text-[10px] text-[#ecf7c6] font-pixelify">
                  {listing.ai_verification_note || 'Care deed completed and logged.'}
                </p>
              </div>

              <div className="gb-input p-2.5 flex items-center justify-between text-[9px] text-[#306230]">
                <button
                  type="button"
                  onClick={() => onOpenProfile?.(listing.resolved_by || listing.user_id)}
                  className="cursor-pointer hover:underline"
                >
                  Deed by {listing.resolver_name || listing.poster_name}
                </button>
                <span className="inline-flex items-center gap-1"><MapPin className="w-2.5 h-2.5" /> {locText}</span>
              </div>

              {/* Peer Verification & Report */}
              <div className="flex items-center gap-1.5">
                {String(listing.resolved_by || listing.user_id) !== String(currentUser?.user_id) && (
                  <button
                    onClick={handleEndorse}
                    disabled={busyAction}
                    className={`flex-1 py-1.5 px-2 text-[9px] flex items-center justify-center gap-1.5 cursor-pointer ${
                      listing.is_endorsed_by_me ? 'gb-btn-active' : 'gb-btn'
                    }`}
                  >
                    <ThumbsUp className="w-3 h-3" />
                    <span>PAW UP ({listing.endorsement_count || 0})</span>
                  </button>
                )}
                <button
                  onClick={handleReport}
                  className="gb-btn px-2.5 py-1.5 text-[9px] flex items-center gap-1 cursor-pointer text-[#7a1e1e]"
                  title="Flag suspicious post"
                >
                  <Flag className="w-3 h-3" />
                  <span>FLAG</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2.5 gb-input p-2.5">
                <div className="flex-1 min-w-0 space-y-1.5">
                  <p className="text-xs text-[#142211] font-pixelify leading-snug">
                    {listing.description}
                  </p>
                  <div className="flex items-center gap-1.5 text-[9px] text-[#306230] flex-wrap">
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(listing.user_id)}
                      className="cursor-pointer hover:underline font-bold"
                    >
                      {listing.poster_name}
                    </button>
                    <span>·</span>
                    <span className="inline-flex items-center gap-0.5"><MapPin className="w-2.5 h-2.5" /> {locText}</span>
                  </div>
                </div>
                <div className="w-24 h-24 flex-shrink-0 rounded-xl border-2 border-[#142211] overflow-hidden bg-[#142211]">
                  <img src={listing.photo_url} alt="Listing" className="w-full h-full object-cover" />
                </div>
              </div>

              {listing.post_kind === 'photo' ? (
                <div className="gb-panel-dark px-2.5 py-1.5 flex items-center justify-between text-[9px]">
                  <span className="text-[#d7ee96]">ANIMAL PHOTO SIGHTING</span>
                  <span className="text-[#ecf7c6] font-bold">+{listing.post_paw_points || 25} PAW</span>
                </div>
              ) : !isResolving ? (
                <div className="space-y-1.5">
                  {!isOwner && (listing.status === 'open' || isClaimedByMe) && (
                    <button
                      onClick={handleClaimToggle}
                      disabled={busyAction}
                      className={`w-full py-1.5 text-[9px] flex items-center justify-center gap-1.5 cursor-pointer ${
                        isClaimedByMe ? 'gb-btn-active' : 'gb-btn'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      <span>{isClaimedByMe ? "ON THE WAY (TAP TO RELEASE)" : "I'M ON MY WAY"}</span>
                    </button>
                  )}

                  <button
                    onClick={() => setIsResolving(true)}
                    className="gb-btn-dark w-full py-2 text-[10px] cursor-pointer"
                  >
                    CONFIRM DEED (+{resolvePaw} PAW{isOwner ? ' NET' : ''})
                  </button>
                </div>
              ) : (
                <div className="gb-input p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[10px]">
                    <span>Deed Proof Verification</span>
                    <button
                      onClick={() => setIsResolving(false)}
                      className="text-[#306230] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  {isOwner && (
                    <p className="text-[9px] text-[#306230] font-pixelify">
                      Self-resolve awards the remaining net deed bounty (+{resolvePaw} PAW) to prevent double-dipping.
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="space-y-0.5">
                      <span className="text-[8px] text-[#306230] block">ORIGINAL POST</span>
                      <div className="aspect-square rounded-lg border border-[#142211] overflow-hidden bg-[#142211]">
                        <img src={listing.photo_url} alt="Original" className="w-full h-full object-cover" />
                      </div>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[8px] text-[#306230] block">YOUR PROOF</span>
                      <label className="relative block aspect-square rounded-lg border border-[#142211] overflow-hidden bg-[#142211] cursor-pointer">
                        {proofPhoto ? (
                          <img src={proofPhoto} alt="Proof" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-[#d7ee96] text-[8px] p-2 text-center">
                            <Upload className="w-4 h-4" />
                            <span>UPLOAD PROOF</span>
                          </div>
                        )}
                        <input type="file" accept="image/*" capture="environment" onChange={handleProofUpload} className="hidden" />
                      </label>
                    </div>
                  </div>

                  {(isVerifyingAi || aiPreview) && (
                    <div className="gb-panel-dark px-2 py-1.5 text-[9px]">
                      {isVerifyingAi ? (
                        <span className="text-[#d7ee96]">Comparing proof with original photo...</span>
                      ) : aiPreview ? (
                        <div className="flex items-start gap-1.5">
                          {aiPreview.verified ? (
                            <ShieldCheck className="w-3.5 h-3.5 text-[#d7ee96] flex-shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-[#f7c873] flex-shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-[#d7ee96]">
                              {!aiPreview.verified
                                ? 'VERIFICATION FAILED'
                                : aiPreview.aiVerified && aiPreview.confidence
                                  ? `AI MATCH ${Math.round(aiPreview.confidence * 100)}%`
                                  : 'READY FOR COMMUNITY CHECK'}
                            </div>
                            <div className="text-[8px] text-[#ecf7c6] font-pixelify">
                              {aiPreview.reason}
                            </div>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}

                  <button
                    onClick={handleResolveSubmit}
                    disabled={isSubmittingResolve || !proofPhoto || (aiPreview && !aiPreview.verified)}
                    className="gb-btn-active w-full py-1.5 text-[10px] disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmittingResolve ? 'VERIFYING...' : `VERIFY DEED +${resolvePaw} PAW`}
                  </button>
                </div>
              )}
            </>
          )}

          {/* Chat Section */}
          {!loading && (
            <div className="space-y-1.5">
              <h4 className="text-[10px] text-[#142211]">Chat ({comments.length})</h4>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {comments.map((c) => (
                  <div key={c.comment_id} className="gb-input p-2">
                    <div className="flex items-center justify-between text-[9px]">
                      <button
                        type="button"
                        onClick={() => onOpenProfile?.(c.user_id)}
                        className="text-[#142211] font-bold cursor-pointer hover:underline"
                      >
                        {c.user_name}
                      </button>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[#306230]">
                          {new Date(c.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {currentUser && String(c.user_id) === String(currentUser.user_id) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.comment_id)}
                            className="text-[#7a1e1e] cursor-pointer"
                            title="Delete comment"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-[#142211] font-pixelify mt-0.5">{c.text}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddComment} className="flex items-center gap-1.5 pt-1">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Coordinate care (+5 PAW first reply)"
                  className="gb-input flex-1 px-2.5 py-1.5 text-xs font-pixelify focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isSubmittingComment || !commentText.trim()}
                  className="gb-btn-dark p-2 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-3 h-3" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
