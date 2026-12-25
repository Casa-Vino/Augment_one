import './style.css';
import { agentTraits, derive, malfunctionChance, NO_DRUGS, type Derived } from '../sim/agent';
import {
  agentNeedsDose, bondName, burnChance, calyxStops, campaignLength, controlledCities, debriefCaptive, deploy, districtIncome, doseCost, installAugment, isFinished,
  hasExpansion, isUnlocked, livingAgents, migrate, newCampaign, offerPlace, openSafehouse, researchCost, researchProjects, upgradeAugment, upgradeCost, persuadeChance, placeSleeper, recallSleeper, recruit, releaseCaptive, removeAugment,
  rest, runCalyx, score, setLore, startResearch, toleranceBonus, travel, weeklyCosts, type CampaignState, type GameMode, type MissionOrders, type SquadOrder,
} from '../sim/campaign';
import {
  AUGMENTS, CAMPAIGN_LENGTH, CITIES, CITIES_TO_WIN, CITY_BY_ID, CITY_CONTROL_DISTRICTS, cityOfRegion, CONDITIONS, CONTROL_AT, EXTENDED_LENGTH, HOME_CITY,
  FACTIONS, INVESTMENTS, MAX_LEVEL, MAX_ROSTER, MAX_SQUAD, MISSIONS, PRICES, qualityName, QUALITIES, REGION_BY_ID, REGIONS, RESEARCH, RIVAL_SYNDICATE, ROMAN,
  SAFEHOUSE_COST, SLOT_LABELS, SLOTS, TRAITS, type Investment, type Region,
} from '../sim/data';
import { agentBio, AUGMENT_LORE, briefingLine, CODEX, rivalLine } from '../sim/lore';
import { applyCondition, bondBonusFor, bondKey, bondLevel, bribeCost, missionPhases, parleyChance, resolveMission } from '../sim/mission';
import { hashSeed } from '../sim/rng';
import type { Agent, Augment, Contract, Drugs, ParleyStance, PhaseKind, RivalOrders, RulesOfEngagement, Slot, Stat } from '../sim/types';
import { estimatePhases, powerRunsOutAt } from './odds';
import { augmentPlate, bodyFigure } from './augart';
import { mountFootage, type FootageController } from './footage';
import { mountReplay, type ReplayController } from './replay';

// --- State ------------------------------------------------------------------

const SAVE_KEY = 'augment-save-v3';
const OLDER_SAVE_KEYS = ['augment-save-v2', 'augment-save-v1'];
const EXTENDED_SAVE_KEY = 'augment-extended-v1';

type Screen =
  | { name: 'menu' }
  | { name: 'hq' }
  | { name: 'agent'; agentId: string; slot?: string; inspect?: string }
  | { name: 'plan'; contractId: string }
  | { name: 'debrief'; index: number; instant: boolean }
  | { name: 'codex' }
  | { name: 'calyx' }
  | { name: 'help' };

let game: CampaignState = load('casual') ?? newCampaign(randomSeed());
let screen: Screen = { name: 'menu' };
let viewCity = HOME_CITY;
let returnTo: Screen = { name: 'hq' };
const investChoice = new Map<string, Investment['id']>();
let squad = new Map<string, SquadOrder>();
let missionOrders: MissionOrders = { rules: 'lethal', rivalOrders: 'avoid' };
let toast: { text: string; bad: boolean } | null = null;
let versions: string[] = [];
let selectedRegion: string | null = null;
let calyx: { agentId: string; reached: number; result?: 'banked' | 'caught' } | null = null;
let activeReplay: ReplayController | null = null;
let activeFootage: FootageController | null = null;
let debriefTab: 'reconstruction' | 'footage' = 'reconstruction';

const app = document.getElementById('app')!;

function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

function load(mode: GameMode): CampaignState | null {
  try {
    const keys = mode === 'extended' ? [EXTENDED_SAVE_KEY] : [SAVE_KEY, ...OLDER_SAVE_KEYS];
    const raw = keys.map((k) => localStorage.getItem(k)).find((v) => v);
    const state = raw ? migrate(JSON.parse(raw)) : null;
    return state && state.mode === mode ? state : null;
  } catch {
    return null;
  }
}

function save() {
  try {
    localStorage.setItem(game.mode === 'extended' ? EXTENDED_SAVE_KEY : SAVE_KEY, JSON.stringify(game));
  } catch {
    // Saving is a convenience; the game still runs without storage.
  }
}

function apply(outcome: ReturnType<typeof deploy>, success?: string): boolean {
  if (!outcome.ok) {
    toast = { text: outcome.error, bad: true };
    return false;
  }
  game = outcome.state;
  save();
  if (success) toast = { text: success, bad: false };
  return true;
}

function go(next: Screen) {
  screen = next;
  toast = null;
  render();
  window.scrollTo({ top: 0 });
}

