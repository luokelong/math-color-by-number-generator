import type { ColorCode, ColoringRegion, MathMode, SceneId } from '../types/print';

export interface MathModeOption {
  id: MathMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const MATH_MODE_OPTIONS: MathModeOption[] = [
  {
    id: 'numbers',
    label: 'Numbers Only (1–6)',
    shortLabel: '1–6',
    description: 'Direct digits for early learners',
  },
  {
    id: 'add-sub-10',
    label: 'Add & Subtract (Within 10)',
    shortLabel: '+/− 10',
    description: 'Sums and differences up to 10',
  },
  {
    id: 'add-sub-20',
    label: 'Add & Subtract (Within 20)',
    shortLabel: '+/− 20',
    description: 'Two-digit subtraction practice',
  },
  {
    id: 'mul-div',
    label: 'Multiply & Divide',
    shortLabel: '× / ÷',
    description: 'Basic multiplication & division facts',
  },
  {
    id: 'mixed',
    label: 'Mixed Review',
    shortLabel: 'Mixed',
    description: 'Add, subtract, multiply & divide',
  },
];

// All characters strictly WinAnsi / PDF-safe (+, -, ×, ÷, =) for 100% consistent svg2pdf rendering.
const ADD_SUB_10_POOLS: Record<ColorCode, string[]> = {
  1: ['1+0', '0+1', '2-1', '3-2', '4-3', '5-4', '6-5', '7-6', '8-7', '9-8', '10-9'],
  2: ['1+1', '2+0', '3-1', '4-2', '5-3', '6-4', '7-5', '8-6', '9-7', '10-8'],
  3: ['2+1', '1+2', '3+0', '4-1', '5-2', '6-3', '7-4', '8-5', '9-6', '10-7'],
  4: ['2+2', '1+3', '3+1', '4+0', '5-1', '6-2', '7-3', '8-4', '9-5', '10-6'],
  5: ['2+3', '3+2', '1+4', '4+1', '5+0', '6-1', '7-2', '8-3', '9-4', '10-5'],
  6: ['3+3', '2+4', '4+2', '1+5', '5+1', '6+0', '7-1', '8-2', '9-3', '10-4'],
};

const ADD_SUB_20_POOLS: Record<ColorCode, string[]> = {
  1: ['11-10', '12-11', '13-12', '14-13', '15-14', '16-15', '17-16', '18-17', '19-18', '20-19'],
  2: ['11-9', '12-10', '13-11', '14-12', '15-13', '16-14', '17-15', '18-16', '19-17', '20-18'],
  3: ['11-8', '12-9', '13-10', '14-11', '15-12', '16-13', '17-14', '18-15', '19-16', '20-17'],
  4: ['11-7', '12-8', '13-9', '14-10', '15-11', '16-12', '17-13', '18-14', '19-15', '20-16'],
  5: ['11-6', '12-7', '13-8', '14-9', '15-10', '16-11', '17-12', '18-13', '19-14', '20-15'],
  6: ['11-5', '12-6', '13-7', '14-8', '15-9', '16-10', '17-11', '18-12', '19-13', '20-14'],
};

const MUL_DIV_POOLS: Record<ColorCode, string[]> = {
  1: ['1×1', '2÷2', '3÷3', '4÷4', '5÷5', '6÷6', '7÷7', '8÷8', '9÷9'],
  2: ['1×2', '2×1', '4÷2', '6÷3', '8÷4', '10÷5', '12÷6', '14÷7', '16÷8'],
  3: ['1×3', '3×1', '6÷2', '9÷3', '12÷4', '15÷5', '18÷6', '21÷7', '24÷8'],
  4: ['2×2', '1×4', '4×1', '8÷2', '12÷3', '16÷4', '20÷5', '24÷6', '28÷7'],
  5: ['1×5', '5×1', '10÷2', '15÷3', '20÷4', '25÷5', '30÷6', '35÷7', '40÷8'],
  6: ['2×3', '3×2', '1×6', '12÷2', '18÷3', '24÷4', '30÷5', '36÷6', '42÷7'],
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleArray<T>(items: readonly T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function buildPoolForCode(mode: MathMode, code: ColorCode, rand: () => number): string[] {
  if (mode === 'numbers') {
    return [String(code)];
  }
  if (mode === 'add-sub-10') {
    return shuffleArray(ADD_SUB_10_POOLS[code], rand);
  }
  if (mode === 'add-sub-20') {
    return shuffleArray(ADD_SUB_20_POOLS[code], rand);
  }
  if (mode === 'mul-div') {
    return shuffleArray(MUL_DIV_POOLS[code], rand);
  }
  // Mixed mode blends within-10, within-20, and multiply/divide evenly
  const combined = [
    ...ADD_SUB_10_POOLS[code].slice(0, 5),
    ...ADD_SUB_20_POOLS[code].slice(0, 4),
    ...MUL_DIV_POOLS[code].slice(0, 5),
  ];
  return shuffleArray(combined, rand);
}

/**
 * Generates a deterministic map of region ID -> formatted worksheet clue string
 * (e.g. "2+3=", "14-9=", "18÷3=", or "5") so equations stay balanced and reproducible.
 */
export function generateRegionClues(
  sceneId: SceneId,
  regions: readonly ColoringRegion[],
  mathMode: MathMode,
  problemSeed: number,
  showEqualsSign: boolean
): Record<string, string> {
  const rand = createPrng(hashSeed(`${sceneId}:${mathMode}:${problemSeed}`));
  const pools: Record<ColorCode, string[]> = {
    1: buildPoolForCode(mathMode, 1, rand),
    2: buildPoolForCode(mathMode, 2, rand),
    3: buildPoolForCode(mathMode, 3, rand),
    4: buildPoolForCode(mathMode, 4, rand),
    5: buildPoolForCode(mathMode, 5, rand),
    6: buildPoolForCode(mathMode, 6, rand),
  };

  const cursors: Record<ColorCode, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  const result: Record<string, string> = {};

  for (const region of regions) {
    if (region.labelX === undefined || region.labelY === undefined) {
      continue;
    }

    const code = region.colorCode;

    // Compact regions (pupils, tiny corner cells, bee heads) always display a clean digit
    // so text never collides with tight borders.
    if (mathMode === 'numbers' || region.compact) {
      result[region.id] = String(code);
      continue;
    }

    const pool = pools[code];
    const idx = cursors[code] % pool.length;
    cursors[code] += 1;
    const expr = pool[idx];
    result[region.id] = showEqualsSign ? `${expr}=` : expr;
  }

  return result;
}
