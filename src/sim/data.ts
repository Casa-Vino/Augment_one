// All game content lives here as plain data, so balance changes are edits, not code.
import type { Augment, MissionType, PhaseTemplate, Slot, Stats, Synergy, Trait } from './types';

export const SLOTS: Slot[] = ['neural', 'optics', 'torso', 'arms', 'legs', 'skin'];

export const SLOT_LABELS: Record<Slot, string> = {
  neural: 'Neural',
  optics: 'Optics',
  torso: 'Torso',
  arms: 'Arms',
  legs: 'Legs',
  skin: 'Skin',
};

export const BASE_STATS: Stats = { combat: 10, stealth: 10, tech: 5, armor: 0, speed: 10, perception: 10 };
export const BASE_ENERGY = 80;
export const BASE_TOLERANCE = 10;
export const BASE_HP = 100;

export const AUGMENTS: Augment[] = [
  // Neural
  { id: 'reflex-booster', name: 'Reflex booster', slot: 'neural', tier: 1, desc: 'Wetware that shortens reaction time.', stats: { combat: 4, speed: 2 }, drain: 4, load: 3, signature: 0, cost: 1200 },
  { id: 'hack-interface', name: 'Hacking interface', slot: 'neural', tier: 1, desc: 'Direct neural link to security systems.', stats: { tech: 8 }, drain: 2, load: 2, signature: 0, cost: 1000, tags: ['hacker'] },
  { id: 'tactical-coprocessor', name: 'Tactical co-processor', slot: 'neural', tier: 2, desc: 'Runs threat models alongside the agent’s own thoughts.', stats: { perception: 4, combat: 3, tech: 4 }, drain: 3, load: 4, signature: 0, cost: 2400, research: 'neural-2', tags: ['hacker'] },
  { id: 'empathy-suite', name: 'Empathy suite', slot: 'neural', tier: 2, desc: 'Reads micro-expressions and pheromones. Talks people down, and round.', stats: { stealth: 3, tech: 3, perception: 2 }, drain: 2, load: 3, signature: 0, cost: 2000, research: 'social-2', tags: ['persuader'] },
  { id: 'sentinel-overclock', name: 'Sentinel overclock', slot: 'neural', tier: 3, desc: 'Military reflex suite. Burns energy and nerves.', stats: { combat: 9, speed: 4, perception: 2 }, drain: 8, load: 6, signature: 1, cost: 4000, research: 'neural-3' },

  // Optics
  { id: 'thermal-optics', name: 'Thermal optics', slot: 'optics', tier: 1, desc: 'Sees heat through walls and smoke.', stats: { perception: 6 }, drain: 1, load: 1, signature: 0, cost: 700 },
  { id: 'smart-targeting', name: 'Smart targeting', slot: 'optics', tier: 1, desc: 'Lead and drop compensation overlaid on the eye.', stats: { combat: 5 }, drain: 2, load: 2, signature: 0, cost: 1100, tags: ['aim'] },
  { id: 'threat-tagger', name: 'Threat tagger', slot: 'optics', tier: 2, desc: 'Marks patrols and camera cones in real time.', stats: { perception: 4, stealth: 4 }, drain: 2, load: 2, signature: 0, cost: 1800, research: 'optics-2' },

  // Torso
  { id: 'dermal-plating', name: 'Dermal plating', slot: 'torso', tier: 1, desc: 'Ceramic plates under the skin. Heavy and noisy.', stats: { armor: 7, speed: -1 }, drain: 0, load: 3, signature: 3, cost: 1200 },
  { id: 'energy-converter', name: 'Energy converter', slot: 'torso', tier: 1, desc: 'Larger biocell bank for power-hungry builds.', stats: {}, drain: 0, load: 2, signature: 0, energy: 60, cost: 900 },
  { id: 'cooling-loop', name: 'Cooling loop', slot: 'torso', tier: 1, desc: 'Dumps implant heat. Quieter on thermal scanners.', stats: {}, drain: 0, load: 1, signature: -3, cost: 800 },
  { id: 'sedative-mist', name: 'Sedative mist', slot: 'torso', tier: 2, desc: 'Vents a fast-acting sedative in close quarters.', stats: { combat: 3 }, drain: 3, load: 2, signature: 0, cost: 1600, research: 'nonlethal-2', tags: ['nonlethal'] },
  { id: 'titan-frame', name: 'Titan frame', slot: 'torso', tier: 2, desc: 'Full skeletal reinforcement. A walking tank. In the extended campaign it also draws enemy fire.', stats: { armor: 13, speed: -2 }, drain: 0, load: 5, signature: 5, cost: 2600, research: 'torso-2', tags: ['decoy'] },

  // Arms
  { id: 'strength-frame', name: 'Strength frame', slot: 'arms', tier: 1, desc: 'Hydraulic arms. Carries a downed teammate easily.', stats: { combat: 2, armor: 2 }, drain: 0, load: 2, signature: 1, cost: 900, tags: ['carry'] },
  { id: 'recoil-dampers', name: 'Recoil dampers', slot: 'arms', tier: 1, desc: 'Gyro-stabilised forearms.', stats: { combat: 3 }, drain: 0, load: 1, signature: 0, cost: 800, tags: ['aim'] },
  { id: 'nano-blade', name: 'Nano-blade', slot: 'arms', tier: 1, desc: 'Retractable blade for silent takedowns.', stats: { combat: 4, stealth: 2 }, drain: 1, load: 2, signature: 0, cost: 1300 },
  { id: 'arc-gloves', name: 'Arc gloves', slot: 'arms', tier: 1, desc: 'Shock-padded hands. Puts people to sleep instead of in the ground.', stats: { combat: 4 }, drain: 1, load: 1, signature: 0, cost: 1000, tags: ['nonlethal'] },
  { id: 'prosthetic-arm', name: 'Basic prosthetic arm', slot: 'arms', tier: 1, desc: 'Cheap replacement for a lost arm. No bonuses.', stats: {}, drain: 0, load: 1, signature: 0, cost: 300 },

  // Legs
  { id: 'sprint-servos', name: 'Sprint servos', slot: 'legs', tier: 1, desc: 'Fast, but the motors whine.', stats: { speed: 6 }, drain: 2, load: 2, signature: 2, cost: 900 },
  { id: 'silent-stride', name: 'Silent stride', slot: 'legs', tier: 1, desc: 'Dampened footfalls.', stats: { stealth: 5 }, drain: 0, load: 1, signature: -2, cost: 1000 },
  { id: 'jump-assist', name: 'Jump assist', slot: 'legs', tier: 2, desc: 'Reaches rooftops and drops without a sound.', stats: { speed: 4, stealth: 3 }, drain: 2, load: 2, signature: 0, cost: 1700, research: 'legs-2' },
  { id: 'prosthetic-leg', name: 'Basic prosthetic leg', slot: 'legs', tier: 1, desc: 'Cheap replacement for a lost leg. No bonuses.', stats: {}, drain: 0, load: 1, signature: 0, cost: 300 },

  // Skin
  { id: 'glass-shield', name: 'Glass-shield cloak', slot: 'skin', tier: 1, desc: 'Optical camouflage. Drains power fast.', stats: { stealth: 10 }, drain: 10, load: 3, signature: -4, cost: 2200 },
  { id: 'social-camo', name: 'Social camouflage', slot: 'skin', tier: 1, desc: 'Face and posture masking for crowds.', stats: { stealth: 4, tech: 2 }, drain: 0, load: 1, signature: 0, cost: 900 },
  { id: 'toxin-filter', name: 'Toxin filter', slot: 'skin', tier: 1, desc: 'Subdermal filters. Shrugs off gas and drugs.', stats: { armor: 3 }, drain: 0, load: 1, signature: 0, cost: 600, tags: ['filter'] },
];

