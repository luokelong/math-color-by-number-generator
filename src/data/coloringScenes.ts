import type {
  ColorCode,
  ColoringRegion,
  ColoringScene,
  SceneId,
  SceneOverlayStroke,
} from '../types/print';

const ART_W = 500;
const ART_H = 540;

type Point = [number, number];

interface ExclusionEllipse {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

function roundCoord(value: number): string {
  return Number(value.toFixed(1)).toString();
}

function polygonToPath(points: Point[]): string {
  if (points.length === 0) return '';
  const parts = points.map(
    ([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${roundCoord(x)},${roundCoord(y)}`
  );
  return `${parts.join(' ')} Z`;
}

/**
 * Sutherland-Hodgman polygon clipping against [0, ART_W] x [0, ART_H].
 * Keeps every background cell 100% flush with the inner art border without SVG clip-path.
 */
function clipPolygonToRect(
  subject: Point[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): Point[] {
  const clipEdge = (
    poly: Point[],
    isInside: (p: Point) => boolean,
    intersect: (a: Point, b: Point) => Point
  ): Point[] => {
    const out: Point[] = [];
    if (poly.length === 0) return out;
    let prev = poly[poly.length - 1];
    let prevInside = isInside(prev);
    for (const curr of poly) {
      const currInside = isInside(curr);
      if (currInside) {
        if (!prevInside) {
          out.push(intersect(prev, curr));
        }
        out.push(curr);
      } else if (prevInside) {
        out.push(intersect(prev, curr));
      }
      prev = curr;
      prevInside = currInside;
    }
    return out;
  };

  let poly = subject;
  poly = clipEdge(
    poly,
    (p) => p[0] >= minX,
    (a, b) => [minX, a[1] + ((b[1] - a[1]) * (minX - a[0])) / (b[0] - a[0])]
  );
  poly = clipEdge(
    poly,
    (p) => p[0] <= maxX,
    (a, b) => [maxX, a[1] + ((b[1] - a[1]) * (maxX - a[0])) / (b[0] - a[0])]
  );
  poly = clipEdge(
    poly,
    (p) => p[1] >= minY,
    (a, b) => [a[0] + ((b[0] - a[0]) * (minY - a[1])) / (b[1] - a[1]), minY]
  );
  poly = clipEdge(
    poly,
    (p) => p[1] <= maxY,
    (a, b) => [a[0] + ((b[0] - a[0]) * (maxY - a[1])) / (b[1] - a[1]), maxY]
  );
  return poly;
}

function pointInPolygon(x: number, y: number, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersects =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function distPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function distanceToPolygonEdges(x: number, y: number, poly: Point[]): number {
  let minD = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const d = distPointToSegment(x, y, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
    if (d < minD) minD = d;
  }
  return minD;
}

/**
 * Finds the safest visual label anchor inside a clipped background polygon
 * that stays comfortably clear of both polygon edges and foreground character silhouettes.
 */
function findSafeLabelAnchor(
  poly: Point[],
  exclusions: ExclusionEllipse[]
): { x: number; y: number; clearance: number } | null {
  if (poly.length < 3) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [px, py] of poly) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }

  const steps = 9;
  let bestX = 0;
  let bestY = 0;
  let bestClearance = -1;

  for (let gx = 1; gx < steps; gx += 1) {
    for (let gy = 1; gy < steps; gy += 1) {
      const tx = minX + ((maxX - minX) * gx) / steps;
      const ty = minY + ((maxY - minY) * gy) / steps;
      if (!pointInPolygon(tx, ty, poly)) continue;

      let clearance = distanceToPolygonEdges(tx, ty, poly);
      let blocked = false;
      for (const ex of exclusions) {
        const nx = (tx - ex.cx) / ex.rx;
        const ny = (ty - ex.cy) / ex.ry;
        const normDist = Math.hypot(nx, ny);
        if (normDist < 1.02) {
          blocked = true;
          break;
        }
        const approxEdgeDist = (normDist - 1) * Math.min(ex.rx, ex.ry);
        if (approxEdgeDist < clearance) {
          clearance = approxEdgeDist;
        }
      }
      if (blocked) continue;
      if (clearance > bestClearance) {
        bestClearance = clearance;
        bestX = tx;
        bestY = ty;
      }
    }
  }

  if (bestClearance < 11) {
    return null;
  }
  return { x: bestX, y: bestY, clearance: bestClearance };
}

function circlePath(cx: number, cy: number, r: number): string {
  return `M${roundCoord(cx - r)},${roundCoord(cy)} A${roundCoord(r)},${roundCoord(r)} 0 1,0 ${roundCoord(cx + r)},${roundCoord(cy)} A${roundCoord(r)},${roundCoord(r)} 0 1,0 ${roundCoord(cx - r)},${roundCoord(cy)} Z`;
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  return `M${roundCoord(cx - rx)},${roundCoord(cy)} A${roundCoord(rx)},${roundCoord(ry)} 0 1,0 ${roundCoord(cx + rx)},${roundCoord(cy)} A${roundCoord(rx)},${roundCoord(ry)} 0 1,0 ${roundCoord(cx - rx)},${roundCoord(cy)} Z`;
}

function rotatedEllipsePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angleDeg: number
): string {
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const pts: Point[] = [];
  const segs = 24;
  for (let i = 0; i < segs; i += 1) {
    const theta = (i / segs) * Math.PI * 2;
    const lx = Math.cos(theta) * rx;
    const ly = Math.sin(theta) * ry;
    pts.push([cx + lx * cos - ly * sin, cy + lx * sin + ly * cos]);
  }
  return polygonToPath(pts);
}

function starPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  pointsCount = 5
): string {
  const pts: Point[] = [];
  for (let i = 0; i < pointsCount * 2; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / pointsCount - Math.PI / 2;
    pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }
  return polygonToPath(pts);
}

function transformPoint(
  lx: number,
  ly: number,
  cx: number,
  cy: number,
  angleDeg: number,
  flipX = false
): Point {
  const x0 = flipX ? -lx : lx;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [cx + x0 * cos - ly * sin, cy + x0 * sin + ly * cos];
}

function buildBumblebeeRegions(
  prefix: string,
  cx: number,
  cy: number,
  angleDeg: number,
  flipX: boolean
): { regions: ColoringRegion[]; overlays: SceneOverlayStroke[] } {
  const pt = (lx: number, ly: number) => transformPoint(lx, ly, cx, cy, angleDeg, flipX);
  const poly = (coords: [number, number][]) => polygonToPath(coords.map(([x, y]) => pt(x, y)));

  const wingRotate = flipX ? -angleDeg : angleDeg;

  const topWingUpperCenter = pt(-8, -32);
  const topWingLowerCenter = pt(-20, -21);
  const botWingUpperCenter = pt(-6, 31);
  const botWingLowerCenter = pt(-18, 21);

  const regions: ColoringRegion[] = [
    // Outer & inner wing pairs (White = 1)
    {
      id: `${prefix}-wing-t1`,
      colorCode: 1,
      d: rotatedEllipsePath(topWingUpperCenter[0], topWingUpperCenter[1], 24, 11, wingRotate - 12),
      labelX: topWingUpperCenter[0],
      labelY: topWingUpperCenter[1],
      fontSize: 9,
      compact: true,
    },
    {
      id: `${prefix}-wing-t2`,
      colorCode: 1,
      d: rotatedEllipsePath(topWingLowerCenter[0], topWingLowerCenter[1], 20, 9.5, wingRotate + 10),
      labelX: topWingLowerCenter[0],
      labelY: topWingLowerCenter[1],
      fontSize: 8.5,
      compact: true,
    },
    {
      id: `${prefix}-wing-b1`,
      colorCode: 1,
      d: rotatedEllipsePath(botWingUpperCenter[0], botWingUpperCenter[1], 22, 10, wingRotate + 14),
      labelX: botWingUpperCenter[0],
      labelY: botWingUpperCenter[1],
      fontSize: 9,
      compact: true,
    },
    {
      id: `${prefix}-wing-b2`,
      colorCode: 1,
      d: rotatedEllipsePath(botWingLowerCenter[0], botWingLowerCenter[1], 18, 9, wingRotate - 8),
      labelX: botWingLowerCenter[0],
      labelY: botWingLowerCenter[1],
      fontSize: 8.5,
      compact: true,
    },
    // Bee head (Black = 6)
    {
      id: `${prefix}-head`,
      colorCode: 6,
      d: poly([
        [24, -14],
        [36, -11],
        [42, 0],
        [36, 11],
        [24, 14],
      ]),
      labelX: pt(32, 0)[0],
      labelY: pt(32, 0)[1],
      fontSize: 9,
      compact: true,
    },
    // Stripe 1 (Yellow = 3)
    {
      id: `${prefix}-s1`,
      colorCode: 3,
      d: poly([
        [8, -19],
        [24, -14],
        [24, 14],
        [8, 19],
      ]),
      labelX: pt(16, 0)[0],
      labelY: pt(16, 0)[1],
      fontSize: 9.5,
      rotate: angleDeg + (flipX ? 90 : -90),
    },
    // Stripe 2 (Black = 6)
    {
      id: `${prefix}-s2`,
      colorCode: 6,
      d: poly([
        [-8, -21],
        [8, -19],
        [8, 19],
        [-8, 21],
      ]),
      labelX: pt(0, 0)[0],
      labelY: pt(0, 0)[1],
      fontSize: 9.5,
      rotate: angleDeg + (flipX ? 90 : -90),
    },
    // Stripe 3 (Yellow = 3)
    {
      id: `${prefix}-s3`,
      colorCode: 3,
      d: poly([
        [-24, -18],
        [-8, -21],
        [-8, 21],
        [-24, 18],
      ]),
      labelX: pt(-16, 0)[0],
      labelY: pt(-16, 0)[1],
      fontSize: 9.5,
      rotate: angleDeg + (flipX ? 90 : -90),
    },
    // Stripe 4 (Black = 6)
    {
      id: `${prefix}-s4`,
      colorCode: 6,
      d: poly([
        [-38, -12],
        [-24, -18],
        [-24, 18],
        [-38, 12],
      ]),
      labelX: pt(-31, 0)[0],
      labelY: pt(-31, 0)[1],
      fontSize: 9,
      compact: true,
    },
    // Tail tip (Yellow = 3)
    {
      id: `${prefix}-tail`,
      colorCode: 3,
      d: poly([
        [-50, 0],
        [-38, -12],
        [-38, 12],
      ]),
      labelX: pt(-42, 0)[0],
      labelY: pt(-42, 0)[1],
      fontSize: 8,
      compact: true,
    },
  ];

  // Stinger & playful antennae strokes
  const stingerStart = pt(-50, 0);
  const stingerEnd = pt(-58, 0);
  const ant1Start = pt(38, -6);
  const ant1End = pt(48, -14);
  const ant2Start = pt(38, 6);
  const ant2End = pt(48, 14);

  const overlays: SceneOverlayStroke[] = [
    {
      id: `${prefix}-stinger`,
      d: `M${roundCoord(stingerStart[0])},${roundCoord(stingerStart[1])} L${roundCoord(stingerEnd[0])},${roundCoord(stingerEnd[1])}`,
      strokeWidth: 2.2,
    },
    {
      id: `${prefix}-ant1`,
      d: `M${roundCoord(ant1Start[0])},${roundCoord(ant1Start[1])} L${roundCoord(ant1End[0])},${roundCoord(ant1End[1])}`,
      strokeWidth: 1.6,
    },
    {
      id: `${prefix}-ant2`,
      d: `M${roundCoord(ant2Start[0])},${roundCoord(ant2Start[1])} L${roundCoord(ant2End[0])},${roundCoord(ant2End[1])}`,
      strokeWidth: 1.6,
    },
  ];

  return { regions, overlays };
}

function buildHoneyBearScene(): ColoringScene {
  const regions: ColoringRegion[] = [];
  const overlays: SceneOverlayStroke[] = [];

  // Exclusion zones so honeycomb background labels sit strictly in visible open space
  const exclusions: ExclusionEllipse[] = [
    { cx: 250, cy: 255, rx: 142, ry: 174 }, // Bear head & torso
    { cx: 170, cy: 132, rx: 40, ry: 40 }, // Left ear
    { cx: 330, cy: 132, rx: 40, ry: 40 }, // Right ear
    { cx: 244, cy: 446, rx: 50, ry: 52 }, // Honey drip
    { cx: 118, cy: 432, rx: 64, ry: 56 }, // Left bee
    { cx: 382, cy: 432, rx: 64, ry: 56 }, // Right bee
  ];

  // 1. Honeycomb Hexagonal Background Grid (mathematically clipped to 500x540)
  const hexR = 50;
  const dx = hexR * Math.sqrt(3);
  const dy = hexR * 1.5;

  for (let row = -1; row <= 8; row += 1) {
    for (let col = -1; col <= 7; col += 1) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx / 2) + 22;
      const cy = row * dy + 24;
      const hexPts: Point[] = [];
      for (let i = 0; i < 6; i += 1) {
        const angle = (Math.PI / 180) * (60 * i - 30);
        hexPts.push([cx + hexR * Math.cos(angle), cy + hexR * Math.sin(angle)]);
      }

      const clipped = clipPolygonToRect(hexPts, 0, 0, ART_W, ART_H);
      if (clipped.length < 3) continue;

      const colorCode: ColorCode = (Math.abs(row * 3 + col) % 2 === 0 ? 3 : 4) as ColorCode;
      const anchor = findSafeLabelAnchor(clipped, exclusions);

      regions.push({
        id: `hex-${row}-${col}`,
        colorCode,
        d: polygonToPath(clipped),
        labelX: anchor?.x,
        labelY: anchor?.y,
        fontSize: anchor && anchor.clearance < 20 ? 10.5 : 12.5,
        compact: anchor ? anchor.clearance < 19 : false,
        strokeWidth: 1.8,
      });
    }
  }

  // 2. Honey Bear Foreground (segmented like the reference illustration)
  // Left & Right Ears (Outer Black = 6, Inner Pink = 2)
  regions.push(
    {
      id: 'bear-ear-l-outer',
      colorCode: 6,
      d: circlePath(168, 134, 34),
      labelX: 152,
      labelY: 120,
      fontSize: 10.5,
      rotate: -36,
    },
    {
      id: 'bear-ear-l-inner',
      colorCode: 2,
      d: circlePath(176, 141, 18),
      labelX: 174,
      labelY: 141,
      fontSize: 9.5,
      compact: true,
    },
    {
      id: 'bear-ear-r-outer',
      colorCode: 6,
      d: circlePath(332, 134, 34),
      labelX: 348,
      labelY: 120,
      fontSize: 10.5,
      rotate: 36,
    },
    {
      id: 'bear-ear-r-inner',
      colorCode: 2,
      d: circlePath(324, 141, 18),
      labelX: 326,
      labelY: 141,
      fontSize: 9.5,
      compact: true,
    }
  );

  // Segmented Bear Torso & Arms (Brown = 5)
  regions.push(
    {
      id: 'bear-shoulder-l',
      colorCode: 5,
      d: 'M172,202 C126,226 112,268 114,316 L192,282 C178,255 174,228 172,202 Z',
      labelX: 146,
      labelY: 266,
      fontSize: 12,
    },
    {
      id: 'bear-belly-l',
      colorCode: 5,
      d: 'M114,316 C116,372 146,416 212,434 L224,360 C198,342 192,312 192,282 Z',
      labelX: 162,
      labelY: 362,
      fontSize: 12.5,
    },
    {
      id: 'bear-shoulder-r',
      colorCode: 5,
      d: 'M328,202 C374,226 388,268 386,316 L308,282 C322,255 326,228 328,202 Z',
      labelX: 354,
      labelY: 266,
      fontSize: 12,
    },
    {
      id: 'bear-belly-r',
      colorCode: 5,
      d: 'M386,316 C384,372 354,416 296,432 L286,356 C308,342 308,312 308,282 Z',
      labelX: 342,
      labelY: 360,
      fontSize: 12.5,
    },
    {
      id: 'bear-chest-mid',
      colorCode: 5,
      d: 'M192,282 C192,326 212,354 224,360 L286,356 C300,348 308,324 308,282 Z',
      labelX: 280,
      labelY: 346,
      fontSize: 10.5,
      compact: true,
    }
  );

  // Dripping Honey Glob beneath chin/paw (Yellow = 3)
  regions.push({
    id: 'bear-honey-drip',
    colorCode: 3,
    d: 'M210,350 C200,382 206,406 202,434 C198,452 214,458 220,440 C224,428 228,454 224,482 C222,502 248,504 252,482 C256,456 262,434 268,456 C272,472 290,468 286,448 C282,424 282,390 278,354 Z',
    labelX: 238,
    labelY: 454,
    fontSize: 11.5,
    rotate: -90,
  });

  // Bear Head Upper Forehead & Cheeks (Brown = 5)
  regions.push({
    id: 'bear-head-upper',
    colorCode: 5,
    d: 'M250,104 C312,104 342,150 338,214 C334,274 306,324 250,324 C194,324 166,274 162,214 C158,150 188,104 250,104 Z',
    labelX: 250,
    labelY: 132,
    fontSize: 13,
  });

  // Bridge of Snout Band (Brown = 5)
  regions.push({
    id: 'bear-head-bridge',
    colorCode: 5,
    d: 'M186,204 C216,192 284,192 314,204 C316,224 314,242 308,256 C276,244 224,244 192,256 C186,242 184,224 186,204 Z',
    labelX: 250,
    labelY: 224,
    fontSize: 12,
  });

  // Bear Muzzle / Snout (Warm Honey Tan / Orange = 4 for distinct teddy bear look)
  regions.push({
    id: 'bear-muzzle',
    colorCode: 4,
    d: 'M192,256 C224,242 276,242 308,256 C312,298 290,336 250,336 C210,336 188,298 192,256 Z',
    labelX: 250,
    labelY: 278,
    fontSize: 13,
  });

  // Bear Nose (Black = 6)
  regions.push({
    id: 'bear-nose',
    colorCode: 6,
    d: 'M220,308 C236,302 264,302 280,308 C292,312 288,336 250,342 C212,336 208,312 220,308 Z',
    labelX: 250,
    labelY: 325,
    fontSize: 11.5,
  });

  // Bear Pink Tongue licking honey (Pink = 2)
  regions.push({
    id: 'bear-tongue',
    colorCode: 2,
    d: 'M208,334 C198,354 202,378 224,380 C244,380 250,362 246,342 C232,340 218,338 208,334 Z',
    labelX: 224,
    labelY: 362,
    fontSize: 10,
  });

  // Bear Raised Paw enjoying honey (Brown = 5)
  regions.push({
    id: 'bear-paw',
    colorCode: 5,
    d: 'M252,366 C272,356 306,364 322,388 C332,404 326,428 300,434 C272,440 242,424 238,402 C235,384 240,372 252,366 Z',
    labelX: 282,
    labelY: 404,
    fontSize: 12.5,
  });

  // Bear Eyes (White Sclera = 1, Black Pupils = 6)
  regions.push(
    {
      id: 'bear-eye-l',
      colorCode: 1,
      d: circlePath(214, 174, 24),
      labelX: 214,
      labelY: 165,
      fontSize: 10.5,
    },
    {
      id: 'bear-pupil-l',
      colorCode: 6,
      d: circlePath(215, 188, 10.5),
      labelX: 215,
      labelY: 189,
      fontSize: 9.5,
      compact: true,
    },
    {
      id: 'bear-eye-r',
      colorCode: 1,
      d: circlePath(286, 174, 24),
      labelX: 286,
      labelY: 165,
      fontSize: 10.5,
    },
    {
      id: 'bear-pupil-r',
      colorCode: 6,
      d: circlePath(285, 188, 10.5),
      labelX: 285,
      labelY: 189,
      fontSize: 9.5,
      compact: true,
    }
  );

  // Paw finger accent lines
  overlays.push(
    { id: 'bear-paw-toe1', d: 'M256,374 C252,384 256,396 264,402', strokeWidth: 2 },
    { id: 'bear-paw-toe2', d: 'M274,368 C270,380 274,390 282,394', strokeWidth: 2 }
  );

  // 3. Two Bumblebees (bottom-left and bottom-right, angled toward the honey!)
  const leftBee = buildBumblebeeRegions('bee-l', 120, 434, -40, false);
  const rightBee = buildBumblebeeRegions('bee-r', 380, 434, 40, true);
  regions.push(...leftBee.regions, ...rightBee.regions);
  overlays.push(...leftBee.overlays, ...rightBee.overlays);

  return {
    id: 'honey-bear',
    name: 'Honey Bear & Bees',
    shortTag: 'Classic',
    defaultTitle: 'Honey Bear Math Coloring',
    defaultSubtitle: 'Solve each math fact and color the honeycomb picture using the key.',
    artWidth: ART_W,
    artHeight: ART_H,
    palette: [
      { code: 1, name: 'White', hex: '#FFFFFF', swatchClass: 'bg-[#FFFFFF]', answerTextFill: '#18181B' },
      { code: 2, name: 'Pink', hex: '#EF6C82', swatchClass: 'bg-[#EF6C82]', answerTextFill: '#FFFFFF' },
      { code: 3, name: 'Yellow', hex: '#F5DE3E', swatchClass: 'bg-[#F5DE3E]', answerTextFill: '#18181B' },
      { code: 4, name: 'Orange', hex: '#EB8E47', swatchClass: 'bg-[#EB8E47]', answerTextFill: '#18181B' },
      { code: 5, name: 'Brown', hex: '#7A4B2A', swatchClass: 'bg-[#7A4B2A]', answerTextFill: '#FFFFFF' },
      { code: 6, name: 'Black', hex: '#241C19', swatchClass: 'bg-[#241C19]', answerTextFill: '#FFFFFF' },
    ],
    regions,
    overlays,
  };
}

function buildSpaceRocketScene(): ColoringScene {
  const regions: ColoringRegion[] = [];

  const exclusions: ExclusionEllipse[] = [
    { cx: 250, cy: 270, rx: 94, ry: 214 }, // Rocket body & flame
    { cx: 162, cy: 365, rx: 52, ry: 52 }, // Left fin
    { cx: 338, cy: 365, rx: 52, ry: 52 }, // Right fin
    { cx: 92, cy: 112, rx: 64, ry: 54 }, // Ringed planet
    { cx: 412, cy: 102, rx: 48, ry: 48 }, // Crescent moon
    { cx: 94, cy: 252, rx: 32, ry: 32 }, // Star left
    { cx: 410, cy: 248, rx: 34, ry: 34 }, // Star right
    { cx: 410, cy: 446, rx: 32, ry: 32 }, // Star bottom-right
  ];

  // 1. Geometric Star-Chart Background Grid (alternating Navy = 6 & Sky Blue = 5)
  const cols = 4;
  const rows = 5;
  const cellW = ART_W / cols;
  const cellH = ART_H / rows;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x0 = c * cellW;
      const y0 = r * cellH;
      const x1 = x0 + cellW;
      const y1 = y0 + cellH;

      // Split each rectangular sky tile diagonally into two crisp star-chart facets
      const flipDiag = (r + c) % 2 === 0;
      const tris: Point[][] = flipDiag
        ? [
            [
              [x0, y0],
              [x1, y0],
              [x0, y1],
            ],
            [
              [x1, y0],
              [x1, y1],
              [x0, y1],
            ],
          ]
        : [
            [
              [x0, y0],
              [x1, y0],
              [x1, y1],
            ],
            [
              [x0, y0],
              [x1, y1],
              [x0, y1],
            ],
          ];

      tris.forEach((tri, idx) => {
        const code: ColorCode = ((r + c + idx) % 2 === 0 ? 6 : 5) as ColorCode;
        const anchor = findSafeLabelAnchor(tri, exclusions);
        regions.push({
          id: `sky-${r}-${c}-${idx}`,
          colorCode: code,
          d: polygonToPath(tri),
          labelX: anchor?.x,
          labelY: anchor?.y,
          fontSize: anchor && anchor.clearance < 19 ? 10.5 : 12,
          compact: anchor ? anchor.clearance < 18 : false,
          strokeWidth: 1.6,
        });
      });
    }
  }

  // 2. Cosmic Objects (Planet, Moon, Stars)
  regions.push(
    {
      id: 'planet-body',
      colorCode: 4,
      d: circlePath(92, 112, 36),
      labelX: 92,
      labelY: 96,
      fontSize: 11,
    },
    {
      id: 'planet-ring',
      colorCode: 3,
      d: 'M32,126 C56,110 128,92 154,96 C158,108 134,126 96,134 C58,142 28,138 32,126 Z',
      labelX: 94,
      labelY: 118,
      fontSize: 10.5,
      rotate: -12,
    },
    {
      id: 'crescent-moon',
      colorCode: 3,
      d: 'M424,64 C394,66 376,92 384,120 C392,146 420,154 442,140 C418,140 404,122 406,100 C408,82 414,72 424,64 Z',
      labelX: 396,
      labelY: 110,
      fontSize: 10,
      compact: true,
    },
    {
      id: 'star-left',
      colorCode: 3,
      d: starPath(92, 252, 28, 12, 5),
      labelX: 92,
      labelY: 254,
      fontSize: 10,
      compact: true,
    },
    {
      id: 'star-right',
      colorCode: 3,
      d: starPath(412, 248, 30, 13, 5),
      labelX: 412,
      labelY: 250,
      fontSize: 10,
      compact: true,
    },
    {
      id: 'star-br',
      colorCode: 3,
      d: starPath(410, 446, 26, 11, 5),
      labelX: 410,
      labelY: 448,
      fontSize: 10,
      compact: true,
    }
  );

  // 3. Central Rocket Ship
  regions.push(
    // Exhaust Flame Outer (Orange = 4) & Inner Core (Yellow = 3)
    {
      id: 'rocket-flame-outer',
      colorCode: 4,
      d: 'M216,404 L284,404 C294,442 278,484 250,510 C222,484 206,442 216,404 Z',
      labelX: 250,
      labelY: 484,
      fontSize: 11,
    },
    {
      id: 'rocket-flame-inner',
      colorCode: 3,
      d: 'M230,404 L270,404 C274,432 266,456 250,470 C234,456 226,432 230,404 Z',
      labelX: 250,
      labelY: 432,
      fontSize: 11,
    },
    // Left & Right Swept Fins (Red = 2)
    {
      id: 'rocket-fin-l',
      colorCode: 2,
      d: 'M186,294 C146,320 124,362 126,408 L184,380 L192,350 Z',
      labelX: 158,
      labelY: 364,
      fontSize: 11.5,
    },
    {
      id: 'rocket-fin-r',
      colorCode: 2,
      d: 'M314,294 C354,320 376,362 374,408 L316,380 L308,350 Z',
      labelX: 342,
      labelY: 364,
      fontSize: 11.5,
    },
    // Rocket Engine Nozzle (Navy = 6)
    {
      id: 'rocket-nozzle',
      colorCode: 6,
      d: 'M210,376 L290,376 L298,406 L202,406 Z',
      labelX: 250,
      labelY: 392,
      fontSize: 11,
    },
    // Lower Fuselage (White = 1)
    {
      id: 'rocket-body-lower',
      colorCode: 1,
      d: 'M184,316 L316,316 C312,344 302,364 292,376 L208,376 C198,364 188,344 184,316 Z',
      labelX: 250,
      labelY: 348,
      fontSize: 13,
    },
    // Middle Fuselage Band (Sky Blue = 5)
    {
      id: 'rocket-body-mid',
      colorCode: 5,
      d: 'M184,218 L316,218 C320,252 320,286 316,316 L184,316 C180,286 180,252 184,218 Z',
      labelX: 202,
      labelY: 268,
      fontSize: 10.5,
      rotate: -90,
    },
    // Upper Fuselage (White = 1)
    {
      id: 'rocket-body-upper',
      colorCode: 1,
      d: 'M200,154 L300,154 C308,176 313,196 316,218 L184,218 C187,196 192,176 200,154 Z',
      labelX: 250,
      labelY: 188,
      fontSize: 13,
    },
    // Nose Cone (Red = 2)
    {
      id: 'rocket-nose',
      colorCode: 2,
      d: 'M250,58 C274,88 292,122 300,154 L200,154 C208,122 226,88 250,58 Z',
      labelX: 250,
      labelY: 122,
      fontSize: 12.5,
    },
    // Porthole Ring (Yellow = 3) & Inner Window (White = 1)
    {
      id: 'rocket-porthole-ring',
      colorCode: 3,
      d: circlePath(250, 268, 39),
      labelX: 250,
      labelY: 239,
      fontSize: 9.5,
      compact: true,
    },
    {
      id: 'rocket-porthole-glass',
      colorCode: 1,
      d: circlePath(250, 268, 25),
      labelX: 250,
      labelY: 269,
      fontSize: 11.5,
    }
  );

  return {
    id: 'space-rocket',
    name: 'Space Rocket',
    shortTag: 'Space',
    defaultTitle: 'Space Rocket Math Coloring',
    defaultSubtitle: 'Blast off with math! Solve each equation and color the rocket scene.',
    artWidth: ART_W,
    artHeight: ART_H,
    palette: [
      { code: 1, name: 'White', hex: '#FFFFFF', swatchClass: 'bg-[#FFFFFF]', answerTextFill: '#18181B' },
      { code: 2, name: 'Red', hex: '#E05252', swatchClass: 'bg-[#E05252]', answerTextFill: '#FFFFFF' },
      { code: 3, name: 'Yellow', hex: '#F5D547', swatchClass: 'bg-[#F5D547]', answerTextFill: '#18181B' },
      { code: 4, name: 'Orange', hex: '#EC8D3E', swatchClass: 'bg-[#EC8D3E]', answerTextFill: '#18181B' },
      { code: 5, name: 'Sky Blue', hex: '#4B9FE1', swatchClass: 'bg-[#4B9FE1]', answerTextFill: '#FFFFFF' },
      { code: 6, name: 'Navy', hex: '#1E355E', swatchClass: 'bg-[#1E355E]', answerTextFill: '#FFFFFF' },
    ],
    regions,
  };
}

function buildFriendlyDinoScene(): ColoringScene {
  const regions: ColoringRegion[] = [];
  const overlays: SceneOverlayStroke[] = [];

  // 1. Prehistoric Landscape Background (all closed shapes flush to 500x540)
  regions.push(
    // Sky split cleanly into left, center, right panels (Light Blue = 1)
    {
      id: 'dino-sky-l',
      colorCode: 1,
      d: 'M0,0 L190,0 L164,190 L0,210 Z',
      labelX: 126,
      labelY: 132,
      fontSize: 12.5,
    },
    {
      id: 'dino-sky-m',
      colorCode: 1,
      d: 'M190,0 L356,0 L350,210 L164,190 Z',
      labelX: 274,
      labelY: 64,
      fontSize: 13,
    },
    {
      id: 'dino-sky-r',
      colorCode: 1,
      d: 'M356,0 L500,0 L500,224 L350,210 Z',
      labelX: 432,
      labelY: 70,
      fontSize: 13,
    },
    // Bright Corner Sun (Yellow = 3) + 2 Sunbeams (Yellow = 3)
    {
      id: 'dino-sun',
      colorCode: 3,
      d: 'M0,0 L94,0 C90,54 52,92 0,96 Z',
      labelX: 38,
      labelY: 42,
      fontSize: 12,
    },
    {
      id: 'dino-ray-1',
      colorCode: 3,
      d: 'M94,0 L152,0 L122,74 L74,56 Z',
      labelX: 112,
      labelY: 32,
      fontSize: 11,
    },
    {
      id: 'dino-ray-2',
      colorCode: 3,
      d: 'M0,96 L64,74 L92,118 L0,152 Z',
      labelX: 36,
      labelY: 114,
      fontSize: 11,
    },
    // Distant Volcano on far left (Brown = 6) + Lava Cap (Coral = 2)
    {
      id: 'dino-volcano-body',
      colorCode: 6,
      d: 'M0,336 L68,180 L112,180 L176,336 Z',
      labelX: 78,
      labelY: 266,
      fontSize: 12,
    },
    {
      id: 'dino-volcano-lava',
      colorCode: 2,
      d: 'M68,180 L112,180 L122,208 C108,218 98,200 90,214 C80,202 70,216 58,208 Z',
      labelX: 90,
      labelY: 196,
      fontSize: 10,
      compact: true,
    },
    // Rolling Hills (Lime = 4) & Foreground Meadow (Green = 5)
    {
      id: 'dino-hill-mid',
      colorCode: 4,
      d: 'M140,298 C220,256 320,256 410,296 L500,268 L500,400 L0,400 L0,318 Z',
      labelX: 332,
      labelY: 294,
      fontSize: 12,
    },
    {
      id: 'dino-ground-l',
      colorCode: 5,
      d: 'M0,394 C110,378 210,392 260,410 L246,540 L0,540 Z',
      labelX: 84,
      labelY: 486,
      fontSize: 13,
    },
    {
      id: 'dino-ground-r',
      colorCode: 5,
      d: 'M260,410 C340,394 426,386 500,398 L500,540 L246,540 Z',
      labelX: 386,
      labelY: 492,
      fontSize: 13,
    },
    // Stepping Path Stones (Brown = 6)
    {
      id: 'dino-rock-1',
      colorCode: 6,
      d: ellipsePath(192, 502, 34, 18),
      labelX: 192,
      labelY: 503,
      fontSize: 11,
    },
    {
      id: 'dino-rock-2',
      colorCode: 6,
      d: ellipsePath(292, 506, 30, 16),
      labelX: 292,
      labelY: 507,
      fontSize: 10.5,
    }
  );

  // 2. Prehistoric Palm Tree on the Right
  regions.push(
    {
      id: 'palm-trunk',
      colorCode: 6,
      d: 'M430,218 L452,218 C456,282 464,344 474,404 L436,404 C434,344 432,282 430,218 Z',
      labelX: 449,
      labelY: 326,
      fontSize: 11,
      rotate: -86,
    },
    {
      id: 'palm-frond-l',
      colorCode: 5,
      d: 'M440,216 C408,186 368,186 344,210 C376,208 408,214 434,228 Z',
      labelX: 392,
      labelY: 204,
      fontSize: 10.5,
    },
    {
      id: 'palm-frond-t',
      colorCode: 5,
      d: 'M440,216 C420,174 436,136 462,126 C462,158 456,188 448,216 Z',
      labelX: 447,
      labelY: 170,
      fontSize: 10.5,
      rotate: -76,
    },
    {
      id: 'palm-frond-r',
      colorCode: 5,
      d: 'M446,216 C468,194 490,196 500,214 L500,236 C482,226 462,224 446,226 Z',
      labelX: 478,
      labelY: 215,
      fontSize: 10,
      compact: true,
    }
  );

  // 3. Friendly Dinosaur Foreground
  regions.push(
    // Dorsal Back Plates (Coral = 2)
    {
      id: 'dino-plate-1',
      colorCode: 2,
      d: 'M222,224 C236,198 258,200 264,224 Z',
      labelX: 244,
      labelY: 214,
      fontSize: 9.5,
      compact: true,
    },
    {
      id: 'dino-plate-2',
      colorCode: 2,
      d: 'M268,224 C284,198 308,204 312,232 Z',
      labelX: 291,
      labelY: 219,
      fontSize: 9.5,
      compact: true,
    },
    {
      id: 'dino-plate-3',
      colorCode: 2,
      d: 'M314,240 C334,222 356,232 354,262 Z',
      labelX: 336,
      labelY: 245,
      fontSize: 9.5,
      compact: true,
    },
    // Back Legs (Green = 5)
    {
      id: 'dino-leg-bl',
      colorCode: 5,
      d: 'M176,368 L220,368 L216,454 L172,454 Z',
      labelX: 196,
      labelY: 416,
      fontSize: 11.5,
    },
    {
      id: 'dino-leg-br',
      colorCode: 5,
      d: 'M294,368 L338,368 L334,454 L290,454 Z',
      labelX: 314,
      labelY: 416,
      fontSize: 11.5,
    },
    // Tail (Lime = 4)
    {
      id: 'dino-tail',
      colorCode: 4,
      d: 'M336,282 C384,296 416,326 426,360 C392,368 358,364 334,346 Z',
      labelX: 376,
      labelY: 334,
      fontSize: 11.5,
    },
    // Main Body Upper Panel (Green = 5)
    {
      id: 'dino-body-upper',
      colorCode: 5,
      d: 'M174,250 C216,214 316,214 344,282 L338,342 C282,318 220,318 166,336 Z',
      labelX: 266,
      labelY: 274,
      fontSize: 13.5,
    },
    // Main Body Lower Belly (Yellow = 3)
    {
      id: 'dino-belly',
      colorCode: 3,
      d: 'M166,336 C220,316 284,316 338,342 C332,374 294,386 250,386 C206,386 172,372 166,336 Z',
      labelX: 252,
      labelY: 356,
      fontSize: 13,
    },
    // Long Neck & Friendly Head (Lime = 4)
    {
      id: 'dino-neck-head',
      colorCode: 4,
      d: 'M178,252 C170,210 176,162 204,132 C220,114 206,86 172,88 C134,90 108,112 110,136 C112,158 138,166 156,160 C142,204 134,274 166,336 L194,288 Z',
      labelX: 158,
      labelY: 222,
      fontSize: 12,
      rotate: -78,
    },
    // Playful Spots on Dino (Coral = 2)
    {
      id: 'dino-spot-1',
      colorCode: 2,
      d: circlePath(214, 282, 18),
      labelX: 214,
      labelY: 283,
      fontSize: 10,
      compact: true,
    },
    {
      id: 'dino-spot-2',
      colorCode: 2,
      d: circlePath(306, 294, 16),
      labelX: 306,
      labelY: 295,
      fontSize: 10,
      compact: true,
    }
  );

  // Cute dino eye & smile overlays
  overlays.push(
    {
      id: 'dino-eye',
      d: circlePath(152, 118, 5),
      fill: '#18181B',
      strokeWidth: 1,
    },
    {
      id: 'dino-smile',
      d: 'M116,136 C126,146 144,146 154,138',
      strokeWidth: 2.2,
    }
  );

  return {
    id: 'friendly-dino',
    name: 'Friendly Dinosaur',
    shortTag: 'Dino',
    defaultTitle: 'Friendly Dino Math Coloring',
    defaultSubtitle: 'Solve each equation to bring the prehistoric valley to life.',
    artWidth: ART_W,
    artHeight: ART_H,
    palette: [
      { code: 1, name: 'Light Blue', hex: '#8FD3FE', swatchClass: 'bg-[#8FD3FE]', answerTextFill: '#18181B' },
      { code: 2, name: 'Coral', hex: '#EE6B5A', swatchClass: 'bg-[#EE6B5A]', answerTextFill: '#FFFFFF' },
      { code: 3, name: 'Yellow', hex: '#F5D949', swatchClass: 'bg-[#F5D949]', answerTextFill: '#18181B' },
      { code: 4, name: 'Lime', hex: '#82CB53', swatchClass: 'bg-[#82CB53]', answerTextFill: '#18181B' },
      { code: 5, name: 'Green', hex: '#2F8555', swatchClass: 'bg-[#2F8555]', answerTextFill: '#FFFFFF' },
      { code: 6, name: 'Brown', hex: '#7A543E', swatchClass: 'bg-[#7A543E]', answerTextFill: '#FFFFFF' },
    ],
    regions,
    overlays,
  };
}

function buildOceanWhaleScene(): ColoringScene {
  const regions: ColoringRegion[] = [];
  const overlays: SceneOverlayStroke[] = [];

  // 1. Sky + Layered Ocean Depth Waves + Sandy Seafloor (flush to 500x540)
  regions.push(
    // Bright Sky above water (White = 1)
    {
      id: 'ocean-sky-l',
      colorCode: 1,
      d: 'M0,0 L250,0 L250,136 C168,122 86,152 0,136 Z',
      labelX: 102,
      labelY: 66,
      fontSize: 13,
    },
    {
      id: 'ocean-sky-r',
      colorCode: 1,
      d: 'M250,0 L500,0 L500,136 C416,152 334,122 250,136 Z',
      labelX: 314,
      labelY: 66,
      fontSize: 13,
    },
    // Sun in upper-right sky (Gold = 3)
    {
      id: 'ocean-sun',
      colorCode: 3,
      d: circlePath(426, 62, 34),
      labelX: 426,
      labelY: 63,
      fontSize: 12,
    },
    // Surface Wave Band (Teal = 4)
    {
      id: 'ocean-wave-1',
      colorCode: 4,
      d: 'M0,136 C86,152 168,122 250,136 C334,152 416,122 500,136 L500,224 C416,208 334,238 250,224 C168,208 86,238 0,224 Z',
      labelX: 82,
      labelY: 178,
      fontSize: 12.5,
    },
    // Mid-Ocean Wave Band (Blue = 5)
    {
      id: 'ocean-wave-2',
      colorCode: 5,
      d: 'M0,224 C86,238 168,208 250,224 C334,238 416,208 500,224 L500,328 C416,342 334,312 250,328 C168,342 86,312 0,328 Z',
      labelX: 448,
      labelY: 274,
      fontSize: 12,
    },
    // Deep Ocean Wave Band (Navy = 6)
    {
      id: 'ocean-wave-3',
      colorCode: 6,
      d: 'M0,328 C86,312 168,342 250,328 C334,312 416,342 500,328 L500,446 C416,430 334,460 250,446 C168,430 86,460 0,446 Z',
      labelX: 432,
      labelY: 392,
      fontSize: 12.5,
    },
    // Sandy Seafloor (Gold = 3)
    {
      id: 'ocean-sand-l',
      colorCode: 3,
      d: 'M0,446 C86,460 168,430 250,446 L250,540 L0,540 Z',
      labelX: 164,
      labelY: 496,
      fontSize: 13,
    },
    {
      id: 'ocean-sand-r',
      colorCode: 3,
      d: 'M250,446 C334,460 416,430 500,446 L500,540 L250,540 Z',
      labelX: 356,
      labelY: 500,
      fontSize: 13,
    },
    // Seafloor Coral Clusters & Starfish (Coral = 2)
    {
      id: 'ocean-coral-l',
      colorCode: 2,
      d: 'M24,522 C20,486 30,450 48,448 C62,448 64,474 62,486 C72,464 88,464 94,482 C98,496 86,512 80,522 Z',
      labelX: 56,
      labelY: 496,
      fontSize: 11,
    },
    {
      id: 'ocean-coral-r',
      colorCode: 2,
      d: 'M420,520 C414,492 426,466 442,470 C454,474 452,488 450,494 C460,468 478,468 484,488 C488,504 478,514 470,520 Z',
      labelX: 452,
      labelY: 500,
      fontSize: 10.5,
    },
    {
      id: 'ocean-starfish',
      colorCode: 2,
      d: starPath(252, 492, 34, 15, 5),
      labelX: 252,
      labelY: 494,
      fontSize: 10.5,
      compact: true,
    }
  );

  // 2. Water Spout Droplets (Teal = 4) & Bubbles (White = 1)
  regions.push(
    {
      id: 'whale-spout-l',
      colorCode: 4,
      d: 'M198,176 C192,132 162,108 134,114 C156,126 176,144 184,178 Z',
      labelX: 168,
      labelY: 132,
      fontSize: 10,
      compact: true,
    },
    {
      id: 'whale-spout-r',
      colorCode: 4,
      d: 'M208,176 C214,132 244,108 272,114 C250,126 230,144 222,178 Z',
      labelX: 238,
      labelY: 132,
      fontSize: 10,
      compact: true,
    },
    {
      id: 'ocean-bubble-1',
      colorCode: 1,
      d: circlePath(64, 256, 20),
      labelX: 64,
      labelY: 257,
      fontSize: 10.5,
      compact: true,
    },
    {
      id: 'ocean-bubble-2',
      colorCode: 1,
      d: circlePath(86, 212, 14),
      labelX: 86,
      labelY: 213,
      fontSize: 9.5,
      compact: true,
    },
    {
      id: 'ocean-bubble-3',
      colorCode: 1,
      d: circlePath(384, 174, 18),
      labelX: 384,
      labelY: 175,
      fontSize: 10,
      compact: true,
    }
  );

  // 3. Friendly Swimming Whale Foreground
  regions.push(
    // Whale Tail Fluke (Blue = 5)
    {
      id: 'whale-tail',
      colorCode: 5,
      d: 'M370,294 C394,254 432,240 456,252 C440,276 426,294 404,308 C428,318 446,334 454,358 C426,368 392,348 370,318 Z',
      labelX: 416,
      labelY: 306,
      fontSize: 11,
    },
    // Whale Rear Body Panel (Navy = 6)
    {
      id: 'whale-body-rear',
      colorCode: 6,
      d: 'M268,196 C322,208 354,256 376,298 L374,322 C338,354 294,366 254,364 Z',
      labelX: 318,
      labelY: 288,
      fontSize: 13,
    },
    // Whale Upper Head & Back (Blue = 5)
    {
      id: 'whale-head',
      colorCode: 5,
      d: 'M86,276 C84,212 138,176 204,178 C236,180 256,188 272,198 L256,314 C194,304 134,302 86,276 Z',
      labelX: 184,
      labelY: 244,
      fontSize: 14,
    },
    // Whale Pleated Belly (White = 1)
    {
      id: 'whale-belly',
      colorCode: 1,
      d: 'M86,276 C134,302 194,304 256,314 L254,364 C180,368 100,342 86,276 Z',
      labelX: 174,
      labelY: 332,
      fontSize: 13,
    },
    // Whale Flipper (Navy = 6)
    {
      id: 'whale-fin',
      colorCode: 6,
      d: 'M234,334 C254,344 276,368 272,396 C248,396 226,374 222,348 Z',
      labelX: 249,
      labelY: 368,
      fontSize: 10.5,
      compact: true,
    },
    // Companion Tropical Fish (Gold body = 3, Coral tail = 2)
    {
      id: 'fish-body',
      colorCode: 3,
      d: 'M72,386 C94,360 134,362 152,386 C134,410 94,412 72,386 Z',
      labelX: 112,
      labelY: 387,
      fontSize: 11,
    },
    {
      id: 'fish-tail',
      colorCode: 2,
      d: 'M72,386 L46,366 L52,386 L46,406 Z',
      labelX: 59,
      labelY: 387,
      fontSize: 9.5,
      compact: true,
    }
  );

  overlays.push(
    {
      id: 'whale-eye',
      d: circlePath(136, 266, 6),
      fill: '#18181B',
      strokeWidth: 1,
    },
    {
      id: 'fish-eye',
      d: circlePath(132, 382, 3.5),
      fill: '#18181B',
      strokeWidth: 1,
    }
  );

  return {
    id: 'ocean-whale',
    name: 'Underwater Whale',
    shortTag: 'Ocean',
    defaultTitle: 'Ocean Whale Math Coloring',
    defaultSubtitle: 'Dive into math facts! Solve each problem and color the ocean scene.',
    artWidth: ART_W,
    artHeight: ART_H,
    palette: [
      { code: 1, name: 'White', hex: '#FFFFFF', swatchClass: 'bg-[#FFFFFF]', answerTextFill: '#18181B' },
      { code: 2, name: 'Coral', hex: '#F06E65', swatchClass: 'bg-[#F06E65]', answerTextFill: '#FFFFFF' },
      { code: 3, name: 'Gold', hex: '#F3CB4E', swatchClass: 'bg-[#F3CB4E]', answerTextFill: '#18181B' },
      { code: 4, name: 'Teal', hex: '#34C3AD', swatchClass: 'bg-[#34C3AD]', answerTextFill: '#18181B' },
      { code: 5, name: 'Blue', hex: '#2D75C4', swatchClass: 'bg-[#2D75C4]', answerTextFill: '#FFFFFF' },
      { code: 6, name: 'Navy', hex: '#1D3557', swatchClass: 'bg-[#1D3557]', answerTextFill: '#FFFFFF' },
    ],
    regions,
    overlays,
  };
}

export const COLORING_SCENES: ColoringScene[] = [
  buildHoneyBearScene(),
  buildSpaceRocketScene(),
  buildFriendlyDinoScene(),
  buildOceanWhaleScene(),
];

export const SCENE_MAP: Record<SceneId, ColoringScene> = {
  'honey-bear': COLORING_SCENES[0],
  'space-rocket': COLORING_SCENES[1],
  'friendly-dino': COLORING_SCENES[2],
  'ocean-whale': COLORING_SCENES[3],
};

export const VALID_SCENE_IDS = new Set<SceneId>(COLORING_SCENES.map((s) => s.id));
