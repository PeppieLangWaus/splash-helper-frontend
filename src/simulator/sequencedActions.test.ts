import { describe, expect, it } from 'vitest';
import { tileKey } from './grid';
import { advanceTick, createSimulation } from './simulation';
import type { NpcSetup, PlayerSetup, SimulationSetup } from './simulation';
import type { TickEvent } from './simulation';

const setupWith = (player: PlayerSetup): SimulationSetup => ({
  blockedTiles: [],
  npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 0 }],
  players: [{ speed: 1, ...player }],
  rules: { moveChancePerTick: 0, shufflePids: false },
});

function run(setup: SimulationSetup, ticks: number) {
  const state = createSimulation(setup, 1);
  const events: TickEvent[] = [];
  for (let i = 0; i < ticks; i++) events.push(...advanceTick(state));
  return { state, events };
}

const tileKeyOf = (x: number, y: number) => tileKey({ x, y });

const attackTicks = (events: TickEvent[]) => events.filter((event) => event.type === 'npc-attacked').map((event) => event.tick);

describe('sequenced player actions', () => {
  it('casts the first spell the tick after the attack starts, then every interval', () => {
    const { events } = run(setupWith({ tile: { x: 3, y: 0 }, actions: [{ tick: 4, type: 'attack', npcIndex: 0 }] }), 12);
    expect(events).toContainEqual({ tick: 4, type: 'player-attack-started', playerId: 0, npcIndex: 0 });
    expect(attackTicks(events)).toEqual([5, 10]);
  });

  it('stops a walking player when an attack starts, and the spell lands the next tick', () => {
    const player: PlayerSetup = {
      tile: { x: 3, y: 0 },
      actions: [
        { tick: 1, type: 'walk', to: { x: 3, y: 9 } },
        { tick: 3, type: 'attack', npcIndex: 0 },
      ],
    };
    const { state, events } = run(setupWith(player), 6);
    expect(state.players[0].tile).toEqual({ x: 3, y: 2 });
    expect(attackTicks(events)).toEqual([4]);
  });

  it('lets the spell due on a tick land before a walk on that same tick', () => {
    const player: PlayerSetup = {
      tile: { x: 3, y: 0 },
      actions: [
        { tick: 3, type: 'attack', npcIndex: 0 },
        { tick: 4, type: 'walk', to: { x: 3, y: 9 } },
      ],
    };
    const { state, events } = run(setupWith(player), 8);
    expect(attackTicks(events)).toEqual([4]);
    expect(state.players[0].attack).toBeNull();
    expect(state.players[0].tile.y).toBeGreaterThan(0);
  });

  it('cancels the autocast when the player starts walking', () => {
    const player: PlayerSetup = {
      tile: { x: 3, y: 0 },
      attack: { npcIndex: 0, range: 10, intervalTicks: 5 },
      actions: [{ tick: 3, type: 'walk', to: { x: 3, y: 4 } }],
    };
    const { state, events } = run(setupWith(player), 20);

    expect(attackTicks(events)).toEqual([1]);
    expect(state.players[0].attack).toBeNull();
    expect(state.players[0].tile).toEqual({ x: 3, y: 4 });
    expect(events).toContainEqual({ tick: 3, type: 'player-walk-started', playerId: 0, to: { x: 3, y: 4 }, cancelledAttack: true });
  });

  it('attacks again after walking when another attack is sequenced', () => {
    const player: PlayerSetup = {
      tile: { x: 3, y: 0 },
      actions: [
        { tick: 1, type: 'attack', npcIndex: 0 },
        { tick: 2, type: 'walk', to: { x: 3, y: 2 } },
        { tick: 10, type: 'attack', npcIndex: 0 },
      ],
    };
    const { events } = run(setupWith(player), 14);
    expect(attackTicks(events)).toEqual([2, 11]);
  });

  it('does not report cancelling an attack for a walk made while idle', () => {
    const { events } = run(setupWith({ tile: { x: 3, y: 0 }, actions: [{ tick: 1, type: 'walk', to: { x: 3, y: 1 } }] }), 2);
    expect(events).toContainEqual(expect.objectContaining({ type: 'player-walk-started', cancelledAttack: false }));
  });

  it('ignores an attack that arrives while the player is still attacking', () => {
    const player: PlayerSetup = {
      tile: { x: 3, y: 0 },
      actions: [
        { tick: 1, type: 'attack', npcIndex: 0 },
        { tick: 3, type: 'attack', npcIndex: 0 },
      ],
    };
    const { events } = run(setupWith(player), 6);
    expect(events.filter((event) => event.type === 'player-attack-started')).toHaveLength(1);
  });

  it('never sequences a blocker', () => {
    const { state } = run(setupWith({ tile: { x: 3, y: 0 }, kind: 'blocker', actions: [{ tick: 1, type: 'walk', to: { x: 9, y: 9 } }] }), 5);
    expect(state.players[0].tile).toEqual({ x: 3, y: 0 });
  });

  it('replays the same sequence after a reset', () => {
    const setup = setupWith({ tile: { x: 3, y: 0 }, actions: [{ tick: 2, type: 'attack', npcIndex: 0 }] });
    expect(attackTicks(run(setup, 8).events)).toEqual(attackTicks(run(setup, 8).events));
  });
});