// Extended mode: new technology that arrives only as blueprints recovered by hacking.
AUGMENTS.push(
  { id: 'kinetic-evasion', name: 'Kinetic evasion', slot: 'legs', tier: 2, desc: 'Micro-thrusters in the calves jink the body sideways a split second before impact.', stats: { speed: 3 }, drain: 2, load: 2, signature: 1, cost: 1800, blueprint: true, tags: ['evasive'] },
  { id: 'predictive-optics', name: 'Predictive optics', slot: 'optics', tier: 2, desc: 'Reads muzzle movement and trigger fingers. The wearer is already moving when the shot comes.', stats: { perception: 5 }, drain: 2, load: 2, signature: 0, cost: 1900, blueprint: true, tags: ['evasive'] },
  { id: 'nano-medics', name: 'Nano-medic swarm', slot: 'torso', tier: 2, desc: 'Blood-borne repair swarms. Downed agents keep their limbs and heal faster.', stats: { armor: 2 }, drain: 1, load: 3, signature: 0, cost: 2200, blueprint: true, tags: ['medic'] },
  { id: 'drone-bay', name: 'Drone bay', slot: 'torso', tier: 2, desc: 'A palm-sized drone that launches from the chest and flies cover.', stats: { perception: 3 }, drain: 3, load: 2, signature: 1, cost: 2400, blueprint: true, tags: ['drone'] },
  { id: 'ghost-link', name: 'Ghost link', slot: 'neural', tier: 2, desc: 'A remote intrusion link. Hacks from three rooms away, and failed ones never trip a trace.', stats: { tech: 6 }, drain: 2, load: 2, signature: 0, cost: 2300, blueprint: true, tags: ['hacker', 'remote'] },
  { id: 'faraday-mesh', name: 'Faraday mesh', slot: 'skin', tier: 2, desc: 'A conductive lattice under the skin. EMP fields wash straight past.', stats: { armor: 2 }, drain: 0, load: 1, signature: 0, cost: 1500, blueprint: true, tags: ['hardened'] },
  { id: 'riot-plate-arms', name: 'Riot-plate arms', slot: 'arms', tier: 2, desc: 'Forearm shields that unfold into cover. Draws fire away from the squad.', stats: { armor: 6, combat: 1 }, drain: 0, load: 3, signature: 2, cost: 2000, blueprint: true, tags: ['decoy', 'carry'] },
  { id: 'chromatophores', name: 'Adaptive chromatophores', slot: 'skin', tier: 2, desc: 'Skin cells that match their surroundings without a watt of power.', stats: { stealth: 7 }, drain: 0, load: 4, signature: -1, cost: 2100, blueprint: true, sideEffect: 'Heavy rejection load (4).' },
  { id: 'berserker-gland', name: 'Berserker gland', slot: 'neural', tier: 3, desc: 'Black-market adrenal implant. Monstrous in a fight, ruinous afterwards.', stats: { combat: 10, speed: 2 }, drain: 0, load: 5, signature: 2, cost: 1800, blueprint: true, sideEffect: 'Costs 15 HP after every mission.', tags: ['berserk'] },
  { id: 'echo-locator', name: 'Echo locator', slot: 'optics', tier: 2, desc: 'Ultrasonic mapping. Sees in smoke, rain and pitch dark alike.', stats: { perception: 4, stealth: 2 }, drain: 1, load: 2, signature: 0, cost: 1600, blueprint: true, tags: ['echo'] },
  { id: 'grav-dampers', name: 'Grav dampers', slot: 'legs', tier: 2, desc: 'Inertial dampers: fast, silent and very hungry.', stats: { speed: 4, stealth: 4 }, drain: 3, load: 2, signature: -1, cost: 2200, blueprint: true },
  { id: 'synaptic-mirror', name: 'Synaptic mirror', slot: 'neural', tier: 2, desc: 'Mirrors the speech patterns of whoever the wearer talks to. Built for negotiators.', stats: { tech: 2, perception: 2 }, drain: 1, load: 2, signature: 0, cost: 2000, blueprint: true, tags: ['persuader', 'negotiator'] },
);

