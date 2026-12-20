import React, { useEffect, useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: number;
  ring?: 'none' | 'unseen' | 'seen';
  className?: string;
}

export function Avatar({ src, name, size = 40, ring = 'none', className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);
  const initials = (name || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const ringClass =
    ring === 'unseen'
      ? 'p-[2px] bg-gradient-to-tr from-violet-600 via-fuchsia-500 to-sky-400'
      : ring === 'seen'
        ? 'p-[2px] bg-slate-300 dark:bg-slate-700'
        : '';

  const innerSize = ring === 'none' ? size : Math.max(20, size - 4);

  return (
    <div
      className={`rounded-full shrink-0 flex items-center justify-center ${ringClass} ${className}`}
      style={{ width: size, height: size }}
    >
      <div
        className="rounded-full overflow-hidden flex items-center justify-center bg-gradient-to-br from-violet-700 to-sky-600 text-white font-semibold select-none"
        style={{ width: innerSize, height: innerSize, fontSize: Math.max(11, Math.round(innerSize * 0.36)) }}
      >
        {src && !failed ? (
          <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials || 'Y'}</span>
        )}
      </div>
    </div>
  );
}