describe('sequenced NPC actions', () => {
  const npcSetup = (actions: NpcSetup['actions'], players: PlayerSetup[] = []): SimulationSetup => ({
    blockedTiles: [],
    npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 0, actions }],
    players: players.map((player) => ({ speed: 1, ...player })),
    rules: { moveChancePerTick: 0, shufflePids: false },
  });

  it('walks an NPC to the tile on its tick, even with a wander range of zero', () => {
    const { state, events } = run(npcSetup([{ tick: 3, type: 'walk', to: { x: 4, y: 0 } }]), 8);
    expect(events).toContainEqual({ tick: 3, type: 'npc-walk-started', npcIndex: 0, to: { x: 4, y: 0 } });
    expect(state.npcs[0].tile).toEqual({ x: 4, y: 0 });
    expect(events.filter((event) => event.type === 'npc-moved')[0]).toMatchObject({ tick: 3 });
  });

  it('redirects a walk in progress', () => {
    const { state } = run(
      npcSetup([
        { tick: 1, type: 'walk', to: { x: 9, y: 0 } },
        { tick: 3, type: 'walk', to: { x: 2, y: 2 } },
      ]),
      8,
    );
    expect(state.npcs[0].tile).toEqual({ x: 2, y: 2 });
  });

  it('keeps walking to the ordered tile instead of re-rolling a wander destination', () => {
    const setup: SimulationSetup = {
      blockedTiles: [],
      npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 5, actions: [{ tick: 1, type: 'walk', to: { x: 0, y: 5 } }] }],
      players: [],
      rules: { moveChancePerTick: 1, rollWhileMoving: true, shufflePids: false },
    };
    const { state, events } = run(setup, 5);
    expect(state.npcs[0].tile).toEqual({ x: 0, y: 5 });
    expect(events.filter((event) => event.type === 'wander-started')).toHaveLength(0);
  });

  it('ignores the order while the NPC is in combat', () => {
    const attacker: PlayerSetup = { tile: { x: 0, y: 5 }, attack: { npcIndex: 0, range: 10, intervalTicks: 5 } };
    const { events } = run(npcSetup([{ tick: 3, type: 'walk', to: { x: 6, y: 0 } }], [attacker]), 4);
    expect(events).toContainEqual({ tick: 3, type: 'npc-action-skipped', npcIndex: 0, to: { x: 6, y: 0 }, reason: 'in-combat' });
  });
});