// --- Formatting helpers -----------------------------------------------------

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cr = (n: number) => `¢${Math.round(n).toLocaleString('en-GB')}`;
const pct = (p: number) => `${Math.round(p * 100)}%`;
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`).replace('-', '−');
const STAT_LABELS: Record<Stat, string> = { combat: 'Combat', stealth: 'Stealth', tech: 'Tech', armor: 'Armour', speed: 'Speed', perception: 'Perception' };
const STATS = Object.keys(STAT_LABELS) as Stat[];
const KIND_LABELS: Record<PhaseKind, string> = { stealth: 'Stealth', combat: 'Combat', hack: 'Hack', speed: 'Speed', rival: 'Rival' };
const lore = () => game.settings.lore;

function oddsClass(p: number) {
  return p >= 0.75 ? 'good' : p >= 0.45 ? 'fair' : 'bad';
}

function agentDerived(agent: Agent, drugs: Drugs = NO_DRUGS): Derived {
  return derive(agent, { drugs, toleranceBonus: toleranceBonus(game) });
}

function threat(n: number) {
  return `<span class="threat" title="Threat level ${n} of 5">${'◆'.repeat(n)}<span class="dim">${'◆'.repeat(5 - n)}</span></span>`;
}

function hpBar(agent: Agent) {
  const p = agent.hp / agent.maxHp;
  return `<div class="bar hp ${p < 0.4 ? 'low' : ''}" title="${agent.hp}/${agent.maxHp} HP"><span style="width:${p * 100}%"></span></div>`;
}

function traitChips(agent: Agent) {
  return agentTraits(agent)
    .map((t) => `<span class="trait ${t.kind}" title="${esc(t.desc)}">${t.name}</span>`)
    .join('');
}

function segmented<T extends string>(name: string, value: T, options: [T, string][]) {
  return `<div class="segmented" role="radiogroup" aria-label="${name}">${options
    .map(([v, label]) => `<button role="radio" aria-checked="${v === value}" class="${v === value ? 'on' : ''}" data-action="set-${name}" data-value="${v}">${label}</button>`)
    .join('')}</div>`;
}

// --- Views ------------------------------------------------------------------

function topbar() {
  const done = isFinished(game);
  return `
  <header class="topbar">
    <button class="brand" data-action="menu" aria-label="Main menu">AUGMENT</button>
    ${game.mode === 'extended' ? '<span class="mode-tag">EXTENDED</span>' : ''}
    <div class="readouts">
      <span><small>Turn</small> ${Math.min(game.turn, campaignLength(game))}/${campaignLength(game)}${done ? ' · ended' : ''}</span>
      <span><small>Credits</small> ${cr(game.money)}</span>
      <span><small>Research</small> ${game.rp} RP</span>
      <span title="Reputation for clean work. Helps persuade captives."><small>Standing</small> ${game.standing}</span>
      ${game.mode === 'extended'
        ? `<span title="Cities you control (${CITY_CONTROL_DISTRICTS} of 8 districts each)"><small>Cities</small> ${controlledCities(game).length}/${CITIES_TO_WIN}</span>`
        : `<span title="Districts you control"><small>Districts</small> ${game.owned.length}/${REGIONS.length}</span>`}
    </div>
    <div class="top-actions">
      <button class="ghost" data-action="home">HQ</button>
      <button class="ghost" data-action="codex">Codex</button>
      <button class="ghost" data-action="help">How to play</button>
      <button class="ghost" data-action="new-campaign">New campaign</button>
    </div>
  </header>`;
}

function slotPips(agent: Agent) {
  return `<div class="pips">${SLOTS.map((slot) => {
    const id = agent.augments[slot];
    const missing = agent.missingLimbs.includes(slot as 'arms' | 'legs') && !id;
    const name = id ? AUGMENTS.find((a) => a.id === id)?.name : missing ? `Missing ${slot === 'arms' ? 'arm' : 'leg'}` : 'Empty';
    return `<span class="pip ${id ? 'on' : ''} ${missing ? 'missing' : ''}" title="${SLOT_LABELS[slot]}: ${esc(name ?? '')}"></span>`;
  }).join('')}</div>`;
}

function agentCard(agent: Agent) {
  if (agent.status === 'kia' || agent.status === 'missing') {
    return `<div class="card agent kia"><div class="row"><strong>${esc(agent.name)}</strong><span class="tag bad">${agent.status === 'kia' ? 'KIA' : 'Missing'}</span></div><p class="muted">${agent.missions} missions</p></div>`;
  }
  if (agent.status === 'transit') {
    return `<div class="card agent sleeper"><div class="row"><strong>${esc(agent.name)}</strong><span class="tag warn">Travelling</span></div>
      <p class="muted small">Arrives in ${esc(CITY_BY_ID.get(agent.location ?? HOME_CITY)!.name)} next turn.</p></div>`;
  }
  if (agent.status === 'sleeper') {
    const sleeper = game.sleepers.find((x) => x.agentId === agent.id);
    const region = sleeper ? REGION_BY_ID.get(sleeper.regionId) : undefined;
    return `<button class="card agent sleeper" data-action="region" data-id="${sleeper?.regionId ?? ''}"><div class="row"><strong>${esc(agent.name)}</strong><span class="tag warn">Sleeper</span></div>
      <p class="muted small">Embedded in ${esc(region?.name ?? '?')} since turn ${sleeper?.since}.</p></button>`;
  }
  const d = agentDerived(agent);
  const over = d.load > d.tolerance;
  const injured = agent.missingLimbs.some((l) => !agent.augments[l]);
  return `
  <button class="card agent" data-action="open-agent" data-id="${agent.id}">
    <div class="row"><strong>${esc(agent.name)}</strong>${agent.origin === 'captive' ? '<span class="tag">Turned</span>' : ''}${injured ? '<span class="tag bad">Injured</span>' : ''}</div>
    ${game.mode === 'extended' ? `<p class="loc">${esc(CITY_BY_ID.get(agent.location ?? HOME_CITY)!.name)}</p>` : ''}
    ${hpBar(agent)}
    ${slotPips(agent)}
    <div class="traits">${traitChips(agent)}</div>
    <div class="mini">
      <span title="Rejection load / tolerance" class="${over ? 'warn' : ''}">Load ${d.load}/${d.tolerance}</span>
      <span title="Energy capacity${d.drain ? ' / drain per phase' : ''}">Energy ${d.energy}${d.drain ? ` · −${d.drain}/phase` : ''}</span>
    </div>
  </button>`;
}

function contractCard(c: Contract) {
  const m = MISSIONS[c.type];
  return `
  <div class="card contract">
    <div class="row"><strong>${m.label}</strong>${threat(c.difficulty)}</div>
    <p>${esc(c.client)} wants a job done at ${esc(c.target)}.</p>
    ${lore() ? `<p class="quote">${esc(briefingLine(c.type, c.target, hashSeed(c.id, game.seed)))}</p>` : `<p class="muted">${m.blurb}</p>`}
    <div class="phases">${missionPhases(c).map((p) => `<span class="phase ${p.kind}" title="${esc(p.name)}">${KIND_LABELS[p.kind]}</span>`).join('<span class="arrow">›</span>')}</div>
    <div class="flags">
      ${c.condition ? `<span class="tag cond" title="${esc(CONDITIONS[c.condition].desc)}">${CONDITIONS[c.condition].name}</span>` : ''}
      ${c.rival ? `<span class="tag warn">Rival on site</span>` : ''}
      ${c.cleanBonus ? `<span class="tag good" title="Paid if nobody is killed">+${cr(c.cleanBonus)} if no deaths</span>` : ''}
    </div>
    <div class="row"><span class="pay">${cr(c.payout)}</span><button data-action="plan" data-id="${c.id}">Plan mission</button></div>
  </div>`;
}

function visibleRegions(): Region[] {
  return game.mode === 'extended' ? CITY_BY_ID.get(viewCity)!.regions : REGIONS;
}

function cityMap() {
  return `<svg class="citymap" viewBox="0 0 800 520" role="group" aria-label="City map">
    ${visibleRegions().map((r) => {
      const inf = game.influence[r.id] ?? 0;
      const owned = game.owned.includes(r.id);
      const sel = selectedRegion === r.id;
      const contract = game.contracts.find((c) => c.regionId === r.id);
      const sleeper = game.sleepers.find((x) => x.regionId === r.id);
      const fill = owned ? 'rgba(233,162,59,0.30)' : `rgba(233,162,59,${(0.03 + (inf / CONTROL_AT) * 0.17).toFixed(3)})`;
      const [lx, ly] = r.label;
      return `<g class="district ${sel ? 'sel' : ''}" data-action="region" data-id="${r.id}" role="button" tabindex="0" aria-label="${r.name}${contract ? ', contract available' : ''}">
        <polygon points="${r.points}" fill="${fill}" stroke="${sel ? '#e9a23b' : '#4a4030'}" stroke-width="${sel ? 2.5 : 1}"></polygon>
        <text x="${lx}" y="${ly}" text-anchor="middle" class="dname">${r.name.toUpperCase()}</text>
        <text x="${lx}" y="${ly + 18}" text-anchor="middle" class="dinf">${owned ? 'CONTROLLED' : `${inf}%`}${r.lantern ? ' · BL' : ''}</text>
        ${contract ? `<g transform="translate(${lx} ${ly + 40})"><polygon points="0,-11 11,0 0,11 -11,0" class="marker ${contract.rival ? 'rival' : ''}"></polygon><text y="4" text-anchor="middle" class="mnum">${contract.difficulty}</text></g>` : ''}
        ${sleeper ? `<g transform="translate(${lx + (contract ? 30 : 0)} ${ly + 40})"><ellipse rx="11" ry="6" class="eye"></ellipse><circle r="3" class="pupil"></circle></g>` : ''}
      </g>`;
    }).join('')}
  </svg>`;
}

function districtPanel() {
  const region = selectedRegion ? REGION_BY_ID.get(selectedRegion) : undefined;
  if (!region) {
    return `<div class="district-panel"><h3>Select a district</h3>
      <p class="muted">Diamonds are contracts, numbered by threat; violet ones have a ${RIVAL_SYNDICATE} operative on site. Winning work in a district builds influence. At ${CONTROL_AT}% it is yours and pays every turn. BL marks ${RIVAL_SYNDICATE} territory.</p>
      <p class="muted">You can also embed a sleeper agent in a district. They work it from the inside while you get on with other jobs.</p>
      ${districtIncome(game) ? `<p>Your districts pay <b>${cr(districtIncome(game))}</b> a turn.</p>` : ''}</div>`;
  }
  const inf = game.influence[region.id] ?? 0;
  const owned = game.owned.includes(region.id);
  const contract = game.contracts.find((c) => c.regionId === region.id);
  const sleeper = game.sleepers.find((x) => x.regionId === region.id);
  const sleeperAgent = sleeper ? game.roster.find((a) => a.id === sleeper.agentId) : undefined;
  const finished = isFinished(game);
  const candidates = livingAgents(game);
  return `<div class="district-panel">
    <div class="row"><h3>${region.name}</h3>${owned ? '<span class="tag good">Controlled</span>' : region.lantern ? `<span class="tag warn">${RIVAL_SYNDICATE}</span>` : ''}</div>
    ${lore() ? `<p class="quote">${esc(region.blurb)}</p>` : ''}
    <div class="mini"><span>Influence ${inf}%</span><span>Pays ${cr(region.income)} a turn once controlled</span></div>
    <div class="bar"><span style="width:${inf}%"></span></div>
    ${contract ? contractCard(contract) : '<p class="muted small">No contract here this turn.</p>'}
    <h4>Sleeper</h4>
    ${sleeperAgent && sleeper
      ? `<p><b>${esc(sleeperAgent.name)}</b> has been under for ${game.turn - sleeper.since} ${game.turn - sleeper.since === 1 ? 'turn' : 'turns'}: +12 influence and ¢${150 + 50 * region.offset} a turn.
          Exposure risk next turn: <b class="${burnChance(game, sleeperAgent, game.turn - sleeper.since) > 0.2 ? 'bad' : 'fair'}">${pct(burnChance(game, sleeperAgent, game.turn - sleeper.since))}</b>.</p>
         <button class="ghost" data-action="recall" data-id="${sleeperAgent.id}" ${finished ? 'disabled' : ''}>Bring ${esc(sleeperAgent.name)} home</button>`
      : `<p class="muted small">An embedded agent builds influence and skims funds every turn, but the longer they stay the likelier they are burned. Stealthy agents last longer. If exposed, they come home hurt or go missing.</p>
         <div class="sleeper-picks">${candidates.length > 1 && !finished ? candidates.map((a) => `<button class="ghost" data-action="embed" data-id="${a.id}">Embed ${esc(a.name)} · ${pct(burnChance(game, a, 0))} risk</button>`).join('') : '<span class="muted small">You need at least two agents at home to spare one.</span>'}</div>`}
  </div>`;
}

function holdingCell() {
  if (!game.captives.length) return '';
  const chance = persuadeChance(game);
  const full = livingAgents(game).length >= MAX_ROSTER;
  return `
  <section class="panel holding">
    <h2>Holding cell</h2>
    <p class="muted small">Each prisoner costs ${cr(PRICES.holdingPerCaptive)} a turn. Offers succeed ${pct(chance)} of the time, at most one attempt per prisoner per turn.</p>
    ${game.captives.map((c) => {
      const tried = c.lastAttempt === game.turn;
      const augs = Object.values(c.agent.augments).map((id) => AUGMENTS.find((a) => a.id === id)?.name).filter(Boolean).join(', ');
      return `<div class="card captive">
        <div class="row"><strong>${esc(c.agent.name)} <span class="muted">“${esc(c.agent.codename ?? '')}”</span></strong><span class="traits">${traitChips(c.agent)}</span></div>
        <p class="muted small">${augs || 'No augments'}</p>
        <div class="actions">
          <button data-action="offer" data-id="${c.agent.id}" ${tried || full ? 'disabled' : ''} title="${full ? 'Roster is full' : tried ? 'Already asked this turn' : 'They join with their augments'}">Offer a place (${pct(chance)})</button>
          <button class="ghost" data-action="debrief-captive" data-id="${c.agent.id}" title="Learn what they know, then let them go">Debrief and release (+2 RP)</button>
          <button class="ghost" data-action="release" data-id="${c.agent.id}">Release (+1 standing)</button>
        </div>
      </div>`;
    }).join('')}
  </section>`;
}

function worldMap() {
  const lands = [
    '60,110 200,90 230,170 180,260 120,300 70,220',
    '250,90 420,70 520,90 560,150 500,190 430,210 360,230 300,200 260,150',
    '330,240 450,230 480,300 440,370 380,380 340,320',
    '560,120 700,100 760,160 730,240 640,270 590,220',
  ];
  const home = CITY_BY_ID.get(HOME_CITY)!;
  return `<svg class="worldmap" viewBox="0 0 800 420" role="group" aria-label="World map">
    ${[70, 140, 210, 280, 350].map((y) => `<line x1="0" y1="${y}" x2="800" y2="${y}" class="lat"/>`).join('')}
    ${lands.map((p) => `<polygon points="${p}" class="land"/>`).join('')}
    ${CITIES.filter((c) => c.id !== HOME_CITY).map((c) => `<line x1="${home.pos[0]}" y1="${home.pos[1]}" x2="${c.pos[0]}" y2="${c.pos[1]}" class="route ${game.safehouses.includes(c.id) ? 'open' : ''}"/>`).join('')}
    ${CITIES.map((c) => {
      const owned = c.regions.filter((r) => game.owned.includes(r.id)).length;
      const safe = game.safehouses.includes(c.id);
      const held = owned >= CITY_CONTROL_DISTRICTS;
      return `<g class="city ${viewCity === c.id ? 'sel' : ''} ${safe ? 'safe' : ''}" data-action="view-city" data-id="${c.id}" role="button" tabindex="0" aria-label="${c.name}">
        <circle cx="${c.pos[0]}" cy="${c.pos[1]}" r="22" class="halo"/>
        <circle cx="${c.pos[0]}" cy="${c.pos[1]}" r="${held ? 10 : 7}" class="node ${held ? 'held' : ''}"/>
        <text x="${c.pos[0]}" y="${c.pos[1] - 30}" text-anchor="middle" class="cname">${c.name.toUpperCase()}</text>
        <text x="${c.pos[0]}" y="${c.pos[1] + 40}" text-anchor="middle" class="cinf">${held ? 'CONTROLLED' : safe ? `SAFEHOUSE · ${owned}/8` : `${cr(SAFEHOUSE_COST)} TO OPEN`}</text>
      </g>`;
    }).join('')}
  </svg>`;
}

function worldPanel() {
  const city = CITY_BY_ID.get(viewCity)!;
  const owned = city.regions.filter((r) => game.owned.includes(r.id)).length;
  const lantern = city.regions.filter((r) => r.lantern).length;
  const here = game.roster.filter((a) => (a.location ?? HOME_CITY) === city.id && (a.status === 'active' || a.status === 'sleeper'));
  const safe = game.safehouses.includes(city.id);
  const finished = isFinished(game);
  return `<div class="district-panel">
    <h3>${city.name}</h3>
    ${lore() ? `<p class="quote">${esc(city.blurb)}</p>` : ''}
    <div class="mini"><span>Districts held ${owned}/8 (need ${CITY_CONTROL_DISTRICTS})</span><span>Threat +${city.tier}</span></div>
    <div class="bar"><span style="width:${(owned / CITY_CONTROL_DISTRICTS) * 100}%"></span></div>
    <p class="muted small">${lantern} of 8 districts are ${RIVAL_SYNDICATE} territory. ${here.length ? `Your people here: ${here.map((a) => esc(a.name)).join(', ')}.` : 'None of your people are here.'}</p>
    ${safe ? '<p class="small good">You have a safehouse here. Its contracts appear below.</p>'
      : `<button data-action="safehouse" data-id="${city.id}" ${finished || game.money < SAFEHOUSE_COST ? 'disabled' : ''}>Open a safehouse · ${cr(SAFEHOUSE_COST)}</button>
         <p class="muted small">A safehouse brings this city's contracts onto your board and lets agents travel here. It costs ${cr(PRICES.safehouseUpkeep)} a turn to keep.</p>`}
    <p class="muted small">Win by controlling ${CITIES_TO_WIN} cities within ${EXTENDED_LENGTH} turns. You control ${controlledCities(game).length}.</p>
  </div>`;
}

/** Extended research: pick an investment, pay RP and credits, and the result's quality is rolled. */
function fundedResearchList(finished: string | null): string {
  const projects = researchProjects(game);
  const qualityOf = (projectId: string) => game.researchLog.find((l) => l.project === projectId)?.quality;
  return projects.map((p) => {
    const done = game.research.includes(p.id);
    const blocked = p.requires && !game.research.includes(p.requires);
    const blueprint = p.id.startsWith('bp-');
    if (done) {
      const q = qualityOf(p.id);
      return `<li class="done"><div><strong>${esc(p.name)}</strong></div><span class="tag good">${q && q !== 1 ? qualityName(q) : 'Done'}</span></li>`;
    }
    const inv = INVESTMENTS.find((i) => i.id === (investChoice.get(p.id) ?? 'standard'))!;
    const cost = researchCost(p, inv);
    const rolls = !['refine-1', 'refine-2'].includes(p.id) && !p.id.startsWith('expand-');
    return `<li class="research-item ${blueprint ? 'blueprint' : ''}">
      <div class="research-main">
        <strong>${esc(p.name)}</strong>${blueprint ? ' <span class="tag cond">Blueprint</span>' : ''}
        <p class="muted">${esc(p.desc)}${blocked ? ` Requires ${esc(researchProjects(game).find((x) => x.id === p.requires)?.name ?? '')}.` : ''}</p>
        ${rolls ? `<div class="invest">${INVESTMENTS.map((i) => `<button class="${i.id === inv.id ? 'on' : ''}" data-action="invest" data-id="${p.id}" data-value="${i.id}">${i.name}</button>`).join('')}</div>
          <div class="odds" title="Chance of each result">${QUALITIES.map((q, k) => `<span class="q-${q.id}" style="flex:${Math.max(0.02, inv.odds[k])}">${Math.round(inv.odds[k] * 100)}%</span>`).join('')}</div>` : ''}
      </div>
      <button data-action="research" data-id="${p.id}" ${finished || blocked || game.rp < cost.rp || game.money < cost.credits ? 'disabled' : ''}>${cost.rp} RP · ${cr(cost.credits)}</button>
    </li>`;
  }).join('') + (game.researchLog.length ? '' : '<p class="muted small">Flawed, standard, refined or breakthrough: the result scales the augment for good. Hack networks on missions to recover blueprints for new technology.</p>');
}

function hqView() {
  const living = livingAgents(game);
  const finished = isFinished(game);
  const research = game.mode === 'extended' ? fundedResearchList(finished) : RESEARCH.map((r) => {
    const done = game.research.includes(r.id);
    const blocked = r.requires && !game.research.includes(r.requires);
    return `<li class="${done ? 'done' : ''}">
      <div><strong>${r.name}</strong><p class="muted">${r.desc}${blocked ? ` Requires ${RESEARCH.find((x) => x.id === r.requires)?.name}.` : ''}</p></div>
      ${done ? '<span class="tag good">Done</span>' : `<button data-action="research" data-id="${r.id}" ${finished || blocked || game.rp < r.cost ? 'disabled' : ''}>${r.cost} RP</button>`}
    </li>`;
  }).join('');
  const history = game.history.map((h, i) => ({ h, i })).reverse().map(({ h, i }) => `
    <li><button class="link" data-action="view-debrief" data-index="${i}">Turn ${h.turn}: ${MISSIONS[h.contract.type].label}, ${esc(h.contract.target)}</button>
      <span class="tag ${h.result.success ? 'good' : 'bad'}">${h.result.success ? (h.result.compromised ? 'Compromised' : 'Success') : 'Failed'}</span></li>`).join('');

  const extended = game.mode === 'extended';
  const cityName = extended ? CITY_BY_ID.get(viewCity)!.name : 'The city';
  const contracts = extended ? game.contracts.filter((c) => c.regionId && cityOfRegion(c.regionId) === viewCity) : game.contracts;
  const canRecruitHere = !extended || game.safehouses.includes(viewCity);
  return `
  ${finished ? endBanner(finished) : ''}
  <main class="hq">
    ${extended ? `<section class="panel world"><div class="panel-head"><h2>The world</h2></div><div class="city-grid">${worldMap()}${worldPanel()}</div></section>` : ''}
    <section class="panel city">
      <div class="panel-head"><h2>${esc(cityName)}</h2>${finished ? '' : '<button class="ghost" data-action="rest" title="Skip a turn. Everyone heals; sleepers keep working; running costs are still due.">Lie low a turn</button>'}</div>
      <div class="city-grid">${cityMap()}${districtPanel()}</div>
    </section>
    <div class="col">
      ${game.news.length ? `<section class="panel news"><h2>Overnight</h2><ul class="list events">${game.news.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></section>` : ''}
      <section class="panel roster">
        <div class="panel-head"><h2>Roster</h2><button data-action="recruit" ${finished || !canRecruitHere || living.length >= MAX_ROSTER || game.money < PRICES.recruit ? 'disabled' : ''}>Recruit${extended ? ` in ${esc(cityName)}` : ''} ${cr(PRICES.recruit)}</button></div>
        <div class="grid">${game.roster.map(agentCard).join('')}</div>
        <p class="muted small">Running costs ${cr(weeklyCosts(game))} a turn. Agents heal 30 HP a turn while not deployed.</p>
      </section>
      ${holdingCell()}
      <section class="panel history">
        <h2>Mission log</h2>
        ${history ? `<ul class="list">${history}</ul>` : '<p class="muted">No missions yet. Augment your agents, then plan a contract.</p>'}
      </section>
    </div>
    <div class="col">
      <section class="panel contracts">
        <h2>Contracts${extended ? ` · ${esc(cityName)}` : ''}</h2>
        ${finished ? '<p class="muted">The campaign is over.</p>' : contracts.length ? contracts.map(contractCard).join('') : '<p class="muted">No contracts here. Open a safehouse to work this city.</p>'}
      </section>
      <section class="panel market">
        <h2>Night market</h2>
        <p class="muted small">Send one agent on a Calyx smuggling run through the night market. Each stop adds to the haul and to the risk. Bank it whenever you like. One run a turn.</p>
        <button data-action="calyx" ${finished || game.calyxTurn === game.turn || !living.length ? 'disabled' : ''}>${game.calyxTurn === game.turn ? 'Done this turn' : 'Start a Calyx run'}</button>
      </section>
      <section class="panel research">
        <h2>Research</h2>
        <p class="muted small">Successful contracts earn research points: the threat level, +1 with no alarm, +1 for a non-lethal job with no deaths.${game.mode === 'extended' ? ' Research here also costs credits; invest more for better odds of a refined or breakthrough result.' : ''}</p>
        <ul class="list">${research}</ul>
      </section>
    </div>
  </main>
  ${footer()}`;
}

function footer() {
  const older = versions.filter((v) => v !== 'v6');
  return `<footer class="footer">
    <span>Augment v6</span>
    ${older.length ? `<span>Earlier versions: ${older.map((v) => `<a href="./${v}/">${v}</a>`).join(' · ')}</span>` : ''}
    <span class="muted">On a phone: open this page, then “Add to Home Screen” or “Install app” to play it like an app, offline too.</span>
  </footer>`;
}

function endBanner(kind: 'won' | 'lost' | 'timeout') {
  const wins = game.history.filter((h) => h.result.success).length;
  const clean = game.history.filter((h) => h.result.success && h.result.kills === 0).length;
  const title = kind === 'won'
    ? game.mode === 'extended' ? `${controlledCities(game).length} cities are yours` : 'Campaign complete'
    : kind === 'timeout' ? 'Time has run out' : 'The syndicate has collapsed';
  return `<div class="banner ${kind === 'won' ? 'won' : 'lost'}">
    <div><h2>${title}</h2>
    <p>${wins} of ${game.history.length} contracts completed (${clean} without a death) · ${livingAgents(game).length} agents · standing ${game.standing} · ${cr(game.money)}. Score <strong>${score(game).toLocaleString('en-GB')}</strong>.</p></div>
    <button data-action="new-campaign">New campaign</button>
  </div>`;
}

function statBars(d: Derived) {
  return `<div class="stats">${STATS.map((s) => {
    const v = d.stats[s];
    return `<div class="stat"><span>${STAT_LABELS[s]}</span><div class="bar"><span style="width:${Math.min(100, (v / 40) * 100)}%"></span></div><b>${v}</b></div>`;
  }).join('')}</div>`;
}

function deltaChips(agent: Agent, aug: Augment) {
  const before = agentDerived(agent);
  const after = agentDerived({ ...agent, augments: { ...agent.augments, [aug.slot]: aug.id }, missingLimbs: agent.missingLimbs.filter((l) => l !== aug.slot) });
  const chips: string[] = [];
  for (const s of STATS) {
    const delta = after.stats[s] - before.stats[s];
    if (delta) chips.push(`<span class="chip ${delta > 0 ? 'up' : 'down'}">${signed(delta)} ${STAT_LABELS[s].toLowerCase()}</span>`);
  }
  const budget = [
    [after.energy - before.energy, 'energy', true],
    [after.drain - before.drain, 'drain', false],
    [after.load - before.load, 'load', false],
    [after.signature - before.signature, 'signature', false],
  ] as const;
  for (const [delta, label, goodWhenUp] of budget) {
    if (delta) chips.push(`<span class="chip ${(delta > 0) === goodWhenUp ? 'up' : 'down'}">${signed(delta)} ${label}</span>`);
  }
  if (aug.tags?.includes('nonlethal')) chips.push('<span class="chip up">Non-lethal</span>');
  if (aug.tags?.includes('persuader')) chips.push('<span class="chip up">Persuasion</span>');
  const gained = after.synergies.filter((s) => !before.synergies.some((b) => b.id === s.id));
  for (const s of gained) chips.push(`<span class="chip syn ${Object.values(s.stats).some((v) => (v ?? 0) < 0) ? 'down' : 'up'}" title="${esc(s.desc)}">Synergy: ${s.name}</span>`);
  return chips.join('');
}

function bondsList(agent: Agent) {
  const rows = game.roster
    .filter((other) => other.id !== agent.id && other.status === 'active')
    .map((other) => ({ other, together: game.bonds[bondKey(agent.id, other.id)] ?? 0 }))
    .filter((b) => b.together > 0)
    .sort((a, b) => b.together - a.together);
  if (!rows.length) return '<p class="muted small">No missions with teammates yet. Agents who go in together two or more times start to trust each other.</p>';
  return `<ul class="list">${rows.map(({ other, together }) => {
    const level = bondLevel(together);
    return `<li><span>${esc(other.name)}</span><span class="muted small">${together} ${together === 1 ? 'mission' : 'missions'} together</span>${level ? `<span class="tag good">${bondName(level)}</span>` : ''}</li>`;
  }).join('')}</ul>`;
}

function plateFor(augId: string, size: number) {
  const aug = AUGMENTS.find((a) => a.id === augId);
  return augmentPlate(augId, AUGMENT_LORE[augId]?.model ?? '', { size, name: aug?.name });
}

function agentView(agentId: string, openSlot?: string, inspect?: string) {
  const agent = game.roster.find((a) => a.id === agentId);
  if (!agent) return hqView();
  const d = agentDerived(agent);
  const over = d.load - d.tolerance;
  const phasesOfPower = d.drain ? Math.floor(d.energy / d.drain) : Infinity;

  const extended = game.mode === 'extended';
  const slotRow = (slot: Slot, secondary: boolean) => {
    const key = secondary ? `${slot}+` : slot;
    const id = secondary ? agent.augments2?.[slot] : agent.augments[slot];
    const otherId = secondary ? agent.augments[slot] : agent.augments2?.[slot];
    const aug = id ? AUGMENTS.find((a) => a.id === id) : undefined;
    const missing = !secondary && agent.missingLimbs.includes(slot as 'arms' | 'legs') && !id;
    const open = openSlot === key;
    const mod = agent.mods?.[key];
    const options = open
      ? AUGMENTS.filter((a) => a.slot === slot && (extended || !a.blueprint) && (!secondary || !a.id.startsWith('prosthetic'))).map((a) => {
          const unlocked = isUnlocked(game, a.id);
          const installed = a.id === id;
          const req = a.blueprint ? 'Blueprint from a hack' : a.research ? `Research: ${RESEARCH.find((r) => r.id === a.research)?.name}` : '';
          const lore = AUGMENT_LORE[a.id];
          const inspecting = inspect === a.id;
          const q = extended ? game.quality[a.id] : undefined;
          const action = installed ? '' : a.id === otherId ? '<span class="tag">In the other module</span>'
            : unlocked ? `<button data-action="install" data-id="${a.id}" data-secondary="${secondary}" ${game.money < a.cost ? 'disabled' : ''}>Install ${cr(a.cost)}</button>` : `<span class="tag">${req}</span>`;
          return `<li class="option ${installed ? 'installed' : ''} ${unlocked ? '' : 'locked'} ${inspecting ? 'inspecting' : ''}">
            <button class="thumb" data-action="inspect" data-id="${a.id}" aria-label="${inspecting ? 'Close' : 'Inspect'} ${a.name}" aria-expanded="${inspecting}">${plateFor(a.id, inspecting ? 220 : 72)}</button>
            <div class="opt-main">
              <div class="opt-title"><button class="link opt-name" data-action="inspect" data-id="${a.id}"><strong>${a.name}</strong></button><span class="tier">T${a.tier}</span>${q && q !== 1 ? `<span class="tag q-tag q-${QUALITIES.find((x) => x.mult === q)?.id}">${qualityName(q)}</span>` : ''}</div>
              ${lore ? `<p class="maker">${esc(lore.maker)} · ${esc(lore.model)}</p>` : ''}
              <p class="muted">${inspecting && lore ? esc(lore.line) : a.desc}</p>
              ${a.sideEffect ? `<p class="warn small">Side effect: ${esc(a.sideEffect)}</p>` : ''}
              <div class="chips">${installed ? '<span class="chip">Installed</span>' : deltaChips(agent, a)}</div>
              ${inspecting ? `<p class="mono small spec">LOAD ${a.load} · DRAIN ${a.drain}/PHASE · SIGNATURE ${signed(a.signature)}${a.energy ? ` · ENERGY +${a.energy}` : ''}</p>` : ''}
              <div class="opt-action">${action}</div>
            </div>
          </li>`;
        }).join('')
      : '';
    const levelBadge = extended && aug && mod ? `<span class="lvl">${ROMAN[mod.lvl]}${mod.q !== 1 ? ` · ${qualityName(mod.q)}` : ''}</span>` : '';
    const nextCost = extended && aug && mod && mod.lvl < MAX_LEVEL ? upgradeCost(aug.id, mod.lvl) : null;
    const canUpgrade = nextCost && (mod!.lvl + 1 <= 3 ? game.research.includes('refine-1') : game.research.includes('refine-2'));
    return `<div class="slot ${open ? 'open' : ''} ${secondary ? 'secondary' : ''}">
      <div class="slot-head">
        <span class="slot-name">${aug ? `<span class="slot-thumb">${plateFor(aug.id, 40)}</span>` : ''}${SLOT_LABELS[slot]}${secondary ? ' II' : ''}</span>
        <span class="slot-aug ${missing ? 'bad' : aug ? '' : 'muted'}">${aug ? aug.name : missing ? `Missing ${slot === 'arms' ? 'arm' : 'leg'}: fit a replacement` : secondary ? 'Empty second module' : 'Natural'} ${levelBadge}</span>
        <span class="slot-actions">
          ${nextCost ? `<button class="ghost" data-action="upgrade" data-key="${key}" ${canUpgrade && game.money >= nextCost.credits && game.rp >= nextCost.rp ? '' : 'disabled'} title="${canUpgrade ? `Upgrade to level ${ROMAN[mod!.lvl + 1]}` : mod!.lvl + 1 <= 3 ? 'Needs Augment refinement research' : 'Needs Advanced refinement research'}">${ROMAN[mod!.lvl + 1]} · ${cr(nextCost.credits)}${nextCost.rp ? ` + ${nextCost.rp} RP` : ''}</button>` : ''}
          ${aug && (secondary || (slot !== 'arms' && slot !== 'legs')) ? `<button class="ghost" data-action="remove" data-slot="${slot}" data-secondary="${secondary}">Remove</button>` : ''}
          <button data-action="toggle-slot" data-slot="${key}">${open ? 'Close' : aug ? 'Swap' : 'Fit'}</button>
        </span>
      </div>
      ${open ? `<ul class="options">${options}</ul>` : ''}
    </div>`;
  };
  const slots = SLOTS.map((slot) => slotRow(slot, false) + (hasExpansion(game, slot) ? slotRow(slot, true) : '')).join('');

  const traits = agentTraits(agent);
  const preview = inspect ? AUGMENTS.find((a) => a.id === inspect) : undefined;
  const previewAgent: Agent = preview && !openSlot?.endsWith('+') ? { ...agent, augments: { ...agent.augments, [preview.slot]: preview.id } } : agent;

  return `
  <main class="agent-screen">
    <div class="crumbs"><button class="link" data-action="home">‹ HQ</button></div>
    <h1>${esc(agent.name)} ${agent.status === 'kia' ? '<span class="tag bad">KIA</span>' : ''}</h1>
    <p class="muted">${agent.hp}/${agent.maxHp} HP · ${agent.missions} missions · ${agent.kills} kills · ${agent.record.subdued} subdued</p>
    ${lore() ? `<p class="bio">${esc(agentBio(agent))}</p>` : ''}
    <div class="two-col">
      <section class="panel body">
        <h2>Body</h2>
        <div class="figure-wrap">
          ${bodyFigure(previewAgent, { highlight: openSlot?.replace('+', '') as Slot | undefined })}
          ${preview ? `<span class="preview-tag">PREVIEW · ${esc(preview.name.toUpperCase())}</span>` : ''}
        </div>
        <p class="muted small">Tap an augment's plate to inspect it and preview it on ${esc(agent.name)}. Swapping an augment destroys the old one. Lost limbs can only be fixed by fitting something in that slot.</p>
        ${slots}
      </section>
      <section class="panel readout">
        ${travelPanel(agent)}
        <h2>Capabilities</h2>
        ${statBars(d)}
        <p class="muted small">Shown without squad bonuses. Some traits only apply in small or large squads, or on non-lethal missions.</p>
        <h2>Traits</h2>
        <ul class="list">${traits.map((t) => `<li><div><strong>${t.name}</strong> <span class="trait ${t.kind}">${t.kind}</span><p class="muted">${t.desc}</p></div></li>`).join('')}</ul>
        <h2>Bonds</h2>
        ${bondsList(agent)}
        <h2>Budgets</h2>
        <div class="budget">
          <div class="row"><span>Energy</span><b>${d.energy}</b></div>
          <p class="muted small">${d.drain ? `Powered augments drain ${d.drain} per phase (double in combat): about ${phasesOfPower} quiet phases before they shut down.` : 'No powered augments. Nothing can run dry.'}</p>
          <div class="row"><span>Rejection load</span><b class="${over > 0 ? 'warn' : ''}">${d.load} / ${d.tolerance}</b></div>
          <div class="bar load ${over > 0 ? 'over' : ''}"><span style="width:${Math.min(100, (d.load / (d.tolerance * 1.6)) * 100)}%"></span><i style="left:${(1 / 1.6) * 100}%"></i></div>
          <p class="muted small">${over > 0 ? `Over tolerance. Each phase: ${pct(malfunctionChance(d, false))} chance of a rejection episode without Calyx, ${pct(malfunctionChance(d, true))} with a ${cr(PRICES.dose)} dose.` : 'Within tolerance. No Calyx needed.'}</p>
          <div class="row"><span>Signature</span><b class="${d.signature > 3 ? 'warn' : ''}">${signed(d.signature)}</b></div>
          <p class="muted small">Noise and heat. Loud agents give the team away and draw enemy fire.</p>
        </div>
        ${d.synergies.length ? `<h2>Synergies</h2><ul class="list">${d.synergies.map((s) => `<li><div><strong>${s.name}</strong><p class="muted">${s.desc}</p></div></li>`).join('')}</ul>` : ''}
        ${agent.history.length ? `<h2>Record</h2><ul class="list small">${agent.history.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
      </section>
    </div>
  </main>`;
}

