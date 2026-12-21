import type {
  ColorCode,
  ColorKeyEntry,
  ColoringScene,
  HostTier,
  MathMode,
  PaperConfig,
  ThemeId,
  ThemeOption,
} from '../types/print';
import { MATH_MODE_OPTIONS } from '../utils/mathEngine';

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ink-saver',
    name: 'Ink Saver',
    description: 'Zero-color-ink black & white outlines with named pencil key',
    isPro: false,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#18181B]', 'bg-[#71717A]'],
  },
  {
    id: 'sunny-frame',
    name: 'Sunny Frame',
    description: 'Golden double-layered picture frame & vivid color pencils',
    isPro: true,
    swatchClasses: ['bg-[#F6CC1E]', 'bg-[#E59316]', 'bg-[#18181B]'],
  },
  {
    id: 'classroom-classic',
    name: 'Classroom Classic',
    description: 'Navy double-rule academic frame with crisp serif headings',
    isPro: true,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#1E3A5F]', 'bg-[#B69049]'],
  },
  {
    id: 'storybook-pastel',
    name: 'Storybook Pastel',
    description: 'Warm cream sheet with soft sage & apricot double frame',
    isPro: true,
    swatchClasses: ['bg-[#FAF6EE]', 'bg-[#5D8A72]', 'bg-[#DF7A5B]'],
  },
];

interface ThemeVectorStyle {
  pageFill: string;
  headingFill: string;
  subtitleFill: string;
  mutedTextFill: string;
  artStroke: string;
  clueTextFill: string;
  outerFrameFill: string | null;
  outerFrameStroke: string | null;
  innerMatFill: string | null;
  innerBorderStroke: string;
  innerBorderWidth: number;
  frameInset: number;
  titleFont: string;
  bodyFont: string;
  clueFont: string;
  centeredHeader: boolean;
  monochromePencils: boolean;
}

const THEME_STYLES: Record<ThemeId, ThemeVectorStyle> = {
  'ink-saver': {
    pageFill: '#FFFFFF',
    headingFill: '#111111',
    subtitleFill: '#4B5563',
    mutedTextFill: '#6B7280',
    artStroke: '#18181B',
    clueTextFill: '#334155',
    outerFrameFill: null,
    outerFrameStroke: null,
    innerMatFill: null,
    innerBorderStroke: '#18181B',
    innerBorderWidth: 1.8,
    frameInset: 0,
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    clueFont: '"Helvetica", Arial, sans-serif',
    centeredHeader: false,
    monochromePencils: true,
  },
  'sunny-frame': {
    pageFill: '#FFFFFF',
    headingFill: '#1E293B',
    subtitleFill: '#57534E',
    mutedTextFill: '#78716C',
    artStroke: '#18181B',
    clueTextFill: '#334155',
    outerFrameFill: '#F6CC1E',
    outerFrameStroke: null,
    innerMatFill: '#E59316',
    innerBorderStroke: '#18181B',
    innerBorderWidth: 1.8,
    frameInset: 18,
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    clueFont: '"Helvetica", Arial, sans-serif',
    centeredHeader: false,
    monochromePencils: false,
  },
  'classroom-classic': {
    pageFill: '#FFFFFF',
    headingFill: '#1E3A5F',
    subtitleFill: '#475569',
    mutedTextFill: '#64748B',
    artStroke: '#1E293B',
    clueTextFill: '#334155',
    outerFrameFill: null,
    outerFrameStroke: '#1E3A5F',
    innerMatFill: null,
    innerBorderStroke: '#1E3A5F',
    innerBorderWidth: 1.8,
    frameInset: 10,
    titleFont: '"Times", Georgia, serif',
    bodyFont: '"Times", Georgia, serif',
    clueFont: '"Helvetica", Arial, sans-serif',
    centeredHeader: true,
    monochromePencils: false,
  },
  'storybook-pastel': {
    pageFill: '#FAF6EE',
    headingFill: '#2D4339',
    subtitleFill: '#5B6B62',
    mutedTextFill: '#74827A',
    artStroke: '#292524',
    clueTextFill: '#3F3F46',
    outerFrameFill: '#5D8A72',
    outerFrameStroke: null,
    innerMatFill: '#DF7A5B',
    innerBorderStroke: '#292524',
    innerBorderWidth: 1.8,
    frameInset: 15,
    titleFont: '"Helvetica", Arial, sans-serif',
    bodyFont: '"Helvetica", Arial, sans-serif',
    clueFont: '"Helvetica", Arial, sans-serif',
    centeredHeader: false,
    monochromePencils: false,
  },
};