export const AUGMENT_BY_ID = new Map(AUGMENTS.map((a) => [a.id, a]));
export const BLUEPRINT_POOL = AUGMENTS.filter((a) => a.blueprint).map((a) => a.id);

export const SYNERGIES: Synergy[] = [
  { id: 'locked-aim', name: 'Locked aim', ids: ['smart-targeting', 'recoil-dampers'], stats: { combat: 4 }, desc: 'Targeting overlay drives the stabilisers directly.' },
  { id: 'network-sight', name: 'Network sight', ids: ['threat-tagger', 'hack-interface'], stats: { tech: 3, perception: 2 }, desc: 'Sees the security network as well as the guards.' },
  { id: 'ghost-takedown', name: 'Ghost takedown', ids: ['silent-stride', 'nano-blade'], stats: { stealth: 3, combat: 1 }, desc: 'In, cut, out, unheard.' },
  { id: 'cold-runner', name: 'Cold runner', ids: ['sprint-servos', 'cooling-loop'], stats: { stealth: 2 }, desc: 'The cooling loop silences the servo whine.' },
  { id: 'pressure-points', name: 'Pressure points', ids: ['smart-targeting', 'arc-gloves'], stats: { combat: 3 }, desc: 'The targeting overlay shows nerve clusters, not centre mass.' },
  { id: 'quiet-hands', name: 'Quiet hands', ids: ['arc-gloves', 'silent-stride'], stats: { stealth: 2, combat: 1 }, desc: 'Approach unheard, end it without a shot.' },
  { id: 'bait-and-dodge', name: 'Bait and dodge', ids: ['titan-frame', 'kinetic-evasion'], stats: {}, tags: ['dodge'], desc: 'The frame draws every gun in the room; the legs make sure they miss.' },
  { id: 'seen-it-coming', name: 'Seen it coming', ids: ['titan-frame', 'predictive-optics'], stats: { perception: 2 }, tags: ['dodge'], desc: 'Predictive optics call the shots aimed at the frame before they are fired.' },
  { id: 'ghost-protocol', name: 'Ghost protocol', ids: ['ghost-link', 'faraday-mesh'], stats: { tech: 3 }, desc: 'A hardened remote link nobody can trace or jam.' },
  { id: 'bulk-breaks-cloak', name: 'Bulk breaks the cloak', ids: ['titan-frame', 'glass-shield'], stats: { stealth: -8 }, desc: 'The cloak cannot wrap a frame that large.' },
];

