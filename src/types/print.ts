export type PaperSize = 'letter' | 'a4';

export interface PaperConfig {
  id: PaperSize;
  shortLabel: string;
  label: string;
  widthPt: number;
  heightPt: number;
  marginPt: number;
}

export type ThemeId =
  | 'ink-saver'
  | 'sunny-frame'
  | 'classroom-classic'
  | 'storybook-pastel';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  isPro: boolean;
  swatchClasses: [string, string, string];
}

export type SceneId =
  | 'honey-bear'
  | 'space-rocket'
  | 'friendly-dino'
  | 'ocean-whale';

export type MathMode =
  | 'numbers'
  | 'add-sub-10'
  | 'add-sub-20'
  | 'mul-div'
  | 'mixed';

export type ColorCode = 1 | 2 | 3 | 4 | 5 | 6;

export interface ColorKeyEntry {
  code: ColorCode;
  name: string;
  hex: string;
  swatchClass: string;
  /** Contrasting text ink when rendered over this fill on the colored Answer Key */
  answerTextFill: string;
}

export interface ColoringRegion {
  id: string;
  colorCode: ColorCode;
  /** SVG path `d` attribute in normalized 500x540 artboard coordinates */
  d: string;
  /** Optional center coordinates for the clue label; omit for tiny decorative accents */
  labelX?: number;
  labelY?: number;
  /** Base font size in artboard units (auto-scaled slightly for longer equations) */
  fontSize?: number;
  /** Optional rotation in degrees for narrow slanted regions (e.g. bee wings/stripes) */
  rotate?: number;
  /** Compact mode uses shorter clues (e.g., single digit or tight 3-char expression) */
  compact?: boolean;
  /** Optional stroke width override */
  strokeWidth?: number;
}

export interface SceneOverlayStroke {
  id: string;
  d: string;
  strokeWidth?: number;
  fill?: string;
}

export interface ColoringScene {
  id: SceneId;
  name: string;
  shortTag: string;
  defaultTitle: string;
  defaultSubtitle: string;
  artWidth: number;
  artHeight: number;
  palette: [
    ColorKeyEntry,
    ColorKeyEntry,
    ColorKeyEntry,
    ColorKeyEntry,
    ColorKeyEntry,
    ColorKeyEntry,
  ];
  regions: ColoringRegion[];
  overlays?: SceneOverlayStroke[];
}

export type HostTier = 'free' | 'pro';

export interface HostContext {
  tier: HostTier;
  remainingQuota: number;
}

export interface ExportMeta {
  pageSize: PaperSize;
  widthPt: number;
  heightPt: number;
  filename: string;
  isProTheme: boolean;
  requestId?: string;
}

export interface ExportPayload extends ExportMeta {
  requestId: string;
  svgs: string[];
}

export type ExportMode = 'ios' | 'android' | 'iframe' | 'standalone';

export interface ExportResult {
  mode: ExportMode;
  requestId: string;
  pageCount: number;
  totalBytes: number;
  payload: ExportPayload;
}

export type ExportCompleteStatus = 'success' | 'error' | 'cancelled';

export interface ExportCompleteEvent {
  requestId?: string;
  status: ExportCompleteStatus;
  message?: string;
}

export interface ToastNotice {
  id: number;
  title: string;
  detail: string;
  tone: 'success' | 'info' | 'error';
}
