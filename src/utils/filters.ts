export type FilterCategory = 'beauty' | 'color' | 'light' | 'creative' | 'face' | 'extra';

export interface CameraFilter {
  id: string;
  name: string;
  category: FilterCategory;
  cssFilter: string;
  overlayGradient?: string;
  vignette?: number;
  mirror?: boolean;
  glitch?: boolean;
  grain?: number;
  rgbSplit?: boolean;
  faceGuide?: 'frame' | 'eyes' | 'soft_glow' | 'makeup' | 'crown';
  requiresLandmarkNote?: string;
}

export const FILTER_CATEGORIES: Array<{ id: 'all' | FilterCategory; label: string }> = [
  { id: 'all', label: 'Ҳама' },
  { id: 'beauty', label: 'Зебоӣ' },
  { id: 'color', label: 'Ранг' },
  { id: 'light', label: 'Нур' },
  { id: 'creative', label: 'Эҷодӣ' },
  { id: 'face', label: 'Чеҳра' },
  { id: 'extra', label: 'Иловагӣ' },
];

export const CAMERA_FILTERS: CameraFilter[] = [
  { id: 'normal', name: 'Аслӣ', category: 'beauty', cssFilter: 'none' },
  // A. BEAUTY (10)
  { id: 'soft_beauty', name: 'Soft Beauty', category: 'beauty', cssFilter: 'brightness(1.06) contrast(0.95) saturate(1.08) blur(0.35px)' },
  { id: 'smooth_skin', name: 'Smooth Skin', category: 'beauty', cssFilter: 'brightness(1.05) contrast(0.92) saturate(1.05) blur(0.55px)' },
  { id: 'natural_beauty', name: 'Natural Beauty', category: 'beauty', cssFilter: 'brightness(1.03) contrast(1.02) saturate(1.06)' },
  { id: 'bright_face', name: 'Bright Face', category: 'beauty', cssFilter: 'brightness(1.14) contrast(0.98) saturate(1.04)' },
  { id: 'clear_skin', name: 'Clear Skin', category: 'beauty', cssFilter: 'brightness(1.07) contrast(1.03) saturate(0.96)' },
  { id: 'gentle_face', name: 'Gentle Face', category: 'beauty', cssFilter: 'brightness(1.05) contrast(0.9) saturate(1.1) sepia(0.06)' },
  { id: 'soft_glow', name: 'Soft Glow', category: 'beauty', cssFilter: 'brightness(1.1) contrast(0.94) saturate(1.08)', overlayGradient: 'radial-gradient(circle at 50% 42%, rgba(255,235,245,0.18), transparent 62%)' },
  { id: 'natural_light', name: 'Natural Light', category: 'beauty', cssFilter: 'brightness(1.08) contrast(1.01) saturate(1.05) sepia(0.04)' },
  { id: 'portrait_beauty', name: 'Portrait Beauty', category: 'beauty', cssFilter: 'brightness(1.04) contrast(1.05) saturate(1.07)', vignette: 0.25 },
  { id: 'clean_look', name: 'Clean Look', category: 'beauty', cssFilter: 'brightness(1.06) contrast(1.06) saturate(0.92)' },

  // B. COLOR (10)
  { id: 'cinema', name: 'Cinema', category: 'color', cssFilter: 'contrast(1.16) saturate(0.88) sepia(0.12) brightness(0.96)', vignette: 0.35 },
  { id: 'vintage', name: 'Vintage', category: 'color', cssFilter: 'sepia(0.38) contrast(0.95) brightness(0.98) saturate(0.85)', grain: 0.14 },
  { id: 'warm', name: 'Warm', category: 'color', cssFilter: 'sepia(0.22) saturate(1.22) brightness(1.04)' },
  { id: 'cold', name: 'Cold', category: 'color', cssFilter: 'hue-rotate(175deg) saturate(0.55) brightness(1.02) contrast(1.08)', overlayGradient: 'linear-gradient(180deg, rgba(56,189,248,0.14), rgba(15,23,42,0.14))' },
  { id: 'sunset', name: 'Sunset', category: 'color', cssFilter: 'sepia(0.28) saturate(1.4) hue-rotate(-14deg) brightness(1.02)', overlayGradient: 'linear-gradient(135deg, rgba(251,146,60,0.18), rgba(168,85,247,0.18))' },
  { id: 'golden', name: 'Golden', category: 'color', cssFilter: 'sepia(0.32) saturate(1.28) brightness(1.07) contrast(1.05)' },
  { id: 'purple', name: 'Purple', category: 'color', cssFilter: 'saturate(1.2) contrast(1.06)', overlayGradient: 'linear-gradient(145deg, rgba(168,85,247,0.28), rgba(59,130,246,0.14))' },
  { id: 'blue_night', name: 'Blue Night', category: 'color', cssFilter: 'brightness(0.86) contrast(1.18) saturate(1.15)', overlayGradient: 'linear-gradient(180deg, rgba(30,64,175,0.26), rgba(7,7,13,0.34))' },
  { id: 'retro', name: 'Retro', category: 'color', cssFilter: 'sepia(0.45) hue-rotate(-10deg) contrast(1.08) saturate(0.92)', vignette: 0.3 },
  { id: 'classic', name: 'Classic', category: 'color', cssFilter: 'grayscale(1) contrast(1.18) brightness(1.02)' },

  // C. LIGHT (10)
  { id: 'neon_light', name: 'Neon Light', category: 'light', cssFilter: 'contrast(1.22) saturate(1.45) brightness(1.04)', overlayGradient: 'linear-gradient(125deg, rgba(168,85,247,0.25), transparent 45%, rgba(56,189,248,0.25))' },
  { id: 'glow', name: 'Glow', category: 'light', cssFilter: 'brightness(1.12) contrast(1.04) saturate(1.14)', overlayGradient: 'radial-gradient(circle, rgba(255,255,255,0.18), transparent 65%)' },
  { id: 'soft_light', name: 'Soft Light', category: 'light', cssFilter: 'brightness(1.09) contrast(0.91) saturate(1.04)' },
  { id: 'bright_light', name: 'Bright Light', category: 'light', cssFilter: 'brightness(1.22) contrast(0.98) saturate(1.02)' },
  { id: 'dark_light', name: 'Dark Light', category: 'light', cssFilter: 'brightness(0.78) contrast(1.26) saturate(0.9)', vignette: 0.45 },
  { id: 'rainbow_light', name: 'Rainbow Light', category: 'light', cssFilter: 'saturate(1.3) contrast(1.06)', overlayGradient: 'linear-gradient(120deg, rgba(244,63,94,0.2), rgba(250,204,21,0.14), rgba(56,189,248,0.2), rgba(168,85,247,0.2))' },
  { id: 'color_light', name: 'Color Light', category: 'light', cssFilter: 'saturate(1.38) brightness(1.03)', overlayGradient: 'radial-gradient(circle at 20% 20%, rgba(168,85,247,0.28), transparent 55%)' },
  { id: 'dream_light', name: 'Dream Light', category: 'light', cssFilter: 'brightness(1.1) contrast(0.88) saturate(1.15) blur(0.4px)', overlayGradient: 'radial-gradient(circle at 75% 25%, rgba(236,72,153,0.2), transparent 60%)' },
  { id: 'night_light', name: 'Night Light', category: 'light', cssFilter: 'brightness(0.9) contrast(1.14) saturate(1.1) hue-rotate(-8deg)', overlayGradient: 'linear-gradient(0deg, rgba(88,28,135,0.24), transparent 60%)' },
  { id: 'studio_light', name: 'Studio Light', category: 'light', cssFilter: 'brightness(1.09) contrast(1.12) saturate(0.98)', overlayGradient: 'radial-gradient(circle at 50% 35%, rgba(255,255,255,0.16), transparent 65%)' },

  // D. CREATIVE (10)
  { id: 'cartoon_style', name: 'Cartoon Style', category: 'creative', cssFilter: 'contrast(1.48) saturate(1.85) brightness(1.06)' },
  { id: 'dream_effect', name: 'Dream Effect', category: 'creative', cssFilter: 'brightness(1.12) contrast(0.86) blur(0.8px) saturate(1.22)' },
  { id: 'blur_background', name: 'Soft Focus', category: 'creative', cssFilter: 'contrast(1.05) saturate(1.08)', vignette: 0.42 },
  { id: 'mirror_effect', name: 'Mirror Effect', category: 'creative', cssFilter: 'contrast(1.04) saturate(1.05)', mirror: true },
  { id: 'rgb_effect', name: 'RGB Effect', category: 'creative', cssFilter: 'contrast(1.16) saturate(1.28)', rgbSplit: true },
  { id: 'glitch', name: 'Glitch', category: 'creative', cssFilter: 'contrast(1.25) saturate(1.4)', glitch: true, rgbSplit: true },
  { id: 'vhs', name: 'VHS', category: 'creative', cssFilter: 'sepia(0.18) contrast(1.1) saturate(0.88) brightness(0.97)', grain: 0.22, rgbSplit: true },
  { id: 'film_grain', name: 'Film Grain', category: 'creative', cssFilter: 'contrast(1.12) saturate(0.92)', grain: 0.28 },
  { id: 'light_leak', name: 'Light Leak', category: 'creative', cssFilter: 'contrast(1.05) saturate(1.12)', overlayGradient: 'linear-gradient(108deg, rgba(251,146,60,0.38) 0%, rgba(244,63,94,0.18) 28%, transparent 56%)' },
  { id: 'motion_blur', name: 'Soft Trail', category: 'creative', cssFilter: 'blur(0.75px) contrast(1.08) saturate(1.14)' },

  // E. FACE & PORTRAIT OVERLAYS (10) — honest real Canvas/CSS overlays (no fake AI face tracking claimed)
  { id: 'face_frame', name: 'Face Frame', category: 'face', cssFilter: 'brightness(1.05) contrast(1.04)', faceGuide: 'frame' },
  { id: 'face_lighting', name: 'Face Lighting', category: 'face', cssFilter: 'brightness(1.1) contrast(1.04)', faceGuide: 'soft_glow', overlayGradient: 'radial-gradient(ellipse at 50% 42%, rgba(255,250,240,0.22), transparent 52%)' },
  { id: 'virtual_makeup', name: 'Rosy Tint', category: 'face', cssFilter: 'brightness(1.06) saturate(1.2) contrast(1.02)', faceGuide: 'makeup', overlayGradient: 'radial-gradient(circle at 50% 48%, rgba(244,114,182,0.16), transparent 48%)' },
  { id: 'color_makeup', name: 'Violet Glow', category: 'face', cssFilter: 'brightness(1.05) saturate(1.24)', faceGuide: 'makeup', overlayGradient: 'radial-gradient(circle at 50% 44%, rgba(168,85,247,0.2), transparent 50%)' },
  { id: 'soft_portrait', name: 'Soft Portrait', category: 'face', cssFilter: 'brightness(1.07) contrast(0.92) blur(0.3px)', vignette: 0.32 },
  { id: 'eye_effect', name: 'Eye Spark', category: 'face', cssFilter: 'contrast(1.12) saturate(1.15) brightness(1.06)', faceGuide: 'eyes', requiresLandmarkNote: 'Пайгирии автоматии чеҳра ба модели WebGL/ML ниёз дорад; ҳоло режими равшанкунии портрет фаъол аст.' },
  { id: 'smile_effect', name: 'Warm Smile', category: 'face', cssFilter: 'brightness(1.09) saturate(1.18) sepia(0.08)', overlayGradient: 'radial-gradient(circle at 50% 55%, rgba(254,215,170,0.18), transparent 45%)' },
  { id: 'face_tracking', name: 'Portrait Guide', category: 'face', cssFilter: 'contrast(1.05) brightness(1.04)', faceGuide: 'frame', requiresLandmarkNote: 'Чорчӯбаи портретӣ барои ҷойгиркунии чеҳра дар марказ.' },
  { id: 'bg_tone', name: 'Studio Matte', category: 'face', cssFilter: 'contrast(1.1) brightness(0.95) saturate(0.9)', vignette: 0.58 },
  { id: 'creative_mask', name: 'Cyber Crown', category: 'face', cssFilter: 'contrast(1.12) saturate(1.22)', faceGuide: 'crown', overlayGradient: 'linear-gradient(180deg, rgba(168,85,247,0.2), transparent 42%)' },

  // F. EXTRA (20)
  { id: 'cyber_violet', name: 'Cyber Violet', category: 'extra', cssFilter: 'contrast(1.18) saturate(1.32)', overlayGradient: 'linear-gradient(155deg, rgba(124,58,237,0.26), rgba(14,165,233,0.16))' },
  { id: 'arctic', name: 'Arctic', category: 'extra', cssFilter: 'brightness(1.08) contrast(1.08) saturate(0.68)', overlayGradient: 'linear-gradient(180deg, rgba(186,230,253,0.2), transparent)' },
  { id: 'emerald', name: 'Emerald', category: 'extra', cssFilter: 'contrast(1.1) saturate(1.15)', overlayGradient: 'linear-gradient(135deg, rgba(16,185,129,0.2), rgba(6,78,59,0.18))' },
  { id: 'amber', name: 'Amber', category: 'extra', cssFilter: 'sepia(0.36) saturate(1.32) contrast(1.08)' },
  { id: 'crimson', name: 'Crimson', category: 'extra', cssFilter: 'contrast(1.18) saturate(1.2)', overlayGradient: 'linear-gradient(145deg, rgba(225,29,72,0.24), transparent 65%)' },
  { id: 'noir', name: 'Noir', category: 'extra', cssFilter: 'grayscale(1) contrast(1.42) brightness(0.9)', vignette: 0.45 },
  { id: 'silver', name: 'Silver', category: 'extra', cssFilter: 'grayscale(0.92) brightness(1.12) contrast(1.08)' },
  { id: 'cobalt', name: 'Cobalt', category: 'extra', cssFilter: 'contrast(1.14) saturate(1.12)', overlayGradient: 'linear-gradient(135deg, rgba(37,99,235,0.25), rgba(15,23,42,0.2))' },
  { id: 'rose_gold', name: 'Rose Gold', category: 'extra', cssFilter: 'sepia(0.18) saturate(1.22) brightness(1.06)', overlayGradient: 'linear-gradient(135deg, rgba(251,113,133,0.18), rgba(251,191,36,0.14))' },
  { id: 'midnight', name: 'Midnight', category: 'extra', cssFilter: 'brightness(0.8) contrast(1.28) saturate(1.05)', overlayGradient: 'radial-gradient(circle, rgba(99,102,241,0.14), rgba(2,6,23,0.45))' },
  { id: 'mocha', name: 'Mocha', category: 'extra', cssFilter: 'sepia(0.42) brightness(0.92) contrast(1.12) saturate(0.85)' },
  { id: 'mint', name: 'Mint', category: 'extra', cssFilter: 'brightness(1.07) saturate(1.08)', overlayGradient: 'linear-gradient(180deg, rgba(45,212,191,0.18), transparent)' },
  { id: 'peach', name: 'Peach', category: 'extra', cssFilter: 'brightness(1.07) saturate(1.18) sepia(0.12)', overlayGradient: 'linear-gradient(145deg, rgba(253,186,116,0.2), rgba(251,113,133,0.12))' },
  { id: 'fade', name: 'Fade', category: 'extra', cssFilter: 'contrast(0.82) brightness(1.08) saturate(0.82)' },
  { id: 'high_key', name: 'High Key', category: 'extra', cssFilter: 'brightness(1.24) contrast(1.08) saturate(0.84)' },
  { id: 'low_key', name: 'Low Key', category: 'extra', cssFilter: 'brightness(0.76) contrast(1.36) saturate(0.92)' },
  { id: 'duotone_cool', name: 'Indigo Cyan', category: 'extra', cssFilter: 'grayscale(0.7) contrast(1.2)', overlayGradient: 'linear-gradient(135deg, rgba(79,70,229,0.34), rgba(6,182,212,0.3))' },
  { id: 'duotone_warm', name: 'Plum Amber', category: 'extra', cssFilter: 'grayscale(0.65) contrast(1.22)', overlayGradient: 'linear-gradient(135deg, rgba(147,51,234,0.3), rgba(245,158,11,0.26))' },
  { id: 'sharp_hd', name: 'Crisp HD', category: 'extra', cssFilter: 'contrast(1.18) saturate(1.12) brightness(1.03)' },
  { id: 'pastel', name: 'Pastel', category: 'extra', cssFilter: 'brightness(1.1) contrast(0.88) saturate(1.16)', overlayGradient: 'linear-gradient(145deg, rgba(216,180,254,0.16), rgba(186,230,253,0.16))' },
];

export function getFilterById(id?: string): CameraFilter {
  if (!id) return CAMERA_FILTERS[0];
  return CAMERA_FILTERS.find((f) => f.id === id) ?? CAMERA_FILTERS[0];
}
