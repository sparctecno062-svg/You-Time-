import { Router } from 'express';
import type { GifItem } from '../../types.ts';

export const gifsRouter = Router();

// Curated animated reaction cards (rendered cleanly as crisp data-safe animated SVGs when no external GIF key is set)
const BUILTIN_REACTIONS: Array<{ id: string; title: string; keywords: string[]; emoji: string; bg1: string; bg2: string; text: string }> = [
  { id: 'cat_fire', title: 'Оташ / Олиҷаноб', keywords: ['fire', 'оташ', 'класс', 'зоър', 'зӯр', 'top', 'lit', 'hot'], emoji: '🔥', bg1: '#f97316', bg2: '#ef4444', text: 'ОТАШ!' },
  { id: 'cat_haha', title: 'Ханда / LOL', keywords: ['haha', 'lol', 'funny', 'ханда', 'смешно', '😂'], emoji: '😂', bg1: '#eab308', bg2: '#f59e0b', text: 'ХА-ХА!' },
  { id: 'cat_love', title: 'Муҳаббат', keywords: ['love', 'heart', 'ишқ', 'любовь', 'дил', '❤️'], emoji: '❤️', bg1: '#ec4899', bg2: '#e11d48', text: 'LOVE' },
  { id: 'cat_wow', title: 'Офарин / WOW', keywords: ['wow', 'omg', 'аҷаб', 'вау', 'офарин', 'супер'], emoji: '🤩', bg1: '#7c3aed', bg2: '#c026d3', text: 'WOW!' },
  { id: 'cat_clap', title: 'Кафкӯбӣ / Браво', keywords: ['clap', 'bravo', 'кафкӯбӣ', 'браво', 'офарин'], emoji: '👏', bg1: '#06b6d4', bg2: '#3b82f6', text: 'БРАВО!' },
  { id: 'cat_crown', title: 'Беҳтарин / KING', keywords: ['king', 'queen', 'crown', 'шоҳ', 'беҳтарин', 'top', 'best'], emoji: '👑', bg1: '#f59e0b', bg2: '#7c3aed', text: 'ТОП!' },
  { id: 'cat_tj', title: 'Тоҷикистон', keywords: ['tajik', 'tajikistan', 'тоҷикистон', 'душанбе', 'tj'], emoji: '🇹🇯', bg1: '#ef4444', bg2: '#16a34a', text: 'ТОҶИКИСТОН' },
  { id: 'cat_sad', title: 'Ғамгин', keywords: ['sad', 'cry', 'ғам', 'грустно', '😭'], emoji: '😭', bg1: '#334155', bg2: '#6366f1', text: 'ЭҲ...' },
  { id: 'cat_party', title: 'Ҷашн / Табрик', keywords: ['party', 'congrats', 'табрик', 'поздравляю', 'праздник'], emoji: '🎉', bg1: '#8b5cf6', bg2: '#ec4899', text: 'ТАБРИК!' },
  { id: 'cat_ok', title: '100% Рост', keywords: ['ok', 'yes', 'agree', 'ҳа', 'рост', 'да', '100'], emoji: '💯', bg1: '#10b981', bg2: '#059669', text: '100%!' },
  { id: 'cat_music', title: 'Мусиқӣ / Vibe', keywords: ['music', 'dance', 'мусиқӣ', 'рақс', 'vibe', 'суруд'], emoji: '🎧', bg1: '#6366f1', bg2: '#a855f7', text: 'VIBE ♪' },
  { id: 'cat_cool', title: 'Ором / Cool', keywords: ['cool', 'зӯр', 'круто', 'sunglasses', '😎'], emoji: '😎', bg1: '#0ea5e9', bg2: '#6366f1', text: 'COOL' },
  { id: 'cat_thanks', title: 'Раҳмат', keywords: ['thanks', 'thank you', 'раҳмат', 'рахмат', 'спасибо'], emoji: '🙏', bg1: '#14b8a6', bg2: '#0ea5e9', text: 'РАҲМАТ!' },
  { id: 'cat_shock', title: 'Шок', keywords: ['shock', 'omg', 'шок', '🤯'], emoji: '🤯', bg1: '#dc2626', bg2: '#9333ea', text: 'OMG!' },
  { id: 'cat_rocket', title: 'Пеш / Rocket', keywords: ['rocket', 'go', 'moon', 'боло', 'тренд', 'viral'], emoji: '🚀', bg1: '#4f46e5', bg2: '#ec4899', text: 'ТРЕНД!' },
  { id: 'cat_hi', title: 'Салом!', keywords: ['hi', 'hello', 'салом', 'привет', '👋'], emoji: '👋', bg1: '#22c55e', bg2: '#06b6d4', text: 'САЛОМ!' },
];

