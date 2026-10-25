import type { WallEdge } from '../../simulator/grid';
import { CELL_SIZE } from './drawSimulation';

export interface Vertex {
  x: number;
  y: number;
}

export function vertexFromWorldPoint(x: number, y: number): Vertex {
  return { x: Math.round(x / CELL_SIZE) + 0, y: Math.round(-y / CELL_SIZE) + 0 };
}

export function snapToAxis(start: Vertex, end: Vertex): Vertex {
  const isHorizontal = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y);
  return isHorizontal ? { x: end.x, y: start.y } : { x: start.x, y: end.y };
}

export function wallLineEdges(start: Vertex, end: Vertex): WallEdge[] {
  const edges: WallEdge[] = [];
  const snappedEnd = snapToAxis(start, end);

  if (snappedEnd.y === start.y) {
    const first = Math.min(start.x, snappedEnd.x);
    const last = Math.max(start.x, snappedEnd.x);
    for (let x = first; x < last; x++) edges.push({ x, y: start.y - 1, side: 'north' });
  } else {
    const first = Math.min(start.y, snappedEnd.y);
    const last = Math.max(start.y, snappedEnd.y);
    for (let y = first; y < last; y++) edges.push({ x: start.x - 1, y, side: 'east' });
  }
  return edges;
}