export interface ResearchProject {
  id: string;
  name: string;
  cost: number;
  desc: string;
  requires?: string;
  toleranceBonus?: number;
}

export const RESEARCH: ResearchProject[] = [
  { id: 'optics-2', name: 'Threat analysis optics', cost: 2, desc: 'Unlocks the threat tagger.' },
  { id: 'legs-2', name: 'Kinetic legs', cost: 2, desc: 'Unlocks jump assist.' },
  { id: 'neural-2', name: 'Tactical co-processing', cost: 3, desc: 'Unlocks the tactical co-processor.' },
  { id: 'torso-2', name: 'Titan chassis', cost: 3, desc: 'Unlocks the titan frame.' },
  { id: 'gene-therapy', name: 'Rejection gene therapy', cost: 4, desc: '+3 rejection tolerance for every agent.', toleranceBonus: 3 },
  { id: 'neural-3', name: 'Sentinel programme', cost: 5, desc: 'Unlocks the sentinel overclock.', requires: 'neural-2' },
  { id: 'nonlethal-2', name: 'Pacification research', cost: 2, desc: 'Unlocks sedative mist.' },
  { id: 'social-2', name: 'Social enhancement', cost: 3, desc: 'Unlocks the empathy suite. Helps persuade captives.' },
];

export interface MissionTemplate {
  label: string;
  blurb: string;
  payoutMult: number;
  phases: PhaseTemplate[];
}

