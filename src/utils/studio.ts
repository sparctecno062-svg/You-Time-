export interface StudioFont {
  id: string;
  label: string;
  family: string;
  weight?: number;
}

// 50 Cyrillic/Tajik-friendly & stylish video typography fonts
export const STUDIO_FONTS: StudioFont[] = [
  { id: 'inter', label: 'Inter', family: "'Inter', sans-serif", weight: 700 },
  { id: 'roboto', label: 'Roboto', family: "'Roboto', sans-serif", weight: 700 },
  { id: 'montserrat', label: 'Montserrat', family: "'Montserrat', sans-serif", weight: 800 },
  { id: 'poppins', label: 'Poppins', family: "'Poppins', sans-serif", weight: 700 },
  { id: 'oswald', label: 'Oswald', family: "'Oswald', sans-serif", weight: 700 },
  { id: 'bebas', label: 'Bebas Neue', family: "'Bebas Neue', sans-serif", weight: 400 },
  { id: 'playfair', label: 'Playfair', family: "'Playfair Display', serif", weight: 700 },
  { id: 'lobster', label: 'Lobster', family: "'Lobster', cursive", weight: 400 },
  { id: 'pacifico', label: 'Pacifico', family: "'Pacifico', cursive", weight: 400 },
  { id: 'comfortaa', label: 'Comfortaa', family: "'Comfortaa', sans-serif", weight: 700 },
  { id: 'russo', label: 'Russo One', family: "'Russo One', sans-serif", weight: 400 },
  { id: 'rubik', label: 'Rubik', family: "'Rubik', sans-serif", weight: 700 },
  { id: 'nunito', label: 'Nunito', family: "'Nunito', sans-serif", weight: 800 },
  { id: 'raleway', label: 'Raleway', family: "'Raleway', sans-serif", weight: 700 },
  { id: 'merriweather', label: 'Merriweather', family: "'Merriweather', serif", weight: 700 },
  { id: 'caveat', label: 'Caveat', family: "'Caveat', cursive", weight: 700 },
  { id: 'marck', label: 'Marck Script', family: "'Marck Script', cursive", weight: 400 },
  { id: 'neucha', label: 'Neucha', family: "'Neucha', cursive", weight: 400 },
  { id: 'badscript', label: 'Bad Script', family: "'Bad Script', cursive", weight: 400 },
  { id: 'amatic', label: 'Amatic SC', family: "'Amatic SC', sans-serif", weight: 700 },
  { id: 'pressstart', label: 'Pixel Retro', family: "'Press Start 2P', monospace", weight: 400 },
  { id: 'jura', label: 'Jura', family: "'Jura', sans-serif", weight: 700 },
  { id: 'exo2', label: 'Exo 2', family: "'Exo 2', sans-serif", weight: 800 },
  { id: 'ubuntu', label: 'Ubuntu', family: "'Ubuntu', sans-serif", weight: 700 },
  { id: 'ptsans', label: 'PT Sans', family: "'PT Sans', sans-serif", weight: 700 },
  { id: 'ptserif', label: 'PT Serif', family: "'PT Serif', serif", weight: 700 },
  { id: 'lora', label: 'Lora', family: "'Lora', serif", weight: 700 },
  { id: 'bitter', label: 'Bitter', family: "'Bitter', serif", weight: 700 },
  { id: 'yanone', label: 'Yanone', family: "'Yanone Kaffeesatz', sans-serif", weight: 700 },
  { id: 'bellota', label: 'Bellota', family: "'Bellota Text', cursive", weight: 700 },
  { id: 'prata', label: 'Prata', family: "'Prata', serif", weight: 400 },
  { id: 'forum', label: 'Forum', family: "'Forum', serif", weight: 400 },
  { id: 'kelly', label: 'Kelly Slab', family: "'Kelly Slab', sans-serif", weight: 400 },
  { id: 'pangolin', label: 'Pangolin', family: "'Pangolin', cursive", weight: 400 },
  { id: 'seymour', label: 'Seymour One', family: "'Seymour One', sans-serif", weight: 400 },
  { id: 'monomakh', label: 'Unbounded', family: "'Unbounded', sans-serif", weight: 700 },
  { id: 'philosopher', label: 'Philosopher', family: "'Philosopher', sans-serif", weight: 700 },
  { id: 'elMessiri', label: 'El Messiri', family: "'El Messiri', sans-serif", weight: 700 },
  { id: 'arsenal', label: 'Arsenal', family: "'Arsenal', sans-serif", weight: 700 },
  { id: 'fira', label: 'Fira Sans', family: "'Fira Sans', sans-serif", weight: 700 },
  { id: 'firaMono', label: 'Fira Code', family: "'JetBrains Mono', monospace", weight: 700 },
  { id: 'interTight', label: 'Impact Bold', family: "Impact, 'Arial Black', sans-serif", weight: 900 },
  { id: 'georgia', label: 'Georgia Classic', family: "Georgia, serif", weight: 700 },
  { id: 'trebuchet', label: 'Trebuchet', family: "'Trebuchet MS', sans-serif", weight: 700 },
  { id: 'verdana', label: 'Verdana Wide', family: "Verdana, sans-serif", weight: 700 },
  { id: 'times', label: 'Times Editorial', family: "'Times New Roman', serif", weight: 700 },
  { id: 'courier', label: 'Typewriter', family: "'Courier New', monospace", weight: 700 },
  { id: 'palatino', label: 'Palatino', family: "'Palatino Linotype', serif", weight: 700 },
  { id: 'comic', label: 'Comic Play', family: "'Comic Sans MS', cursive", weight: 700 },
  { id: 'system', label: 'System Clean', family: "system-ui, sans-serif", weight: 800 },
];

