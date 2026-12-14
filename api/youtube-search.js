/**
 * GET /api/youtube-search?q=<artist track official audio>
 *
 * Vercel serverless proxy for YouTube Data API v3.
 * Keeps YOUTUBE_API_KEY strictly on the server (never exposed to the browser)
 * and returns the best embeddable video match for full-length playback.
 *
 * Responses:
 *   200 { videoId, title, channelTitle, thumbnail }
 *   400 { error: "missing_query" }
 *   403 { error: "quota_exceeded" }
 *   404 { error: "not_found" }
 *   503 { error: "not_configured" }
 */

const cache = new Map(); // warm-instance in-memory cache: normalized query -> result
const MAX_CACHE = 300;

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ error: 'not_configured' });
  }

  // Parse query param cleanly in both Vercel (req.query) and Vite Node middleware (req.url)
  let q = req.query?.q;
  if (!q && req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      q = parsed.searchParams.get('q');
    } catch {
      /* ignore */
    }
  }
  q = (q || '').trim();
  if (!q) {
    return res.status(400).json({ error: 'missing_query' });
  }

  const cacheKey = q.toLowerCase();
  if (cache.has(cacheKey)) {
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.status(200).json(cache.get(cacheKey));
  }

  try {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('type', 'video');
    url.searchParams.set('videoEmbeddable', 'true');
    url.searchParams.set('videoCategoryId', '10'); // Music
    url.searchParams.set('maxResults', '3');
    url.searchParams.set('q', q);
    url.searchParams.set('key', apiKey);

    let response = await fetch(url);
    let data = await response.json();

    if (!response.ok) {
      const reason = data?.error?.errors?.[0]?.reason || '';
      if (response.status === 403 && /quota|rateLimit/i.test(reason)) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(403).json({ error: 'quota_exceeded', detail: data?.error?.message });
      }
      return res.status(response.status === 403 ? 403 : 502).json({
        error: 'youtube_error',
        status: response.status,
        detail: data?.error?.message || '',
      });
    }

    // Retry once without videoCategoryId=10 if Music category returned 0 items
    let items = data.items || [];
    if (!items.length) {
      url.searchParams.delete('videoCategoryId');
      response = await fetch(url);
      if (response.ok) {
        data = await response.json();
        items = data.items || [];
      }
    }

    const match = items.find((it) => it.id?.videoId);
    if (!match) {
      return res.status(404).json({ error: 'not_found' });
    }

    const result = {
      videoId: match.id.videoId,
      title: match.snippet?.title || q,
      channelTitle: match.snippet?.channelTitle || '',
      thumbnail: match.snippet?.thumbnails?.medium?.url || match.snippet?.thumbnails?.default?.url || null,
    };

    if (cache.size >= MAX_CACHE) {
      const firstKey = cache.keys().next().value;
      cache.delete(firstKey);
    }
    cache.set(cacheKey, result);

    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.status(200).json(result);
  } catch (err) {
    return res.status(502).json({ error: 'youtube_network_error', message: err.message });
  }
}
