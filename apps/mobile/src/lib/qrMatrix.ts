export const QR_DEFAULT_SIZE = 21;

const FINDER_PATTERN: readonly string[] = [
  "1111111",
  "1000001",
  "1011101",
  "1011101",
  "1011101",
  "1000001",
  "1111111",
];

function fnv1aHash(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function nextXorShift(state: number): number {
  let x = state || 0x9e3779b9;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}

function stampFinder(grid: boolean[][], startRow: number, startCol: number, size: number): void {
  for (let r = -1; r <= 7; r += 1) {
    for (let c = -1; c <= 7; c += 1) {
      const rr = startRow + r;
      const cc = startCol + c;
      if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
      if (r >= 0 && r < 7 && c >= 0 && c < 7) {
        grid[rr][cc] = FINDER_PATTERN[r]?.[c] === "1";
      } else {
        grid[rr][cc] = false;
      }
    }
  }
}

function isReservedModule(row: number, col: number, size: number): boolean {
  const topLeft = row < 8 && col < 8;
  const topRight = row < 8 && col >= size - 8;
  const bottomLeft = row >= size - 8 && col < 8;
  const timing = row === 6 || col === 6;
  const darkModule = row === size - 8 && col === 8;
  return topLeft || topRight || bottomLeft || timing || darkModule;
}

export function generateQrMatrix(payload: string, size = QR_DEFAULT_SIZE): readonly (readonly boolean[])[] {
  const safeSize = size >= 21 ? size : QR_DEFAULT_SIZE;
  const grid: boolean[][] = Array.from({ length: safeSize }, () =>
    Array.from({ length: safeSize }, () => false)
  );

  stampFinder(grid, 0, 0, safeSize);
  stampFinder(grid, 0, safeSize - 7, safeSize);
  stampFinder(grid, safeSize - 7, 0, safeSize);

  for (let i = 8; i < safeSize - 8; i += 1) {
    const bit = i % 2 === 0;
    grid[6][i] = bit;
    grid[i][6] = bit;
  }
  grid[safeSize - 8][8] = true;

  let seed = fnv1aHash(payload.trim() || "vital://social");
  for (let r = 0; r < safeSize; r += 1) {
    for (let c = 0; c < safeSize; c += 1) {
      if (isReservedModule(r, c, safeSize)) continue;
      seed = nextXorShift(seed ^ ((r + 1) * 31 + (c + 1) * 17));
      grid[r][c] = (seed & 1) === 1;
    }
  }

  return grid;
}
