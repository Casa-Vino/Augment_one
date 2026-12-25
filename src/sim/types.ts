export type Slot = 'neural' | 'optics' | 'torso' | 'arms' | 'legs' | 'skin';
export type Stat = 'combat' | 'stealth' | 'tech' | 'armor' | 'speed' | 'perception';
export type Stats = Record<Stat, number>;
export type Limb = 'arms' | 'legs';

export interface Augment {
  id: string;
  name: string;
  slot: Slot;
  tier: 1 | 2 | 3;
  desc: string;
  stats: Partial<Stats>;
  /** Energy spent per mission phase while powered (0 = passive, never shuts down). */
  drain: number;
  /** Rejection load added to the agent's body. */
  load: number;
  /** Noise, heat and visibility. Negative values make the agent quieter. */
  signature: number;
  /** Extra energy capacity. */
  energy?: number;
  cost: number;
  /** Research project id that unlocks this augment. Absent = available from the start. */
  research?: string;
  tags?: string[];
  /** Extended mode: new technology that only arrives as a blueprint recovered by hacking. */
  blueprint?: boolean;
  /** A cost or quirk worth spelling out, shown on the fitting screen. */
  sideEffect?: string;
}

export interface Synergy {
  id: string;
  name: string;
  ids: string[];
  stats: Partial<Stats>;
  desc: string;
  /** Behaviour the pairing unlocks, e.g. 'dodge'. */
  tags?: string[];
}

/** Extended mode: what research and upgrades have done to one fitted augment. */
export interface FittedMod {
  /** Research quality multiplier: 0.8 flawed, 1 standard, 1.25 refined, 1.5 breakthrough. */
  q: number;
  /** Upgrade level, 1-5. */
  lvl: number;
}

export interface Drugs {
  intelligence: number;
  perception: number;
  adrenaline: number;
}

export interface AgentRecord {
  /** Missions finished without an alarm. */
  quietMissions: number;
  hacks: number;
  subdued: number;
  carries: number;
  overTolerance: number;
  timesDowned: number;
}

export interface Agent {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  augments: Partial<Record<Slot, string>>;
  missingLimbs: Limb[];
  missions: number;
  kills: number;
  history: string[];
  /** Sleepers are embedded in a district; missing agents were burned and taken. */
  status: 'active' | 'kia' | 'sleeper' | 'missing' | 'transit';
  /** Trait ids: one personality from the start, plus perks and quirks earned in the field. */
  traits: string[];
  record: AgentRecord;
  origin: 'founder' | 'recruit' | 'captive';
  /** Codename, for rival operatives. */
  codename?: string;
  /** Rival operatives: which syndicate they work for. */
  faction?: Faction;
  /** Extended mode: the city the agent is in. */
  location?: string;
  /** Extended mode: second modules, in slots expanded by research. */
  augments2?: Partial<Record<Slot, string>>;
  /** Extended mode: quality and level per fitted augment, keyed by slot (or slot + '+' for a second module). */
  mods?: Record<string, FittedMod>;
}

export interface Trait {
  id: string;
  name: string;
  kind: 'personality' | 'perk' | 'quirk';
  desc: string;
  /** How a perk or quirk is earned, shown in the codex and on the agent screen. */
  how?: string;
  stats?: Partial<Stats>;
  /** Extra stats in squads of one or two. */
  smallSquad?: Partial<Stats>;
  /** Extra stats in squads of three or four. */
  bigSquad?: Partial<Stats>;
  /** Extra stats when the mission is non-lethal. */
  nonLethal?: Partial<Stats>;
  tolerance?: number;
  maxHp?: number;
  tags?: string[];
}

export type RulesOfEngagement = 'lethal' | 'nonlethal';
export type RivalOrders = 'avoid' | 'capture' | 'eliminate' | 'parley';
export type ParleyStance = 'bribe' | 'appeal' | 'threaten';
export type Faction = 'lantern' | 'choir';

export type MissionType = 'infiltration' | 'assassination' | 'heist' | 'extraction';
export type PhaseKind = 'stealth' | 'combat' | 'hack' | 'speed' | 'rival';

export interface PhaseTemplate {
  kind: PhaseKind;
  name: string;
  objective?: boolean;
  /** Extra enemies on top of the difficulty-based count (combat phases). */
  enemies?: number;
  /** Extra bodies to carry (extraction phases), e.g. a rescued VIP. */
  carry?: number;
}

export interface Contract {
  id: string;
  type: MissionType;
  difficulty: number;
  client: string;
  target: string;
  payout: number;
  /** District on the city map. */
  regionId?: string;
  /** A rival syndicate operative is working the same site. */
  rival?: Agent;
  /** The client pays this bonus if nobody is killed. */
  cleanBonus?: number;
  /** Extended mode: a site condition that changes how augments perform. */
  condition?: 'emp' | 'scanners' | 'crowd' | 'rain' | 'blackout';
}

/** What a log line shows in the after-action replay. Agents are referred to by id. */
export type ReplayEvent =
  | { kind: 'phase'; index: number; phase: PhaseKind }
  | { kind: 'engage'; count: number }
  | { kind: 'takedown'; agent: string; count: number; lethal: boolean }
  | { kind: 'hit'; agent: string }
  | { kind: 'down'; agent: string }
  | { kind: 'stunned'; agent: string }
  | { kind: 'power'; agent: string }
  | { kind: 'sneak'; agent?: string }
  | { kind: 'alarm'; agent?: string }
  | { kind: 'hack'; agent: string; ok: boolean }
  | { kind: 'rival'; event: 'appears' | 'hit' | 'avoided' | 'captured' | 'killed' | 'escaped' | 'talk' | 'deal'; agent?: string }
  | { kind: 'blueprint'; agent: string }
  | { kind: 'exfil'; ok: boolean }
  | { kind: 'aftermath' };

export interface LogLine {
  text: string;
  tone: 'header' | 'good' | 'bad' | 'info';
  ev?: ReplayEvent;
}

export interface AgentOutcome {
  agentId: string;
  hp: number;
  downed: boolean;
  kia: boolean;
  lostLimb?: Limb;
  kills: number;
  subdued: number;
  hacks: number;
  /** Was standing at extraction while carrying a downed teammate, VIP or captive. */
  carried: boolean;
  crash: number;
  overdose: boolean;
}

export interface MissionResult {
  success: boolean;
  compromised: boolean;
  log: LogLine[];
  outcomes: AgentOutcome[];
  payout: number;
  rp: number;
  alarm: boolean;
  kills: number;
  subdued: number;
  /** Paid on top of the fee because nobody died. */
  cleanBonus: number;
  rivalOutcome?: 'avoided' | 'captured' | 'killed' | 'escaped' | 'deal';
  /** Extended mode: blueprints recovered by the squad's hackers (augment ids). */
  blueprints?: string[];
  /** Extended mode: credits paid out in a parley bribe. */
  bribe?: number;
  /** The rival operative, if the team brought them home. */
  captive?: Agent;
}
