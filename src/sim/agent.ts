import { AUGMENT_BY_ID, BASE_ENERGY, BASE_HP, BASE_STATS, BASE_TOLERANCE, LEVEL_STEP, SLOTS, SYNERGIES, TRAIT_BY_ID } from './data';
import type { Agent, AgentRecord, Augment, Drugs, Limb, RulesOfEngagement, Stat, Stats, Synergy, Trait } from './types';

export const NO_DRUGS: Drugs = { intelligence: 0, perception: 0, adrenaline: 0 };

const LIMB_PENALTIES: Record<Limb, Partial<Stats>> = {
  arms: { combat: -6, tech: -3 },
  legs: { speed: -7, stealth: -4 },
};

export interface DeriveOptions {
  drugs?: Drugs;
  /** True once the agent's energy has run out: powered augments stop working. */
  poweredDown?: boolean;
  toleranceBonus?: number;
  /** Squad size, for traits that care about company. */
  squadSize?: number;
  rules?: RulesOfEngagement;
  /** Combat and stealth bonus from trusted teammates in the same squad. */
  bondBonus?: number;
}

export interface Derived {
  stats: Stats;
  energy: number;
  /** Energy spent per phase by powered augments. Combat phases cost double. */
  drain: number;
  load: number;
  tolerance: number;
  signature: number;
  tags: Set<string>;
  installed: Augment[];
  active: Augment[];
  synergies: Synergy[];
  traits: Trait[];
}

export const EMPTY_RECORD: AgentRecord = { quietMissions: 0, hacks: 0, subdued: 0, carries: 0, overTolerance: 0, timesDowned: 0 };

export function createAgent(id: string, name: string, personality?: string, origin: Agent['origin'] = 'founder'): Agent {
  return {
    id, name, hp: BASE_HP, maxHp: BASE_HP, augments: {}, missingLimbs: [], missions: 0, kills: 0, history: [], status: 'active',
    traits: personality ? [personality] : [], record: { ...EMPTY_RECORD }, origin,
  };
}

export function agentTraits(agent: Agent): Trait[] {
  return (agent.traits ?? []).map((id) => TRAIT_BY_ID.get(id)).filter((t): t is Trait => !!t);
}

/** Every fitted augment with its key: the slot, or slot + '+' for a second module (extended mode). */
export function fittedAugments(agent: Agent): { aug: Augment; key: string }[] {
  const out: { aug: Augment; key: string }[] = [];
  for (const slot of SLOTS) {
    const first = agent.augments[slot] && AUGMENT_BY_ID.get(agent.augments[slot]!);
    if (first) out.push({ aug: first, key: slot });
    const second = agent.augments2?.[slot] && AUGMENT_BY_ID.get(agent.augments2[slot]!);
    if (second) out.push({ aug: second, key: `${slot}+` });
  }
  return out;
}

export function installedAugments(agent: Agent): Augment[] {
  return fittedAugments(agent).map((f) => f.aug);
}

/** How much research quality and upgrade level scale a fitted augment. 1 when untouched. */
export function modScale(agent: Agent, key: string): number {
  const mod = agent.mods?.[key];
  return mod ? mod.q * (1 + LEVEL_STEP * (mod.lvl - 1)) : 1;
}

/** Extra rejection load from upgrades: a point at level III and another at V. */
export function modLoad(agent: Agent, key: string): number {
  const lvl = agent.mods?.[key]?.lvl ?? 1;
  return (lvl >= 3 ? 1 : 0) + (lvl >= 5 ? 1 : 0);
}

function addStats(target: Stats, delta: Partial<Stats>, scale = 1) {
  for (const key of Object.keys(delta) as Stat[]) target[key] += (delta[key] ?? 0) * scale;
}

