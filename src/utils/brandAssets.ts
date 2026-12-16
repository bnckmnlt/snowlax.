export type SnowluxLogoVariant = 'mark' | 'horizontal' | 'vertical';
export type SnowluxLogoTheme = 'brand' | 'mono-dark' | 'mono-light';
export type SnowluxLogoConcept = 's-monogram' | 'sl-ligature' | 'abstract-dawn';

export interface SnowluxPalette {
  body: string;
  accent: string;
  wordmark: string;
}

export interface SnowluxLogoConceptMeta {
  id: SnowluxLogoConcept;
  indexLabel: string;
  name: string;
  badgeText: string;
  description: string;
  designAnatomy: string;
  savedMarkPath: string;
  savedHorizontalPath: string;
  savedVerticalPath: string;
}

export const DEFAULT_LOGO_CONCEPT: SnowluxLogoConcept = 'abstract-dawn';
const LOGO_CONCEPT_STORAGE_KEY = 'snowlax_logo_concept_v2';
const LOGO_CONCEPT_EVENT = 'snowlax:logo-concept-changed';

export const SNOWLUX_LOGO_CONCEPTS: readonly SnowluxLogoConceptMeta[] = [
  {
    id: 'abstract-dawn',
    indexLabel: '01',
    name: 'Abstract Zen Dawn',
    badgeText: 'Abstract Silhouette + Twin-Peak Sunrise',
    description:
      'Distills Snorlax and morning clarity into pure abstract geometry: a grounded resting dome with a twin-peaked negative-space mask, floating geometric ear prisms, and a golden sun emerging over the valley.',
    designAnatomy: 'Abstract resting mound · Negative-space brow wave · Valley sunrise',
    savedMarkPath: '/brand/snowlax-abstract-dawn-mark.svg',
    savedHorizontalPath: '/brand/snowlax-abstract-dawn-horizontal.svg',
    savedVerticalPath: '/brand/snowlax-abstract-dawn-vertical.svg',
  },
  {
    id: 's-monogram',
    indexLabel: '02',
    name: 'S-Slumber Monogram',
    badgeText: 'S Letterform + Guardian Ears & Belly Dawn',
    description:
      'Integrates a sculpted geometric "S" directly with Snorlax’s twin pointed ears, a serene closed sleeping eye in the upper counter, and a rising golden morning sun cradled in the cozy lower belly.',
    designAnatomy: 'S monogram · Twin ear crown · Closed eye arc · Lower-bowl dawn sun',
    savedMarkPath: '/brand/snowlax-s-monogram-mark.svg',
    savedHorizontalPath: '/brand/snowlax-s-monogram-horizontal.svg',
    savedVerticalPath: '/brand/snowlax-s-monogram-vertical.svg',
  },
  {
    id: 'sl-ligature',
    indexLabel: '03',
    name: 'SL Horizon Ligature',
    badgeText: 'SL Monogram + Horizon Sunrise',
    description:
      'Pairs "S" (snow / slumber) and "L" (lax / light) into a balanced two-letter mark crowned by twin guardian ears, with a sleeping eye curve in the S and a warm dawn sun rising over the L horizon shelf.',
    designAnatomy: 'SL brand initials · Symmetrical ear peaks · L-horizon sunrise',
    savedMarkPath: '/brand/snowlax-sl-ligature-mark.svg',
    savedHorizontalPath: '/brand/snowlax-sl-ligature-horizontal.svg',
    savedVerticalPath: '/brand/snowlax-sl-ligature-vertical.svg',
  },
] as const;

export function isValidLogoConcept(value: unknown): value is SnowluxLogoConcept {
  return value === 's-monogram' || value === 'sl-ligature' || value === 'abstract-dawn';
}

export function getSavedLogoConcept(): SnowluxLogoConcept {
  if (typeof window === 'undefined') return DEFAULT_LOGO_CONCEPT;
  try {
    const raw = window.localStorage.getItem(LOGO_CONCEPT_STORAGE_KEY);
    return isValidLogoConcept(raw) ? raw : DEFAULT_LOGO_CONCEPT;
  } catch {
    return DEFAULT_LOGO_CONCEPT;
  }
}