export interface StudioEffect {
  id: string;
  label: string;
  className: string;
  emoji: string;
}

export const STUDIO_EFFECTS: StudioEffect[] = [
  { id: 'none', label: 'Бе эффект', className: '', emoji: '🚫' },
  { id: 'glitch', label: 'Glitch', className: 'yt-fx-glitch', emoji: '⚡' },
  { id: 'vhs', label: 'VHS Retro', className: 'yt-fx-vhs', emoji: '📼' },
  { id: 'zoom_pulse', label: 'Zoom Pulse', className: 'yt-fx-zoom', emoji: '🔍' },
  { id: 'shake', label: 'Ларзиш', className: 'yt-fx-shake', emoji: '📳' },
  { id: 'flash', label: 'Flash', className: 'yt-fx-flash', emoji: '✨' },
  { id: 'neon_glow', label: 'Neon Glow', className: 'yt-fx-neon', emoji: '💜' },
  { id: 'rainbow', label: 'Рангинкамон', className: 'yt-fx-rainbow', emoji: '🌈' },
  { id: 'cinema', label: 'Cinema Bars', className: 'yt-fx-cinema', emoji: '🎬' },
  { id: 'vignette', label: 'Vignette', className: 'yt-fx-vignette', emoji: '🕶️' },
  { id: 'dreamy', label: 'Dreamy Soft', className: 'yt-fx-dreamy', emoji: '☁️' },
  { id: 'rgb_split', label: 'RGB Split', className: 'yt-fx-rgb', emoji: '🎛️' },
  { id: 'mirror', label: 'Оина', className: 'yt-fx-mirror', emoji: '🪞' },
  { id: 'vintage', label: 'Филми кӯҳна', className: 'yt-fx-vintage', emoji: '🎞️' },
  { id: 'gold_glow', label: 'Тиллоӣ', className: 'yt-fx-gold', emoji: '👑' },
  { id: 'cyber', label: 'Cyberpunk', className: 'yt-fx-cyber', emoji: '🤖' },
  { id: 'sparkle', label: 'Дурахш', className: 'yt-fx-sparkle', emoji: '💫' },
  { id: 'freeze_bw', label: 'Dramatic B&W', className: 'yt-fx-bw', emoji: '🖤' },
  { id: 'warm_sun', label: 'Офтобӣ', className: 'yt-fx-warm', emoji: '🌅' },
  { id: 'ice_blue', label: 'Яхбаста', className: 'yt-fx-ice', emoji: '❄️' },
];

