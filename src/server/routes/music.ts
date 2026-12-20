import { Router } from 'express';
import type { MusicTrack } from '../../types.ts';

export const musicRouter = Router();

interface ItunesResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
  trackViewUrl?: string;
}

interface YouTubeSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
  };
}

async function searchYouTubeAudio(query: string, apiKey: string): Promise<MusicTrack[]> {
  const params = new URLSearchParams({
    part: 'snippet',
    q: `${query} audio`,
    type: 'video',
    videoCategoryId: '10',
    maxResults: '18',
    key: apiKey,
  });
  const resp = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`, {
    signal: AbortSignal.timeout(7000),
  });
  if (!resp.ok) {
    throw new Error(`YouTube API returned ${resp.status}`);
  }
  const data = (await resp.json()) as { items?: YouTubeSearchItem[] };
  const items = Array.isArray(data.items) ? data.items : [];
  return items
    .filter((item) => item.id?.videoId && item.snippet?.title)
    .map((item) => {
      const videoId = item.id!.videoId!;
      return {
        id: `yt_${videoId}`,
        title: (item.snippet?.title ?? 'Бе ном').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"'),
        artist: item.snippet?.channelTitle ?? 'YouTube Music',
        album: 'YouTube Music',
        coverUrl: item.snippet?.thumbnails?.medium?.url ?? item.snippet?.thumbnails?.default?.url ?? '',
        previewUrl: '',
        durationSec: 0,
        source: 'youtube' as const,
        externalUrl: `https://music.youtube.com/watch?v=${videoId}`,
      };
    });
}

async function searchItunesAudio(query: string): Promise<MusicTrack[]> {
  const params = new URLSearchParams({
    term: query,
    media: 'music',
    entity: 'song',
    limit: '20',
  });
  const resp = await fetch(`https://itunes.apple.com/search?${params.toString()}`, {
    signal: AbortSignal.timeout(7000),
  });
  if (!resp.ok) {
    throw new Error(`iTunes API returned ${resp.status}`);
  }
  const data = (await resp.json()) as { results?: ItunesResult[] };
  const results = Array.isArray(data.results) ? data.results : [];
  return results
    .filter((r) => r.trackId && r.trackName && r.previewUrl)
    .map((r) => ({
      id: `it_${r.trackId}`,
      title: r.trackName ?? 'Бе ном',
      artist: r.artistName ?? 'Ҳунарманд',
      album: r.collectionName ?? '',
      coverUrl: (r.artworkUrl100 ?? r.artworkUrl60 ?? '').replace('100x100bb', '300x300bb'),
      previewUrl: r.previewUrl ?? '',
      durationSec: r.trackTimeMillis ? Math.round(r.trackTimeMillis / 1000) : 30,
      source: 'itunes' as const,
      externalUrl: r.trackViewUrl ?? undefined,
    }));
}

musicRouter.get('/search', async (req, res) => {
  try {
    const rawQ = String(req.query['q'] ?? '').trim().slice(0, 80);
    const query = rawQ || 'Tajik pop music';
    const ytKey = (process.env['YOUTUBE_API_KEY'] ?? '').trim();

    let tracks: MusicTrack[] = [];
    let provider: 'youtube' | 'itunes' = 'itunes';

    if (ytKey) {
      try {
        tracks = await searchYouTubeAudio(query, ytKey);
        provider = 'youtube';
      } catch (err) {
        console.warn('YouTube Music API fallback to iTunes:', err instanceof Error ? err.message : err);
      }
    }

    if (tracks.length === 0) {
      tracks = await searchItunesAudio(query);
      provider = 'itunes';
    }

    res.json({
      tracks,
      provider,
      youtubeConnected: Boolean(ytKey),
      note:
        provider === 'youtube'
          ? 'Натиҷаҳо аз YouTube Music (танҳо мусиқӣ).'
          : 'Натиҷаҳо аз феҳристи ройгони iTunes Audio (бо пешшунавии 30-сониягӣ).',
    });
  } catch (error) {
    console.error('GET /api/music/search failed:', error);
    res.status(502).json({
      tracks: [],
      provider: 'itunes',
      youtubeConnected: false,
      error: 'Ҷустуҷӯи мусиқӣ муваққатан дастнорас аст. Дубора кӯшиш кунед.',
    });
  }
});
