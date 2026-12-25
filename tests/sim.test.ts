import { describe, expect, it } from 'vitest';
import { createAgent, derive, malfunctionChance } from '../src/sim/agent';
import { calyxStops, controlledCities, deploy, installAugment, isFinished, isUnlocked, migrate, newCampaign, offerPlace, openSafehouse, placeSleeper, recallSleeper, researchCost, researchProjects, rest, runCalyx, startResearch, travel, upgradeAugment } from '../src/sim/campaign';
import { INVESTMENTS } from '../src/sim/data';
import { fireWeight, parleyChance } from '../src/sim/mission';
import { CITIES } from '../src/sim/data';
import { resolveMission } from '../src/sim/mission';
import { createRng } from '../src/sim/rng';
import type { Agent, Contract } from '../src/sim/types';

const NONE = { intelligence: 0, perception: 0, adrenaline: 0 };
const contract: Contract = { id: 'c', type: 'infiltration', difficulty: 2, client: 'X', target: 'Y', payout: 2000 };

function withAugs(augments: Agent['augments']): Agent {
  return { ...createAgent('a', 'Test'), augments };
}

describe('rng', () => {
  it('is deterministic per seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });
});

describe('derive', () => {
  it('adds augment stats, load, drain and signature', () => {
    const d = derive(withAugs({ skin: 'glass-shield', torso: 'dermal-plating' }));
    expect(d.stats.stealth).toBe(20);
    expect(d.stats.armor).toBe(7);
    expect(d.load).toBe(6);
    expect(d.drain).toBe(10);
    expect(d.signature).toBe(-1);
  });

  it('applies synergies only when both parts are powered', () => {
    const agent = withAugs({ optics: 'smart-targeting', arms: 'recoil-dampers' });
    expect(derive(agent).synergies.map((s) => s.id)).toContain('locked-aim');
    expect(derive(agent, { poweredDown: true }).synergies).toHaveLength(0);
  });

  it('penalises a missing limb until it is replaced', () => {
    const agent = { ...withAugs({}), missingLimbs: ['legs' as const] };
    expect(derive(agent).stats.speed).toBe(3);
    expect(derive({ ...agent, augments: { legs: 'prosthetic-leg' } }).stats.speed).toBe(10);
  });

  it('raises malfunction risk over tolerance, reduced by a dose', () => {
    const d = derive(withAugs({ neural: 'reflex-booster', torso: 'dermal-plating', skin: 'glass-shield', arms: 'nano-blade', legs: 'sprint-servos' }));
    expect(d.load).toBe(13);
    expect(malfunctionChance(d, false)).toBeCloseTo(0.24);
    expect(malfunctionChance(d, true)).toBeCloseTo(0.045);
  });
});

describe('resolveMission', () => {
  const squad = [withAugs({ skin: 'glass-shield', neural: 'hack-interface' }), { ...withAugs({ legs: 'silent-stride' }), id: 'b', name: 'Other' }];
  const input = (seed: number) => ({ contract, squad: squad.map((agent) => ({ agent, drugs: NONE, dosed: false })), toleranceBonus: 0, seed });

  it('gives the same result for the same seed', () => {
    expect(resolveMission(input(7))).toEqual(resolveMission(input(7)));
  });

  it('pays only on success and reports every agent', () => {
    for (let seed = 0; seed < 50; seed++) {
      const r = resolveMission(input(seed));
      expect(r.outcomes).toHaveLength(2);
      expect(r.payout > 0).toBe(r.success);
      expect(r.log.length).toBeGreaterThan(3);
    }
  });
});

describe('campaign', () => {
  it('charges for augments and refuses locked ones', () => {
    const s = newCampaign(1);
    const id = s.roster[0].id;
    const bought = installAugment(s, id, 'thermal-optics');
    expect(bought.ok && bought.state.money).toBe(s.money - 700);
    expect(installAugment(s, id, 'titan-frame')).toEqual({ ok: false, error: 'Not researched yet.' });
  });

  it('unlocks research with points', () => {
    const s = { ...newCampaign(1), rp: 3 };
    const r = startResearch(s, 'torso-2');
    expect(r.ok && r.state.research).toEqual(['torso-2']);
    expect(r.ok && installAugment({ ...r.state, money: 9999 }, s.roster[0].id, 'titan-frame').ok).toBe(true);
  });

  it('advances a turn on deploy and never mutates the old state', () => {
    const s = newCampaign(3);
    const before = JSON.stringify(s);
    const r = deploy(s, s.contracts[0].id, [{ agentId: s.roster[0].id, drugs: NONE, dosed: false }]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(JSON.stringify(s)).toBe(before);
    expect(r.state.turn).toBe(2);
    expect(r.state.history).toHaveLength(1);
    expect(r.state.contracts[0].id).toMatch(/^t2/);
  });

  it('rest heals and charges upkeep', () => {
    const s = newCampaign(4);
    s.roster[0].hp = 20;
    const r = rest(s);
    expect(r.ok && r.state.roster[0].hp).toBe(80);
    expect(r.ok && r.state.money).toBe(s.money - 4 * 150);
  });
});

describe('v2: team, orders and captives', () => {
  const combat: Contract = { id: 'k', type: 'assassination', difficulty: 1, client: 'X', target: 'Y', payout: 2000 };

  it('non-lethal missions never kill anyone', () => {
    const squad = ['a', 'b', 'c'].map((id) => ({ agent: { ...withAugs({ arms: 'arc-gloves' }), id }, drugs: NONE, dosed: false }));
    for (let seed = 0; seed < 40; seed++) {
      const r = resolveMission({ contract: combat, squad, toleranceBonus: 0, seed, rules: 'nonlethal' });
      expect(r.kills).toBe(0);
    }
  });

  it('applies personality traits by squad size', () => {
    const wolf = { ...withAugs({}), traits: ['lone-wolf'] };
    expect(derive(wolf, { squadSize: 1 }).stats.stealth).toBe(12);
    expect(derive(wolf, { squadSize: 4 }).stats.stealth).toBe(9);
  });

  it('forms bonds and awards traits after missions', () => {
    let s = newCampaign(11);
    const pair = s.roster.slice(0, 2).map((a) => ({ agentId: a.id, drugs: NONE, dosed: false }));
    for (let i = 0; i < 2; i++) {
      const r = deploy(s, s.contracts[0].id, pair);
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
    const alive = pair.filter((p) => s.roster.find((a) => a.id === p.agentId)!.status === 'active');
    if (alive.length === 2) expect(s.bonds[`${pair[0].agentId}|${pair[1].agentId}`]).toBe(2);
    expect(s.history.every((h) => Array.isArray(h.events))).toBe(true);
  });

  it('turns a captive into an agent who keeps their augments', () => {
    const s = newCampaign(5);
    const prisoner = { ...withAugs({ skin: 'glass-shield' }), id: 'r9', name: 'Ilse Varga', codename: 'Wren', origin: 'captive' as const };
    s.captives.push({ agent: prisoner, since: 1 });
    s.standing = 10;
    const { outcome, accepted } = offerPlace(s, 'r9');
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    if (accepted) {
      const joined = outcome.state.roster.at(-1)!;
      expect(joined.name).toBe('Ilse Varga');
      expect(joined.augments.skin).toBe('glass-shield');
    } else {
      expect(offerPlace(outcome.state, 'r9').outcome.ok).toBe(false);
    }
  });

  it('migrates a v1 save', () => {
    const v1 = { ...newCampaign(2), version: 1 } as Record<string, unknown>;
    for (const key of ['standing', 'bonds', 'captives', 'codex', 'settings']) delete v1[key];
    (v1.roster as Agent[]).forEach((a) => { delete (a as Partial<Agent>).traits; delete (a as Partial<Agent>).record; });
    const s = migrate(v1)!;
    expect(s.version).toBe(3);
    expect(s.contracts.every((c) => c.regionId)).toBe(true);
    expect(s.roster.every((a) => a.traits.length === 1)).toBe(true);
    expect(s.captives).toEqual([]);
  });
});

describe('v3: the city map', () => {
  it('offers four contracts in four different districts', () => {
    const s = newCampaign(21);
    expect(new Set(s.contracts.map((c) => c.regionId)).size).toBe(4);
  });

  it('a successful contract raises influence in its district', () => {
    const s = newCampaign(8);
    const c = s.contracts[0];
    const r = deploy(s, c.id, s.roster.map((a) => ({ agentId: a.id, drugs: NONE, dosed: false })));
    if (!r.ok) throw new Error(r.error);
    const last = r.state.history.at(-1)!;
    expect(r.state.influence[c.regionId!]).toBe(last.result.success ? 20 + 5 * c.difficulty + (last.result.kills === 0 ? 10 : 0) : 0);
  });

  it('sleepers leave the roster, report each turn, and can be recalled', () => {
    let s = newCampaign(3);
    const id = s.roster[0].id;
    const placed = placeSleeper(s, id, 'docks');
    if (!placed.ok) throw new Error(placed.error);
    s = placed.state;
    expect(s.roster[0].status).toBe('sleeper');
    const r = rest(s);
    if (!r.ok) throw new Error(r.error);
    expect(r.state.news.some((n) => n.includes(s.roster[0].name))).toBe(true);
    if (r.state.roster[0].status === 'sleeper') {
      const back = recallSleeper(r.state, id);
      expect(back.ok && back.state.roster[0].status).toBe('active');
    }
  });

  it('the Calyx run is fixed per turn and pays only if nobody is caught', () => {
    const s = newCampaign(4);
    const id = s.roster[0].id;
    expect(calyxStops(s, id)).toEqual(calyxStops(s, id));
    const stops = calyxStops(s, id);
    const r = runCalyx(s, id, 3);
    if (!r.ok) throw new Error(r.error);
    const caught = stops.slice(0, 3).some((x) => x.caught);
    expect(r.state.money - s.money).toBe(caught ? 0 : stops.slice(0, 3).reduce((a, x) => a + x.reward, 0));
    expect(runCalyx(r.state, id, 1).ok).toBe(false);
  });
});

describe('v5: extended mode', () => {
  it('casual mode is unchanged: four contracts in Neue Halle, ten turns', () => {
    const s = newCampaign(30);
    expect(s.mode).toBe('casual');
    expect(s.contracts).toHaveLength(4);
    expect(s.contracts.every((c) => !c.condition)).toBe(true);
  });

  it('extended mode starts in one city and grows with safehouses', () => {
    const s = newCampaign(31, 'extended');
    expect(s.contracts).toHaveLength(3);
    expect(s.roster.every((a) => a.location === 'neue')).toBe(true);
    const r = openSafehouse(s, 'ostrava');
    if (!r.ok) throw new Error(r.error);
    expect(r.state.contracts.filter((c) => c.regionId!.startsWith('ostrava-'))).toHaveLength(3);
  });

  it('agents travel between safehouses and arrive next turn', () => {
    const opened = openSafehouse(newCampaign(32, 'extended'), 'lagos');
    if (!opened.ok) throw new Error(opened.error);
    const id = opened.state.roster[0].id;
    const moved = travel(opened.state, id, 'lagos');
    if (!moved.ok) throw new Error(moved.error);
    expect(moved.state.roster[0].status).toBe('transit');
    const next = rest(moved.state);
    if (!next.ok) throw new Error(next.error);
    expect(next.state.roster[0]).toMatchObject({ status: 'active', location: 'lagos' });
  });

  it('refuses a squad that is in the wrong city', () => {
    const opened = openSafehouse(newCampaign(33, 'extended'), 'lagos');
    if (!opened.ok) throw new Error(opened.error);
    const lagosJob = opened.state.contracts.find((c) => c.regionId!.startsWith('lagos-'))!;
    const r = deploy(opened.state, lagosJob.id, [{ agentId: opened.state.roster[0].id, drugs: NONE, dosed: false }]);
    expect(r.ok).toBe(false);
  });

  it('wins by controlling three cities', () => {
    const s = newCampaign(34, 'extended');
    s.owned = CITIES.slice(0, 3).flatMap((c) => c.regions.slice(0, 5).map((r) => r.id));
    expect(controlledCities(s)).toHaveLength(3);
    expect(isFinished(s)).toBe('won');
  });

  it('an EMP field shuts powered augments down from the start', () => {
    const contract: Contract = { id: 'e', type: 'infiltration', difficulty: 1, client: 'X', target: 'Y', payout: 1000, condition: 'emp' };
    const r = resolveMission({ contract, squad: [{ agent: withAugs({ skin: 'glass-shield' }), drugs: NONE, dosed: false }], toleranceBonus: 0, seed: 1 });
    expect(r.log.some((l) => l.text.startsWith('Site condition: EMP field'))).toBe(true);
  });
});

describe('v6: research, blueprints, upgrades and rivals (extended)', () => {
  it('casual research still costs RP only', () => {
    const s = { ...newCampaign(40), rp: 3 };
    const r = startResearch(s, 'torso-2');
    expect(r.ok && r.state.money).toBe(s.money);
  });

  it('extended research costs credits too, and more investment costs more', () => {
    const s = { ...newCampaign(41, 'extended'), rp: 20, money: 50000 };
    const project = researchProjects(s).find((p) => p.id === 'torso-2')!;
    const lean = researchCost(project, INVESTMENTS[0]);
    const lavish = researchCost(project, INVESTMENTS[3]);
    expect(lavish.credits).toBeGreaterThan(lean.credits);
    const r = startResearch(s, 'torso-2', 'lavish');
    if (!r.ok) throw new Error(r.error);
    expect(r.state.money).toBe(s.money - lavish.credits);
    expect([0.8, 1, 1.25, 1.5]).toContain(r.state.quality['titan-frame']);
  });

  it('lavish investment produces better quality on average than lean', () => {
    const avg = (inv: 'lean' | 'lavish') => {
      let sum = 0;
      for (let seed = 0; seed < 200; seed++) {
        const r = startResearch({ ...newCampaign(seed, 'extended'), rp: 20, money: 50000 }, 'torso-2', inv);
        if (r.ok) sum += r.state.quality['titan-frame'];
      }
      return sum / 200;
    };
    expect(avg('lavish')).toBeGreaterThan(avg('lean') + 0.15);
  });

  it('blueprints become research projects that unlock new augments', () => {
    const s = { ...newCampaign(42, 'extended'), rp: 20, money: 50000, blueprints: ['ghost-link'] };
    expect(isUnlocked(s, 'ghost-link')).toBe(false);
    const r = startResearch(s, 'bp-ghost-link');
    if (!r.ok) throw new Error(r.error);
    expect(isUnlocked(r.state, 'ghost-link')).toBe(true);
    expect(r.state.blueprints).toEqual([]);
    expect(isUnlocked({ ...r.state, mode: 'casual' }, 'ghost-link')).toBe(false);
  });

  it('more hackers recover more blueprints', () => {
    const contract: Contract = { id: 'h', type: 'heist', difficulty: 1, client: 'X', target: 'Y', payout: 1000 };
    const hacker = (id: string) => ({ agent: { ...withAugs({ neural: 'hack-interface' }), id }, drugs: NONE, dosed: false });
    const plain = (id: string) => ({ agent: { ...withAugs({}), id }, drugs: NONE, dosed: false });
    const count = (squad: ReturnType<typeof hacker>[]) => {
      let n = 0;
      for (let seed = 0; seed < 300; seed++) {
        n += resolveMission({ contract, squad, toleranceBonus: 0, seed, extended: true, blueprintPool: ['ghost-link', 'drone-bay', 'faraday-mesh', 'grav-dampers'] }).blueprints?.length ?? 0;
      }
      return n;
    };
    expect(count([hacker('a'), hacker('b')])).toBeGreaterThan(count([hacker('a'), plain('b')]) * 1.4);
  });

  it('upgrades need refinement research and scale the augment', () => {
    let s = { ...newCampaign(43, 'extended'), rp: 20, money: 50000 };
    const id = s.roster[0].id;
    const fitted = installAugment(s, id, 'cooling-loop');
    if (!fitted.ok) throw new Error(fitted.error);
    s = fitted.state;
    expect(upgradeAugment(s, id, 'torso').ok).toBe(false);
    const researched = startResearch(s, 'refine-1');
    if (!researched.ok) throw new Error(researched.error);
    const up = upgradeAugment(researched.state, id, 'torso');
    if (!up.ok) throw new Error(up.error);
    const agent = up.state.roster[0];
    expect(agent.mods?.torso?.lvl).toBe(2);
    expect(derive(agent).signature).toBeLessThan(derive(s.roster[0]).signature);
  });

  it('expansion research allows a second module in a slot', () => {
    let s = { ...newCampaign(44, 'extended'), rp: 30, money: 50000 };
    const id = s.roster[0].id;
    for (const p of ['refine-1', 'expand-neural']) {
      const r = startResearch(s, p);
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
    for (const [aug, second] of [['reflex-booster', false], ['hack-interface', true]] as const) {
      const r = installAugment(s, id, aug, second);
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
    const d = derive(s.roster[0]);
    expect(d.stats.tech).toBe(5 + 8);
    expect(d.stats.combat).toBe(10 + 4);
  });

  it('a titan frame draws fire in extended mode only', () => {
    const d = derive(withAugs({ torso: 'titan-frame' }));
    expect(fireWeight(d, true)).toBeGreaterThan(fireWeight(d, false) + 30);
  });

  it('the Choir despise bribes and warm to appeals', () => {
    const team = [derive(withAugs({}))];
    const rival = derive(withAugs({}));
    expect(parleyChance('bribe', 'choir', team, rival, 99999, 2)).toBeLessThan(parleyChance('bribe', 'lantern', team, rival, 99999, 2));
    expect(parleyChance('appeal', 'choir', team, rival, 0, 2)).toBeGreaterThan(parleyChance('appeal', 'lantern', team, rival, 0, 2));
    expect(parleyChance('bribe', 'lantern', team, rival, 0, 2)).toBe(0);
  });
});
