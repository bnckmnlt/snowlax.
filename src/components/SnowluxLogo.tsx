import React from 'react';
import { useLogoConcept } from '../hooks/useLogoConcept';
import {
  type SnowluxLogoConcept,
  type SnowluxLogoTheme,
  type SnowluxLogoVariant,
  getSnowluxPalette,
} from '../utils/brandAssets';

interface SnowluxLogoProps {
  variant?: SnowluxLogoVariant;
  theme?: SnowluxLogoTheme;
  concept?: SnowluxLogoConcept;
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
  decorative?: boolean;
}

const ABSTRACT_MOUND_COMPOUND_PATH = [
  'M 7.5 44.2',
  'C 7.5 32.4 17.6 27.2 32 27.2',
  'C 46.4 27.2 56.5 32.4 56.5 44.2',
  'C 56.5 52 50.4 56 41 56',
  'L 23 56',
  'C 13.6 56 7.5 52 7.5 44.2',
  'Z',
  'M 32 34.8',
  'C 28.2 31.3 20.4 31.8 16.8 37.2',
  'C 14.2 41 15.2 47.2 20.8 49.6',
  'C 24.4 51.1 28.2 51.4 32 51.4',
  'C 35.8 51.4 39.6 51.1 43.2 49.6',
  'C 48.8 47.2 49.8 41 47.2 37.2',
  'C 43.6 31.8 35.8 31.3 32 34.8',
  'Z',
].join(' ');

export const SnowluxMarkSvg: React.FC<{
  theme?: SnowluxLogoTheme;
  concept?: SnowluxLogoConcept;
  className?: string;
  decorative?: boolean;
}> = ({ theme = 'brand', concept, className = 'h-8 w-8', decorative = false }) => {
  const { activeConcept } = useLogoConcept();
  const resolvedConcept = concept ?? activeConcept;
  const palette = getSnowluxPalette(theme);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      data-logo-concept={resolvedConcept}
      className={`shrink-0 ${className}`}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'snowlax.'}
      aria-hidden={decorative ? 'true' : undefined}
    >
      {resolvedConcept === 's-monogram' && (
        <>
          {/* Morning dawn crown rays */}
          <path
            d="M 31.6 4.2 L 31.6 7.8 M 26.8 6.2 L 28.2 8.8 M 36.4 6.2 L 35 8.8"
            stroke={palette.accent}
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          {/* Twin pointed guardian ears fused into upper arch of S */}
          <path
            d="M 13.8 20.8 L 17.6 7.4 Q 18.5 5.4 20.5 7.1 L 27.6 13.4 Z"
            fill={palette.body}
          />
          <path
            d="M 35.2 13.2 L 42.6 7.1 Q 44.6 5.4 45.5 7.4 L 48.6 19.2 Z"
            fill={palette.body}
          />
          {/* Sculpted plush geometric S body */}
          <path
            d="M 45.5 19.8 C 42.2 13.6 15.2 13.4 15.2 23.6 C 15.2 33.2 48.8 34.4 48.8 45.2 C 48.8 56.2 18.2 56.8 14.8 47.4"
            stroke={palette.body}
            strokeWidth="10.2"
            strokeLinecap="round"
            fill="none"
          />
          {/* Closed sleeping eye curve in upper counter */}
          <path
            d="M 26.2 23.8 Q 31.4 27.8 36.6 23.8"
            stroke={palette.body}
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
          {/* Rising golden morning sun inside lower S belly counter */}
          <path d="M 24.4 46.4 A 6.2 6.2 0 0 1 36.8 46.4 Z" fill={palette.accent} />
        </>
      )}

      {resolvedConcept === 'sl-ligature' && (
        <>
          {/* Twin pointed guardian ears crowning S crest and L stem */}
          <path
            d="M 9.8 20.5 L 13.2 7.8 Q 14 5.8 16 7.5 L 22.8 13.8 Z"
            fill={palette.body}
          />
          <path
            d="M 38.9 18 L 41.8 7.6 Q 43 5.4 44.2 7.6 L 47.1 18 Z"
            fill={palette.body}
          />
          {/* Geometric S letterform */}
          <path
            d="M 30.2 19.6 C 28 14.2 10.6 14.2 10.6 23.4 C 10.6 31.8 30.6 33 30.6 43.4 C 30.6 52.8 13 53.2 10.4 46.2"
            stroke={palette.body}
            strokeWidth="8.2"
            strokeLinecap="round"
            fill="none"
          />
          {/* Closed sleeping eye arc inside S */}
          <path
            d="M 18.2 23.6 Q 22.4 26.8 26.6 23.6"
            stroke={palette.body}
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />
          {/* Architectural L stem and morning horizon shelf */}
          <path
            d="M 43 15.5 L 43 50.8 L 56.4 50.8"
            stroke={palette.body}
            strokeWidth="8.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          {/* Rising golden dawn sun & rays cradled above the L horizon */}
          <circle cx="52.6" cy="39.4" r="4.6" fill={palette.accent} />
          <path
            d="M 52.6 29.8 L 52.6 32.1 M 58.6 32.6 L 56.9 34.4 M 60.4 39.4 L 58.2 39.4"
            stroke={palette.accent}
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </>
      )}

      {resolvedConcept === 'abstract-dawn' && (
        <>
          {/* Minimalist geometric dawn rays & rising sun hemisphere in horizon valley */}
          <path
            d="M 32 5.8 L 32 10.2 M 21.6 9.2 L 24.3 12.5 M 42.4 9.2 L 39.7 12.5"
            stroke={palette.accent}
            strokeWidth="2.7"
            strokeLinecap="round"
          />
          <path d="M 23.4 23.6 A 8.6 8.6 0 0 1 40.6 23.6 Z" fill={palette.accent} />
          {/* Abstract floating geometric ear prisms framing the sunrise */}
          <path
            d="M 10.4 25.4 L 14.2 11.8 Q 15.1 9.4 17.3 11.3 L 22.8 16.3 C 18.3 18.6 14 21.6 10.4 25.4 Z"
            fill={palette.body}
          />
          <path
            d="M 53.6 25.4 L 49.8 11.8 Q 48.9 9.4 46.7 11.3 L 41.2 16.3 C 45.7 18.6 50 21.6 53.6 25.4 Z"
            fill={palette.body}
          />
          {/* Grounded resting dome with evenodd negative-space twin-peaked mask */}
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d={ABSTRACT_MOUND_COMPOUND_PATH}
            fill={palette.body}
          />
          {/* Minimalist zen slumber curves */}
          <path
            d="M 21 41.2 Q 24.6 44.3 28.2 41.2"
            stroke={palette.body}
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 35.8 41.2 Q 39.4 44.3 43 41.2"
            stroke={palette.body}
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 30.2 45.8 Q 32 47.2 33.8 45.8"
            stroke={palette.accent}
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
        </>
      )}
    </svg>
  );
};

