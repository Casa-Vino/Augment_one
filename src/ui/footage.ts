// Camera footage: short side-on vignettes of a mission, drawn as smoothly animated
// silhouettes and framed as recovered security-camera feeds. Scenes are picked from
// the mission's replay events, so the footage follows what actually happened.
import type { Contract, LogLine } from '../sim/types';

const W = 640;
const H = 360;
const FLOOR = 292;
const SCENE_SECONDS = 3.4;

type SceneKind = 'insertion' | 'sneak' | 'alarm' | 'takedown' | 'hack' | 'down' | 'parley' | 'blueprint' | 'exfil' | 'pursuit';

interface Scene {
  kind: SceneKind;
  caption: string;
  lethal?: boolean;
  ok?: boolean;
}

export interface FootageController {
  play(): void;
  destroy(): void;
}

/** Pick up to seven scenes from the log, in order, skipping repeats. */
export function pickScenes(log: LogLine[]): Scene[] {
  const scenes: Scene[] = [{ kind: 'insertion', caption: log[1]?.text ?? '' }];
  const seen = new Set<SceneKind>(['insertion']);
  const add = (scene: Scene) => {
    if (seen.has(scene.kind) || scenes.length >= 7) return;
    seen.add(scene.kind);
    scenes.push(scene);
  };
  for (const line of log) {
    const ev = line.ev;
    if (!ev) continue;
    if (ev.kind === 'sneak') add({ kind: 'sneak', caption: line.text });
    else if (ev.kind === 'alarm') add({ kind: 'alarm', caption: line.text });
    else if (ev.kind === 'takedown') add({ kind: 'takedown', caption: line.text, lethal: ev.lethal });
    else if (ev.kind === 'hack' && ev.ok) add({ kind: 'hack', caption: line.text });
    else if (ev.kind === 'blueprint') add({ kind: 'blueprint', caption: line.text });
    else if (ev.kind === 'down') add({ kind: 'down', caption: line.text });
    else if (ev.kind === 'rival' && (ev.event === 'talk' || ev.event === 'deal')) add({ kind: 'parley', caption: line.text });
    else if (ev.kind === 'exfil') add({ kind: ev.ok ? 'exfil' : 'pursuit', caption: line.text });
  }
  return scenes;
}

// --- Figures -------------------------------------------------------------------

type Mode = 'run' | 'walk' | 'crouch' | 'stand' | 'strike' | 'fall' | 'type' | 'vault' | 'talk';

interface Figure {
  x: number;
  mode: Mode;
  /** Seconds, for cycles. */
  t: number;
  /** 0-1 progress, for one-shot moves (strike, fall, vault). */
  p?: number;
  facing?: 1 | -1;
  color: string;
  glow?: string;
  alpha?: number;
}

const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));