export const MISSIONS: Record<MissionType, MissionTemplate> = {
  infiltration: {
    label: 'Infiltration',
    blurb: 'Get in unseen, plant a network tap, get out. An alarm halves the fee.',
    payoutMult: 1,
    phases: [
      { kind: 'stealth', name: 'Insertion' },
      { kind: 'stealth', name: 'Approach' },
      { kind: 'hack', name: 'Plant the tap', objective: true },
      { kind: 'speed', name: 'Extraction' },
    ],
  },
  assassination: {
    label: 'Assassination',
    blurb: 'Reach the target and eliminate them and their guards.',
    payoutMult: 1.15,
    phases: [
      { kind: 'stealth', name: 'Insertion' },
      { kind: 'combat', name: 'Eliminate the target', objective: true, enemies: 2 },
      { kind: 'speed', name: 'Extraction' },
    ],
  },
  heist: {
    label: 'Data heist',
    blurb: 'Two layers of ICE, then hold out while the data copies. Hard on power.',
    payoutMult: 1.3,
    phases: [
      { kind: 'stealth', name: 'Insertion' },
      { kind: 'hack', name: 'Bypass the ICE' },
      { kind: 'hack', name: 'Copy the data core', objective: true },
      { kind: 'combat', name: 'Security response', enemies: 0 },
      { kind: 'speed', name: 'Extraction' },
    ],
  },
  extraction: {
    label: 'VIP extraction',
    blurb: 'Breach, hold the room, carry a sedated defector out.',
    payoutMult: 1.2,
    phases: [
      { kind: 'combat', name: 'Breach', enemies: 0 },
      { kind: 'combat', name: 'Hold the room', objective: true, enemies: 1 },
      { kind: 'speed', name: 'Carry the defector out', carry: 1 },
    ],
  },
};

export const CLIENTS = ['Halcyon Biotech', 'Orchid Arms', 'Meridian Grid', 'Kestrel Pharma', 'Vantage Logistics', 'Tessera Holdings', 'Aldane Security'];
export const TARGET_SITES = ['a dockside warehouse', 'a research arcology', 'an orbital uplink station', 'a private clinic', 'a corporate tower', 'a transit hub', 'an underground server farm'];

export const AGENT_NAMES = [
  'Kowalski', 'Adeyemi', 'Vasquez', 'Lindqvist', 'Okafor', 'Tanaka', 'Moreau', 'Novak', 'Reyes', 'Haddad',
  'Brandt', 'Ivanova', 'Mensah', 'Calloway', 'Sato', 'Ferreira', 'Kerrigan', 'Dubois', 'Petrov', 'Nakamura',
];

export const PRICES = {
  recruit: 1200,
  dose: 250,
  upkeepPerAgent: 150,
  holdingPerCaptive: 100,
  /** Extended mode. */
  safehouseUpkeep: 200,
  travel: 200,
};

export const HEAL_PER_TURN = 30;
export const MAX_ROSTER = 8;
export const MAX_SQUAD = 4;
export const CAMPAIGN_LENGTH = 10;

/** Without a non-lethal augment or trait, subduing someone is harder than shooting them. */
export const NONLETHAL_PENALTY = 3;
export const CLEAN_BONUS_RATE = 0.3;
export const MAX_CAPTIVES = 3;
/** Missions together before a pair becomes Trusted, then Inseparable. */
export const BOND_LEVELS = [2, 5];

export const TRAITS: Trait[] = [
  // Personalities: every agent starts with one.
  { id: 'lone-wolf', name: 'Lone wolf', kind: 'personality', desc: 'Sharper alone or in a pair (+2 stealth, +2 combat); less so in a crowd (−1 stealth).', smallSquad: { stealth: 2, combat: 2 }, bigSquad: { stealth: -1 } },
  { id: 'team-player', name: 'Team player', kind: 'personality', desc: 'At their best in a full squad (+2 combat, +1 perception in squads of 3+).', bigSquad: { combat: 2, perception: 1 } },
  { id: 'idealist', name: 'Idealist', kind: 'personality', desc: 'Believes nobody has to die. +3 combat on non-lethal missions.', nonLethal: { combat: 3 } },
  { id: 'cautious', name: 'Cautious', kind: 'personality', desc: 'Checks every corner twice. +2 armour, +1 perception, −1 speed.', stats: { armor: 2, perception: 1, speed: -1 } },
  { id: 'tinkerer', name: 'Tinkerer', kind: 'personality', desc: 'Always opening things up. +2 tech, +1 rejection tolerance.', stats: { tech: 2 }, tolerance: 1 },
  { id: 'chatterbox', name: 'Chatterbox', kind: 'personality', desc: 'Keeps morale up and talks through problems (+2 tech, +1 perception), but not quietly (−2 stealth in squads of 3+).', stats: { tech: 2, perception: 1 }, bigSquad: { stealth: -2 } },

  // Perks: earned in the field.
  { id: 'ghost', name: 'Ghost', kind: 'perk', desc: '+3 stealth.', how: 'Three missions without raising an alarm.', stats: { stealth: 3 } },
  { id: 'steady-hands', name: 'Steady hands', kind: 'perk', desc: '+3 tech.', how: 'Cracked three systems.', stats: { tech: 3 } },
  { id: 'pack-mule', name: 'Pack mule', kind: 'perk', desc: 'Carries bodies as well as a strength frame does.', how: 'Carried someone out of a mission.', tags: ['carry'] },
  { id: 'survivor', name: 'Survivor', kind: 'perk', desc: '+15 max HP.', how: 'Went down on a mission and came back.', maxHp: 15 },
  { id: 'peacekeeper', name: 'Peacekeeper', kind: 'perk', desc: 'Subdues people without the non-lethal penalty.', how: 'Subdued ten people.', tags: ['nonlethal'] },
  { id: 'iron-will', name: 'Iron will', kind: 'perk', desc: '+2 rejection tolerance.', how: 'Finished three missions over tolerance.', tolerance: 2 },

  // Quirks: mild, and they fade.
  { id: 'jumpy', name: 'Jumpy', kind: 'quirk', desc: '−2 stealth, −1 perception. Fades after a mission without going down.', how: 'Went down on a mission.', stats: { stealth: -2, perception: -1 } },
];