// Curated Tajik & Global trendy vector stickers (used by Video Studio sticker API when no external key is set)
const BUILTIN_STICKERS: Array<{ id: string; title: string; keywords: string[]; emoji: string; bg1: string; bg2: string; text: string }> = [
  { id: 'stk_follow', title: 'Пайравӣ кун +', keywords: ['follow', 'пайравӣ', 'тренд', 'tiktok'], emoji: '➕', bg1: '#f43f5e', bg2: '#ec4899', text: 'ПАЙРАВӢ КУН' },
  { id: 'stk_like', title: 'Лайк мон', keywords: ['like', 'лайк', 'тренд', 'heart'], emoji: '❤️', bg1: '#fb7185', bg2: '#e11d48', text: 'ЛАЙК МОН' },
  { id: 'stk_watch', title: 'То охир бин', keywords: ['watch', 'бин', 'охир', 'capcut', 'tiktok'], emoji: '▶️', bg1: '#7c3aed', bg2: '#2563eb', text: 'ТО ОХИР БИН' },
  { id: 'stk_comment', title: 'Шарҳ навис', keywords: ['comment', 'шарҳ', 'матн'], emoji: '💬', bg1: '#0ea5e9', bg2: '#2563eb', text: 'ШАРҲ НАВИС' },
  { id: 'stk_share', title: 'Шер кун', keywords: ['share', 'шер', 'тренд'], emoji: '↗️', bg1: '#8b5cf6', bg2: '#ec4899', text: 'ШЕР КУН' },
  { id: 'stk_pov', title: 'POV: Ин ҷо...', keywords: ['pov', 'матн', 'tiktok'], emoji: '✨', bg1: '#0f172a', bg2: '#4f46e5', text: 'POV: ИН ҶО...' },
  { id: 'stk_wait', title: 'Интизор шав', keywords: ['wait', 'интизор', 'тренд'], emoji: '🔔', bg1: '#6366f1', bg2: '#a855f7', text: 'ИНТИЗОР ШАВ' },
  { id: 'stk_reply', title: 'Ҷавоб', keywords: ['reply', 'ҷавоб', 'матн'], emoji: '↩️', bg1: '#10b981', bg2: '#059669', text: 'ҶАВОБ' },
  { id: 'stk_100k', title: '100K', keywords: ['100k', 'top', 'тренд', 'crown'], emoji: '👑', bg1: '#f59e0b', bg2: '#ea580c', text: '100K' },
  { id: 'stk_hot', title: 'HOT', keywords: ['hot', 'оташ', 'fire'], emoji: '🔥', bg1: '#ef4444', bg2: '#f97316', text: 'HOT' },
  { id: 'stk_verified', title: 'Тасдиқшуда', keywords: ['verified', 'тасдиқ', 'blue'], emoji: '✓', bg1: '#3b82f6', bg2: '#0284c7', text: 'TOP ✓' },
  { id: 'stk_arrow', title: 'Тир', keywords: ['arrow', 'тир', 'capcut'], emoji: '↗️', bg1: '#facc15', bg2: '#f97316', text: 'ИН ҶО!' },
  { id: 'stk_tj_love', title: 'Тоҷикистон ♥', keywords: ['tajik', 'тоҷикистон', 'душанбе'], emoji: '🇹🇯', bg1: '#dc2626', bg2: '#15803d', text: 'ТОҶИКИСТОН' },
  { id: 'stk_neon_heart', title: 'Дили неон', keywords: ['heart', 'дил', 'love'], emoji: '💗', bg1: '#111827', bg2: '#db2777', text: 'LOVE' },
  { id: 'stk_star', title: 'Ситора', keywords: ['star', 'ситора', 'shine'], emoji: '⭐', bg1: '#eab308', bg2: '#f59e0b', text: 'STAR' },
  { id: 'stk_live', title: 'LIVE', keywords: ['live', 'эфир', 'тренд'], emoji: '🔴', bg1: '#e11d48', bg2: '#9f1239', text: 'LIVE' },
];

