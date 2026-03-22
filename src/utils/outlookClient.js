// ─────────────────────────────────────────────────────────────────────────────
//  Outlook — Microsoft Graph API (OAuth2 + PKCE)
// ─────────────────────────────────────────────────────────────────────────────
import AsyncStorage from '@react-native-async-storage/async-storage';

const GRAPH          = 'https://graph.microsoft.com/v1.0';
const TOKEN_KEY      = '@guardmsg_outlook_access';
const REFRESH_KEY    = '@guardmsg_outlook_refresh';
const CLIENT_ID_KEY  = '@guardmsg_outlook_client_id';

// ── Client ID storage ─────────────────────────────────────────────────────────
export async function saveOutlookClientId(id) {
  await AsyncStorage.setItem(CLIENT_ID_KEY, id.trim());
}
export async function getOutlookClientId() {
  return await AsyncStorage.getItem(CLIENT_ID_KEY);
}

// ── Token storage ─────────────────────────────────────────────────────────────
export async function saveOutlookTokens({ accessToken, refreshToken }) {
  await AsyncStorage.setItem(TOKEN_KEY, accessToken);
  if (refreshToken) await AsyncStorage.setItem(REFRESH_KEY, refreshToken);
}
export async function getOutlookTokens() {
  return {
    accessToken:  await AsyncStorage.getItem(TOKEN_KEY),
    refreshToken: await AsyncStorage.getItem(REFRESH_KEY),
  };
}
export async function clearOutlookTokens() {
  await AsyncStorage.multiRemove([TOKEN_KEY, REFRESH_KEY]);
}

// ── Token refresh ─────────────────────────────────────────────────────────────
export async function doRefreshToken(clientId, refreshToken) {
  const res = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `client_id=${clientId}&grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}&scope=https%3A%2F%2Fgraph.microsoft.com%2FMail.Read+offline_access`,
  });
  if (!res.ok) throw new Error('TOKEN_REFRESH_FAILED');
  const data = await res.json();
  return { accessToken: data.access_token, refreshToken: data.refresh_token || refreshToken };
}

// ── Graph API helpers ─────────────────────────────────────────────────────────
async function graphGet(path, accessToken) {
  const res = await fetch(`${GRAPH}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
  });
  if (res.status === 401) throw new Error('TOKEN_EXPIRED');
  if (!res.ok) {
    let msg = `Erreur Graph API (${res.status})`;
    try { const e = await res.json(); msg = e.error?.message || msg; } catch (_) {}
    throw new Error(msg);
  }
  return res.json();
}

// ── Fetch inbox ───────────────────────────────────────────────────────────────
export async function fetchOutlookInbox(accessToken) {
  const data = await graphGet(
    '/me/messages?$select=id,subject,from,receivedDateTime,bodyPreview&$top=30&$orderby=receivedDateTime+desc',
    accessToken
  );
  return (data.value || []).map((msg, i) => ({
    uid:     i + 1,
    msgId:   msg.id,
    subject: msg.subject || '(sans objet)',
    from:    msg.from?.emailAddress
      ? `${msg.from.emailAddress.name || ''} <${msg.from.emailAddress.address}>`.trim()
      : 'Inconnu',
    date:    msg.receivedDateTime || '',
    body:    msg.bodyPreview || '',
    flags:   [],
  }));
}

// ── Fetch full body ───────────────────────────────────────────────────────────
export async function fetchOutlookBody(accessToken, msgId) {
  const data = await graphGet(`/me/messages/${msgId}?$select=body`, accessToken);
  const content = data.body?.content || '';
  // Strip HTML
  return content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