export function saveLogoConcept(concept: SnowluxLogoConcept): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOGO_CONCEPT_STORAGE_KEY, concept);
    window.dispatchEvent(new CustomEvent<SnowluxLogoConcept>(LOGO_CONCEPT_EVENT, { detail: concept }));
  } catch {
    // Ignore storage errors in restricted private contexts
  }
}

export function subscribeLogoConcept(listener: (concept: SnowluxLogoConcept) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleCustom = (event: Event) => {
    const detail = (event as CustomEvent<SnowluxLogoConcept>).detail;
    if (isValidLogoConcept(detail)) {
      listener(detail);
    } else {
      listener(getSavedLogoConcept());
    }
  };
  const handleStorage = (event: StorageEvent) => {
    if (event.key === LOGO_CONCEPT_STORAGE_KEY) {
      listener(getSavedLogoConcept());
    }
  };
  window.addEventListener(LOGO_CONCEPT_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(LOGO_CONCEPT_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

export function getSnowluxPalette(theme: SnowluxLogoTheme): SnowluxPalette {
  switch (theme) {
    case 'mono-dark':
      return {
        body: '#0F172A',
        accent: '#0F172A',
        wordmark: '#0F172A',
      };
    case 'mono-light':
      return {
        body: '#F8FAFC',
        accent: '#F8FAFC',
        wordmark: '#F8FAFC',
      };
    case 'brand':
    default:
      return {
        body: '#0F2942', // Deep twilight slumber teal-navy
        accent: '#D97706', // Warm morning dawn lux amber
        wordmark: '#0F172A', // Crisp slate-obsidian wordmark ink
      };
  }
}

/**
 * Variant 01: S-Slumber Monogram (64x64 grid)
 * Bold geometric "S" fused with twin pointed Snorlax ears on its upper arch,
 * serene closed sleeping eye in the upper counter, and warm morning sun
 * rising inside the wide lower belly bowl.
 */
function buildSMonogramMarkContent(palette: SnowluxPalette): string {
  return [
    // Subtle morning dawn crown rays between the twin ears
    `<path d="M 31.6 4.2 L 31.6 7.8 M 26.8 6.2 L 28.2 8.8 M 36.4 6.2 L 35 8.8" stroke="${palette.accent}" stroke-width="2.3" stroke-linecap="round" />`,
    // Twin pointed guardian ears fused seamlessly into the top arch of the S
    `<path d="M 13.8 20.8 L 17.6 7.4 Q 18.5 5.4 20.5 7.1 L 27.6 13.4 Z" fill="${palette.body}" />`,
    `<path d="M 35.2 13.2 L 42.6 7.1 Q 44.6 5.4 45.5 7.4 L 48.6 19.2 Z" fill="${palette.body}" />`,
    // Sculpted plush geometric "S" body
    `<path d="M 45.5 19.8 C 42.2 13.6 15.2 13.4 15.2 23.6 C 15.2 33.2 48.8 34.4 48.8 45.2 C 48.8 56.2 18.2 56.8 14.8 47.4" stroke="${palette.body}" stroke-width="10.2" stroke-linecap="round" fill="none" />`,
    // Closed peaceful sleeping eye arc inside upper S counter
    `<path d="M 26.2 23.8 Q 31.4 27.8 36.6 23.8" stroke="${palette.body}" stroke-width="2.8" stroke-linecap="round" fill="none" />`,
    // Rising golden morning sun hemisphere nestled inside lower S belly counter
    `<path d="M 24.4 46.4 A 6.2 6.2 0 0 1 36.8 46.4 Z" fill="${palette.accent}" />`,
  ].join('');
}

/**
 * Variant 02: SL Horizon Ligature (64x64 grid)
 * Two-letter "SL" brand monogram (snow + lux) with twin pointed guardian ears
 * crowning the S and L stems, a closed sleeping eye curve inside S, and a
 * morning dawn sun rising directly above the L horizon shelf.
 */
function buildSlLigatureMarkContent(palette: SnowluxPalette): string {
  return [
    // Left pointed ear crowning the S crest + Right pointed ear crowning the L stem
    `<path d="M 9.8 20.5 L 13.2 7.8 Q 14 5.8 16 7.5 L 22.8 13.8 Z" fill="${palette.body}" />`,
    `<path d="M 38.9 18 L 41.8 7.6 Q 43 5.4 44.2 7.6 L 47.1 18 Z" fill="${palette.body}" />`,
    // Geometric "S" letterform on the left
    `<path d="M 30.2 19.6 C 28 14.2 10.6 14.2 10.6 23.4 C 10.6 31.8 30.6 33 30.6 43.4 C 30.6 52.8 13 53.2 10.4 46.2" stroke="${palette.body}" stroke-width="8.2" stroke-linecap="round" fill="none" />`,
    // Closed sleeping eye curve tucked in the S upper counter
    `<path d="M 18.2 23.6 Q 22.4 26.8 26.6 23.6" stroke="${palette.body}" stroke-width="2.5" stroke-linecap="round" fill="none" />`,
    // Architectural "L" stem & morning horizon base on the right
    `<path d="M 43 15.5 L 43 50.8 L 56.4 50.8" stroke="${palette.body}" stroke-width="8.2" stroke-linecap="round" stroke-linejoin="round" fill="none" />`,
    // Golden rising dawn sun & rays cradled above the L horizon bar
    `<circle cx="52.6" cy="39.4" r="4.6" fill="${palette.accent}" />`,
    `<path d="M 52.6 29.8 L 52.6 32.1 M 58.6 32.6 L 56.9 34.4 M 60.4 39.4 L 58.2 39.4" stroke="${palette.accent}" stroke-width="2.3" stroke-linecap="round" />`,
  ].join('');
}

/**
 * Variant 03: Abstract Zen Dawn (64x64 grid)
 * Pure abstract distillation of Snorlax + morning clarity: wide resting mound
 * carved with an evenodd twin-peaked negative-space mask, floating geometric
 * ear prisms, and a golden dawn sun emerging over the central horizon valley.
 */
function buildAbstractDawnMarkContent(palette: SnowluxPalette): string {
  const abstractMoundCompoundPath = [
    // Wide grounded slumber dome
    'M 7.5 44.2',
    'C 7.5 32.4 17.6 27.2 32 27.2',
    'C 46.4 27.2 56.5 32.4 56.5 44.2',
    'C 56.5 52 50.4 56 41 56',
    'L 23 56',
    'C 13.6 56 7.5 52 7.5 44.2',
    'Z',
    // Twin-peaked widow's-peak negative-space brow/belly mask cutout
    'M 32 34.8',
    'C 28.2 31.3 20.4 31.8 16.8 37.2',
    'C 14.2 41 15.2 47.2 20.8 49.6',
    'C 24.4 51.1 28.2 51.4 32 51.4',
    'C 35.8 51.4 39.6 51.1 43.2 49.6',
    'C 48.8 47.2 49.8 41 47.2 37.2',
    'C 43.6 31.8 35.8 31.3 32 34.8',
    'Z',
  ].join(' ');

  return [
    // Minimalist geometric dawn rays & rising sun hemisphere in the horizon valley
    `<path d="M 32 5.8 L 32 10.2 M 21.6 9.2 L 24.3 12.5 M 42.4 9.2 L 39.7 12.5" stroke="${palette.accent}" stroke-width="2.7" stroke-linecap="round" />`,
    `<path d="M 23.4 23.6 A 8.6 8.6 0 0 1 40.6 23.6 Z" fill="${palette.accent}" />`,
    // Abstract floating geometric ear prisms framing the sunrise
    `<path d="M 10.4 25.4 L 14.2 11.8 Q 15.1 9.4 17.3 11.3 L 22.8 16.3 C 18.3 18.6 14 21.6 10.4 25.4 Z" fill="${palette.body}" />`,
    `<path d="M 53.6 25.4 L 49.8 11.8 Q 48.9 9.4 46.7 11.3 L 41.2 16.3 C 45.7 18.6 50 21.6 53.6 25.4 Z" fill="${palette.body}" />`,
    // Grounded resting dome with true transparent negative-space twin-peaked mask
    `<path fill-rule="evenodd" clip-rule="evenodd" d="${abstractMoundCompoundPath}" fill="${palette.body}" />`,
    // Minimalist zen slumber curves inside negative space
    `<path d="M 21 41.2 Q 24.6 44.3 28.2 41.2" stroke="${palette.body}" stroke-width="2.8" stroke-linecap="round" fill="none" />`,
    `<path d="M 35.8 41.2 Q 39.4 44.3 43 41.2" stroke="${palette.body}" stroke-width="2.8" stroke-linecap="round" fill="none" />`,
    `<path d="M 30.2 45.8 Q 32 47.2 33.8 45.8" stroke="${palette.accent}" stroke-width="2.4" stroke-linecap="round" fill="none" />`,
  ].join('');
}

export function buildMarkGroupContent(
  palette: SnowluxPalette,
  concept: SnowluxLogoConcept = DEFAULT_LOGO_CONCEPT
): string {
  switch (concept) {
    case 'sl-ligature':
      return buildSlLigatureMarkContent(palette);
    case 'abstract-dawn':
      return buildAbstractDawnMarkContent(palette);
    case 's-monogram':
    default:
      return buildSMonogramMarkContent(palette);
  }
}

export interface BuildSnowluxSvgOptions {
  variant: SnowluxLogoVariant;
  theme?: SnowluxLogoTheme;
  concept?: SnowluxLogoConcept;
}

/**
 * Generates a standalone, production-ready vector SVG string with a 100%
 * transparent background (zero background rect) across Horizontal, Vertical,
 * and Logo-Only ("mark") lockups for any of the 3 snowlax. logo concepts.
 */
export function buildSnowluxSvg({
  variant,
  theme = 'brand',
  concept = DEFAULT_LOGO_CONCEPT,
}: BuildSnowluxSvgOptions): string {
  const palette = getSnowluxPalette(theme);
  const markInner = buildMarkGroupContent(palette, concept);

  if (variant === 'mark') {
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" role="img" aria-label="snowlax. logo mark">`,
      markInner,
      `</svg>`,
    ].join('');
  }

  if (variant === 'horizontal') {
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 264 64" fill="none" role="img" aria-label="snowlax. horizontal logo">`,
      `<g transform="translate(0, 0)">${markInner}</g>`,
      `<text x="76" y="43" font-family="'Bricolage Grotesque', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif" font-size="36" font-weight="700" letter-spacing="-0.03em" fill="${palette.wordmark}">snowlax<tspan fill="${palette.accent}">.</tspan></text>`,
      `</svg>`,
    ].join('');
  }

  // Vertical / stacked lockup on an optically balanced 220x152 transparent grid
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 152" fill="none" role="img" aria-label="snowlax. vertical logo">`,
    `<g transform="translate(72, 6) scale(1.1875)">${markInner}</g>`,
    `<text x="110" y="132" text-anchor="middle" font-family="'Bricolage Grotesque', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif" font-size="36" font-weight="700" letter-spacing="-0.03em" fill="${palette.wordmark}">snowlax<tspan fill="${palette.accent}">.</tspan></text>`,
    `</svg>`,
  ].join('');
}

export function getLogoDimensions(variant: SnowluxLogoVariant): { width: number; height: number } {
  switch (variant) {
    case 'mark':
      return { width: 64, height: 64 };
    case 'horizontal':
      return { width: 264, height: 64 };
    case 'vertical':
      return { width: 220, height: 152 };
  }
}

export function buildFaviconDataUri(concept: SnowluxLogoConcept = DEFAULT_LOGO_CONCEPT): string {
  const svg = buildSnowluxSvg({ variant: 'mark', theme: 'brand', concept });
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
