import React, { useEffect, useState } from 'react';

export const YOUTIME_LOGO_SRC = '/assets/aistudio/1795530927295_ffa4bb8b.jpg';

export function YouTimeLogo({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <img
      src={YOUTIME_LOGO_SRC}
      alt="YouTime"
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={`shrink-0 select-none object-cover rounded-[14%] ${className}`}
    />
  );
}

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<'logo' | 'word' | 'exit'>('logo');

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('word'), 480);
    const t2 = setTimeout(() => setPhase('exit'), 1350);
    const t3 = setTimeout(() => onDone(), 1650);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#000000] text-[#F4F5FA] transition-opacity duration-300 ${
        phase === 'exit' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center gap-4">
        <div className="animate-yt-logo">
          <YouTimeLogo size={112} className="rounded-none" />
        </div>
        <div
          className={`flex flex-col items-center transition-all duration-500 ${
            phase === 'logo' ? 'opacity-0 translate-y-2' : 'opacity-100 translate-y-0'
          }`}
        >
          <span className="font-display text-3xl font-bold tracking-tight">YouTime</span>
          <span className="mt-1 text-xs text-[#9398B0]">Видео · Муошират · AI</span>
        </div>
      </div>
    </div>
  );
}