function clampText(text: string, maxChars: number): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxChars) {
    return cleaned;
  }
  return `${cleaned.slice(0, maxChars - 1).trimEnd()}...`;
}

/**
 * Computes flat highlight/shade hex variants for the 3-stripe pencil barrel
 * without relying on SVG gradients (which svg2pdf can drop or misrender).
 */
function adjustHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.min(255, parseInt(clean.slice(0, 2), 16) + delta));
  const g = Math.max(0, Math.min(255, parseInt(clean.slice(2, 4), 16) + delta));
  const b = Math.max(0, Math.min(255, parseInt(clean.slice(4, 6), 16) + delta));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function getAdaptiveClueFontSize(baseSize: number, text: string): number {
  const len = text.length;
  if (len <= 2) return baseSize;
  if (len <= 4) return baseSize * 0.94;
  if (len === 5) return baseSize * 0.84;
  return baseSize * 0.74;
}

interface VectorPencilLegendItemProps {
  x: number;
  y: number;
  entry: ColorKeyEntry;
  monochrome: boolean;
  showColorName: boolean;
  bodyFont: string;
  strokeColor: string;
  labelFill: string;
}

/**
 * Pure-vector colored pencil pointing right into a numbered circle (inspired by reference image).
 * Built strictly from flat polygons, rects, lines, and circles for 100% svg2pdf.js fidelity.
 */