describe('shove', () => {
  const shoveSetup = (players: PlayerSetup[], npc: Partial<NpcSetup> = {}, blockedTiles: SimulationSetup['blockedTiles'] = []): SimulationSetup => ({
    blockedTiles,
    npcs: [{ spawn: { x: 10, y: 10 }, wanderRange: 0, ...npc }],
    players: players.map((player) => ({ speed: 1, ...player })),
    rules: { moveChancePerTick: 0, shufflePids: false },
  });
  const shoveAt = (tick: number): PlayerSetup['actions'] => [{ tick, type: 'shove', npcIndex: 0 }];
  const shoves = (events: TickEvent[]) => events.filter((event) => event.type === 'player-shoved');

  it('pushes the NPC one tile straight back from the player', () => {
    const { state, events } = run(shoveSetup([{ tile: { x: 9, y: 10 }, actions: shoveAt(1) }]), 1);
    expect(state.npcs[0].tile).toEqual({ x: 11, y: 10 });
    expect(shoves(events)).toEqual([{ tick: 1, type: 'player-shoved', playerId: 0, npcIndex: 0, from: { x: 10, y: 10 }, to: { x: 11, y: 10 } }]);
    expect(state.grid.entityFlags.has(tileKeyOf(11, 10))).toBe(true);
    expect(state.grid.entityFlags.has(tileKeyOf(10, 10))).toBe(false);
  });

  it('stuns the NPC for five ticks before it reacts to the hit', () => {
    const setup = shoveSetup([{ tile: { x: 9, y: 10 }, actions: shoveAt(1) }]);
    expect(run(setup, 5).state.npcs[0].tile).toEqual({ x: 11, y: 10 });
    expect(run(setup, 6).state.npcs[0].tile).toEqual({ x: 10, y: 10 });
  });

  it('walks next to the NPC first, then shoves on the tick it arrives', () => {
    const { events } = run(shoveSetup([{ tile: { x: 4, y: 10 }, actions: shoveAt(1) }]), 8);
    expect(shoves(events).map((event) => event.tick)).toEqual([5]);
  });

  it('slips diagonally past a single obstacle when pushed east (north first) or west (south first)', () => {
    const east = run(shoveSetup([{ tile: { x: 9, y: 10 }, actions: shoveAt(1) }], {}, [{ x: 11, y: 10 }]), 1);
    expect(east.state.npcs[0].tile).toEqual({ x: 11, y: 11 });

    const west = run(shoveSetup([{ tile: { x: 11, y: 10 }, actions: shoveAt(1) }], {}, [{ x: 9, y: 10 }]), 1);
    expect(west.state.npcs[0].tile).toEqual({ x: 9, y: 9 });
  });

  it('takes the other side when the preferred diagonal tile is blocked', () => {
    const { state } = run(shoveSetup([{ tile: { x: 9, y: 10 }, actions: shoveAt(1) }], {}, [{ x: 11, y: 10 }, { x: 11, y: 11 }]), 1);
    expect(state.npcs[0].tile).toEqual({ x: 11, y: 9 });
  });

  it('does not push past an obstacle to the north or south, but still stuns', () => {
    const { state, events } = run(shoveSetup([{ tile: { x: 10, y: 9 }, actions: shoveAt(1) }], {}, [{ x: 10, y: 11 }]), 1);
    expect(state.npcs[0].tile).toEqual({ x: 10, y: 10 });
    expect(shoves(events)[0]).toMatchObject({ to: null });
    expect(state.npcs[0].stunnedUntilTick).toBe(6);
  });

  it('cannot knock back an NPC larger than one tile', () => {
    const { state, events } = run(shoveSetup([{ tile: { x: 9, y: 10 }, actions: shoveAt(1) }], { size: 2 }), 1);
    expect(events).toContainEqual({ tick: 1, type: 'player-shove-failed', playerId: 0, npcIndex: 0, reason: 'too-large' });
    expect(state.npcs[0].tile).toEqual({ x: 10, y: 10 });
    expect(state.npcs[0].stunnedUntilTick).toBe(0);
  });

  it('cannot shove a stunned NPC, nor again until six ticks after the first shove', () => {
    const twoShovers = (secondTick: number) =>
      shoveSetup([
        { tile: { x: 9, y: 10 }, actions: shoveAt(1) },
        { tile: { x: 12, y: 10 }, actions: shoveAt(secondTick) },
      ]);
    const tooEarly = run(twoShovers(6), 6);
    expect(tooEarly.events).toContainEqual(expect.objectContaining({ type: 'player-shove-failed', playerId: 1, reason: 'stunned' }));

    const afterImmunity = run(twoShovers(7), 7);
    expect(shoves(afterImmunity.events).map((event) => [event.tick, event.type === 'player-shoved' ? event.playerId : -1])).toEqual([[1, 0], [7, 1]]);
  });
});