function drawFigure(ctx: CanvasRenderingContext2D, f: Figure) {
  const facing = f.facing ?? 1;
  const p = f.p ?? 0;
  let hipY = FLOOR - 60;
  let lean = 0;
  let tilt = 0; // whole-body rotation about the feet, for falls
  let thighA = 0, thighB = 0, kneeA = 0, kneeB = 0, armA = 0, armB = 0, elbowA = 0, elbowB = 0;
  const w = f.t * Math.PI * 2;

  switch (f.mode) {
    case 'run': {
      const s = Math.sin(w * 1.5);
      thighA = 0.7 * s; thighB = -0.7 * s;
      kneeA = -0.9 * Math.max(0, -Math.cos(w * 1.5)) - 0.2; kneeB = -0.9 * Math.max(0, Math.cos(w * 1.5)) - 0.2;
      armA = -0.8 * s; armB = 0.8 * s; elbowA = elbowB = 1.3;
      lean = 0.28; hipY -= Math.abs(Math.cos(w * 1.5)) * 4;
      break;
    }
    case 'walk': {
      const s = Math.sin(w * 0.9);
      thighA = 0.38 * s; thighB = -0.38 * s; kneeA = -0.25 * Math.max(0, -s); kneeB = -0.25 * Math.max(0, s);
      armA = -0.35 * s; armB = 0.35 * s; elbowA = elbowB = 0.35; lean = 0.06;
      break;
    }
    case 'crouch': {
      const s = Math.sin(w * 0.8);
      hipY += 20; thighA = 0.9 + 0.3 * s; thighB = 0.9 - 0.3 * s; kneeA = kneeB = -1.9;
      armA = 0.9; armB = 0.5; elbowA = elbowB = 1.2; lean = 0.7;
      break;
    }
    case 'vault': {
      const arc = Math.sin(Math.PI * ease(p));
      hipY -= arc * 34; thighA = thighB = 1.2 * arc; kneeA = kneeB = -1.8 * arc;
      armA = armB = -0.6 - arc * 0.6; elbowA = elbowB = 0.4; lean = 0.35;
      break;
    }
    case 'strike': {
      const k = ease((p - 0.2) / 0.25) - ease((p - 0.6) / 0.3);
      thighA = 0.35 * k; thighB = -0.3 * k; kneeB = -0.4 * k;
      armA = -1.6 * k + 0.2; elbowA = 0.2; armB = 0.5; elbowB = 1.2; lean = 0.15 + 0.2 * k;
      break;
    }
    case 'fall': {
      tilt = -1.45 * ease(p);
      armA = -0.9 * ease(p); armB = 0.6; elbowA = elbowB = 0.6; kneeA = -0.4 * ease(p);
      break;
    }
    case 'type': {
      armA = armB = -1.1; elbowA = elbowB = -0.9 + Math.sin(w * 6) * 0.08; lean = 0.12;
      break;
    }
    case 'talk': {
      armA = -0.5 + Math.sin(w * 1.2) * 0.35; elbowA = -0.8; armB = 0.15; elbowB = 0.2;
      hipY += Math.sin(w * 0.6) * 0.8;
      break;
    }
    case 'stand': {
      armA = 0.1; armB = -0.05; elbowA = elbowB = 0.15; hipY += Math.sin(w * 0.5) * 0.6;
      break;
    }
  }

  const pt = (x: number, y: number, angle: number, len: number) => ({ x: x + Math.sin(angle) * len * facing, y: y + Math.cos(angle) * len });
  const hip = { x: f.x, y: hipY };
  const neck = { x: hip.x + Math.sin(lean) * 44 * facing, y: hip.y - Math.cos(lean) * 44 };
  const head = { x: neck.x + Math.sin(lean) * 12 * facing, y: neck.y - 13 };
  const shoulder = { x: neck.x - Math.sin(lean) * 4 * facing, y: neck.y + 4 };
  const kneeAP = pt(hip.x, hip.y, thighA, 31), kneeBP = pt(hip.x, hip.y, thighB, 31);
  const footA = pt(kneeAP.x, kneeAP.y, thighA + kneeA, 30), footB = pt(kneeBP.x, kneeBP.y, thighB + kneeB, 30);
  const elbowAP = pt(shoulder.x, shoulder.y, armA, 24), elbowBP = pt(shoulder.x, shoulder.y, armB, 24);
  const handA = pt(elbowAP.x, elbowAP.y, armA + elbowA * -facing * -1, 22), handB = pt(elbowBP.x, elbowBP.y, armB + elbowB * -facing * -1, 22);

  ctx.save();
  ctx.globalAlpha = f.alpha ?? 1;
  if (tilt) {
    const pivot = f.x;
    ctx.translate(pivot, FLOOR);
    ctx.rotate(tilt * facing);
    ctx.translate(-pivot, -FLOOR);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (f.glow) {
    ctx.shadowColor = f.glow;
    ctx.shadowBlur = 8;
  }
  const limb = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }, width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.stroke();
  };
  const back = shade(f.color, -0.35);
  limb(hip, kneeBP, footB, 10, back);
  limb(shoulder, elbowBP, handB, 7, back);
  ctx.strokeStyle = f.color;
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(hip.x, hip.y);
  ctx.lineTo(neck.x, neck.y);
  ctx.stroke();
  ctx.fillStyle = f.color;
  ctx.beginPath();
  ctx.arc(head.x, head.y, 9, 0, Math.PI * 2);
  ctx.fill();
  limb(hip, kneeAP, footA, 10, f.color);
  limb(shoulder, elbowAP, handA, 7, f.color);
  ctx.restore();
}

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v + (amount < 0 ? v * amount : (255 - v) * amount))));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

// --- Sets ------------------------------------------------------------------------

