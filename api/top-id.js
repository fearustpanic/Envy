/**
 * GET /api/top-id
 *
 * Server-side proxy for Apple Music / iTunes Top Songs in Indonesia RSS feed
 * (https://itunes.apple.com/id/rss/topsongs/limit=25/json).
 * Guarantees zero CORS issues in both local dev and Vercel production.
 */

let cached = null;
let cachedAt = 0;
const TTL = 30 * 60 * 1000; // 30 minutes

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  if (cached && Date.now() - cachedAt < TTL) {
    res.setHeader('Cache-Control', 'public, max-age=1800');
    return res.status(200).json(cached);
  }

  try {
    const response = await fetch('https://itunes.apple.com/id/rss/topsongs/limit=25/json');
    if (!response.ok) {
      return res.status(502).json({ error: 'rss_error', status: response.status });
    }
    const data = await response.json();
    cached = data;
    cachedAt = Date.now();
    res.setHeader('Cache-Control', 'public, max-age=1800');
    return res.status(200).json(data);
  } catch (err) {
    return res.status(502).json({ error: 'rss_network_error', message: err.message });
  }
}
