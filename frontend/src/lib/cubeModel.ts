export type Face = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';

export const FACE_ORDER: Face[] = ['U', 'R', 'F', 'D', 'L', 'B'];

export const FACE_COLORS: Record<Face, string> = {
  U: 'white',
  R: 'red',
  F: 'green',
  D: 'yellow',
  L: 'orange',
  B: 'blue',
};

export const COLOR_TO_FACE: Record<string, Face> = {
  white: 'U',
  red: 'R',
  green: 'F',
  yellow: 'D',
  orange: 'L',
  blue: 'B',
};

export const COLOR_HEX: Record<string, string> = {
  white: '#ffffff',
  red: '#dc2626',
  green: '#16a34a',
  yellow: '#facc15',
  orange: '#f97316',
  blue: '#2563eb',
  unknown: '#e5e7eb',
};

export const BLANK_STICKER = 'blank';

export type Vec3Tuple = [number, number, number];

export type FaceletSlot = {
  position: Vec3Tuple;
  normal: Vec3Tuple;
};

// Maps a Kociemba facelet index (row-major, 0..8) to its 3D cubie position
// and outward normal. Coordinates are x=right, y=up, z=front.
export function faceletSlot(face: Face, index: number): FaceletSlot {
  const row = Math.floor(index / 3);
  const col = index % 3;

  switch (face) {
    case 'U':
      return { position: [col - 1, 1, row - 1], normal: [0, 1, 0] };
    case 'D':
      return { position: [col - 1, -1, 1 - row], normal: [0, -1, 0] };
    case 'F':
      return { position: [col - 1, 1 - row, 1], normal: [0, 0, 1] };
    case 'B':
      return { position: [1 - col, 1 - row, -1], normal: [0, 0, -1] };
    case 'R':
      return { position: [1, 1 - row, 1 - col], normal: [1, 0, 0] };
    case 'L':
      return { position: [-1, 1 - row, col - 1], normal: [-1, 0, 0] };
  }
}

export function slotKey(position: readonly number[], normal: readonly number[]): string {
  return `${position[0]},${position[1]},${position[2]}|${normal[0]},${normal[1]},${normal[2]}`;
}

export function buildStickerMap(
  scannedFaces: Record<string, string[] | undefined>,
  overrides?: Partial<Record<Face, string[] | null>>
): Map<string, string> {
  const map = new Map<string, string>();

  for (const face of FACE_ORDER) {
    // Center stickers never change color, so always pre-fill them for each face.
    const centerSlot = faceletSlot(face, 4);
    map.set(slotKey(centerSlot.position, centerSlot.normal), FACE_COLORS[face]);

    const colors = overrides?.[face] ?? scannedFaces[face];
    if (!Array.isArray(colors) || colors.length !== 9) continue;

    colors.forEach((color, index) => {
      if (index === 4) return;
      if (!color || color === 'unknown') return;
      const slot = faceletSlot(face, index);
      map.set(slotKey(slot.position, slot.normal), color);
    });
  }

  return map;
}

export function getFaceFromColors(colors: string[] | null | undefined): Face | null {
  if (!Array.isArray(colors) || colors.length !== 9) return null;
  return COLOR_TO_FACE[colors[4]] ?? null;
}

export type CubeMove = {
  face: Face;
  turns: 1 | 2 | 3;
  raw: string;
};

export function parseSolution(solution: string): CubeMove[] {
  if (!solution) return [];

  const moves: CubeMove[] = [];
  for (const token of solution.trim().split(/\s+/)) {
    const match = /^([URFDLB])([2']?)$/.exec(token);
    if (!match) continue;

    const face = match[1] as Face;
    const modifier = match[2];
    const turns: 1 | 2 | 3 = modifier === "'" ? 3 : modifier === '2' ? 2 : 1;
    moves.push({ face, turns, raw: token });
  }
  return moves;
}

export const FACE_MOVE: Record<
  Face,
  { axis: 'x' | 'y' | 'z'; layer: -1 | 1; angle: number }
> = {
  U: { axis: 'y', layer: 1, angle: -Math.PI / 2 },
  R: { axis: 'x', layer: 1, angle: -Math.PI / 2 },
  F: { axis: 'z', layer: 1, angle: -Math.PI / 2 },
  D: { axis: 'y', layer: -1, angle: Math.PI / 2 },
  L: { axis: 'x', layer: -1, angle: Math.PI / 2 },
  B: { axis: 'z', layer: -1, angle: Math.PI / 2 },
};

export function isCubeSolved(scannedFaces: Record<string, string[] | undefined>): boolean {
  return FACE_ORDER.every((face) => {
    const colors = scannedFaces[face];
    if (!Array.isArray(colors) || colors.length !== 9) return false;
    const expected = FACE_COLORS[face];
    return colors.every((color) => color === expected);
  });
}