export const TRAIT_BY_ID = new Map(TRAITS.map((t) => [t.id, t]));
export const PERSONALITIES = TRAITS.filter((t) => t.kind === 'personality').map((t) => t.id);

export const RIVAL_SYNDICATE = 'Black Lantern';
export const RIVAL_CODENAMES = ['Wren', 'Ashfall', 'Moth', 'Lattice', 'Cinder', 'Halberd', 'Quill', 'Saltire', 'Vesper', 'Kestrel', 'Rook', 'Tallow'];
export const RIVAL_NAMES = ['Ilse Varga', 'Tomas Reid', 'Ana Bloom', 'Joon Park', 'Dara Quist', 'Felix Ortega', 'Mira Coll', 'Sasha Lind', 'Remy Okoro', 'Noor Saleh', 'Pia Hart', 'Elias Vane'];

export interface Region {
  id: string;
  name: string;
  blurb: string;
  /** Added to contract difficulty here. */
  offset: number;
  /** Credits per turn once you control the district. */
  income: number;
  /** Black Lantern is strong here: rivals turn up more often. */
  lantern: boolean;
  /** Outline on the 800×520 city map. */
  points: string;
  label: [number, number];
}

export const REGIONS: Region[] = [
  { id: 'uplink', name: 'Uplink Fields', blurb: 'Dish farms and relay towers. Whoever holds them hears everything.', offset: 1, income: 400, lantern: false, points: '40,40 260,40 270,120 250,200 40,200', label: [140, 122] },
  { id: 'spire', name: 'Spire Heights', blurb: 'Corporate towers above the smog line. The best-paid jobs and the best-armed guards.', offset: 2, income: 600, lantern: false, points: '260,40 520,40 530,180 400,185 270,120', label: [395, 100] },
  { id: 'arcology', name: 'Arcology Ring', blurb: 'Sealed habitats for the rich. Black Lantern runs their security on the side.', offset: 2, income: 500, lantern: true, points: '520,40 760,40 760,220 530,180', label: [640, 118] },
  { id: 'oldq', name: 'Old Quarter', blurb: 'Pre-Accord streets, cheap clinics and long memories.', offset: 0, income: 250, lantern: false, points: '40,200 250,200 280,340 40,340', label: [150, 272] },
  { id: 'transit', name: 'Transit Spine', blurb: 'Maglev lines and freight yards. Everything moves through here.', offset: 1, income: 350, lantern: false, points: '250,200 270,120 400,185 530,180 520,360 280,340', label: [395, 268] },
  { id: 'clinic', name: 'Clinic Row', blurb: 'Augmentation clinics and Calyx dispensaries. Halcyon owns half the street.', offset: 1, income: 400, lantern: false, points: '530,180 760,220 760,380 520,360', label: [640, 292] },
  { id: 'docks', name: 'Docklands', blurb: 'Container stacks and smugglers. Black Lantern started here.', offset: 0, income: 300, lantern: true, points: '40,340 280,340 340,370 360,480 40,480', label: [180, 414] },
  { id: 'under', name: 'Undercity', blurb: 'The levels below the levels. Nobody asks, nobody tells.', offset: 1, income: 300, lantern: true, points: '280,340 520,360 760,380 760,480 360,480 340,370', label: [560, 428] },
];

