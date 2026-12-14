/**
 * GET /api/spotify-token
 *
 * Spotify Client Credentials Flow. Exchanges SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET
 * for an app access token that can read public catalog data (search, albums, artists).
 * The secret never leaves the server; the browser only receives a short-lived token.
 *
 * Responses:
 *   200 { access_token, expires_in, market }
 *   503 { error: "not_configured" }  -> frontend switches to the demo dataset
 *   502 { error: "spotify_error", status }
 */

let cached = null; // { key, token, expiresAt } — reused across warm invocations

async function fetchToken(clientId, clientSecret) {
  const key = `${clientId}:${clientSecret}`;
  if (cached && cached.key === key && cached.expiresAt - 60_000 > Date.now()) return cached;

  const basic = Buffer.from(key).toString('base64');
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  if (!response.ok) {
    const err = new Error('spotify_error');
    err.status = response.status;
    throw err;
  }

  const data = await response.json();
  cached = { key, token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return cached;
}

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  res.setHeader('Cache-Control', 'no-store');

  if (!clientId || !clientSecret) {
    return res.status(503).json({ error: 'not_configured' });
  }

  try {
    const { token, expiresAt } = await fetchToken(clientId, clientSecret);
    return res.status(200).json({
      access_token: token,
      expires_in: Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)),
      market: process.env.SPOTIFY_MARKET || 'US',
    });
  } catch (err) {
    return res.status(502).json({ error: 'spotify_error', status: err.status || 500 });
  }
}
