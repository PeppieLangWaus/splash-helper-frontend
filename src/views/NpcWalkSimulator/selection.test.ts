import { describe, expect, it } from 'vitest';
import type { SimulationSetup } from '../../simulator/simulation';
import { pointerTargetFromWorldPoint } from './pointerTarget';
import { CELL_SIZE } from './drawSimulation';
import {
  deleteSelectables,
  moveSelectable,
  positionsOfSetup,
  rotateSelectables,
  selectableAt,
  selectablesInRect,
  toggleSelectable,
} from './selection';

function centreOf(x: number, y: number) {
  return pointerTargetFromWorldPoint(x * CELL_SIZE + CELL_SIZE / 2, -(y + 1) * CELL_SIZE + CELL_SIZE / 2);
}

const setup: SimulationSetup = {
  blockedTiles: [{ x: 3, y: 3 }],
  walls: [{ x: 1, y: 1, side: 'east' }],
  doors: [{ x: 5, y: 5, side: 'north', open: false }],
  npcs: [{ spawn: { x: 0, y: 0 } }, { spawn: { x: 8, y: 8 }, start: { x: 9, y: 8 } }],
  players: [{ tile: { x: 2, y: 0 } }, { tile: { x: 4, y: 0 }, kind: 'blocker' }],
};

describe('selection', () => {
  const positions = positionsOfSetup(setup);

  it('finds creatures and obstacles under the pointer', () => {
    expect(selectableAt(setup, positions, centreOf(2, 0))).toEqual({ kind: 'player', index: 0 });
    expect(selectableAt(setup, positions, centreOf(9, 8))).toEqual({ kind: 'npc', index: 1 });
    expect(selectableAt(setup, positions, centreOf(8, 8))).toEqual({ kind: 'spawn', index: 1 });
    expect(selectableAt(setup, positions, centreOf(3, 3))).toEqual({ kind: 'obstacle', tile: { x: 3, y: 3 } });
    expect(selectableAt(setup, positions, centreOf(20, 20))).toBeNull();
  });

  it('does not offer a spawn marker that sits under its own NPC', () => {
    expect(selectableAt(setup, positions, centreOf(0, 0))).toEqual({ kind: 'npc', index: 0 });
  });

  it('selects everything whose position is inside a box', () => {
    const found = selectablesInRect(setup, positions, { from: { x: 0, y: 0 }, to: { x: 3, y: 3 } });
    expect(found).toEqual(
      expect.arrayContaining([
        { kind: 'player', index: 0 },
        { kind: 'npc', index: 0 },
        { kind: 'obstacle', tile: { x: 3, y: 3 } },
        { kind: 'wall', edge: { x: 1, y: 1, side: 'east' } },
      ]),
    );
    expect(found).not.toContainEqual({ kind: 'player', index: 1 });
  });

  it('toggles items in and out of a selection', () => {
    const item = { kind: 'player', index: 0 } as const;
    expect(toggleSelectable([], item)).toEqual([item]);
    expect(toggleSelectable([item], item)).toEqual([]);
  });

  it('moves a player, an obstacle and a wall to the pointer', () => {
    const player = moveSelectable(setup, { kind: 'player', index: 0 }, centreOf(6, 6));
    expect(player.setup.players[0].tile).toEqual({ x: 6, y: 6 });

    const obstacle = moveSelectable(setup, { kind: 'obstacle', tile: { x: 3, y: 3 } }, centreOf(7, 7));
    expect(obstacle.setup.blockedTiles).toEqual([{ x: 7, y: 7 }]);
    expect(obstacle.item).toEqual({ kind: 'obstacle', tile: { x: 7, y: 7 } });

    const wall = moveSelectable(setup, { kind: 'wall', edge: { x: 1, y: 1, side: 'east' } }, pointerTargetFromWorldPoint(10 * CELL_SIZE + CELL_SIZE - 1, -(10 + 1) * CELL_SIZE + CELL_SIZE / 2));
    expect(wall.setup.walls).toEqual([{ x: 10, y: 10, side: 'east' }]);
  });

  it('refuses to move something onto a blocked tile', () => {
    const blocked = moveSelectable(setup, { kind: 'player', index: 0 }, centreOf(3, 3));
    expect(blocked.setup).toBe(setup);
  });

  it('deletes selected pieces and keeps NPC and player references consistent', () => {
    const next = deleteSelectables(setup, [
      { kind: 'obstacle', tile: { x: 3, y: 3 } },
      { kind: 'player', index: 0 },
      { kind: 'door', edge: { x: 5, y: 5, side: 'north' } },
    ]);
    expect(next.blockedTiles).toEqual([]);
    expect(next.doors).toEqual([]);
    expect(next.players).toEqual([setup.players[1]]);
    expect(next.walls).toEqual(setup.walls);
  });

  it('rotates selected doors and leaves other selections alone', () => {
    const rotated = rotateSelectables(setup, [{ kind: 'door', edge: { x: 5, y: 5, side: 'north' } }]);
    expect(rotated.doors?.[0]).toMatchObject({ swingsHigh: true });
    expect(rotateSelectables(setup, [{ kind: 'player', index: 0 }])).toBe(setup);
  });
});