export interface City {
  id: string;
  name: string;
  blurb: string;
  /** Added to contract difficulty and district income (×100). */
  tier: number;
  /** Position on the 800×420 world map. */
  pos: [number, number];
  regions: Region[];
}

/** Builds a city's districts from the Neue Halle layout, renamed and optionally mirrored. */
function cityRegions(cityId: string, names: string[], lantern: number[], tier: number, flip: boolean): Region[] {
  return REGIONS.map((r, i) => ({
    ...r,
    id: `${cityId}-${r.id}`,
    name: names[i],
    offset: r.offset + tier,
    income: r.income + 100 * tier,
    lantern: lantern.includes(i),
    points: flip ? r.points.split(' ').map((pt) => { const [x, y] = pt.split(','); return `${800 - Number(x)},${y}`; }).join(' ') : r.points,
    label: flip ? [800 - r.label[0], r.label[1]] : r.label,
  }));
}

export const HOME_CITY = 'neue';

/** Extended mode's world. Neue Halle keeps the casual game's districts. */
export const CITIES: City[] = [
  { id: 'neue', name: 'Neue Halle', blurb: 'Your home city: smog, towers and a syndicate on every corner.', tier: 0, pos: [380, 170], regions: REGIONS },
  {
    id: 'ostrava', name: 'Port Ostrava', blurb: 'A cold port city of cathedrals and container cranes. Black Lantern runs the harbour.', tier: 1, pos: [470, 120],
    regions: cityRegions('ostrava', ['Signal Hill', 'Cathedral Stacks', 'Glass Harbour', 'Tannery Row', 'Freightline', 'Mercy Ward', 'Saltworks', 'The Sumps'], [2, 6, 7], 1, true),
  },
  {
    id: 'lagos', name: 'Lagos Spire', blurb: 'A vertical city of a hundred levels, built around one impossible tower.', tier: 1, pos: [400, 290],
    regions: cityRegions('lagos', ['Antenna Ridge', 'The Crown', 'Garden Decks', 'Market Spiral', 'Lift Core', 'Halcyon Wing', 'Lagoon Piers', 'The Roots'], [1, 4, 7], 1, false),
  },
  {
    id: 'kowloon', name: 'Kowloon Reach', blurb: 'Neon, typhoons and Black Lantern’s headquarters. Nobody takes this city by accident.', tier: 2, pos: [650, 200],
    regions: cityRegions('kowloon', ['Dish Terraces', 'Jade Heights', 'Sky Gardens', 'Walled Lanes', 'Rail Knot', 'Neon Clinics', 'Typhoon Docks', 'Under-Reach'], [0, 2, 3, 6, 7], 2, true),
  },
];

export const CITY_BY_ID = new Map(CITIES.map((c) => [c.id, c]));
export const ALL_REGIONS = CITIES.flatMap((c) => c.regions);
export const REGION_BY_ID = new Map(ALL_REGIONS.map((r) => [r.id, r]));

export function cityOfRegion(regionId: string): string {
  return CITIES.find((c) => c.regions.some((r) => r.id === regionId))?.id ?? HOME_CITY;
}

export const EXTENDED_LENGTH = 40;
/** A city counts as yours once you control this many of its eight districts. */
export const CITY_CONTROL_DISTRICTS = 5;
/** Control this many cities to win an extended campaign. */
export const CITIES_TO_WIN = 3;
export const SAFEHOUSE_COST = 4000;

export type ConditionId = 'emp' | 'scanners' | 'crowd' | 'rain' | 'blackout';