function VectorPencilLegendItem({
  x,
  y,
  entry,
  monochrome,
  showColorName,
  bodyFont,
  strokeColor,
  labelFill,
}: VectorPencilLegendItemProps) {
  const isWhite = entry.hex.toUpperCase() === '#FFFFFF';
  const bodyW = showColorName ? 68 : 82;
  const bodyH = 15;
  const tipW = 16;
  const leadW = 6;
  const cy = y + bodyH / 2;

  const mainFill = monochrome ? '#FFFFFF' : entry.hex;
  const topFacetFill = monochrome
    ? '#F8FAFC'
    : isWhite
      ? '#FFFFFF'
      : adjustHex(entry.hex, 22);
  const botFacetFill = monochrome
    ? '#F1F5F9'
    : isWhite
      ? '#F4F4F5'
      : adjustHex(entry.hex, -20);

  const woodTopFill = monochrome ? '#FFFFFF' : '#F3D2A2';
  const woodBotFill = monochrome ? '#F4F4F5' : '#E2BA80';
  const leadFill = monochrome ? '#18181B' : isWhite ? '#FFFFFF' : entry.hex;

  const pencilStroke = monochrome || isWhite ? strokeColor : 'none';
  const pencilStrokeW = monochrome || isWhite ? 1 : 0;

  // Slightly slanted left end matching the classic wooden pencil silhouette
  const slant = 4;
  const bodyLeftTop = x;
  const bodyLeftBot = x + slant;
  const bodyRight = x + bodyW;
  const tipEnd = bodyRight + tipW;
  const leadStartX = tipEnd - leadW;
  const leadRatio = leadW / tipW;
  const leadHalfH = (bodyH / 2) * leadRatio;

  const circleCx = tipEnd + 13;
  const circleR = 10;

  return (
    <g>
      {/* Top barrel facet */}
      <polygon
        points={`${bodyLeftTop},${y} ${bodyRight},${y} ${bodyRight},${y + 5} ${bodyLeftTop + 1.3},${y + 5}`}
        fill={topFacetFill}
        stroke={pencilStroke}
        strokeWidth={pencilStrokeW}
        strokeLinejoin="round"
      />
      {/* Middle barrel facet */}
      <polygon
        points={`${bodyLeftTop + 1.3},${y + 5} ${bodyRight},${y + 5} ${bodyRight},${y + 10} ${bodyLeftTop + 2.7},${y + 10}`}
        fill={mainFill}
        stroke={pencilStroke}
        strokeWidth={pencilStrokeW}
        strokeLinejoin="round"
      />
      {/* Bottom barrel facet */}
      <polygon
        points={`${bodyLeftTop + 2.7},${y + 10} ${bodyRight},${y + 10} ${bodyRight},${y + bodyH} ${bodyLeftBot},${y + bodyH}`}
        fill={botFacetFill}
        stroke={pencilStroke}
        strokeWidth={pencilStrokeW}
        strokeLinejoin="round"
      />

      {/* Sharpened wooden cone (upper + lower flat facets) */}
      <polygon
        points={`${bodyRight},${y} ${tipEnd},${cy} ${bodyRight},${cy}`}
        fill={woodTopFill}
        stroke={monochrome || isWhite ? strokeColor : '#D4A56A'}
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
      <polygon
        points={`${bodyRight},${cy} ${tipEnd},${cy} ${bodyRight},${y + bodyH}`}
        fill={woodBotFill}
        stroke={monochrome || isWhite ? strokeColor : '#C7965B'}
        strokeWidth={0.8}
        strokeLinejoin="round"
      />

      {/* Colored graphite/lead tip */}
      <polygon
        points={`${leadStartX},${cy - leadHalfH} ${tipEnd},${cy} ${leadStartX},${cy + leadHalfH}`}
        fill={leadFill}
        stroke={isWhite || monochrome ? strokeColor : 'none'}
        strokeWidth={isWhite || monochrome ? 0.8 : 0}
        strokeLinejoin="round"
      />

      {/* Crisp outline around white/monochrome barrel so facets stay razor sharp */}
      {monochrome || isWhite ? (
        <polygon
          points={`${bodyLeftTop},${y} ${bodyRight},${y} ${tipEnd},${cy} ${bodyRight},${y + bodyH} ${bodyLeftBot},${y + bodyH}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth={1.1}
          strokeLinejoin="round"
        />
      ) : null}

      {/* Numbered target circle */}
      <circle
        cx={circleCx}
        cy={cy}
        r={circleR}
        fill="#FFFFFF"
        stroke={strokeColor}
        strokeWidth={1.25}
      />
      <text
        x={circleCx}
        y={cy + 3.6}
        fill={strokeColor}
        fontFamily={bodyFont}
        fontSize={10.5}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="alphabetic"
      >
        {String(entry.code)}
      </text>

      {/* Optional accessible color name label */}
      {showColorName ? (
        <text
          x={circleCx + circleR + 6}
          y={cy + 3.2}
          fill={labelFill}
          fontFamily={bodyFont}
          fontSize={9}
          fontWeight={600}
          textAnchor="start"
          dominantBaseline="alphabetic"
        >
          {entry.name}
        </text>
      ) : null}
    </g>
  );
}

export interface ColoringSheetCanvasProps {
  scene: ColoringScene;
  clues: Record<string, string>;
  title: string;
  subtitle: string;
  mathMode: MathMode;
  showNameDate: boolean;
  showColorNames: boolean;
  includeAnswerKey: boolean;
  paper: PaperConfig;
  themeId: ThemeId;
  hostTier?: HostTier;
  sheetWidthClass?: string;
  onRegisterSvg: (pageIndex: number, el: SVGSVGElement | null) => void;
}

export function ColoringSheetCanvas({
  scene,
  clues,
  title,
  subtitle,
  mathMode,
  showNameDate,
  showColorNames,
  includeAnswerKey,
  paper,
  themeId,
  hostTier = 'free',
  sheetWidthClass = 'sheet-fit-letter',
  onRegisterSvg,
}: ColoringSheetCanvasProps) {
  const style = THEME_STYLES[themeId];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const showFreeWatermark = hostTier !== 'pro' && !activeTheme.isPro;

  const { widthPt, heightPt, marginPt } = paper;
  const innerX = marginPt;
  const innerY = marginPt;
  const innerW = widthPt - marginPt * 2;
  const centerX = widthPt / 2;

  const displayTitle = clampText(title || scene.defaultTitle, 48);
  const displaySubtitle = clampText(subtitle || scene.defaultSubtitle, 78);
  const modeMeta =
    MATH_MODE_OPTIONS.find((m) => m.id === mathMode)?.label ?? 'Add & Subtract (Within 10)';

  const paletteByCode = new Map<ColorCode, ColorKeyEntry>(
    scene.palette.map((entry) => [entry.code, entry])
  );

  const pageKinds: ('worksheet' | 'answer-key')[] = includeAnswerKey
    ? ['worksheet', 'answer-key']
    : ['worksheet'];
  const pageCount = pageKinds.length;
  const aspectClass =
    paper.id === 'a4' ? 'aspect-[595.28/841.89]' : 'aspect-[612/792]';

  // Vertical layout coordinates inside safe margin (36 pt all around)
  const hasNameRow = showNameDate;
  const titleY = innerY + 18;
  const subtitleY = titleY + 15;
  const nameRowY = subtitleY + 18;
  const legendTopY = hasNameRow ? nameRowY + 12 : subtitleY + 14;
  const legendRowGap = 24;
  const legendBottomY = legendTopY + legendRowGap + 18;

  const footerY = heightPt - marginPt - 4;
  const artAreaTop = legendBottomY + 12;
  const artAreaBottom = footerY - 18;
  const artAreaMaxH = artAreaBottom - artAreaTop;
  const artAreaMaxW = innerW;

  // Uniformly fit the 500x540 artboard inside the framed area so frame hugs artwork cleanly
  const framePad = style.frameInset;
  const availArtW = artAreaMaxW - framePad * 2;
  const availArtH = artAreaMaxH - framePad * 2;
  const scale = Math.min(availArtW / scene.artWidth, availArtH / scene.artHeight);
  const scaledArtW = scene.artWidth * scale;
  const scaledArtH = scene.artHeight * scale;
  const artOriginX = centerX - scaledArtW / 2;
  const artOriginY = artAreaTop + (artAreaMaxH - scaledArtH) / 2;

  const frameX = artOriginX - framePad;
  const frameY = artOriginY - framePad;
  const frameW = scaledArtW + framePad * 2;
  const frameH = scaledArtH + framePad * 2;

  // Legend 2x3 column geometry centered horizontally across innerW
  const colStep = innerW / 3;

  return (
    <>
      {pageKinds.map((pageKind, pageIndex) => {
        const pageNumber = pageIndex + 1;
        const isAnswerKey = pageKind === 'answer-key';
        // On Page 1 of Ink Saver, always show color names so B&W printing stays usable;
        // on Page 2 (Colored Answer Key), always render colored pencils so users see the key.
        const useMonochromePencils = !isAnswerKey && style.monochromePencils;
        const effectiveShowColorNames = showColorNames || useMonochromePencils;
        const pageTitle = isAnswerKey ? `${displayTitle} — Answer Key` : displayTitle;
        const pageSubtitle = isAnswerKey
          ? 'Completed color solution reference for teachers and parents.'
          : displaySubtitle;

        const legendItemWidth = effectiveShowColorNames ? 156 : 122;

        return (
          <div
            key={`${paper.id}-${scene.id}-${pageKind}`}
            className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/8`}
          >
            <svg
              ref={(el) => onRegisterSvg(pageIndex, el)}
              xmlns="http://www.w3.org/2000/svg"
              width={widthPt}
              height={heightPt}
              viewBox={`0 0 ${widthPt} ${heightPt}`}
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-auto block"
              role="img"
              aria-label={`${pageTitle} - Page ${pageNumber} of ${pageCount}`}
            >
              {/* Full-bleed flat background */}
              <rect x={0} y={0} width={widthPt} height={heightPt} fill={style.pageFill} />

              {/* Classroom Classic subtle top accent bar & outer double hairline */}
              {themeId === 'classroom-classic' ? (
                <g>
                  <line
                    x1={innerX}
                    y1={innerY - 6}
                    x2={innerX + innerW}
                    y2={innerY - 6}
                    stroke="#1E3A5F"
                    strokeWidth={1.6}
                  />
                  <line
                    x1={innerX}
                    y1={innerY - 3}
                    x2={innerX + innerW}
                    y2={innerY - 3}
                    stroke="#B69049"
                    strokeWidth={0.8}
                  />
                </g>
              ) : null}

              {/* Sheet Header */}
              <g>
                <text
                  x={style.centeredHeader ? centerX : innerX}
                  y={titleY}
                  fill={style.headingFill}
                  fontFamily={style.titleFont}
                  fontSize={18.5}
                  fontWeight={700}
                  textAnchor={style.centeredHeader ? 'middle' : 'start'}
                  dominantBaseline="alphabetic"
                >
                  {pageTitle}
                </text>
                <text
                  x={style.centeredHeader ? centerX : innerX}
                  y={subtitleY}
                  fill={style.subtitleFill}
                  fontFamily={style.bodyFont}
                  fontSize={9.5}
                  fontWeight={400}
                  textAnchor={style.centeredHeader ? 'middle' : 'start'}
                  dominantBaseline="alphabetic"
                >
                  {pageSubtitle}
                </text>
              </g>

              {/* Optional Student Name & Date Line (Page 1 worksheet only, keeps Page 2 clean) */}
              {hasNameRow ? (
                <g>
                  <text
                    x={innerX}
                    y={nameRowY}
                    fill={style.headingFill}
                    fontFamily={style.bodyFont}
                    fontSize={9.5}
                    fontWeight={600}
                    dominantBaseline="alphabetic"
                  >
                    {isAnswerKey ? 'Teacher / Reference Copy' : 'Name:'}
                  </text>
                  {!isAnswerKey ? (
                    <>
                      <line
                        x1={innerX + 34}
                        y1={nameRowY + 1}
                        x2={innerX + innerW * 0.62}
                        y2={nameRowY + 1}
                        stroke={style.mutedTextFill}
                        strokeWidth={0.9}
                      />
                      <text
                        x={innerX + innerW * 0.66}
                        y={nameRowY}
                        fill={style.headingFill}
                        fontFamily={style.bodyFont}
                        fontSize={9.5}
                        fontWeight={600}
                        dominantBaseline="alphabetic"
                      >
                        Date:
                      </text>
                      <line
                        x1={innerX + innerW * 0.66 + 30}
                        y1={nameRowY + 1}
                        x2={innerX + innerW}
                        y2={nameRowY + 1}
                        stroke={style.mutedTextFill}
                        strokeWidth={0.9}
                      />
                    </>
                  ) : null}
                </g>
              ) : null}

              {/* 6-Pencil Color Key Legend (2 rows x 3 columns) */}
              <g>
                {scene.palette.map((entry, idx) => {
                  const row = Math.floor(idx / 3);
                  const col = idx % 3;
                  const cellCenterX = innerX + col * colStep + colStep / 2;
                  const itemX = cellCenterX - legendItemWidth / 2;
                  const itemY = legendTopY + row * legendRowGap;

                  return (
                    <VectorPencilLegendItem
                      key={entry.code}
                      x={itemX}
                      y={itemY}
                      entry={entry}
                      monochrome={useMonochromePencils}
                      showColorName={effectiveShowColorNames}
                      bodyFont={style.bodyFont}
                      strokeColor={style.artStroke}
                      labelFill={style.headingFill}
                    />
                  );
                })}
              </g>

              {/* Decorative Picture Frame around Coloring Canvas */}
              {style.outerFrameFill ? (
                <rect
                  x={frameX}
                  y={frameY}
                  width={frameW}
                  height={frameH}
                  rx={themeId === 'storybook-pastel' ? 10 : 0}
                  ry={themeId === 'storybook-pastel' ? 10 : 0}
                  fill={style.outerFrameFill}
                />
              ) : null}

              {style.innerMatFill ? (
                <rect
                  x={frameX + framePad * 0.42}
                  y={frameY + framePad * 0.42}
                  width={frameW - framePad * 0.84}
                  height={frameH - framePad * 0.84}
                  rx={themeId === 'storybook-pastel' ? 6 : 0}
                  ry={themeId === 'storybook-pastel' ? 6 : 0}
                  fill={style.innerMatFill}
                />
              ) : null}

              {style.outerFrameStroke ? (
                <>
                  <rect
                    x={frameX}
                    y={frameY}
                    width={frameW}
                    height={frameH}
                    fill="#FFFFFF"
                    stroke={style.outerFrameStroke}
                    strokeWidth={1.6}
                  />
                  <rect
                    x={frameX + 4}
                    y={frameY + 4}
                    width={frameW - 8}
                    height={frameH - 8}
                    fill="none"
                    stroke="#B69049"
                    strokeWidth={0.9}
                  />
                </>
              ) : null}

              {/* Crisp White Canvas Backing inside Frame */}
              <rect
                x={artOriginX}
                y={artOriginY}
                width={scaledArtW}
                height={scaledArtH}
                fill="#FFFFFF"
              />

              {/* Scaled 100% Vector Coloring Regions */}
              <g transform={`translate(${artOriginX.toFixed(2)}, ${artOriginY.toFixed(2)}) scale(${scale.toFixed(5)})`}>
                {scene.regions.map((region) => {
                  const colorEntry = paletteByCode.get(region.colorCode);
                  const fillHex = isAnswerKey ? (colorEntry?.hex ?? '#FFFFFF') : '#FFFFFF';
                  const rawLabel = isAnswerKey
                    ? String(region.colorCode)
                    : clues[region.id];
                  const baseSize = region.fontSize ?? 12;
                  const fontSize = isAnswerKey
                    ? Math.min(baseSize, 11)
                    : getAdaptiveClueFontSize(baseSize, rawLabel ?? '');
                  const textFill = isAnswerKey
                    ? (colorEntry?.answerTextFill ?? '#18181B')
                    : style.clueTextFill;

                  const hasLabel =
                    region.labelX !== undefined &&
                    region.labelY !== undefined &&
                    Boolean(rawLabel);

                  return (
                    <g key={region.id}>
                      <path
                        d={region.d}
                        fill={fillHex}
                        stroke={style.artStroke}
                        strokeWidth={region.strokeWidth ?? 2.1}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      {hasLabel ? (
                        <text
                          x={region.labelX}
                          y={(region.labelY ?? 0) + fontSize * 0.34}
                          fill={textFill}
                          fontFamily={style.clueFont}
                          fontSize={fontSize}
                          fontWeight={isAnswerKey ? 700 : 600}
                          textAnchor="middle"
                          dominantBaseline="alphabetic"
                          transform={
                            region.rotate
                              ? `rotate(${region.rotate} ${region.labelX} ${region.labelY})`
                              : undefined
                          }
                        >
                          {rawLabel}
                        </text>
                      ) : null}
                    </g>
                  );
                })}

                {/* Accent detail strokes (eyes, smiles, antennae, paw toes) */}
                {scene.overlays?.map((overlay) => (
                  <path
                    key={overlay.id}
                    d={overlay.d}
                    fill={overlay.fill ?? 'none'}
                    stroke={style.artStroke}
                    strokeWidth={overlay.strokeWidth ?? 2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </g>

              {/* Crisp Inner Canvas Frame Border drawn cleanly on top */}
              <rect
                x={artOriginX}
                y={artOriginY}
                width={scaledArtW}
                height={scaledArtH}
                fill="none"
                stroke={style.innerBorderStroke}
                strokeWidth={style.innerBorderWidth}
              />

              {/* Footer Metadata & Conditional Centered Free Watermark */}
              <text
                x={innerX}
                y={footerY}
                fill={style.mutedTextFill}
                fontFamily={style.bodyFont}
                fontSize={8}
                fontWeight={400}
                textAnchor="start"
                dominantBaseline="alphabetic"
              >
                {isAnswerKey ? `Answer Key · ${modeMeta}` : `${scene.name} · ${modeMeta}`}
              </text>

              {showFreeWatermark ? (
                <text
                  x={centerX}
                  y={footerY}
                  fill="#94A3B8"
                  fontFamily={style.bodyFont}
                  fontSize={8}
                  fontWeight={400}
                  letterSpacing={0.4}
                  textAnchor="middle"
                  dominantBaseline="alphabetic"
                >
                  PrintReadyTool.com
                </text>
              ) : null}

              <text
                x={innerX + innerW}
                y={footerY}
                fill={style.headingFill}
                fontFamily={style.bodyFont}
                fontSize={8}
                fontWeight={700}
                textAnchor="end"
                dominantBaseline="alphabetic"
              >
                {`Page ${pageNumber} of ${pageCount}`}
              </text>
            </svg>
          </div>
        );
      })}
    </>
  );
}