function corridor(ctx: CanvasRenderingContext2D, scroll: number, red: number) {
  ctx.fillStyle = '#14110d';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1b1712';
  ctx.fillRect(0, 70, W, FLOOR - 70);
  // Wall panels and doors scrolling past.
  for (let i = -1; i < 7; i++) {
    const x = ((i * 130 - scroll) % 910 + 910) % 910 - 130;
    ctx.strokeStyle = '#2a241b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 70);
    ctx.lineTo(x, FLOOR);
    ctx.stroke();
    if (i % 3 === 0) {
      ctx.fillStyle = '#100e0b';
      ctx.fillRect(x + 30, 140, 60, FLOOR - 140);
      ctx.fillStyle = '#e9a23b';
      ctx.fillRect(x + 80, 200, 4, 10);
    }
  }
  // Ceiling lamps and their pools of light.
  for (let i = -1; i < 5; i++) {
    const x = ((i * 210 - scroll * 0.9) % 1050 + 1050) % 1050 - 120;
    const g = ctx.createLinearGradient(0, 70, 0, FLOOR);
    g.addColorStop(0, red ? `rgba(226,87,76,${0.18 + 0.12 * red})` : 'rgba(233,162,59,0.16)');
    g.addColorStop(1, 'rgba(233,162,59,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 10, 72);
    ctx.lineTo(x + 10, 72);
    ctx.lineTo(x + 70, FLOOR);
    ctx.lineTo(x - 70, FLOOR);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = red ? '#e2574c' : '#e9a23b';
    ctx.fillRect(x - 12, 68, 24, 4);
  }
  ctx.fillStyle = '#0c0b09';
  ctx.fillRect(0, FLOOR, W, H - FLOOR);
  ctx.strokeStyle = '#3a3222';
  ctx.beginPath();
  ctx.moveTo(0, FLOOR);
  ctx.lineTo(W, FLOOR);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const x = ((i * 70 - scroll * 1.4) % 840 + 840) % 840 - 60;
    ctx.strokeStyle = 'rgba(233,162,59,0.06)';
    ctx.beginPath();
    ctx.moveTo(x, FLOOR + 4);
    ctx.lineTo(x - 40, H);
    ctx.stroke();
  }
}

function street(ctx: CanvasRenderingContext2D, scroll: number) {
  ctx.fillStyle = '#0d0c0a';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 9; i++) {
    const x = ((i * 90 - scroll * 0.3) % 810 + 810) % 810 - 90;
    const h = 90 + ((i * 53) % 110);
    ctx.fillStyle = '#16130f';
    ctx.fillRect(x, FLOOR - 40 - h, 70, h);
    ctx.fillStyle = 'rgba(233,162,59,0.55)';
    for (let k = 0; k < 6; k++) if ((i + k) % 3 === 0) ctx.fillRect(x + 10 + (k % 3) * 18, FLOOR - 30 - h + 14 + Math.floor(k / 3) * 22, 6, 4);
  }
  ctx.fillStyle = '#1a1712';
  ctx.fillRect(0, FLOOR - 40, W, 40);
  ctx.fillStyle = '#0b0a08';
  ctx.fillRect(0, FLOOR, W, H - FLOOR);
  ctx.strokeStyle = 'rgba(233,162,59,0.25)';
  ctx.setLineDash([24, 18]);
  ctx.beginPath();
  ctx.moveTo(-scroll % 42, FLOOR + 30);
  ctx.lineTo(W, FLOOR + 30);
  ctx.stroke();
  ctx.setLineDash([]);
}