export const CONDITIONS: Record<ConditionId, { name: string; desc: string }> = {
  emp: { name: 'EMP field', desc: 'Powered augments are dead from the moment the team goes in.' },
  scanners: { name: 'Scanner gates', desc: 'Skin augments give no stealth here.' },
  crowd: { name: 'Crowded venue', desc: '+2 stealth for everyone, +4 more with social camouflage.' },
  rain: { name: 'Heavy rain', desc: '+3 stealth for everyone, −2 perception.' },
  blackout: { name: 'Blackout', desc: '+2 stealth for everyone, +4 perception with thermal optics.' },
};
export const CONTROL_AT = 100;
/** A controlled district is lost if influence falls below this. */
export const LOSE_CONTROL_BELOW = 50;

// --- v6: extended research, upgrades and rivals ---------------------------------

/** Credits per research point when research costs funds as well (extended mode). */
export const RESEARCH_CREDITS_PER_RP = 600;

export interface Investment {
  id: 'lean' | 'standard' | 'generous' | 'lavish';
  name: string;
  /** Multiplies both the RP and the credits a project costs. */
  mult: number;
  /** Chances of each quality: flawed, standard, refined, breakthrough. */
  odds: [number, number, number, number];
}

export const INVESTMENTS: Investment[] = [
  { id: 'lean', name: 'Lean', mult: 0.6, odds: [0.35, 0.5, 0.13, 0.02] },
  { id: 'standard', name: 'Standard', mult: 1, odds: [0.15, 0.55, 0.25, 0.05] },
  { id: 'generous', name: 'Generous', mult: 1.6, odds: [0.05, 0.4, 0.42, 0.13] },
  { id: 'lavish', name: 'Lavish', mult: 2.5, odds: [0.02, 0.23, 0.5, 0.25] },
];

export const QUALITIES = [
  { id: 'flawed', name: 'Flawed', mult: 0.8 },
  { id: 'standard', name: 'Standard', mult: 1 },
  { id: 'refined', name: 'Refined', mult: 1.25 },
  { id: 'breakthrough', name: 'Breakthrough', mult: 1.5 },
] as const;

export function qualityName(mult: number): string {
  return QUALITIES.find((q) => q.mult === mult)?.name ?? 'Standard';
}

/** Extended-only research: upgrade levels and second modules. No quality roll. */
export const EXTENDED_RESEARCH: ResearchProject[] = [
  { id: 'refine-1', name: 'Augment refinement', cost: 3, desc: 'Upgrade fitted augments to levels II and III.' },
  { id: 'refine-2', name: 'Advanced refinement', cost: 5, desc: 'Upgrade fitted augments to levels IV and V.', requires: 'refine-1' },
  { id: 'expand-neural', name: 'Neural expansion', cost: 5, desc: 'A second neural module per agent.', requires: 'refine-1' },
  { id: 'expand-torso', name: 'Torso expansion', cost: 5, desc: 'A second torso module per agent.', requires: 'refine-1' },
  { id: 'expand-skin', name: 'Skin expansion', cost: 4, desc: 'A second skin module per agent.', requires: 'refine-1' },
  { id: 'expand-optics', name: 'Optic expansion', cost: 4, desc: 'A second optics module per agent.', requires: 'refine-1' },
];

export const EXPANSION_SLOTS: Record<string, Slot> = { 'expand-neural': 'neural', 'expand-torso': 'torso', 'expand-skin': 'skin', 'expand-optics': 'optics' };

/** Each level above I adds this share of the augment's stats; levels III and V add a point of load. */
export const LEVEL_STEP = 0.25;
export const MAX_LEVEL = 5;
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

export const FACTIONS = {
  lantern: { name: 'Black Lantern', likes: 'bribe' as const, desc: 'Mercenary and well funded. Money talks; speeches do not.' },
  choir: { name: 'The Ninth Choir', likes: 'appeal' as const, desc: 'True believers in a world without corporations. They listen to conviction and despise bribes.' },
};

export const CHOIR_CODENAMES = ['Psalm', 'Vigil', 'Ember', 'Cantor', 'Litany', 'Hymn', 'Matins', 'Verse'];
export const CHOIR_NAMES = ['Sister Aleph', 'Brother Ode', 'Marta Lune', 'Tobias Crane', 'Ines Vardy', 'Caleb Morrow', 'Yara Solis', 'Petra Hale'];
export const BRIBE_BASE = 600;