function defaultOrder(agent: Agent): SquadOrder {
  return { agentId: agent.id, drugs: { ...NO_DRUGS }, dosed: agentNeedsDose(game, agent) };
}

function squadDerived(orders: SquadOrder[]) {
  const ids = orders.map((o) => o.agentId);
  return orders.map((o) => {
    const agent = game.roster.find((a) => a.id === o.agentId)!;
    const contract = screen.name === 'plan' ? game.contracts.find((c) => c.id === (screen as { contractId: string }).contractId) : undefined;
    const d = derive(agent, {
      drugs: o.drugs, toleranceBonus: toleranceBonus(game), squadSize: orders.length, rules: missionOrders.rules, bondBonus: bondBonusFor(o.agentId, ids, game.bonds),
      poweredDown: contract?.condition === 'emp',
    });
    return applyCondition(d, agent, contract?.condition);
  });
}

function forecast(contract: Contract, orders: SquadOrder[]): number {
  const runs = 120;
  let wins = 0;
  const members = orders.map((o) => ({ agent: game.roster.find((a) => a.id === o.agentId)!, drugs: o.drugs, dosed: o.dosed }));
  for (let i = 0; i < runs; i++) {
    const r = resolveMission({ contract, squad: members, toleranceBonus: toleranceBonus(game), seed: 9000 + i, rules: missionOrders.rules, rivalOrders: missionOrders.rivalOrders, bonds: game.bonds });
    if (r.success) wins++;
  }
  return wins / runs;
}

