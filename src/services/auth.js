import { CLIENT_ID, SCOPES, DISCOVERY_DOCS } from '../config/google';

// ── PWA redirect-flow helpers ─────────────────────────────────────────────────
// iOS PWA standalone mode blocks OAuth popups; we redirect instead and parse
// the access_token from the URL hash when the app reloads after the callback.

export function signInWithRedirect() {
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: window.location.origin,
    response_type: 'token',
    scope: SCOPES,
    prompt: 'consent',
  });
  window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

export function handleRedirectCallback() {
  const hash = window.location.hash.slice(1);
  if (!hash) return null;
  const params = new URLSearchParams(hash);
  const accessToken = params.get('access_token');
  if (!accessToken) return null;
  // Clean the token fragment from the URL immediately
  window.history.replaceState(null, '', window.location.pathname);
  return { access_token: accessToken, expires_in: parseInt(params.get('expires_in'), 10) || 3600 };
}
// ─────────────────────────────────────────────────────────────────────────────

let tokenClient = null;
let gapiReady = false;
let gisReady = false;
let resolveReady;
const readyPromise = new Promise(r => { resolveReady = r; });

function checkReady() {
  if (gapiReady && gisReady) resolveReady();
}

export function waitForReady() {
  return readyPromise;
}

export function loadGapi() {
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.onload = () => {
      window.gapi.load('client', async () => {
        await window.gapi.client.init({ discoveryDocs: DISCOVERY_DOCS });
        // Defensive: on iOS Safari / PWA, gapi.client.init may resolve before
        // the typed API namespaces (gapi.client.sheets / .drive) are registered.
        // Explicitly load them if they are missing.
        if (!window.gapi.client.sheets) await window.gapi.client.load('sheets', 'v4');
        if (!window.gapi.client.drive)  await window.gapi.client.load('drive', 'v3');
        gapiReady = true;
        checkReady();
        resolve();
      });
    };
    document.head.appendChild(script);
  });
}

export function loadGis() {
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => {
      gisReady = true;
      checkReady();
      resolve();
    };
    document.head.appendChild(script);
  });
}

export function initTokenClient(onToken) {
  tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPES,
    callback: (resp) => {
      if (resp.error) { console.error(resp); return; }
      window.gapi.client.setToken(resp);
      onToken(resp);
    }
  });
}

export function requestToken(prompt = '') {
  if (!tokenClient) throw new Error('Token client not initialized');
  tokenClient.requestAccessToken({ prompt });
}

export function revokeToken() {
  const token = window.gapi.client.getToken();
  if (token) {
    window.google.accounts.oauth2.revoke(token.access_token);
    window.gapi.client.setToken('');
  }
}

export function hasToken() {
  const t = window.gapi.client?.getToken();
  return !!(t && t.access_token);
}

export async function getUserInfo() {
  const resp = await window.gapi.client.request({
    path: 'https://www.googleapis.com/oauth2/v2/userinfo'
  });
  return resp.result;
}