function makeAnimatedSvgDataUri(
  item: { emoji: string; bg1: string; bg2: string; text: string },
  isSticker = false,
): string {
  if (isSticker) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="100" viewBox="0 0 240 100">
      <defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${item.bg1}"/><stop offset="100%" stop-color="${item.bg2}"/></linearGradient></defs>
      <rect x="8" y="14" width="224" height="72" rx="36" fill="url(#sg)" stroke="rgba(255,255,255,0.85)" stroke-width="4"/>
      <text x="48" y="52" font-size="30" text-anchor="middle" dominant-baseline="middle">${item.emoji}</text>
      <text x="142" y="53" font-family="Arial,sans-serif" font-weight="900" font-size="18" fill="white" text-anchor="middle" dominant-baseline="middle" letter-spacing="0.5">${item.text}</text>
    </svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="150" viewBox="0 0 220 150">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${item.bg1}"/><stop offset="100%" stop-color="${item.bg2}"/></linearGradient></defs>
    <rect width="220" height="150" rx="22" fill="url(#g)"/>
    <text x="110" y="76" font-size="58" text-anchor="middle" dominant-baseline="middle">${item.emoji}
      <animateTransform attributeName="transform" type="scale" values="1;1.14;1" dur="1.2s" repeatCount="indefinite" additive="sum"/>
    </text>
    <text x="110" y="128" font-family="Arial,sans-serif" font-weight="800" font-size="18" fill="white" text-anchor="middle" letter-spacing="1.5">${item.text}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

gifsRouter.get('/search', async (req, res) => {
  try {
    const q = String(req.query['q'] ?? '').trim();
    const kind = req.query['type'] === 'stickers' ? 'stickers' : 'gifs';
    const giphyKey = process.env['GIPHY_API_KEY'];
    const tenorKey = process.env['TENOR_API_KEY'];

    if (giphyKey && giphyKey.trim().length > 0) {
      const resource = kind === 'stickers' ? 'stickers' : 'gifs';
      const endpoint = q
        ? `https://api.giphy.com/v1/${resource}/search?api_key=${encodeURIComponent(giphyKey)}&q=${encodeURIComponent(q)}&limit=30&rating=pg-13`
        : `https://api.giphy.com/v1/${resource}/trending?api_key=${encodeURIComponent(giphyKey)}&limit=30&rating=pg-13`;
      const upstream = await fetch(endpoint);
      if (upstream.ok) {
        const json = (await upstream.json()) as {
          data?: Array<{
            id: string;
            title?: string;
            images?: { fixed_width?: { url?: string }; downsized?: { url?: string }; original?: { url?: string } };
          }>;
        };
        const items: GifItem[] = (json.data ?? [])
          .map((g) => ({
            id: `giphy_${g.id}`,
            title: g.title || (kind === 'stickers' ? 'Стикер' : 'GIF'),
            url: g.images?.downsized?.url || g.images?.original?.url || '',
            previewUrl: g.images?.fixed_width?.url || g.images?.downsized?.url || '',
            source: 'giphy' as const,
          }))
          .filter((x) => x.url);
        res.json({ gifs: items, source: 'giphy', note: '' });
        return;
      }
    }

    if (tenorKey && tenorKey.trim().length > 0) {
      const stickerFlag = kind === 'stickers' ? '&searchfilter=sticker' : '';
      const endpoint = q
        ? `https://tenor.googleapis.com/v2/search?key=${encodeURIComponent(tenorKey)}&q=${encodeURIComponent(q)}&limit=30&media_filter=gif,tinygif${stickerFlag}`
        : `https://tenor.googleapis.com/v2/featured?key=${encodeURIComponent(tenorKey)}&limit=30&media_filter=gif,tinygif${stickerFlag}`;
      const upstream = await fetch(endpoint);
      if (upstream.ok) {
        const json = (await upstream.json()) as {
          results?: Array<{
            id: string;
            content_description?: string;
            media_formats?: { gif?: { url?: string }; tinygif?: { url?: string } };
          }>;
        };
        const items: GifItem[] = (json.results ?? [])
          .map((g) => ({
            id: `tenor_${g.id}`,
            title: g.content_description || (kind === 'stickers' ? 'Стикер' : 'GIF'),
            url: g.media_formats?.gif?.url || g.media_formats?.tinygif?.url || '',
            previewUrl: g.media_formats?.tinygif?.url || g.media_formats?.gif?.url || '',
            source: 'tenor' as const,
          }))
          .filter((x) => x.url);
        res.json({ gifs: items, source: 'tenor', note: '' });
        return;
      }
    }

    const lower = q.toLowerCase();
    const pool = kind === 'stickers' ? BUILTIN_STICKERS : BUILTIN_REACTIONS;
    const matched = lower
      ? pool.filter(
          (r) =>
            r.title.toLowerCase().includes(lower) ||
            r.text.toLowerCase().includes(lower) ||
            r.keywords.some((kw) => kw.includes(lower)),
        )
      : pool;

    const gifs: GifItem[] = (matched.length ? matched : pool).map((item) => {
      const uri = makeAnimatedSvgDataUri(item, kind === 'stickers');
      return {
        id: item.id,
        title: item.title,
        url: uri,
        previewUrl: uri,
        source: 'catalog',
      };
    });

    res.json({
      gifs,
      source: 'catalog',
      note: 'Каталоги дарунсохти GIF ва стикерҳои тоҷикӣ. Барои ҷустуҷӯи бемаҳдуди Giphy/Tenor калиди GIPHY_API_KEY ё TENOR_API_KEY-ро дар Secrets илова кунед.',
    });
  } catch (error) {
    console.error('GET /api/gifs/search failed:', error);
    res.status(500).json({ error: 'Ҷустуҷӯи GIF/стикер иҷро нашуд.' });
  }
});