function van(ctx: CanvasRenderingContext2D, x: number) {
  ctx.fillStyle = '#26211a';
  ctx.fillRect(x, FLOOR - 58, 130, 50);
  ctx.fillRect(x + 100, FLOOR - 44, 44, 36);
  ctx.fillStyle = '#0b0a08';
  ctx.beginPath();
  ctx.arc(x + 28, FLOOR - 6, 11, 0, Math.PI * 2);
  ctx.arc(x + 112, FLOOR - 6, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e9a23b';
  ctx.fillRect(x + 138, FLOOR - 36, 6, 5);
}

const AGENT = '#2c2620';
const AGENT_GLOW = 'rgba(233,162,59,0.75)';
const GUARD = '#3a2422';
const RIVAL = '#2f2440';

// --- Scenes -----------------------------------------------------------------------

function drawScene(ctx: CanvasRenderingContext2D, scene: Scene, t: number) {
  const k = t / SCENE_SECONDS;
  switch (scene.kind) {
    case 'insertion': {
      corridor(ctx, t * 40, 0);
      const x = -40 + k * 720;
      ctx.fillStyle = '#3a3222';
      ctx.fillRect(300, FLOOR - 26, 70, 26);
      const vault = x > 270 && x < 380;
      drawFigure(ctx, { x, mode: vault ? 'vault' : 'run', t, p: (x - 270) / 110, color: AGENT, glow: AGENT_GLOW });
      break;
    }
    case 'sneak': {
      corridor(ctx, 0, 0);
      const sweep = Math.sin(t * 1.4) * 0.5;
      ctx.fillStyle = 'rgba(236,230,218,0.07)';
      ctx.beginPath();
      ctx.moveTo(430, 86);
      ctx.lineTo(430 + Math.sin(sweep - 0.25) * 260, 86 + Math.cos(sweep - 0.25) * 230);
      ctx.lineTo(430 + Math.sin(sweep + 0.25) * 260, 86 + Math.cos(sweep + 0.25) * 230);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3a3222';
      ctx.fillRect(420, 76, 22, 12);
      ctx.fillStyle = '#e2574c';
      ctx.fillRect(438, 80, 3, 3);
      drawFigure(ctx, { x: 70 + k * 480, mode: 'crouch', t, color: AGENT, glow: AGENT_GLOW, alpha: 0.85 });
      break;
    }
    case 'alarm': {
      const strobe = (Math.sin(t * 9) + 1) / 2;
      corridor(ctx, t * 70, strobe);
      drawFigure(ctx, { x: 120 + k * 420, mode: 'run', t: t * 1.2, color: AGENT, glow: AGENT_GLOW });
      ctx.fillStyle = `rgba(226,87,76,${0.08 + strobe * 0.12})`;
      ctx.fillRect(0, 0, W, H);
      break;
    }
    case 'takedown': {
      corridor(ctx, 0, 0);
      const strike = (t - 1.4) / 0.9;
      const ax = Math.min(380, 60 + t * 230);
      const guardDown = (t - 1.8) / 0.8;
      drawFigure(ctx, { x: 470, mode: guardDown > 0 ? 'fall' : 'stand', t, p: guardDown, facing: -1, color: GUARD });
      drawFigure(ctx, { x: ax, mode: strike > 0 && strike < 1.3 ? 'strike' : ax < 380 ? 'walk' : 'stand', t, p: strike, color: AGENT, glow: AGENT_GLOW });
      if (strike > 0.25 && strike < 0.6) {
        if (scene.lethal) {
          ctx.fillStyle = 'rgba(255,192,97,0.85)';
          ctx.beginPath();
          ctx.arc(440, FLOOR - 92, 10 + Math.random() * 6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = '#5fb3c9';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(420, FLOOR - 95);
          for (let i = 0; i < 5; i++) ctx.lineTo(425 + i * 8, FLOOR - 95 + (i % 2 ? -10 : 8));
          ctx.stroke();
        }
      }
      break;
    }
    case 'hack':
    case 'blueprint': {
      corridor(ctx, 0, 0);
      ctx.fillStyle = '#100e0b';
      ctx.fillRect(360, FLOOR - 120, 70, 120);
      const done = k > 0.75;
      ctx.fillStyle = done ? (scene.kind === 'blueprint' ? '#e9a23b' : '#7cc68a') : '#5fb3c9';
      ctx.globalAlpha = 0.85;
      ctx.fillRect(368, FLOOR - 112, 54, 40);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0b0a08';
      for (let r = 0; r < 5; r++) {
        const len = 10 + ((r * 13 + Math.floor(t * 12)) % 34);
        ctx.fillRect(372, FLOOR - 108 + r * 7, len, 3);
      }
      drawFigure(ctx, { x: 330, mode: 'type', t, color: AGENT, glow: AGENT_GLOW });
      if (done && scene.kind === 'blueprint') {
        ctx.strokeStyle = 'rgba(233,162,59,0.8)';
        ctx.lineWidth = 1;
        ctx.strokeRect(460, 110, 110, 80);
        ctx.beginPath();
        ctx.moveTo(470, 170);
        ctx.lineTo(500, 130);
        ctx.lineTo(530, 160);
        ctx.lineTo(560, 120);
        ctx.stroke();
      }
      break;
    }
    case 'down': {
      corridor(ctx, t < 1.2 ? t * 50 : 60, 0.4);
      const hit = (t - 1.2) / 0.9;
      drawFigure(ctx, { x: 200 + Math.min(t, 1.2) * 120, mode: hit > 0 ? 'fall' : 'run', t, p: hit, color: AGENT, glow: AGENT_GLOW });
      if (hit > 0 && hit < 0.25) {
        ctx.fillStyle = 'rgba(226,87,76,0.25)';
        ctx.fillRect(0, 0, W, H);
      }
      break;
    }
    case 'parley': {
      corridor(ctx, 0, 0);
      drawFigure(ctx, { x: 240, mode: k < 0.5 ? 'talk' : 'stand', t, color: AGENT, glow: AGENT_GLOW });
      drawFigure(ctx, { x: 410, mode: k >= 0.5 ? 'talk' : 'stand', t: t + 0.4, facing: -1, color: RIVAL, glow: 'rgba(192,138,240,0.6)' });
      const speaker = k < 0.5 ? 240 : 410;
      ctx.fillStyle = k < 0.5 ? 'rgba(233,162,59,0.8)' : 'rgba(192,138,240,0.8)';
      for (let i = 0; i < 3; i++) {
        const len = 30 + ((i * 17 + Math.floor(t * 3)) % 30);
        ctx.fillRect(speaker - 30, 120 + i * 10, len, 4);
      }
      break;
    }
    case 'exfil': {
      street(ctx, 0);
      const drive = Math.max(0, t - 2.2);
      van(ctx, 430 + drive * drive * 160);
      if (t < 2.1) drawFigure(ctx, { x: 60 + Math.min(1, t / 2) * 380, mode: 'run', t, color: AGENT, glow: AGENT_GLOW });
      break;
    }
    case 'pursuit': {
      street(ctx, t * 90);
      drawFigure(ctx, { x: 380, mode: 'run', t, color: AGENT, glow: AGENT_GLOW });
      drawFigure(ctx, { x: 150 + Math.sin(t) * 10, mode: 'run', t: t + 0.3, color: GUARD });
      drawFigure(ctx, { x: 80, mode: 'run', t: t + 0.6, color: GUARD });
      if (Math.floor(t * 5) % 3 === 0) {
        ctx.fillStyle = 'rgba(255,192,97,0.8)';
        ctx.beginPath();
        ctx.arc(185, FLOOR - 92, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }
}

/** Camera framing: letterbox, scanlines, grain, feed label and timestamp. */
function frameOverlay(ctx: CanvasRenderingContext2D, camera: number, site: string, t: number, total: number) {
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.9);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 60; i++) ctx.fillRect(Math.random() * W, Math.random() * H, 2, 1);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, 26);
  ctx.fillRect(0, H - 26, W, 26);
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#c9bfae';
  ctx.fillText(`CAM ${String(camera).padStart(2, '0')} · ${site.toUpperCase().slice(0, 44)}`, 12, 17);
  const secs = Math.floor(t);
  ctx.fillText(`02:${String(14 + Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`, W - 78, 17);
  ctx.fillStyle = Math.floor(t * 2) % 2 ? '#e2574c' : '#5a2420';
  ctx.beginPath();
  ctx.arc(W - 92, 13, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e9a23b';
  ctx.fillRect(12, H - 14, (W - 24) * Math.min(1, t / total), 2);
}

export function mountFootage(canvas: HTMLCanvasElement, contract: Contract, log: LogLine[], onCaption: (text: string) => void): FootageController {
  const ctx = canvas.getContext('2d')!;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const scenes = pickScenes(log);
  const total = scenes.length * SCENE_SECONDS;
  let start = performance.now();
  let raf = 0;
  let lastScene = -1;
  const site = contract.target.split(' in ').at(-1) ?? contract.target;

  function frame(now: number) {
    const t = (now - start) / 1000;
    const index = Math.min(scenes.length - 1, Math.floor(t / SCENE_SECONDS));
    const local = Math.min(SCENE_SECONDS, t - index * SCENE_SECONDS);
    if (index !== lastScene) {
      lastScene = index;
      onCaption(scenes[index].caption);
    }
    ctx.save();
    drawScene(ctx, scenes[index], local);
    ctx.restore();
    // A brief cut to static between feeds.
    if (local < 0.18 && index > 0) {
      ctx.fillStyle = 'rgba(20,18,15,0.9)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let i = 0; i < 400; i++) ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2);
    }
    frameOverlay(ctx, 3 + index * 2, site, t, total);
    if (t >= total) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, H / 2 - 20, W, 40);
      ctx.fillStyle = '#ece6da';
      ctx.font = '700 18px Rajdhani, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('END OF RECOVERED FOOTAGE', W / 2, H / 2 + 6);
      ctx.textAlign = 'left';
      return;
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return {
    play() {
      cancelAnimationFrame(raf);
      start = performance.now();
      lastScene = -1;
      raf = requestAnimationFrame(frame);
    },
    destroy() {
      cancelAnimationFrame(raf);
    },
  };
}