export function derive(agent: Agent, opts: DeriveOptions = {}): Derived {
  const stats: Stats = { ...BASE_STATS };
  const installed = installedAugments(agent);
  const active: Augment[] = [];
  const tags = new Set<string>();
  let energy = BASE_ENERGY;
  let drain = 0;
  let load = 0;
  let signature = 0;

  for (const { aug, key } of fittedAugments(agent)) {
    const scale = modScale(agent, key);
    load += aug.load + modLoad(agent, key);
    energy += Math.round((aug.energy ?? 0) * scale);
    if (opts.poweredDown && aug.drain > 0) continue;
    active.push(aug);
    drain += aug.drain;
    // Upgrades deepen a quiet augment's hush but never make a loud one louder.
    signature += aug.signature < 0 ? Math.round(aug.signature * scale) : aug.signature;
    for (const stat of Object.keys(aug.stats) as Stat[]) {
      const v = aug.stats[stat] ?? 0;
      stats[stat] += v > 0 ? Math.round(v * scale) : v;
    }
    aug.tags?.forEach((t) => tags.add(t));
  }

  const activeIds = new Set(active.map((a) => a.id));
  const synergies = SYNERGIES.filter((s) => s.ids.every((id) => activeIds.has(id)));
  for (const s of synergies) {
    addStats(stats, s.stats);
    s.tags?.forEach((t) => tags.add(t));
  }

  for (const limb of agent.missingLimbs) {
    if (!agent.augments[limb]) addStats(stats, LIMB_PENALTIES[limb]);
  }

  const traits = agentTraits(agent);
  let tolerance = BASE_TOLERANCE + (opts.toleranceBonus ?? 0);
  for (const t of traits) {
    if (t.stats) addStats(stats, t.stats);
    if (opts.squadSize && opts.squadSize <= 2 && t.smallSquad) addStats(stats, t.smallSquad);
    if (opts.squadSize && opts.squadSize >= 3 && t.bigSquad) addStats(stats, t.bigSquad);
    if (opts.rules === 'nonlethal' && t.nonLethal) addStats(stats, t.nonLethal);
    tolerance += t.tolerance ?? 0;
    t.tags?.forEach((tag) => tags.add(tag));
  }
  if (opts.bondBonus) addStats(stats, { combat: opts.bondBonus, stealth: opts.bondBonus });

  const drugs = opts.drugs ?? NO_DRUGS;
  stats.tech += drugs.intelligence * 2;
  stats.perception += drugs.perception * 2;
  stats.combat += drugs.perception + drugs.adrenaline * 2;
  stats.speed += drugs.adrenaline * 2;
  // Adrenaline makes agents reckless and loud.
  signature += drugs.adrenaline;

  for (const key of Object.keys(stats) as Stat[]) stats[key] = Math.max(0, stats[key]);

  return {
    stats,
    energy,
    drain,
    load,
    tolerance,
    signature,
    tags,
    installed,
    active,
    synergies,
    traits,
  };
}

/** Chance per phase that an over-tolerance agent suffers a rejection episode. */
export function malfunctionChance(d: Derived, dosed: boolean): number {
  const over = d.load - d.tolerance;
  if (over <= 0) return 0;
  return Math.min(0.6, over * (dosed ? 0.015 : 0.08));
}

export function needsDose(d: Derived): boolean {
  return d.load > d.tolerance;
}

/** The augment or synergy contributing most to a stat, for debrief attribution. */
export function topSource(d: Derived, stat: Stat): string | null {
  let best: { name: string; value: number } | null = null;
  for (const src of [...d.active, ...d.synergies, ...d.traits]) {
    const value = src.stats?.[stat] ?? 0;
    if (value > 0 && (!best || value > best.value)) best = { name: src.name, value };
  }
  return best ? best.name.toLowerCase() : null;
}

/** The noisiest powered augment, blamed when the team is spotted. */
export function loudestSource(d: Derived): string | null {
  const loud = d.active.filter((a) => a.signature > 0).sort((a, b) => b.signature - a.signature)[0];
  return loud ? loud.name.toLowerCase() : null;
}

export function drugLoad(drugs: Drugs): number {
  return drugs.intelligence + drugs.perception + drugs.adrenaline;
}