describe('binding spells', () => {
  const bindSetup = (players: PlayerSetup[], npc: Partial<NpcSetup> = {}): SimulationSetup => ({
    blockedTiles: [],
    npcs: [{ spawn: { x: 10, y: 10 }, wanderRange: 0, ...npc }],
    players: players.map((player) => ({ speed: 1, ...player })),
    rules: { moveChancePerTick: 0, shufflePids: false },
  });
  const cast = (tick: number, spell: 'bind' | 'snare' | 'entangle'): NonNullable<PlayerSetup['actions']> => [
    { tick, type: 'binding', spell, npcIndex: 0 },
  ];
  const bound = (events: TickEvent[]) => events.filter((event) => event.type === 'player-bound');

  it.each([
    ['bind', false, 8],
    ['bind', true, 14],
    ['snare', false, 16],
    ['snare', true, 22],
    ['entangle', false, 24],
    ['entangle', true, 30],
  ] as const)('%s freezes for the listed ticks (swampbark: %s)', (spell, swampbark, ticks) => {
    const { state, events } = run(bindSetup([{ tile: { x: 10, y: 14 }, swampbark, actions: cast(2, spell) }]), 4);
    expect(bound(events)).toEqual([{ tick: 3, type: 'player-bound', playerId: 0, npcIndex: 0, spell, frozenTicks: ticks }]);
    expect(state.npcs[0].frozenUntilTick).toBe(3 + ticks);
  });

  it('remembers which spell landed on which NPC, and which spell froze it', () => {
    const { state } = run(bindSetup([{ tile: { x: 10, y: 14 }, actions: cast(2, 'snare') }]), 4);
    expect(state.players[0].lastAttack).toEqual({ kind: 'snare', npcIndex: 0 });
    expect(state.players[0].lastAttackTick).toBe(3);
    expect(state.npcs[0].frozenBy).toBe('snare');
  });

  it('records a splash as the last attack of an autocasting player', () => {
    const { state } = run(setupWith({ tile: { x: 3, y: 0 }, actions: [{ tick: 1, type: 'attack', npcIndex: 0 }] }), 3);
    expect(state.players[0].lastAttack).toEqual({ kind: 'splash', npcIndex: 0 });
  });

  it('lands the spell the tick after it starts casting', () => {
    const { events } = run(bindSetup([{ tile: { x: 10, y: 14 }, actions: cast(4, 'bind') }]), 8);
    expect(bound(events).map((event) => event.tick)).toEqual([5]);
  });

  it('keeps the NPC in place for the whole freeze and lets it move afterwards', () => {
    const setup: SimulationSetup = {
      ...bindSetup([{ tile: { x: 10, y: 15 }, actions: cast(1, 'bind') }], { wanderRange: 5 }),
      rules: { moveChancePerTick: 1, shufflePids: false },
    };
    const tileAfter = (ticks: number) => run(setup, ticks).state.npcs[0].tile;
    expect(tileAfter(9)).toEqual(tileAfter(2));
    expect(tileAfter(14)).not.toEqual(tileAfter(2));
  });

  it('walks into range with line of sight before casting', () => {
    const { events } = run(bindSetup([{ tile: { x: 10, y: 30 }, actions: cast(1, 'snare') }]), 20);
    expect(bound(events)).toHaveLength(1);
    expect(bound(events)[0].tick).toBeGreaterThan(2);
  });

  it('cannot freeze an NPC that is already frozen', () => {
    const { events } = run(
      bindSetup([
        { tile: { x: 10, y: 14 }, actions: cast(1, 'bind') },
        { tile: { x: 14, y: 10 }, actions: cast(4, 'bind') },
      ]),
      6,
    );
    expect(events).toContainEqual(expect.objectContaining({ type: 'player-binding-failed', playerId: 1, reason: 'already-frozen' }));
  });

  it('cannot bind an NPC for five ticks after a shove stun wears off', () => {
    const after = (castTick: number) =>
      run(
        bindSetup([
          { tile: { x: 9, y: 10 }, actions: [{ tick: 1, type: 'shove', npcIndex: 0 }] },
          { tile: { x: 10, y: 14 }, actions: cast(castTick, 'bind') },
        ]),
        castTick + 1,
      ).events;
    expect(after(8)).toContainEqual(expect.objectContaining({ type: 'player-binding-failed', playerId: 1, reason: 'immune' }));
    expect(after(10).some((event) => event.type === 'player-bound')).toBe(true);
  });

  it('lets the player walk on the tick after casting, and only delays the next spell by the casting speed', () => {
    const setup = bindSetup([
      {
        tile: { x: 10, y: 14 },
        actions: [...cast(1, 'bind'), { tick: 3, type: 'walk', to: { x: 12, y: 14 } }, { tick: 4, type: 'attack', npcIndex: 0 }],
      },
    ]);
    const { state, events } = run(setup, 12);
    const walked = events.find((event) => event.type === 'player-moved' && event.tick === 3);
    expect(walked).toBeDefined();
    expect(bound(events).map((event) => event.tick)).toEqual([2]);
    const attackTicks = events.filter((event) => event.type === 'npc-attacked').map((event) => event.tick);
    expect(attackTicks[0]).toBeGreaterThanOrEqual(7);
    expect(state.players[0].tile).toEqual({ x: 11, y: 14 });
  });

  it('still lands the spell when a walk is sequenced on the tick it would land', () => {
    const setup = bindSetup(
      [{ tile: { x: 10, y: 15 }, speed: 2, actions: [...cast(1, 'bind'), { tick: 2, type: 'walk', to: { x: 14, y: 13 } }] }],
      { wanderRange: 5 },
    );
    const { state, events } = run(setup, 8);

    expect(bound(events).map((event) => event.tick)).toEqual([2]);
    expect(state.players[0].tile).toEqual({ x: 14, y: 13 });
    expect(state.npcs[0].tile).toEqual({ x: 10, y: 10 });
  });

  it('still lands the spell when a door click is sequenced on the tick it would land', () => {
    const setup: SimulationSetup = {
      ...bindSetup([{ tile: { x: 10, y: 15 }, actions: [...cast(1, 'bind'), { tick: 2, type: 'diagonal-door', tile: { x: 12, y: 15 }, open: false }] }]),
      diagonalDoors: [{ x: 12, y: 15, orientation: 'slash', open: true }],
    };
    const { state, events } = run(setup, 4);

    expect(bound(events).map((event) => event.tick)).toEqual([2]);
    expect(state.npcs[0].frozenUntilTick).toBeGreaterThan(state.tick);
  });

  it('keeps chasing the player once the freeze ends while they stay in the aggression range', () => {
    const setup = bindSetup(
      [{ tile: { x: 10, y: 15 }, speed: 2, actions: [...cast(1, 'bind'), { tick: 4, type: 'walk', to: { x: 12, y: 13 } }] }],
      { wanderRange: 5 },
    );
    const { state } = run(setup, 30);

    expect(state.npcs[0].combatMode).toBe('chasing');
    expect(state.npcs[0].tile).toEqual({ x: 12, y: 12 });
  });

  it('can bind an NPC that is currently stunned', () => {
    const events = run(
      bindSetup([
        { tile: { x: 9, y: 10 }, actions: [{ tick: 1, type: 'shove', npcIndex: 0 }] },
        { tile: { x: 10, y: 14 }, actions: cast(2, 'bind') },
      ]),
      4,
    ).events;
    expect(events.some((event) => event.type === 'player-bound')).toBe(true);
  });
});
