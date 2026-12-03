import React, { useId } from 'react';
import { containsArabic, getStampInkHex } from '../lib/stamp.ts';
import type { TeacherStampConfig } from '../lib/types.ts';

interface TeacherStampBadgeProps {
  stamp: TeacherStampConfig;
  size?: number;
  onDarkBackground?: boolean;
  className?: string;
}

export const TeacherStampBadge: React.FC<TeacherStampBadgeProps> = ({
  stamp,
  size = 96,
  onDarkBackground = true,
  className = '',
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!stamp.enabled) {
    return null;
  }

  if (stamp.customImageDataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`inline-flex items-center justify-center shrink-0 -rotate-6 select-none ${className}`}
      >
        <img
          src={stamp.customImageDataUrl}
          alt={`Official stamp: ${stamp.title}`}
          className="max-w-full max-h-full object-contain drop-shadow-sm"
        />
      </div>
    );
  }

  const ink = getStampInkHex(stamp.inkColor, onDarkBackground);

  if (stamp.style === 'rectangular') {
    const width = Math.round(size * 1.52);
    const height = Math.round(size * 0.74);
    const titleRtl = containsArabic(stamp.title);
    return (
      <div
        style={{
          width,
          minHeight: height,
          borderColor: ink,
          color: ink,
        }}
        aria-label={`Official stamp: ${stamp.title}`}
        className={`inline-flex flex-col items-center justify-center px-2.5 py-1.5 border-2 rounded-sm -rotate-6 select-none relative shrink-0 ${
          onDarkBackground ? 'bg-zinc-950/60' : 'bg-white/85'
        } ${className}`}
      >
        <div
          style={{ borderColor: ink }}
          className="w-full h-full border px-2 py-1 flex flex-col items-center justify-center text-center leading-tight"
        >
          <span
            dir={titleRtl ? 'rtl' : 'ltr'}
            className="text-[11px] font-extrabold tracking-wide truncate max-w-full"
          >
            {stamp.title}
          </span>
          {stamp.subtitle && (
            <span
              dir={containsArabic(stamp.subtitle) ? 'rtl' : 'ltr'}
              className="text-[7.5px] font-mono tracking-wide uppercase opacity-90 truncate max-w-full mt-0.5"
            >
              {stamp.subtitle}
            </span>
          )}
          {stamp.badgeText && (
            <span
              dir={containsArabic(stamp.badgeText) ? 'rtl' : 'ltr'}
              className="text-[8.5px] font-mono font-bold tracking-widest uppercase mt-1"
            >
              ★ {stamp.badgeText} ★
            </span>
          )}
        </div>
      </div>
    );
  }

  const topArcId = `stamp-top-${uid}`;
  const bottomArcId = `stamp-bot-${uid}`;
  const titleHasArabic = containsArabic(stamp.title);

  // If title is Arabic (e.g. أسر أسلام), render it unbroken in the center banner
  // and place Latin subtitle/badge on top & bottom arcs for crisp ligatures.
  const topText = titleHasArabic
    ? (stamp.subtitle || 'DEUTSCHKURS').slice(0, 28).toUpperCase()
    : stamp.title.slice(0, 24);
  const bottomText = titleHasArabic
    ? (stamp.badgeText || 'GEPRÜFT').slice(0, 20).toUpperCase()
    : stamp.subtitle.slice(0, 30).toUpperCase();
  const centerText = titleHasArabic
    ? stamp.title.slice(0, 22)
    : (stamp.badgeText || 'GEPRÜFT').slice(0, 16);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 140"
      role="img"
      aria-label={`Official stamp: ${stamp.title}`}
      className={`inline-block shrink-0 -rotate-12 select-none ${className}`}
    >
      <defs>
        <path id={topArcId} d="M 24,70 A 46,46 0 1,1 116,70" />
        <path id={bottomArcId} d="M 21,76 A 49,49 0 0,0 119,76" />
      </defs>

      <circle
        cx="70"
        cy="70"
        r="64"
        fill={onDarkBackground ? 'rgba(9,9,11,0.45)' : 'rgba(255,255,255,0.65)'}
        stroke={ink}
        strokeWidth="3.5"
      />
      <circle
        cx="70"
        cy="70"
        r="56"
        fill="none"
        stroke={ink}
        strokeWidth="1.4"
      />
      <circle
        cx="70"
        cy="70"
        r="34"
        fill="none"
        stroke={ink}
        strokeWidth="1"
        strokeDasharray="2.5 3.5"
      />

      {containsArabic(topText) ? (
        <text
          x="70"
          y="33"
          fill={ink}
          fontSize="10"
          fontWeight="800"
          textAnchor="middle"
          direction="rtl"
        >
          {topText}
        </text>
      ) : (
        <text
          fill={ink}
          fontSize="8.8"
          fontWeight="800"
          letterSpacing="1.3"
          textAnchor="middle"
        >
          <textPath href={`#${topArcId}`} startOffset="50%">
            {topText}
          </textPath>
        </text>
      )}

      {bottomText &&
        (containsArabic(bottomText) ? (
          <text
            x="70"
            y="112"
            fill={ink}
            fontSize="9.5"
            fontWeight="700"
            textAnchor="middle"
            direction="rtl"
          >
            {bottomText}
          </text>
        ) : (
          <text
            fill={ink}
            fontSize="8"
            fontWeight="700"
            letterSpacing="1.1"
            fontFamily="monospace"
            textAnchor="middle"
          >
            <textPath href={`#${bottomArcId}`} startOffset="50%">
              {bottomText}
            </textPath>
          </text>
        ))}

      <rect
        x="11"
        y="53"
        width="118"
        height="34"
        rx="3"
        fill={onDarkBackground ? '#09090B' : '#FFFFFF'}
        stroke={ink}
        strokeWidth="1.8"
      />
      <text
        x="70"
        y="75"
        fill={ink}
        fontSize={titleHasArabic ? '14' : '11.5'}
        fontWeight="800"
        fontFamily={titleHasArabic ? 'sans-serif' : 'monospace'}
        letterSpacing={titleHasArabic ? '0' : '1.4'}
        direction={containsArabic(centerText) ? 'rtl' : 'ltr'}
        textAnchor="middle"
      >
        {centerText}
      </text>
    </svg>
  );
};
