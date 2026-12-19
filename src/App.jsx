import React, { useState, useEffect, useRef, useCallback } from 'react';
import PhoneFrame from './components/PhoneFrame';
import BottomNav from './components/BottomNav';
import FeedTab from './components/FeedTab';
import PokedexTab from './components/PokedexTab';
import EncyclopediaTab from './components/EncyclopediaTab';
import LeaderboardTab from './components/LeaderboardTab';
import ProfileTab from './components/ProfileTab';
import CaptureModal from './components/CaptureModal';
import CreateListingModal from './components/CreateListingModal';
import ListingDetailModal from './components/ListingDetailModal';
import AnimalInspectorModal from './components/AnimalInspectorModal';
import PublicProfileModal from './components/PublicProfileModal';
import ToastBanner from './components/ToastBanner';
import LoginPage from './components/LoginPage';
import SplashScreen from './components/SplashScreen';
import { api } from './api';
import { fx } from './utils/retroFeedback';
import { requestCurrentLocation } from './utils/geolocation';

export default function App() {
  const [activeTab, setActiveTab] = useState('feed');
  const [currentUser, setCurrentUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [speciesList, setSpeciesList] = useState([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [userLocation, setUserLocation] = useState(null);
  const [toasts, setToasts] = useState([]);

  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);
  const [isCaptureOpen, setIsCaptureOpen] = useState(false);
  const [isCreateListingOpen, setIsCreateListingOpen] = useState(false);
  const [selectedListingId, setSelectedListingId] = useState(null);
  const [inspectedAnimal, setInspectedAnimal] = useState(null);
  const [publicProfileUserId, setPublicProfileUserId] = useState(null);

  const historyDepthRef = useRef(0);
  const ignoringPopRef = useRef(false);
  const navStateRef = useRef({});
  navStateRef.current = {
    currentUser,
    selectedListingId,
    isCaptureOpen,
    isCreateListingOpen,
    inspectedAnimal,
    publicProfileUserId,
    isActionMenuOpen,
    activeTab
  };

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(({ type = 'info', title = '', message = '', duration = 4200 }) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => {
      const deduped = prev.filter(
        (t) => !(t.type === type && t.title === title && t.message === message)
      );
      return [...deduped.slice(-2), { id, type, title, message }];
    });
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  const celebrateReward = useCallback((reward, fallbackLabel = 'Action Complete') => {
    if (!reward) return;

    if (reward.pawPointsAwarded > 0) {
      const parts = [`+${reward.pawPointsAwarded} PAW`];
      if (reward.streakBonus > 0) parts.push(`+${reward.streakBonus} Streak (${reward.currentStreak}d)`);
      notify({
        type: 'reward',
        title: parts.join(' · '),
        message: reward.isDailyCapped
          ? 'Daily species full-PAW cap reached (reduced rate).'
          : fallbackLabel
      });
    }

    if (reward.newTrainerLevel && reward.prevTrainerLevel && reward.newTrainerLevel > reward.prevTrainerLevel) {
      notify({
        type: 'reward',
        title: `TRAINER LEVEL ${reward.newTrainerLevel}!`,
        message: `Rank: ${reward.trainerProgress?.title || 'Upgraded'}`,
        duration: 5500
      });
    }

    if (Array.isArray(reward.newlyUnlockedBadges) && reward.newlyUnlockedBadges.length > 0) {
      reward.newlyUnlockedBadges.forEach((b) => {
        notify({
          type: 'reward',
          title: `BADGE UNLOCKED: ${b.icon} ${b.name}`,
          message: b.criteria,
          duration: 6000
        });
      });
    }
  }, [notify]);

  const handleRequestLocation = useCallback(async () => {
    try {
      const loc = await requestCurrentLocation();
      setUserLocation(loc);
      return loc;
    } catch (err) {
      notify({ type: 'error', title: 'GPS Unavailable', message: err.message || 'Location permission denied.' });
      return null;
    }
  }, [notify]);

  const pushBackLayer = (layerName) => {
    try {
      window.history.pushState({ pawsitiveLayer: layerName }, '');
      historyDepthRef.current += 1;
    } catch {}
  };

  const popLayerWithHistory = (clearStateFn) => {
    clearStateFn();
    fx.back();
    if (historyDepthRef.current > 0) {
      historyDepthRef.current -= 1;
      ignoringPopRef.current = true;
      try {
        window.history.back();
      } catch {
        ignoringPopRef.current = false;
      }
    }
  };

  useEffect(() => {
    const onPopState = () => {
      if (ignoringPopRef.current) {
        ignoringPopRef.current = false;
        return;
      }

      historyDepthRef.current = Math.max(0, historyDepthRef.current - 1);
      const st = navStateRef.current;

      if (!st.currentUser) return;
      if (st.publicProfileUserId) {
        fx.back();
        setPublicProfileUserId(null);
        return;
      }
      if (st.selectedListingId) {
        fx.back();
        setSelectedListingId(null);
        return;
      }
      if (st.isCaptureOpen) {
        fx.back();
        setIsCaptureOpen(false);
        return;
      }
      if (st.isCreateListingOpen) {
        fx.back();
        setIsCreateListingOpen(false);
        return;
      }
      if (st.inspectedAnimal) {
        fx.back();
        setInspectedAnimal(null);
        return;
      }
      if (st.isActionMenuOpen) {
        fx.back();
        setIsActionMenuOpen(false);
        return;
      }
      if (st.activeTab !== 'feed') {
        fx.back();
        setActiveTab('feed');
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 1150);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const initApp = async () => {
      const cached = api.getCachedUser();
      const hasToken = Boolean(localStorage.getItem('pawsitive_token'));
      const isValidMongoId = cached?.user_id && /^[a-f0-9]{24}$/i.test(String(cached.user_id));

      if (hasToken && cached && !isValidMongoId) {
        // Clear legacy non-MongoDB session
        api.logout();
        setCurrentUser(null);
        setAuthChecked(true);
        return;
      }

      if (hasToken && cached && isValidMongoId) {
        setCurrentUser(cached);
        if (cached.home_lat != null && cached.home_lng != null) {
          setUserLocation({ lat: cached.home_lat, lng: cached.home_lng, locationName: cached.location || '' });
        }
        setAuthChecked(true);
      }

      try {
        const me = await api.getMe();
        if (me?.unauthorized) {
          api.logout();
          setCurrentUser(null);
        } else if (me?.user) {
          setCurrentUser(me.user);
          if (me.user.home_lat != null && me.user.home_lng != null) {
            setUserLocation((prev) => prev || {
              lat: me.user.home_lat,
              lng: me.user.home_lng,
              locationName: me.user.location || ''
            });
          }
          const sp = await api.getSpecies();
          if (Array.isArray(sp)) setSpeciesList(sp);
        } else if (!hasToken) {
          setCurrentUser(null);
        }
      } catch (err) {
        console.error('Initialization error:', err);
      } finally {
        setAuthChecked(true);
      }
    };

    initApp();
  }, []);

  const refreshCurrentUserPoints = async () => {
    try {
      const me = await api.getMe();
      if (me?.user) setCurrentUser(me.user);
    } catch {}
  };

  const handleAuthSuccess = async (user) => {
    setCurrentUser(user);
    if (user?.home_lat != null && user?.home_lng != null) {
      setUserLocation({ lat: user.home_lat, lng: user.home_lng, locationName: user.location || '' });
    }
    setActiveTab('feed');
    setRefreshTick((t) => t + 1);
    try {
      const sp = await api.getSpecies();
      if (Array.isArray(sp)) setSpeciesList(sp);
    } catch {}
  };

  const handleSignOut = () => {
    fx.back();
    api.logout();
    setCurrentUser(null);
    setSpeciesList([]);
    setIsActionMenuOpen(false);
    setIsCaptureOpen(false);
    setIsCreateListingOpen(false);
    setSelectedListingId(null);
    setInspectedAnimal(null);
    setPublicProfileUserId(null);
    historyDepthRef.current = 0;
    setActiveTab('feed');
    setRefreshTick((t) => t + 1);
  };

  const handleNavigateTab = (nextTab) => {
    if (nextTab === activeTab) return;
    fx.tab();
    if (activeTab === 'feed' && nextTab !== 'feed') {
      pushBackLayer(`tab:${nextTab}`);
    }
    setActiveTab(nextTab);
  };

  const openActionMenu = () => {
    if (isActionMenuOpen) {
      popLayerWithHistory(() => setIsActionMenuOpen(false));
    } else {
      fx.open();
      pushBackLayer('action-menu');
      setIsActionMenuOpen(true);
    }
  };

  const closeActionMenu = () => {
    if (!isActionMenuOpen) return;
    popLayerWithHistory(() => setIsActionMenuOpen(false));
  };

  const openCaptureModal = () => {
    if (!currentUser) return;
    fx.open();
    if (isActionMenuOpen) {
      setIsActionMenuOpen(false);
    } else {
      pushBackLayer('capture');
    }
    setIsCaptureOpen(true);
  };

  const openCreateListingModal = () => {
    if (!currentUser) return;
    fx.open();
    if (isActionMenuOpen) {
      setIsActionMenuOpen(false);
    } else {
      pushBackLayer('create-listing');
    }
    setIsCreateListingOpen(true);
  };

  const openListingModal = (listing) => {
    fx.open();
    pushBackLayer(`listing:${listing.listing_id}`);
    setSelectedListingId(listing.listing_id);
  };

  const openInspectorModal = (animal) => {
    fx.open();
    pushBackLayer(`inspector:${animal.species_id || animal.name}`);
    setInspectedAnimal(animal);
  };

  const openPublicProfileModal = (userId) => {
    if (!userId) return;
    fx.open();
    pushBackLayer(`profile:${userId}`);
    setPublicProfileUserId(userId);
  };

  const handleAnimalCaptured = (result) => {
    if (result.reward && currentUser) {
      setCurrentUser((prev) => ({
        ...prev,
        points_total: result.reward.newTotalPoints ?? prev.points_total,
        paw_points: result.reward.newPawPoints ?? prev.paw_points,
        current_streak: result.reward.currentStreak ?? prev.current_streak,
        trainerProgress: result.reward.trainerProgress ?? prev.trainerProgress
      }));
      celebrateReward(result.reward, 'Sighting added to Pokédex!');
    }
    setRefreshTick((t) => t + 1);
    setIsCaptureOpen(false);
    setActiveTab('pokedex');
  };

  const handleListingCreated = (result) => {
    if (result.reward && currentUser) {
      setCurrentUser((prev) => ({
        ...prev,
        points_total: result.reward.newTotalPoints ?? prev.points_total,
        paw_points: result.reward.newPawPoints ?? prev.paw_points,
        current_streak: result.reward.currentStreak ?? prev.current_streak,
        trainerProgress: result.reward.trainerProgress ?? prev.trainerProgress
      }));
      celebrateReward(result.reward, 'Posted to Community Feed!');
    }
    setRefreshTick((t) => t + 1);
    setActiveTab('feed');
  };

  const handleListingUpdated = (reward) => {
    if (reward && reward.pointsAwarded > 0) {
      celebrateReward(reward, 'Community deed updated!');
    }
    refreshCurrentUserPoints();
    setRefreshTick((t) => t + 1);
  };

  return (
    <PhoneFrame
      currentUser={currentUser}
      bottomNav={
        currentUser ? (
          <BottomNav
            activeTab={activeTab}
            setActiveTab={handleNavigateTab}
            currentUser={currentUser}
            isMenuOpen={isActionMenuOpen}
            onToggleMenu={openActionMenu}
            onCloseMenu={closeActionMenu}
            onOpenCapture={openCaptureModal}
            onOpenCreateListing={openCreateListingModal}
          />
        ) : null
      }
      overlay={
        <>
          <ToastBanner toasts={toasts} onDismiss={dismissToast} />
          {showSplash && <SplashScreen onSkip={() => setShowSplash(false)} />}
          {currentUser && (
            <>
              <CaptureModal
                isOpen={isCaptureOpen}
                onClose={() => popLayerWithHistory(() => setIsCaptureOpen(false))}
                onCaptured={handleAnimalCaptured}
                speciesList={speciesList}
                userLocation={userLocation}
                onLocationResolved={setUserLocation}
                notify={notify}
              />

              <CreateListingModal
                isOpen={isCreateListingOpen}
                onClose={() => popLayerWithHistory(() => setIsCreateListingOpen(false))}
                onCreated={handleListingCreated}
                speciesList={speciesList}
                userLocation={userLocation}
                onLocationResolved={setUserLocation}
                notify={notify}
              />

              <ListingDetailModal
                listingId={selectedListingId}
                isOpen={!!selectedListingId}
                currentUser={currentUser}
                onClose={() => popLayerWithHistory(() => setSelectedListingId(null))}
                onUpdated={handleListingUpdated}
                onOpenProfile={openPublicProfileModal}
                notify={notify}
              />

              <AnimalInspectorModal
                animal={inspectedAnimal}
                onClose={() => popLayerWithHistory(() => setInspectedAnimal(null))}
              />

              <PublicProfileModal
                userId={publicProfileUserId}
                onClose={() => popLayerWithHistory(() => setPublicProfileUserId(null))}
              />
            </>
          )}
        </>
      }
    >
      {!authChecked ? (
        <div className="flex-1 flex items-center justify-center font-silkscreen text-xs text-[#142211]">
          LOADING...
        </div>
      ) : !currentUser ? (
        <LoginPage onSuccess={handleAuthSuccess} />
      ) : (
        <div key={activeTab} className="w-full flex-1 min-h-0 flex flex-col anim-tab-enter">
          {activeTab === 'pokedex' && (
            <PokedexTab
              key={`dex-${refreshTick}`}
              onOpenCapture={openCaptureModal}
              onInspectAnimal={openInspectorModal}
            />
          )}

          {activeTab !== 'pokedex' && (
            <div className="flex-1 min-h-0 overflow-y-auto bg-[#142211] pt-3 pb-24 rounded-t-[22px] border-t-2 border-[#142211] shadow-[0_-4px_12px_rgba(7,13,6,0.5)] relative z-10">
                    {activeTab === 'feed' && (
                      <FeedTab
                        key={`feed-${refreshTick}`}
                        currentUser={currentUser}
                        onOpenCreateListing={openCreateListingModal}
                        onSelectListing={openListingModal}
                        onOpenProfile={openPublicProfileModal}
                        userLocation={userLocation}
                        onRequestLocation={handleRequestLocation}
                        notify={notify}
                      />
                    )}

                    {activeTab === 'leaderboard' && (
                      <LeaderboardTab
                        key={`board-${refreshTick}`}
                        currentUser={currentUser}
                        userLocation={userLocation}
                        onRequestLocation={handleRequestLocation}
                        onOpenProfile={openPublicProfileModal}
                      />
                    )}

                    {activeTab === 'encyclopedia' && (
                      <EncyclopediaTab
                        key={`enc-${refreshTick}`}
                        notify={notify}
                      />
                    )}

                    {activeTab === 'profile' && (
                      <ProfileTab
                        key={`prof-${refreshTick}`}
                        currentUser={currentUser}
                        onUserUpdated={setCurrentUser}
                        onSignOut={handleSignOut}
                        notify={notify}
                        userLocation={userLocation}
                        onRequestLocation={handleRequestLocation}
                        onOpenProfile={openPublicProfileModal}
                      />
                    )}
            </div>
          )}
        </div>
      )}
    </PhoneFrame>
  );
}