function rivalDossier(contract: Contract, team: Derived[]) {
  const rival = contract.rival;
  if (!rival) return '';
  const extended = game.mode === 'extended';
  const faction = FACTIONS[rival.faction ?? 'lantern'];
  const augs = Object.values(rival.augments).map((id) => AUGMENTS.find((a) => a.id === id)?.name).filter(Boolean);
  return `<div class="dossier">
    <h2>Rival operative</h2>
    ${lore() ? `<p class="quote">${esc(rivalLine(rival))}</p>` : `<p><strong>${esc(rival.name)}</strong> “${esc(rival.codename ?? '')}”, ${faction.name}.</p>`}
    ${extended ? `<p class="small"><span class="tag ${rival.faction === 'choir' ? 'cond' : 'warn'}">${faction.name}</span> <span class="muted">${faction.desc}</span></p>` : ''}
    <p class="muted small">Augments: ${augs.join(', ') || 'none'}. ${traitChips(rival)}</p>
    ${segmented<RivalOrders>('rival', missionOrders.rivalOrders, [['avoid', 'Avoid'], ['capture', 'Capture'], ['eliminate', 'Eliminate'], ...(extended ? [['parley', 'Parley'] as [RivalOrders, string]] : [])])}
    <p class="muted small">${{
      avoid: 'Stay out of their way. If they spot the team, it comes to a fight anyway.',
      capture: 'Subdue them and carry them out. A captive can be released, debriefed, or recruited with their augments.',
      eliminate: `Remove them. Counts as a death, so no clean bonus.`,
      parley: 'Talk first. Your best speaker opens; if it goes badly, it comes to a fight.',
    }[missionOrders.rivalOrders]}</p>
    ${extended && missionOrders.rivalOrders === 'parley' ? `
      ${segmented<ParleyStance>('stance', missionOrders.parleyStance ?? 'appeal', (['bribe', 'appeal', 'threaten'] as ParleyStance[]).map((st) => [st, `${st[0].toUpperCase()}${st.slice(1)} · ${pct(parleyChance(st, rival.faction ?? 'lantern', team, derive(rival), game.money, contract.difficulty))}`]))}
      <p class="muted small">${{
        bribe: `Offer ${cr(bribeCost(contract.difficulty))}, paid only if they accept.`,
        appeal: 'Persuasion augments (empathy suite, synaptic mirror) help. The Choir may share a blueprint if won over.',
        threaten: 'Depends on how dangerous your squad looks. If they call the bluff, they strike first.',
      }[missionOrders.parleyStance ?? 'appeal']}</p>` : ''}
  </div>`;
}

