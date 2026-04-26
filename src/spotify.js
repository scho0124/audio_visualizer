const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
const REDIRECT_URI = import.meta.env.VITE_SPOTIFY_REDIRECT_URI;

const SCOPES = [
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
];

function generateRandomString(length = 64) {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

  return Array.from(crypto.getRandomValues(new Uint8Array(length)))
    .map((x) => chars[x % chars.length])
    .join("");
}

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  return crypto.subtle.digest("SHA-256", data);
}

function base64UrlEncode(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function saveTokens(data) {
  if (data.access_token) {
    localStorage.setItem("spotify_access_token", data.access_token);
  }

  if (data.refresh_token) {
    localStorage.setItem("spotify_refresh_token", data.refresh_token);
  }

  if (data.expires_in) {
    const expiresAt = Date.now() + data.expires_in * 1000;
    localStorage.setItem("spotify_expires_at", String(expiresAt));
  }
}

export async function loginWithSpotify() {
  const verifier = generateRandomString();
  const challenge = base64UrlEncode(await sha256(verifier));

  localStorage.setItem("spotify_code_verifier", verifier);

  const params = new URLSearchParams({
    response_type: "code",
    client_id: CLIENT_ID,
    scope: SCOPES.join(" "),
    redirect_uri: REDIRECT_URI,
    code_challenge_method: "S256",
    code_challenge: challenge,
  });

  window.location.href = `https://accounts.spotify.com/authorize?${params}`;
}

export async function handleSpotifyCallback() {
  const urlParams = new URLSearchParams(window.location.search);
  const code = urlParams.get("code");

  if (!code) return null;

  const verifier = localStorage.getItem("spotify_code_verifier");

  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    grant_type: "authorization_code",
    code,
    redirect_uri: REDIRECT_URI,
    code_verifier: verifier,
  });

  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error_description || data.error || "Spotify auth failed",
    );
  }

  saveTokens(data);
  window.history.replaceState({}, document.title, "/");

  return data.access_token;
}

export function getAccessToken() {
  return localStorage.getItem("spotify_access_token");
}

export async function refreshAccessToken() {
  const refreshToken = localStorage.getItem("spotify_refresh_token");

  if (!refreshToken) {
    throw new Error("No Spotify refresh token available");
  }

  const body = new URLSearchParams({
    client_id: CLIENT_ID,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });

  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error_description || data.error || "Token refresh failed",
    );
  }

  saveTokens(data);

  return data.access_token;
}

async function getValidAccessToken() {
  const token = getAccessToken();
  const expiresAt = Number(localStorage.getItem("spotify_expires_at") || 0);

  if (!token) return null;

  if (Date.now() > expiresAt - 60000) {
    return refreshAccessToken();
  }

  return token;
}

export async function spotifyFetch(endpoint, options = {}) {
  let token = await getValidAccessToken();

  if (!token) {
    throw new Error("Not logged in to Spotify");
  }

  let response = await fetch(`https://api.spotify.com/v1${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (response.status === 401) {
    token = await refreshAccessToken();

    response = await fetch(`https://api.spotify.com/v1${endpoint}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
  }

  if (!response.ok && response.status !== 204) {
    let message = "Spotify request failed";

    try {
      const data = await response.json();
      message = data?.error?.message || data?.error || message;
    } catch {
      // Ignore JSON parse errors.
    }

    throw new Error(message);
  }

  return response;
}

export function playSpotify() {
  return spotifyFetch("/me/player/play", { method: "PUT" });
}

export function pauseSpotify() {
  return spotifyFetch("/me/player/pause", { method: "PUT" });
}

export function nextSpotify() {
  return spotifyFetch("/me/player/next", { method: "POST" });
}

export function previousSpotify() {
  return spotifyFetch("/me/player/previous", { method: "POST" });
}

export function seekSpotify(positionMs) {
  return spotifyFetch(`/me/player/seek?position_ms=${Math.round(positionMs)}`, {
    method: "PUT",
  });
}

export async function getPlaybackState() {
  const response = await spotifyFetch("/me/player");

  if (response.status === 204) return null;

  return response.json();
}

export async function getAudioAnalysis(trackId) {
  if (!trackId) {
    throw new Error("No Spotify track ID provided");
  }

  const response = await spotifyFetch(`/audio-analysis/${trackId}`);
  return response.json();
}
