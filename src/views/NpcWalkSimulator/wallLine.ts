import type { DiagonalWall, WallEdge } from '../../simulator/grid';
import { CELL_SIZE } from './drawSimulation';

export interface Vertex {
  x: number;
  y: number;
}

export interface BrushLine {
  edges: WallEdge[];
  diagonals: DiagonalWall[];
}

export const EMPTY_BRUSH_LINE: BrushLine = { edges: [], diagonals: [] };

export function vertexFromWorldPoint(x: number, y: number): Vertex {
  return { x: Math.round(x / CELL_SIZE) + 0, y: Math.round(-y / CELL_SIZE) + 0 };
}

export function snapBrushEnd(start: Vertex, end: Vertex): Vertex {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX >= 2 * absY) return { x: end.x, y: start.y };
  if (absY >= 2 * absX) return { x: start.x, y: end.y };
  const length = Math.max(1, Math.round((absX + absY) / 2));
  return { x: start.x + Math.sign(dx) * length, y: start.y + Math.sign(dy) * length };
}

export interface WorldPoint {
  x: number;
  y: number;
}

/** A run of walls stands in the row or column of tiles the pointer is in: below or left of the line by default. */
export function brushLine(start: Vertex, end: Vertex, pointer?: WorldPoint): BrushLine {
  const snapped = snapBrushEnd(start, end);
  if (snapped.x === start.x && snapped.y === start.y) return EMPTY_BRUSH_LINE;

  if (snapped.y === start.y) {
    const farSide = pointer !== undefined && pointer.y < -start.y * CELL_SIZE;
    const edges: WallEdge[] = [];
    for (let x = Math.min(start.x, snapped.x); x < Math.max(start.x, snapped.x); x++) {
      edges.push({ x, y: start.y - 1, side: 'north', ...(farSide ? { farSide } : {}) });
    }
    return { edges, diagonals: [] };
  }

  if (snapped.x === start.x) {
    const farSide = pointer !== undefined && pointer.x > start.x * CELL_SIZE;
    const edges: WallEdge[] = [];
    for (let y = Math.min(start.y, snapped.y); y < Math.max(start.y, snapped.y); y++) {
      edges.push({ x: start.x - 1, y, side: 'east', ...(farSide ? { farSide } : {}) });
    }
    return { edges, diagonals: [] };
  }

  const stepX = Math.sign(snapped.x - start.x);
  const stepY = Math.sign(snapped.y - start.y);
  const diagonals: DiagonalWall[] = [];
  for (let i = 0; i < Math.abs(snapped.x - start.x); i++) {
    const cornerX = start.x + i * stepX;
    const cornerY = start.y + i * stepY;
    diagonals.push({
      x: Math.min(cornerX, cornerX + stepX),
      y: Math.min(cornerY, cornerY + stepY),
      orientation: stepX * stepY > 0 ? 'slash' : 'backslash',
    });
  }
  return { edges: [], diagonals };
}

export function isEmptyBrushLine(line: BrushLine): boolean {
  return line.edges.length === 0 && line.diagonals.length === 0;
}