function planView(contractId: string) {
  const contract = game.contracts.find((c) => c.id === contractId);
  if (!contract) return hqView();
  const m = MISSIONS[contract.type];
  const orders = [...squad.values()];
  const team = squadDerived(orders);
  const phases = estimatePhases(contract, team, missionOrders.rules, missionOrders.rivalOrders);
  const odds = orders.length ? forecast(contract, orders) : 0;
  const doses = doseCost(orders);
  const ids = orders.map((o) => o.agentId);
  const phaseList = missionPhases(contract);

  const contractCity = contract.regionId ? cityOfRegion(contract.regionId) : HOME_CITY;
  const available = livingAgents(game).filter((a) => game.mode !== 'extended' || (a.location ?? HOME_CITY) === contractCity);
  const elsewhere = livingAgents(game).length - available.length;
  const agents = available.map((agent) => {
    const order = squad.get(agent.id);
    const d = order ? team[ids.indexOf(agent.id)] : agentDerived(agent);
    const runsOut = order ? powerRunsOutAt(contract, d) : null;
    const over = d.load > d.tolerance;
    const bonded = ids.filter((id) => id !== agent.id && bondLevel(game.bonds[bondKey(agent.id, id)] ?? 0) > 0).map((id) => game.roster.find((a) => a.id === id)!.name);
    const drugRow = (key: keyof Drugs, label: string, effect: string) => `
      <label class="drug"><span>${label}<small>${effect}</small></span>
        <input type="range" min="0" max="3" step="1" value="${order?.drugs[key] ?? 0}" data-action="drug" data-id="${agent.id}" data-drug="${key}" />
        <b>${order?.drugs[key] ?? 0}</b></label>`;
    return `<div class="card pick ${order ? 'selected' : ''}">
      <label class="row pick-head">
        <span><input type="checkbox" data-action="toggle-squad" data-id="${agent.id}" ${order ? 'checked' : ''} ${!order && squad.size >= MAX_SQUAD ? 'disabled' : ''}/> <strong>${esc(agent.name)}</strong></span>
        <span class="muted small">${agent.hp} HP · C${d.stats.combat} S${d.stats.stealth} T${d.stats.tech} Sp${d.stats.speed}</span>
      </label>
      ${hpBar(agent)}
      <div class="traits">${traitChips(agent)}${bonded.length ? `<span class="trait bond" title="Bond bonus to combat and stealth">Bond with ${esc(bonded.join(', '))}</span>` : ''}</div>
      ${order ? `
        <div class="drugs">
          ${drugRow('intelligence', 'Intelligence', '+2 tech')}
          ${drugRow('perception', 'Perception', '+2 perception, +1 combat')}
          ${drugRow('adrenaline', 'Adrenaline', '+2 combat, +2 speed, louder')}
        </div>
        ${over ? `<label class="dose"><input type="checkbox" data-action="dose" data-id="${agent.id}" ${order.dosed ? 'checked' : ''}/> Calyx dose (${cr(PRICES.dose)}). Rejection risk per phase: ${pct(malfunctionChance(d, order.dosed))}</label>` : ''}
        ${missionOrders.rules === 'nonlethal' && !d.tags.has('nonlethal') ? '<p class="warn small">No non-lethal gear: −3 to takedowns.</p>' : ''}
        ${runsOut !== null ? `<p class="warn small">Powered augments will run dry during “${esc(phaseList[runsOut].name)}”.</p>` : ''}
        ${order.drugs.intelligence + order.drugs.perception + order.drugs.adrenaline >= 6 ? '<p class="warn small">Heavy dosing: overdose risk on the comedown.</p>' : ''}
      ` : ''}
    </div>`;
  }).join('');

  return `
  <main class="plan">
    <div class="crumbs"><button class="link" data-action="home">‹ HQ</button></div>
    <h1>${m.label} ${threat(contract.difficulty)}</h1>
    <p>${esc(contract.client)} · ${esc(contract.target)} · <span class="pay">${cr(contract.payout)}</span>${contract.cleanBonus ? ` <span class="tag good">+${cr(contract.cleanBonus)} if nobody dies</span>` : ''}</p>
    ${lore() ? `<p class="quote">${esc(briefingLine(contract.type, contract.target, hashSeed(contract.id, game.seed)))}</p>` : ''}
    <p class="muted">${m.blurb}</p>
    ${contract.condition ? `<p class="condition"><span class="tag cond">${CONDITIONS[contract.condition].name}</span> ${esc(CONDITIONS[contract.condition].desc)}</p>` : ''}
    <div class="two-col">
      <section class="panel">
        <h2>Rules of engagement</h2>
        ${segmented<RulesOfEngagement>('rules', missionOrders.rules, [['lethal', 'Lethal'], ['nonlethal', 'Non-lethal']])}
        <p class="muted small">${missionOrders.rules === 'lethal' ? 'Guards who get in the way are killed.' : 'Guards are knocked out, never killed. Harder without non-lethal gear, but earns standing, extra research and any no-deaths bonus.'}</p>
        ${rivalDossier(contract, team)}
        <h2>Squad <small class="muted">${squad.size}/${MAX_SQUAD}</small></h2>
        ${elsewhere ? `<p class="muted small">${elsewhere} ${elsewhere === 1 ? 'agent is' : 'agents are'} in other cities. Send people here from their agent screen.</p>` : ''}
        <div class="grid picks">${agents}</div>
      </section>
      <section class="panel">
        <h2>Analyst forecast</h2>
        <div class="forecast ${orders.length ? oddsClass(odds) : ''}">${orders.length ? pct(odds) : '—'}<small>${orders.length ? 'of simulated runs succeed' : 'Select a squad'}</small></div>
        <ol class="phase-list">${phases.map((p) => `
          <li><span class="phase ${p.kind}">${KIND_LABELS[p.kind]}</span>
            <div><strong>${esc(p.name)}</strong>${p.objective ? ' <span class="tag">Objective</span>' : ''}<p class="muted small">${p.note}</p></div>
            <b class="${oddsClass(p.chance)}">${orders.length ? pct(p.chance) : ''}</b></li>`).join('')}
        </ol>
        <p class="muted small">Only objective phases decide the contract. Failing another phase raises the alarm or starts a fight, which costs HP and makes later checks harder. Per-phase figures assume no alarm and nobody down.</p>
        <div class="deploy">
          <div><span class="muted">Calyx doses</span> <b>${cr(doses)}</b></div>
          <button class="primary" data-action="deploy" data-id="${contract.id}" ${orders.length ? '' : 'disabled'}>Deploy squad</button>
        </div>
      </section>
    </div>
  </main>`;
}

