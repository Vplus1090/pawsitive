const API_BASE = '/api';

function getHeaders() {
  const token = localStorage.getItem('pawsitive_token');
  const headers = {
    'Content-Type': 'application/json'
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function parseJsonOrThrow(res, fallbackMsg) {
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = new Error(data?.error || fallbackMsg || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  getCachedUser() {
    try {
      const raw = localStorage.getItem('pawsitive_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async getAuthConfig() {
    const res = await fetch(`${API_BASE}/auth/config`);
    return parseJsonOrThrow(res, 'Failed to fetch auth config');
  },

  async loginWithGoogle(payload) {
    const body = typeof payload === 'string' ? { credential: payload } : payload;
    const res = await fetch(`${API_BASE}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await parseJsonOrThrow(res, 'Google sign-in failed');
    localStorage.setItem('pawsitive_token', data.token);
    if (data.user) localStorage.setItem('pawsitive_user', JSON.stringify(data.user));
    return data;
  },

  async login(email, password) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await parseJsonOrThrow(res, 'Login failed');
    localStorage.setItem('pawsitive_token', data.token);
    if (data.user) localStorage.setItem('pawsitive_user', JSON.stringify(data.user));
    return data;
  },

  async register({ name, email, password, location, bio = '', home_lat = null, home_lng = null, avatarUrl = '' }) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email,
        password,
        location,
        bio,
        home_lat,
        home_lng,
        avatar_url: avatarUrl || undefined
      })
    });
    const data = await parseJsonOrThrow(res, 'Registration failed');
    localStorage.setItem('pawsitive_token', data.token);
    if (data.user) localStorage.setItem('pawsitive_user', JSON.stringify(data.user));
    return data;
  },

  async getMe() {
    if (!localStorage.getItem('pawsitive_token')) return null;
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: getHeaders()
    });
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      return { unauthorized: true };
    }
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.user) localStorage.setItem('pawsitive_user', JSON.stringify(data.user));
    return data;
  },

  async updateMe(payload) {
    const res = await fetch(`${API_BASE}/auth/me`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    const data = await parseJsonOrThrow(res, 'Failed to update profile');
    if (data?.user) localStorage.setItem('pawsitive_user', JSON.stringify(data.user));
    return data;
  },

  async getUserProfile(userId) {
    const res = await fetch(`${API_BASE}/users/${userId}`, {
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to fetch trainer profile');
  },

  logout() {
    localStorage.removeItem('pawsitive_token');
    localStorage.removeItem('pawsitive_user');
  },

  async getListings({
    helpType = 'all',
    status = 'all',
    search = '',
    scope = 'global',
    lat = null,
    lng = null,
    radiusKm = 25,
    sort = 'newest',
    limit = 30,
    offset = 0
  } = {}) {
    const params = new URLSearchParams();
    if (helpType && helpType !== 'all') params.append('help_type', helpType);
    if (status && status !== 'all') params.append('status', status);
    if (search) params.append('search', search);
    if (scope) params.append('scope', scope);
    if (lat != null && lng != null) {
      params.append('lat', String(lat));
      params.append('lng', String(lng));
    }
    if (radiusKm) params.append('radius_km', String(radiusKm));
    if (sort) params.append('sort', sort);
    params.append('limit', String(limit));
    params.append('offset', String(offset));

    const res = await fetch(`${API_BASE}/listings?${params.toString()}`, {
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to fetch listings');
  },

  async getListingDetails(id) {
    const res = await fetch(`${API_BASE}/listings/${id}`, {
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to fetch listing');
  },

  async createListing(listingData) {
    const res = await fetch(`${API_BASE}/listings`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(listingData)
    });
    return parseJsonOrThrow(res, 'Failed to create listing');
  },

  async updateListing(id, payload) {
    const res = await fetch(`${API_BASE}/listings/${id}`, {
      method: 'PATCH',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    return parseJsonOrThrow(res, 'Failed to update listing');
  },

  async deleteListing(id) {
    const res = await fetch(`${API_BASE}/listings/${id}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to delete listing');
  },

  async claimListing(id) {
    const res = await fetch(`${API_BASE}/listings/${id}/claim`, {
      method: 'POST',
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to claim listing');
  },

  async resolveListing(id, resolvedPhotoUrl, proofHint = '') {
    const res = await fetch(`${API_BASE}/listings/${id}/resolve`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ resolved_photo_url: resolvedPhotoUrl, proof_hint: proofHint })
    });
    return parseJsonOrThrow(res, 'Failed to resolve listing');
  },

  async endorseListing(id) {
    const res = await fetch(`${API_BASE}/listings/${id}/endorse`, {
      method: 'POST',
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to endorse deed');
  },

  async reportListing(id, reason = 'other') {
    const res = await fetch(`${API_BASE}/listings/${id}/report`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ reason })
    });
    return parseJsonOrThrow(res, 'Failed to submit report');
  },

  async addComment(listingId, text) {
    const res = await fetch(`${API_BASE}/listings/${listingId}/comments`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ text })
    });
    return parseJsonOrThrow(res, 'Failed to add comment');
  },

  async deleteComment(listingId, commentId) {
    const res = await fetch(`${API_BASE}/listings/${listingId}/comments/${commentId}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to delete comment');
  },

  async getPokedex() {
    const res = await fetch(`${API_BASE}/captures/pokedex`, {
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to fetch Pokédex');
  },

  async captureAnimal(data) {
    const res = await fetch(`${API_BASE}/captures`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data)
    });
    return parseJsonOrThrow(res, 'Capture failed');
  },

  async getSpecies() {
    const res = await fetch(`${API_BASE}/species`, {
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to fetch species');
  },

  async getLeaderboard({ scope = 'global', timeframe = 'all', lat = null, lng = null, radiusKm = 50 } = {}) {
    const params = new URLSearchParams();
    if (scope) params.append('scope', scope);
    if (timeframe) params.append('timeframe', timeframe);
    if (lat != null && lng != null) {
      params.append('lat', String(lat));
      params.append('lng', String(lng));
    }
    if (radiusKm) params.append('radius_km', String(radiusKm));
    const res = await fetch(`${API_BASE}/leaderboard?${params.toString()}`, {
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to fetch leaderboard');
  },

  async getActivityStream() {
    const res = await fetch(`${API_BASE}/leaderboard/activity`, {
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to fetch activity');
  },

  async getBadges() {
    const res = await fetch(`${API_BASE}/badges`, {
      headers: getHeaders()
    });
    return parseJsonOrThrow(res, 'Failed to fetch badges');
  },

  async classifySpecies(imageHint, filename, url) {
    const res = await fetch(`${API_BASE}/ai/classify-species`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ image_hint: imageHint, filename, url })
    });
    return parseJsonOrThrow(res, 'Species classification failed');
  },

  async verifyDeed(payload) {
    const res = await fetch(`${API_BASE}/ai/verify-deed`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(payload)
    });
    return parseJsonOrThrow(res, 'Deed verification failed');
  },

  async lookupEncyclopedia(query) {
    const res = await fetch(`${API_BASE}/ai/encyclopedia`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ query })
    });
    return parseJsonOrThrow(res, 'Encyclopedia lookup failed');
  }
};