export const STICKER_CATEGORIES: Array<{ id: string; label: string; items: string[] }> = [
  {
    id: 'trend',
    label: 'Тренд',
    items: ['🔥', '💯', '🚀', '⚡', '👑', '💎', '✨', '🌟', '🎉', '🥳', '🤯', '🤩', '🫶', '💥', '🏆', '🥇', '📈', '🎬', '🎥', '📸'],
  },
  {
    id: 'emoji',
    label: 'Эмоҷӣ',
    items: ['😂', '🤣', '😍', '🥰', '😘', '😎', '🤪', '😜', '😇', '🥺', '😭', '😤', '😱', '🤔', '🤭', '🫡', '🫠', '🤫', '😬', '😴'],
  },
  {
    id: 'love',
    label: 'Муҳаббат',
    items: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💖', '💗', '💓', '💞', '💕', '💘', '💝', '💌', '🌹', '💐', '💋', '🫂'],
  },
  {
    id: 'tajik',
    label: 'Тоҷикистон',
    items: ['🇹🇯', '🏔️', '⛰️', '🍵', '🍞', '🥘', '🍉', '🍇', '🍑', '🌙', '☀️', '🦅', '🐎', '🕌', '🏙️', '🌄', '🌸', '🎶', '🪕', '🪘'],
  },
  {
    id: 'music',
    label: 'Мусиқӣ',
    items: ['🎵', '🎶', '🎧', '🎤', '🎙️', '🎸', '🎹', '🥁', '🎷', '🎺', '🎻', '📻', '🔊', '💿', '🪩', '💃', '🕺', '🎼', '🎚️', '🎛️'],
  },
  {
    id: 'gestures',
    label: 'Ишораҳо',
    items: ['👍', '👎', '👏', '🙌', '🤝', '🙏', '💪', '✌️', '🤞', '🤟', '🤘', '👌', '🤌', '👈', '👉', '👆', '👇', '☝️', '👋', '✊'],
  },
  {
    id: 'travel',
    label: 'Сафар',
    items: ['✈️', '🚗', '🏎️', '🏍️', '🚲', '🚂', '🚢', '🏖️', '🏝️', '🗺️', '🧭', '🏕️', '⛺', '🌅', '🌆', '🌉', '🗽', '🎡', '🎢', '📸'],
  },
  {
    id: 'sport',
    label: 'Варзиш',
    items: ['⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🥊', '🏋️', '🏃', '🚴', '🏊', '🧘', '🎯', '🏅', '🥈', '🥉', '🎮', '🕹️', '♟️', '🧩'],
  },
  {
    id: 'badges',
    label: 'Стикер-матн',
    items: ['NEW!', 'TOP!', 'LIVE', 'VIP', 'HOT 🔥', 'OMG!', 'WOW!', 'BOOM!', 'YES!', '100%', 'SUBSCRIBE', 'FOLLOW', 'LIKE ❤️', 'SHARE ↗', 'CLIPS', 'YOUTIME', '2026', 'BEST', 'TREND', 'MUSIC ♪'],
  },
  {
    id: 'tajik_trend',
    label: 'TikTok тренд',
    items: ['Пайравӣ кун +', 'Лайк мон ❤️', 'То охир бин ▶️', 'Шарҳ навис 💬', 'Шер кун ↗', 'POV: Ин ҷо...', 'Интизор шав 🔔', 'Ҷавоб ↩', '100K 👑', 'ОТАШ 🔥', 'ТОП ✓', 'БЕҲТАРИН', 'ТОҶИКИСТОН 🇹🇯', 'ДУШАНБЕ', 'САЛОМ!', 'РАҲМАТ!', 'ВАУ 🤩', 'СУПЕР!', 'ЗӮР!', 'ОФАРИН!'],
  },
  {
    id: 'arrows',
    label: 'Тир ва ишора',
    items: ['↗️', '➡️', '⬆️', '⬇️', '⬅️', '↪️', '↩️', '🔄', '🔁', '▶️', '⏸️', '⏹️', '⏩', '⏭️', '📍', '🎯', '✅', '❌', '❗', '❓'],
  },
];

export const EFFECT_CATEGORIES = [
  { id: 'all', label: 'Тренд' },
  { id: 'video', label: 'Видео' },
  { id: 'color', label: 'Ранг' },
  { id: 'light', label: 'Рӯшноӣ' },
  { id: 'motion', label: 'Ҳаракат' },
  { id: 'retro', label: 'Ретро' },
] as const;

export const STICKER_ANIMATIONS = [
  { id: 'none', label: 'Пайдошавӣ' },
  { id: 'bounce', label: 'Ҷаҳиш' },
  { id: 'spin', label: 'Чарх' },
  { id: 'shake', label: 'Ларзиш' },
  { id: 'pulse', label: 'Нопадидшавӣ' },
] as const;

// Flattened list (220 stickers total!)
export const ALL_STUDIO_STICKERS = STICKER_CATEGORIES.flatMap((c) => c.items);

export const USERNAME_COOLDOWN_DAYS = 10;

export function canChangeUsername(
  lastChangedAt: string | Date | null | undefined,
  nowMs: number = Date.now(),
): { allowed: boolean; daysLeft: number } {
  if (!lastChangedAt) return { allowed: true, daysLeft: 0 };
  const lastMs = typeof lastChangedAt === 'string' ? new Date(lastChangedAt).getTime() : lastChangedAt.getTime();
  if (!Number.isFinite(lastMs)) return { allowed: true, daysLeft: 0 };
  const elapsedMs = nowMs - lastMs;
  const cooldownMs = USERNAME_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  if (elapsedMs >= cooldownMs) return { allowed: true, daysLeft: 0 };
  const daysLeft = Math.ceil((cooldownMs - elapsedMs) / (24 * 60 * 60 * 1000));
  return { allowed: false, daysLeft: Math.max(1, daysLeft) };
}

export function computeModerationDelaySec(durationSec: number): number {
  const safe = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 15;
  // Scale linearly from 30s (<=15s clips) up to 180s (3 min for >=120s videos)
  if (safe <= 15) return 30;
  if (safe >= 120) return 180;
  return Math.round(30 + ((safe - 15) / (120 - 15)) * 150);
}

export function validateOnboardingPassword(password: string): { valid: boolean; error?: string } {
  const p = String(password ?? '');
  if (p.length < 8) {
    return { valid: false, error: 'Парол бояд ҳадди ақал аз 8 аломат иборат бошад.' };
  }
  return { valid: true };
}
