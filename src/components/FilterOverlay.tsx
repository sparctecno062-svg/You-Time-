import React from 'react';
import { getFilterById } from '../utils/filters';

export function FilterOverlay({
  filterId,
  children,
  className = '',
  style,
}: {
  filterId?: string;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const filter = getFilterById(filterId);

  return (
    <div className={`relative overflow-hidden ${className}`} style={style}>
      <div
        className="w-full h-full"
        style={{
          filter: filter.cssFilter !== 'none' ? filter.cssFilter : undefined,
          transform: filter.mirror ? 'scaleX(-1)' : undefined,
        }}
      >
        {children}
      </div>

      {filter.overlayGradient && (
        <div
          className="pointer-events-none absolute inset-0 mix-blend-screen"
          style={{ background: filter.overlayGradient }}
        />
      )}

      {filter.vignette ? (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle, transparent 48%, rgba(0,0,0,${filter.vignette}) 100%)`,
          }}
        />
      ) : null}

      {filter.rgbSplit && (
        <div
          className="pointer-events-none absolute inset-0 opacity-25 mix-blend-screen"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,0,90,0.35), transparent 18%, transparent 82%, rgba(0,210,255,0.35))',
          }}
        />
      )}

      {filter.glitch && (
        <div
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 1px, transparent 1px, transparent 4px)',
          }}
        />
      )}

      {filter.grain ? (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: filter.grain,
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.5) 1px, transparent 0)',
            backgroundSize: '3px 3px',
          }}
        />
      ) : null}

      {filter.faceGuide === 'frame' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="w-[54%] h-[62%] rounded-[48%] border border-dashed border-violet-300/70" />
        </div>
      )}

      {filter.faceGuide === 'crown' && (
        <div className="pointer-events-none absolute inset-x-0 top-[14%] flex justify-center">
          <svg width="72" height="36" viewBox="0 0 72 36" fill="none" aria-hidden="true">
            <path
              d="M8 28L14 10L28 20L36 6L44 20L58 10L64 28H8Z"
              stroke="#C084FC"
              strokeWidth="2.5"
              fill="rgba(168,85,247,0.22)"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}
    </div>
  );
}