export const SnowluxLogo: React.FC<SnowluxLogoProps> = ({
  variant = 'horizontal',
  theme = 'brand',
  concept,
  className = '',
  markClassName,
  wordmarkClassName,
  decorative = false,
}) => {
  const palette = getSnowluxPalette(theme);

  if (variant === 'mark') {
    return (
      <SnowluxMarkSvg
        theme={theme}
        concept={concept}
        className={markClassName ?? (className || 'h-9 w-9')}
        decorative={decorative}
      />
    );
  }

  if (variant === 'vertical') {
    return (
      <span
        className={`inline-flex flex-col items-center gap-2 select-none ${className}`}
        aria-hidden={decorative ? 'true' : undefined}
      >
        <SnowluxMarkSvg
          theme={theme}
          concept={concept}
          className={markClassName ?? 'h-14 w-14'}
          decorative
        />
        <span
          className={`font-display font-bold tracking-[-0.03em] leading-none whitespace-nowrap ${
            wordmarkClassName ?? 'text-2xl'
          }`}
          style={{ color: palette.wordmark }}
        >
          snowlax
          <span style={{ color: palette.accent }}>.</span>
        </span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}
      aria-hidden={decorative ? 'true' : undefined}
    >
      <SnowluxMarkSvg
        theme={theme}
        concept={concept}
        className={markClassName ?? 'h-7 w-7'}
        decorative
      />
      <span
        className={`font-display font-bold tracking-[-0.03em] leading-none whitespace-nowrap ${
          wordmarkClassName ?? 'text-xl'
        }`}
        style={{ color: palette.wordmark }}
      >
        snowlax
        <span style={{ color: palette.accent }}>.</span>
      </span>
    </span>
  );
};