function debriefView(index: number, instant: boolean) {
  const rec = game.history[index];
  if (!rec) return hqView();
  const { result, contract } = rec;
  const outcomes = result.outcomes.map((o) => {
    const agent = game.roster.find((a) => a.id === o.agentId);
    const status = o.kia ? '<span class="tag bad">KIA</span>' : o.lostLimb ? `<span class="tag bad">Lost ${o.lostLimb === 'arms' ? 'an arm' : 'a leg'}</span>` : o.downed ? '<span class="tag warn">Downed</span>' : '<span class="tag good">OK</span>';
    const tally = rec.rules === 'nonlethal' ? `${o.subdued} subdued` : `${o.kills} kills`;
    return `<li><strong>${esc(agent?.name ?? '?')}</strong> ${status} <span class="muted small">${o.kia ? '' : `${o.hp} HP · `}${tally}</span></li>`;
  }).join('');
  const net = result.payout + result.cleanBonus - rec.upkeep - rec.doseCost;
  return `
  <main class="debrief">
    <div class="crumbs"><button class="link" data-action="home">‹ HQ</button></div>
    <h1>Debrief · ${MISSIONS[contract.type].label}</h1>
    ${game.mode === 'extended' ? `<div class="debrief-tabs">${segmented('tab', debriefTab, [['reconstruction', 'Reconstruction'], ['footage', 'Camera footage']])}</div>` : ''}
    ${debriefTab === 'footage' && game.mode === 'extended' ? `<section class="panel replay">
      <canvas id="footage-canvas" role="img" aria-label="Recovered camera footage of key moments. The text log below says the same."></canvas>
      <div class="replay-bar">
        <button data-action="footage-replay">Play again</button>
        <p class="caption" id="footage-caption" aria-live="polite"></p>
      </div>
    </section>` : `<section class="panel replay">
      <canvas id="replay-canvas" role="img" aria-label="After-action reconstruction of the mission. The text log below says the same."></canvas>
      <div class="replay-bar">
        <button data-action="replay-toggle" id="replay-toggle">${instant ? 'Play' : 'Pause'}</button>
        <button class="ghost" data-action="replay-restart">Restart</button>
        <button class="ghost" data-action="replay-speed" id="replay-speed">1×</button>
        <button class="ghost" data-action="skip">Skip to end</button>
        <p class="caption" id="replay-caption" aria-live="polite"></p>
      </div>
    </section>`}
    <div class="two-col">
      <section class="panel log" id="replay-log">
        ${result.log.map((l, i) => `<p class="line ${l.tone} ${instant ? '' : 'pending'}" data-i="${i}">${esc(l.text)}</p>`).join('')}
      </section>
      <section class="panel summary">
        <div class="result ${result.success ? 'good' : 'bad'}">${result.success ? (result.compromised ? 'Compromised' : 'Success') : 'Failed'}</div>
        <ul class="ledger">
          <li><span>Payment</span><b>${cr(result.payout)}</b></li>
          ${result.cleanBonus ? `<li><span>No-deaths bonus</span><b class="good">${cr(result.cleanBonus)}</b></li>` : ''}
          <li><span>Calyx</span><b>${rec.doseCost ? '−' : ''}${cr(rec.doseCost)}</b></li>
          <li><span>Running costs</span><b>−${cr(rec.upkeep)}</b></li>
          <li class="total"><span>Net</span><b class="${net >= 0 ? 'good' : 'bad'}">${net < 0 ? '−' : ''}${cr(Math.abs(net))}</b></li>
          <li><span>Research</span><b>+${result.rp} RP</b></li>
        </ul>
        <h2>Squad</h2>
        <ul class="list">${outcomes}</ul>
        ${rec.events.length ? `<h2>The team</h2><ul class="list events">${rec.events.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
        <button class="primary" data-action="home">Return to HQ</button>
      </section>
    </div>
  </main>`;
}

function codexView() {
  const groups = [...new Set(CODEX.map((e) => e.group))];
  const traitRows = TRAITS.filter((t) => t.kind !== 'personality')
    .map((t) => `<li><div><strong>${t.name}</strong> <span class="trait ${t.kind}">${t.kind}</span><p class="muted">${t.how} ${t.desc}</p></div></li>`)
    .join('');
  return `
  <main class="codex">
    <div class="crumbs"><button class="link" data-action="back">‹ Back</button></div>
    <h1>Codex</h1>
    <label class="toggle"><input type="checkbox" data-action="toggle-lore" ${lore() ? 'checked' : ''}/> Show lore in briefings and dossiers</label>
    <div class="two-col">
      <section class="panel prose">
        ${groups.map((g) => `<h2>${g}</h2>${CODEX.filter((e) => e.group === g).map((e) => {
          const known = !e.locked || game.codex.includes(e.id);
          return known
            ? `<article><h3>${esc(e.title)}</h3>${e.body.map((p) => `<p>${esc(p)}</p>`).join('')}</article>`
            : `<article class="locked"><h3>Unknown</h3><p class="muted">Not yet encountered.</p></article>`;
        }).join('')}`).join('')}
      </section>
      <section class="panel">
        <h2>Traits agents can pick up</h2>
        <ul class="list">${traitRows}</ul>
      </section>
    </div>
  </main>`;
}

function helpView() {
  return `
  <main class="help">
    <div class="crumbs"><button class="link" data-action="back">‹ Back</button></div>
    <h1>How to play</h1>
    <section class="panel prose">
      <p>You run a small syndicate of agents for ${CAMPAIGN_LENGTH} turns. Each turn, pick one contract, choose a squad and send them in. The mission plays out on its own; the debrief tells you why it went the way it did.</p>
      <h2>The loop</h2>
      <ol><li><b>Design the team.</b> Click an agent to fit augments into six body slots.</li><li><b>Take a contract.</b> Each mission type tests different things: stealth, combat, hacking, speed.</li><li><b>Set your orders.</b> Lethal or non-lethal, and what to do about any rival operative.</li><li><b>Watch the forecast.</b> The planning screen simulates the mission with your exact squad and orders.</li><li><b>Read the debrief</b>, then rebuild.</li></ol>
      <h2>Every augment has a price</h2>
      <ul>
        <li><b>Energy.</b> Powered augments drain energy each phase, double in combat. If it runs out they shut down mid-mission.</li>
        <li><b>Rejection.</b> Every augment adds load. Over tolerance, an agent risks rejection episodes each phase unless dosed with Calyx.</li>
        <li><b>Signature.</b> Loud builds get the team spotted and draw enemy fire.</li>
      </ul>
      <h2>The team</h2>
      <ul>
        <li><b>Personalities.</b> Every agent has one: some prefer working alone, some a full squad, some refuse to kill.</li>
        <li><b>Traits.</b> Agents earn perks from what they do, like Ghost after three quiet missions. Going down leaves them Jumpy until they have a clean mission.</li>
        <li><b>Bonds.</b> Agents who go in together twice start to trust each other: a bonus when deployed together, and they fight harder if their partner goes down.</li>
      </ul>
      <h2>The quiet way</h2>
      <ul>
        <li><b>Non-lethal missions</b> knock guards out instead. Without arc gloves, sedative mist or the right trait, takedowns are harder.</li>
        <li><b>Leaving no bodies</b> raises your standing, earns extra research and collects any no-deaths bonus the client offers. Pure stealth counts too.</li>
        <li><b>Rival operatives</b> from ${RIVAL_SYNDICATE} sometimes work the same site. Avoid them, eliminate them, or capture them and carry them home. A captive can be released, debriefed for research, or offered a place on your team, augments included.</li>
      </ul>
      <h2>Two ways to play</h2>
      <ul>
        <li><b>Casual</b> is the original: one city, ${CAMPAIGN_LENGTH} turns.</li>
        <li><b>Extended</b> spreads across four cities. Open safehouses to take a city's contracts, and send agents between them (a turn's travel). Contracts there can have site conditions: an EMP field kills powered augments, scanner gates beat skin augments, and crowds, rain and blackouts help stealth. Control ${CITY_CONTROL_DISTRICTS} districts of a city to hold it; hold ${CITIES_TO_WIN} cities within ${EXTENDED_LENGTH} turns to win.</li>
      </ul>
      <h2>Research and technology (extended)</h2>
      <ul>
        <li><b>Funded research.</b> Projects cost credits as well as RP. Choose lean, standard, generous or lavish investment: more spent means better odds of a <i>refined</i> or <i>breakthrough</i> result, and the result scales that augment for good. Base technology never needs researching.</li>
        <li><b>Blueprints.</b> When the squad cracks a system, every hacker on it combs the network for blueprints of new technology. Two hackers, twice the chances. Blueprints appear in research.</li>
        <li><b>Levels and second modules.</b> Refinement research lets you upgrade fitted augments to levels II–V. Expansion research adds a second module to the neural, torso, optics or skin slot.</li>
        <li><b>Complementary builds.</b> The titan frame and riot-plate arms draw enemy fire. Pair them with kinetic evasion or predictive optics and the shots mostly miss.</li>
        <li><b>Parley.</b> Rival operatives can be talked to: bribe, appeal or threaten. Black Lantern can be bought; the Ninth Choir cannot, but may listen to an appeal.</li>
        <li><b>Camera footage.</b> Extended debriefs add recovered camera footage of the mission's key moments beside the reconstruction.</li>
      </ul>
      <h2>The city</h2>
      <ul>
        <li><b>Districts.</b> Every contract is in a district. Success builds influence there (more for clean work); failure loses some. At ${CONTROL_AT}% the district is yours and pays every turn.</li>
        <li><b>Sleepers.</b> Embed an agent in a district to build influence and skim funds every turn. The longer they stay the likelier they are burned; stealth helps. Burned sleepers come home hurt or go missing.</li>
        <li><b>The night market.</b> Once a turn, send an agent on a push-your-luck Calyx run. Bank the haul whenever you like, before your luck runs out.</li>
      </ul>
      <h2>After-action reports</h2>
      <p>Every debrief opens with a reconstruction of the mission: the route, the guards, the alarm, the hacks and the extraction, played back like recovered surveillance footage. You watch; you never control it.</p>
      <h2>Drugs and injuries</h2>
      <p>Intelligence, perception and adrenaline boost an agent for one mission, then they crash. Downed agents may lose a limb; fit any augment in that slot to replace it. Agents left behind do not come back.</p>
    </section>
  </main>`;
}

function calyxView() {
  const living = livingAgents(game);
  if (!calyx) {
    return `
    <main class="calyx">
      <div class="crumbs"><button class="link" data-action="home">‹ HQ</button></div>
      <h1>Night market</h1>
      ${lore() ? '<p class="quote">Calyx moves through the night market in thermos flasks and noodle cartons. Every stop pays. Every stop has eyes.</p>' : ''}
      <section class="panel">
        <h2>Choose a runner</h2>
        <p class="muted small">Stealthy agents are harder to catch. Getting caught costs the whole haul and 25 HP.</p>
        <div class="runner-picks">${living.map((a) => {
          const first = calyxStops(game, a.id)[0];
          return `<button class="card runner" data-action="calyx-runner" data-id="${a.id}"><strong>${esc(a.name)}</strong><span class="muted small">${a.hp} HP · first stop ${pct(first.risk)} risk</span></button>`;
        }).join('')}</div>
      </section>
    </main>`;
  }
  const agent = game.roster.find((a) => a.id === calyx!.agentId)!;
  const stops = calyxStops(game, agent.id);
  const haul = stops.slice(0, calyx.reached).reduce((sum, x) => sum + x.reward, 0);
  const next = stops[calyx.reached];
  const done = !!calyx.result;
  return `
  <main class="calyx">
    <div class="crumbs"><button class="link" data-action="home">‹ HQ</button></div>
    <h1>Night market · ${esc(agent.name)}</h1>
    <section class="panel">
      <ol class="route">${stops.map((stop, i) => {
        const state = i < calyx!.reached ? (stop.caught ? 'caught' : 'cleared') : i === calyx!.reached && !done ? 'next' : 'ahead';
        return `<li class="stop ${state}"><span class="stop-name">${stop.name}</span><span class="mono">+${cr(stop.reward)}</span><span class="mono ${stop.risk > 0.3 ? 'bad' : 'fair'}">${pct(stop.risk)}</span>
          <span class="stop-state">${state === 'caught' ? 'Caught' : state === 'cleared' ? 'Clear' : state === 'next' ? 'Next' : ''}</span></li>`;
      }).join('')}</ol>
      <div class="haul"><span class="muted">Haul</span> <b>${cr(calyx.result === 'caught' ? 0 : haul)}</b></div>
      ${done
        ? `<p class="${calyx.result === 'caught' ? 'bad' : 'good'}">${calyx.result === 'caught' ? `${esc(agent.name)} was stopped and searched. The haul is gone, and so is 25 HP.` : `${esc(agent.name)} banked ${cr(haul)}.`}</p>
           <button class="primary" data-action="home">Back to HQ</button>`
        : `<div class="calyx-actions">
            ${next ? `<button class="primary" data-action="calyx-push">${calyx.reached ? 'Push on' : 'Set out'} to the ${next.name.toLowerCase()} · ${pct(next.risk)} risk</button>` : ''}
            ${calyx.reached ? `<button class="ghost" data-action="calyx-bank">Bank ${cr(haul)} and go home</button>` : '<button class="ghost" data-action="home">Not tonight</button>'}
          </div>`}
    </section>
  </main>`;
}

function onReplayStep(rec: CampaignState['history'][number], i: number) {
  const caption = document.getElementById('replay-caption');
  if (caption) caption.textContent = rec.result.log[i]?.text ?? '';
  const logEl = document.getElementById('replay-log');
  logEl?.querySelectorAll<HTMLElement>('.line').forEach((el) => {
    const n = Number(el.dataset.i);
    el.classList.toggle('pending', n > i);
    el.classList.toggle('current', n === i);
  });
  const current = logEl?.querySelector<HTMLElement>('.line.current');
  if (logEl && current) logEl.scrollTop = current.offsetTop - logEl.offsetTop - logEl.clientHeight / 2;
}

function mountDebriefReplay() {
  if (screen.name !== 'debrief') return;
  const rec = game.history[screen.index];
  const footage = document.getElementById('footage-canvas') as HTMLCanvasElement | null;
  if (rec && footage) {
    activeFootage = mountFootage(footage, rec.contract, rec.result.log, (text) => {
      const caption = document.getElementById('footage-caption');
      if (caption) caption.textContent = text;
    });
    return;
  }
  const canvas = document.getElementById('replay-canvas') as HTMLCanvasElement | null;
  if (!rec || !canvas) return;
  const instant = screen.instant;
  activeReplay = mountReplay(canvas, rec.contract, rec.result.log, rec.squad, (i) => onReplayStep(rec, i), instant ? rec.result.log.length - 1 : 0);
  if (!instant) activeReplay.play();
}

function menuView() {
  const casual = load('casual');
  const extended = load('extended');
  const summary = (st: CampaignState | null) =>
    st ? `Turn ${Math.min(st.turn, campaignLength(st))} of ${campaignLength(st)} · ${livingAgents(st).length} agents · ${cr(st.money)}${isFinished(st) ? ' · finished' : ''}` : '';
  return `
  <main class="menu">
    <div class="menu-title">
      <p class="mono menu-kicker">A SYNDICATE OF SIX BODY SLOTS</p>
      <h1>AUGMENT</h1>
      <p class="menu-tag">Every implant has a price. Every agent has a story.</p>
    </div>
    <section class="menu-mode casual">
      <h2>Casual</h2>
      <p>The original game. One city, ten turns, a cell of agents and whatever you bolt onto them. Short, readable, done in an evening.</p>
      <div class="menu-actions">
        ${casual ? `<button class="primary" data-action="play" data-mode="casual">Continue<small>${summary(casual)}</small></button>` : ''}
        <button class="${casual ? 'ghost' : 'primary'}" data-action="new-game" data-mode="casual">New casual game</button>
      </div>
    </section>
    <section class="menu-mode extended">
      <h2>Extended campaign <span class="tag">New</span></h2>
      <p>Everything from casual, across four cities. Open safehouses, move your agents between them, and face site conditions that change how augments perform. Take three cities within ${EXTENDED_LENGTH} turns.</p>
      <div class="menu-actions">
        ${extended ? `<button data-action="play" data-mode="extended">Continue<small>${summary(extended)}</small></button>` : ''}
        <button class="ghost" data-action="new-game" data-mode="extended">New extended campaign</button>
      </div>
    </section>
    <nav class="menu-links" aria-label="More">
      <button class="link" data-action="codex">Codex</button>
      <button class="link" data-action="help">How to play</button>
      ${versions.filter((v) => v !== 'v6').map((v) => `<a href="./${v}/">${v}</a>`).join('')}
    </nav>
  </main>`;
}

function travelPanel(agent: Agent) {
  if (game.mode !== 'extended' || agent.status === 'kia' || agent.status === 'missing') return '';
  const here = agent.location ?? HOME_CITY;
  const options = game.safehouses.filter((c) => c !== here);
  return `<h2>Location</h2>
    <p>${agent.status === 'transit' ? `Travelling to <b>${esc(CITY_BY_ID.get(here)!.name)}</b>. Arrives next turn.` : `In <b>${esc(CITY_BY_ID.get(here)!.name)}</b>.`}</p>
    ${agent.status === 'active' && options.length
      ? `<div class="sleeper-picks">${options.map((c) => `<button class="ghost" data-action="travel" data-id="${agent.id}" data-city="${c}" ${game.money < PRICES.travel ? 'disabled' : ''}>Send to ${esc(CITY_BY_ID.get(c)!.name)} · ${cr(PRICES.travel)}</button>`).join('')}</div>
         <p class="muted small">Travel takes a turn. Contracts can only use agents in that city.</p>`
      : agent.status === 'active' ? '<p class="muted small">Open a safehouse in another city to send agents there.</p>' : ''}`;
}

function render() {
  activeReplay?.destroy();
  activeReplay = null;
  activeFootage?.destroy();
  activeFootage = null;
  if (screen.name === 'menu') {
    app.innerHTML = `${toast ? `<div class="toast ${toast.bad ? 'bad' : ''}" role="status">${esc(toast.text)}</div>` : ''}${menuView()}${footer()}`;
    return;
  }
  let body = '';
  switch (screen.name) {
    case 'hq': body = hqView(); break;
    case 'agent': body = agentView(screen.agentId, screen.slot, screen.inspect); break;
    case 'plan': body = planView(screen.contractId); break;
    case 'debrief': body = debriefView(screen.index, screen.instant); break;
    case 'codex': body = codexView(); break;
    case 'calyx': body = calyxView(); break;
    case 'help': body = helpView(); break;
  }
  app.innerHTML = `${topbar()}${toast ? `<div class="toast ${toast.bad ? 'bad' : ''}" role="status">${esc(toast.text)}</div>` : ''}${body}`;
  mountDebriefReplay();
}

// --- Events -----------------------------------------------------------------

function setToggleLabel() {
  const button = document.getElementById('replay-toggle');
  if (button) button.textContent = activeReplay?.playing ? 'Pause' : 'Play';
}

app.addEventListener('click', (event) => {
  const el = (event.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!el || el.matches('input')) return;
  const { action, id, slot, index, value } = el.dataset;
  toast = null;
  switch (action) {
    case 'home': return go({ name: 'hq' });
    case 'help':
      returnTo = screen;
      return go({ name: 'help' });
    case 'codex':
      returnTo = screen;
      return go({ name: 'codex' });
    case 'back': return go(returnTo);
    case 'menu': return go({ name: 'menu' });
    case 'play': {
      const mode = el.dataset.mode as GameMode;
      const loaded = load(mode);
      if (loaded) game = loaded;
      viewCity = HOME_CITY;
      selectedRegion = null;
      return go({ name: 'hq' });
    }
    case 'new-game': {
      const mode = el.dataset.mode as GameMode;
      const existing = load(mode);
      if (existing?.history.length && !confirm(`Abandon your ${mode} campaign and start a new one?`)) return;
      game = { ...newCampaign(randomSeed(), mode), settings: game.settings };
      viewCity = HOME_CITY;
      selectedRegion = null;
      save();
      return go({ name: 'hq' });
    }
    case 'new-campaign':
      if (game.history.length && !confirm('Abandon this campaign and start a new one?')) return;
      game = { ...newCampaign(randomSeed(), game.mode), settings: game.settings };
      viewCity = HOME_CITY;
      save();
      return go({ name: 'hq' });
    case 'view-city':
      viewCity = id!;
      selectedRegion = null;
      if (screen.name !== 'hq') return go({ name: 'hq' });
      break;
    case 'safehouse': apply(openSafehouse(game, id!), 'Safehouse open. New contracts are on the board.'); break;
    case 'travel': apply(travel(game, id!, el.dataset.city!), 'On the way. They arrive next turn.'); break;
    case 'open-agent': return go({ name: 'agent', agentId: id! });
    case 'toggle-slot':
      if (screen.name === 'agent') screen = { ...screen, slot: screen.slot === slot ? undefined : slot, inspect: undefined };
      break;
    case 'inspect':
      if (screen.name === 'agent') screen = { ...screen, inspect: screen.inspect === id ? undefined : id };
      break;
    case 'install':
      if (screen.name === 'agent') {
        const aug = AUGMENTS.find((a) => a.id === id);
        if (apply(installAugment(game, screen.agentId, id!, el.dataset.secondary === 'true'), `${aug?.name} installed.`)) screen = { ...screen, slot: undefined, inspect: undefined };
      }
      break;
    case 'remove':
      if (screen.name === 'agent') apply(removeAugment(game, screen.agentId, slot as Slot, el.dataset.secondary === 'true'), 'Augment removed.');
      break;
    case 'upgrade':
      if (screen.name === 'agent') apply(upgradeAugment(game, screen.agentId, el.dataset.key!), 'Upgraded.');
      break;
    case 'invest':
      investChoice.set(id!, value as Investment['id']);
      break;
    case 'recruit': apply(recruit(game, game.mode === 'extended' ? viewCity : undefined), 'New agent recruited.'); break;
    case 'research': {
      if (!apply(startResearch(game, id!, investChoice.get(id!) ?? 'standard'))) break;
      const result = game.researchLog.at(-1);
      const unlocksSomething = result && result.project === id && result.quality !== 1;
      toast = { text: unlocksSomething ? `Research complete: ${qualityName(result.quality)} result.` : 'Research complete.', bad: !!unlocksSomething && result.quality < 1 };
      break;
    }
    case 'rest': apply(rest(game), 'The team lies low for a turn.'); break;
    case 'offer': {
      const { outcome, accepted } = offerPlace(game, id!);
      if (apply(outcome)) toast = accepted ? { text: 'They accepted. A new agent joins the roster, augments and all.', bad: false } : { text: 'They turned you down. Try again next turn.', bad: true };
      break;
    }
    case 'release': apply(releaseCaptive(game, id!), 'Released. Your standing rises.'); break;
    case 'debrief-captive': apply(debriefCaptive(game, id!), 'Debriefed and released. +2 RP.'); break;
    case 'plan': {
      squad = new Map();
      missionOrders = { rules: game.history.at(-1)?.rules ?? 'lethal', rivalOrders: 'avoid' };
      return go({ name: 'plan', contractId: id! });
    }
    case 'set-rules': missionOrders = { ...missionOrders, rules: value as RulesOfEngagement }; break;
    case 'set-rival': missionOrders = { ...missionOrders, rivalOrders: value as RivalOrders }; break;
    case 'set-tab':
      debriefTab = value as typeof debriefTab;
      if (screen.name === 'debrief') screen = { ...screen, instant: true };
      break;
    case 'footage-replay':
      activeFootage?.play();
      return;
    case 'set-stance': missionOrders = { ...missionOrders, parleyStance: value as ParleyStance }; break;
    case 'deploy':
      debriefTab = 'reconstruction';
      if (apply(deploy(game, id!, [...squad.values()], missionOrders))) return go({ name: 'debrief', index: game.history.length - 1, instant: false });
      break;
    case 'view-debrief':
      debriefTab = 'reconstruction';
      return go({ name: 'debrief', index: Number(index), instant: true });
    case 'skip':
      activeReplay?.toEnd();
      setToggleLabel();
      return;
    case 'replay-toggle':
      activeReplay?.toggle();
      setToggleLabel();
      return;
    case 'replay-restart':
      activeReplay?.restart();
      setToggleLabel();
      return;
    case 'replay-speed': {
      const next = el.textContent === '1×' ? 2 : el.textContent === '2×' ? 4 : 1;
      activeReplay?.setSpeed(next);
      el.textContent = `${next}×`;
      return;
    }
    case 'region':
      selectedRegion = selectedRegion === id ? null : id || null;
      if (screen.name !== 'hq') return go({ name: 'hq' });
      break;
    case 'embed':
      if (selectedRegion) apply(placeSleeper(game, id!, selectedRegion), 'Your agent has gone under.');
      break;
    case 'recall': apply(recallSleeper(game, id!), 'Your sleeper is coming home.'); break;
    case 'calyx':
      calyx = null;
      return go({ name: 'calyx' });
    case 'calyx-runner':
      calyx = { agentId: id!, reached: 0 };
      break;
    case 'calyx-push':
      if (calyx && !calyx.result) {
        const stops = calyxStops(game, calyx.agentId);
        calyx.reached++;
        const caught = stops[calyx.reached - 1]?.caught;
        if (caught || calyx.reached >= stops.length) {
          if (apply(runCalyx(game, calyx.agentId, calyx.reached))) calyx.result = caught ? 'caught' : 'banked';
        }
      }
      break;
    case 'calyx-bank':
      if (calyx && !calyx.result && apply(runCalyx(game, calyx.agentId, calyx.reached))) calyx.result = 'banked';
      break;
    default: return;
  }
  render();
});

// Map districts are SVG groups: let Enter and Space press them like buttons.
app.addEventListener('keydown', (event) => {
  const el = event.target as HTMLElement;
  if ((event.key === 'Enter' || event.key === ' ') && el.getAttribute('role') === 'button' && el.dataset.action) {
    event.preventDefault();
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
});

app.addEventListener('change', (event) => {
  const el = event.target as HTMLInputElement;
  const { action, id, drug } = el.dataset;
  if (action === 'toggle-lore') {
    game = setLore(game, el.checked);
    save();
    return render();
  }
  if (!id) return;
  const agent = game.roster.find((a) => a.id === id);
  if (!agent) return;
  if (action === 'toggle-squad') {
    if (el.checked && squad.size < MAX_SQUAD) squad.set(id, defaultOrder(agent));
    else squad.delete(id);
  } else if (action === 'dose') {
    const o = squad.get(id);
    if (o) o.dosed = el.checked;
  } else if (action === 'drug') {
    const o = squad.get(id);
    if (o) o.drugs = { ...o.drugs, [drug as keyof Drugs]: Number(el.value) };
  } else return;
  render();
});

app.addEventListener('input', (event) => {
  // Live label update while dragging a drug slider; full re-render happens on change.
  const el = event.target as HTMLInputElement;
  if (el.dataset.action === 'drug') el.nextElementSibling!.textContent = el.value;
});

// Older playable versions are listed by the deploy workflow.
fetch('./versions.json')
  .then((r) => (r.ok ? r.json() : []))
  .then((list: unknown) => {
    if (Array.isArray(list)) versions = list.filter((v): v is string => typeof v === 'string');
    if (screen.name === 'hq') render();
  })
  .catch(() => {});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

render();
