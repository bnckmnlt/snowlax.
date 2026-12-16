import React, { useState } from 'react';
import { Check, Download, Eye, EyeOff } from 'lucide-react';
import { useLogoConcept } from '../hooks/useLogoConcept';
import {
  SNOWLUX_LOGO_CONCEPTS,
  type SnowluxLogoConcept,
  type SnowluxLogoTheme,
  type SnowluxLogoVariant,
  buildSnowluxSvg,
  getLogoDimensions,
} from '../utils/brandAssets';
import { SnowluxLogo } from './SnowluxLogo';

type PreviewSurface = 'transparent' | 'daylight' | 'midnight';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const BrandIdentityKit: React.FC = () => {
  const { activeConcept, setActiveConcept } = useLogoConcept();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [previewLockup, setPreviewLockup] = useState<SnowluxLogoVariant>('mark');
  const [surface, setSurface] = useState<PreviewSurface>('transparent');
  const [logoTheme, setLogoTheme] = useState<SnowluxLogoTheme>('brand');
  const [downloadedKey, setDownloadedKey] = useState<string | null>(null);

  const effectiveTheme: SnowluxLogoTheme =
    surface === 'midnight' && logoTheme !== 'mono-light' ? 'mono-light' : logoTheme;

  const markDownloaded = (key: string) => {
    setDownloadedKey(key);
    window.setTimeout(() => {
      setDownloadedKey((prev) => (prev === key ? null : prev));
    }, 2200);
  };

  const handleDownloadSvg = (concept: SnowluxLogoConcept) => {
    const svgMarkup = buildSnowluxSvg({
      variant: previewLockup,
      theme: effectiveTheme,
      concept,
    });
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    triggerBlobDownload(
      blob,
      `snowlax-${concept}-${previewLockup}-${effectiveTheme}-transparent.svg`
    );
    markDownloaded(`${concept}-svg`);
  };

  const handleDownloadTransparentPng = (concept: SnowluxLogoConcept) => {
    const svgMarkup = buildSnowluxSvg({
      variant: previewLockup,
      theme: effectiveTheme,
      concept,
    });
    const dims = getLogoDimensions(previewLockup);
    const scale = 4; // Crisp 4x Hi-DPI transparent PNG export

    const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();

    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = dims.width * scale;
      canvas.height = dims.height * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            triggerBlobDownload(
              pngBlob,
              `snowlax-${concept}-${previewLockup}-${effectiveTheme}-transparent.png`
            );
            markDownloaded(`${concept}-png`);
          }
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
    };

    img.src = url;
  };

  const surfaceBoxClass =
    surface === 'transparent'
      ? 'snowlux-alpha-grid border-slate-200/90'
      : surface === 'midnight'
      ? 'bg-[#0B1320] border-slate-800'
      : 'bg-white border-slate-200';

  if (isCollapsed) {
    const activeMeta =
      SNOWLUX_LOGO_CONCEPTS.find((c) => c.id === activeConcept) ?? SNOWLUX_LOGO_CONCEPTS[0];
    return (
      <section id="logo-variants" className="border-t border-b border-slate-200 bg-[#F7F8FA] py-4">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-6">
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <SnowluxLogo variant="mark" concept={activeConcept} markClassName="h-6 w-6" decorative />
            <span>
              Active logo variant: <strong className="text-slate-900">{activeMeta.name}</strong> ·{' '}
              {activeMeta.designAnatomy}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsCollapsed(false)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Show 3 Logo Variants</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section id="logo-variants" className="border-t border-b border-slate-200 bg-[#F7F8FA] py-14">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="flex items-center gap-3">
              <p className="text-xs font-semibold text-[#0F2942]">
                Brand Mark Concepts · S / SL Lettermarks &amp; Abstract Slumber Dawn
              </p>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                onClick={() => setIsCollapsed(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Hide Studio</span>
              </button>
            </div>

            <h2
              className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              Choose from 3 snowlax. logo variants—and test live across the app.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
              Each vector mark fuses our slumbering guardian cues (twin pointed ears, serene closed
              eye curve, grounded resting posture) with rising morning light—across an{' '}
              <strong className="font-semibold text-slate-900">S monogram</strong>, an{' '}
              <strong className="font-semibold text-slate-900">SL horizon ligature</strong>, and a{' '}
              <strong className="font-semibold text-slate-900">pure abstract dawn emblem</strong>.
            </p>
          </div>

          {/* Interactive Lockup, Surface, & Color Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Logo lockup format"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-200/80 p-1"
            >
              {(
                [
                  { id: 'mark', label: 'Logo Only' },
                  { id: 'horizontal', label: 'Horizontal' },
                  { id: 'vertical', label: 'Vertical' },
                ] as const
              ).map((opt) => {
                const active = previewLockup === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPreviewLockup(opt.id)}
                    aria-pressed={active}
                    className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Logo preview background"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-200/80 p-1"
            >
              {(
                [
                  { id: 'transparent', label: 'Transparent' },
                  { id: 'daylight', label: 'Daylight' },
                  { id: 'midnight', label: 'Midnight' },
                ] as const
              ).map((opt) => {
                const active = surface === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSurface(opt.id)}
                    aria-pressed={active}
                    className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Logo color mode"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-200/80 p-1"
            >
              {(
                [
                  { id: 'brand', label: '2-Tone Dawn' },
                  { id: 'mono-dark', label: 'Mono Ink' },
                  { id: 'mono-light', label: 'Mono Light' },
                ] as const
              ).map((opt) => {
                const active = logoTheme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setLogoTheme(opt.id);
                      if (opt.id === 'mono-light' && surface === 'daylight') {
                        setSurface('midnight');
                      } else if (opt.id === 'mono-dark' && surface === 'midnight') {
                        setSurface('transparent');
                      }
                    }}
                    aria-pressed={active}
                    className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3 Concept Columns (Single-Elevation Preview Frames + Clean Unboxed Typography) */}
        <div className="mt-9 grid grid-cols-1 gap-8 lg:grid-cols-3">
          {SNOWLUX_LOGO_CONCEPTS.map((concept) => {
            const isSelected = activeConcept === concept.id;
            const svgDone = downloadedKey === `${concept.id}-svg`;
            const pngDone = downloadedKey === `${concept.id}-png`;
            const savedPath =
              previewLockup === 'mark'
                ? concept.savedMarkPath
                : previewLockup === 'horizontal'
                ? concept.savedHorizontalPath
                : concept.savedVerticalPath;

            return (
              <div key={concept.id} className="flex flex-col justify-between">
                <div>
                  {/* Single-elevation interactive preview stage */}
                  <button
                    type="button"
                    onClick={() => setActiveConcept(concept.id)}
                    aria-label={`Preview and activate ${concept.name}`}
                    className={`group relative flex h-52 w-full items-center justify-center rounded-xl border px-6 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2942] ${surfaceBoxClass} ${
                      isSelected ? 'ring-2 ring-[#0F2942]' : 'hover:border-slate-400'
                    }`}
                  >
                    {previewLockup === 'mark' && (
                      <SnowluxLogo
                        variant="mark"
                        concept={concept.id}
                        theme={effectiveTheme}
                        markClassName="h-24 w-24"
                        decorative
                      />
                    )}
                    {previewLockup === 'horizontal' && (
                      <SnowluxLogo
                        variant="horizontal"
                        concept={concept.id}
                        theme={effectiveTheme}
                        markClassName="h-11 w-11"
                        wordmarkClassName="text-3xl"
                        decorative
                      />
                    )}
                    {previewLockup === 'vertical' && (
                      <SnowluxLogo
                        variant="vertical"
                        concept={concept.id}
                        theme={effectiveTheme}
                        markClassName="h-16 w-16"
                        wordmarkClassName="text-2xl"
                        decorative
                      />
                    )}
                  </button>

                  {/* Unboxed Title & Metadata (Zero-Pill Discipline) */}
                  <div className="mt-4 flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {concept.indexLabel}. {concept.name}
                    </h3>

                    {/* 16px / 24px / 32px optical scale strip per variant */}
                    <div
                      className="flex items-center gap-2"
                      title="16px, 24px, and 32px small-scale legibility preview"
                    >
                      <SnowluxLogo
                        variant="mark"
                        concept={concept.id}
                        theme="brand"
                        markClassName="h-4 w-4"
                        decorative
                      />
                      <SnowluxLogo
                        variant="mark"
                        concept={concept.id}
                        theme="brand"
                        markClassName="h-6 w-6"
                        decorative
                      />
                      <SnowluxLogo
                        variant="mark"
                        concept={concept.id}
                        theme="brand"
                        markClassName="h-8 w-8"
                        decorative
                      />
                    </div>
                  </div>

                  <p className="mt-1 text-xs font-medium text-[#0F2942]">
                    {concept.designAnatomy}
                  </p>

                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {concept.description}
                  </p>

                  <p className="mt-2 font-mono text-[11px] text-slate-500 tabular-nums">
                    Saved at {savedPath}
                  </p>
                </div>

                {/* Action Bar: Live Activation + Transparent SVG / PNG Export */}
                <div className="mt-4 space-y-2 border-t border-slate-200 pt-3.5">
                  <button
                    type="button"
                    onClick={() => setActiveConcept(concept.id)}
                    aria-pressed={isSelected}
                    className={`inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[#0F2942] text-white'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                        <span>Active Across App</span>
                      </>
                    ) : (
                      <span>Use {concept.name} Across App</span>
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadSvg(concept.id)}
                      aria-label={`Download ${concept.name} transparent SVG`}
                      className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      {svgDone ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{svgDone ? 'Saved .SVG' : 'Transparent .SVG'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadTransparentPng(concept.id)}
                      aria-label={`Download ${concept.name} transparent PNG`}
                      className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      {pngDone ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{pngDone ? 'Saved .PNG' : 'Transparent .PNG'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
