// The sky behind the tutor: the portfolio's painted town, seen from a balloon that climbs as you work.
// It uses ../world and ../outfits and changes nothing there. If any of it is missing, the page shows a plain sky.
import { World } from '../world/world.js';
import { QUAD_VS } from '../world/shaders.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const along = (pts, x) => { let i = 1; while (i < pts.length - 1 && x > pts[i][0]) i++; const [a, b] = [pts[i - 1], pts[i]]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); };
// lift (minutes of work) -> how far the town has sunk, and which of the four skies we are in
const SINK = [[0, 0], [9, .42], [22, 1.2], [39, 2.1], [60, 3.6], [85, 5.4], [114, 8], [165, 12], [400, 30]];
const SKY = [[0, 0], [15, .06], [39, .62], [60, 1], [85, 1.3], [114, 2], [147, 2.7], [165, 3]];
const HIGH = { // above the clouds, the stratosphere, space
  day: { top: ['#0b3fae', '#081c66', '#01030d'], mid: ['#2f86e8', '#1f55ba', '#050b28'], low: ['#c4ecff', '#86c8fb', '#0e2766'], haze: ['#e8f6ff', '#9fd2ff', '#1c3c86'], lit: ['#ffffff', '#eaf4ff', '#9cb8ea'], shade: ['#b5d2f6', '#8fb4ea', '#41609f'], deep: ['#7ba6e4', '#4c79c4', '#1d2f66'], stars: [0, .3, 1] },
  gold: { top: ['#4347b4', '#1a1c68', '#02030f'], mid: ['#d586b4', '#5a4fae', '#0a0c2e'], low: ['#ffdca6', '#ff9f84', '#3a2a70'], haze: ['#ffe0c0', '#e79ab4', '#3a2f78'], lit: ['#fff1da', '#ffd3c4', '#a99ad8'], shade: ['#efb0b8', '#b48ac6', '#5a4f98'], deep: ['#a986c8', '#6a5cae', '#2a2560'], stars: [0, .5, 1] },
  night: { top: ['#050a28', '#03061c', '#000107'], mid: ['#13216a', '#0b1648', '#030720'], low: ['#3353ae', '#2546a0', '#0b1c52'], haze: ['#3f5cae', '#2c4694', '#142a66'], lit: ['#a9bdf2', '#93a9e6', '#7f97da'], shade: ['#5a70b8', '#46599e', '#33447f'], deep: ['#2f4186', '#25346e', '#182450'], stars: [1, 1, 1] }
};
const FLAT = { tower: [0, 0, 0], rain: [0, 0, 0], wet: [0, 0, 0], mist: [0, 0, 0], streaks: [.7, .3, 0], sunPower: [.5, .4, 0], kite: [0, 0, 0], lanterns: [.3, 0, 0] };

const EARTH = `#version 300 es
precision highp float; in vec2 q; out vec4 o;
uniform sampler2D noise; uniform float aspect, time, k;
float n(vec2 p){ return texture(noise, p).r; }
void main(){
  vec2 p = vec2((q.x - .5) * aspect, q.y); float R = 2.6, d = length(p - vec2(0., -R + .30 * k)) - R, up = max(d, 0.);
  float ground = smoothstep(.002, -.002, d);
  vec2 s = vec2(p.x * .35 + time * .0012, (p.y - .3 * k) * .9 + p.x * p.x * .16);
  float c = n(s) * .55 + n(s * 2.3 + .3) * .3 + n(s * 5.1) * .15;
  vec3 sea = mix(vec3(.03, .12, .34), vec3(.10, .36, .70), smoothstep(-.32, 0., d));
  sea = mix(sea, vec3(.92, .97, 1.), smoothstep(.50, .66, c) * .85) + vec3(.35, .65, 1.) * exp(d * 26.) * .7;
  vec3 air = vec3(.22, .55, 1.) * (exp(-up * 9.) * .75 + exp(-up * 2.6) * .22) + vec3(.75, .93, 1.) * exp(-up * 60.) * .9;
  float x = p.x * .55 + sin(p.x * 2.1 + time * .05) * .05, w = pow(n(vec2(x + time * .004, .21)), 2.) * 1.9, ray = .55 + .75 * n(vec2(x * 5. + time * .01, .63));
  float h = up - .07 - .09 * n(vec2(x * 1.7, .4 + time * .003)), a = smoothstep(0., .035, h) * exp(-max(h, 0.) * 5.5) * w * ray;
  vec3 aurora = mix(vec3(.15, 1., .62), vec3(.62, .28, 1.), smoothstep(.04, .38, h)) * a * smoothstep(.55, 1., k);
  o = vec4((sea * ground + (air + aurora) * (1. - ground)) * k, ground * k);
}`;

class Flight extends World {
  constructor(canvas, o) { super(canvas, o); this.f = this.goal = 0; this.rush = 1.1; this.scroll = { top: 99, end: 0, day: 0 }; this.look = { ...this.scroll }; }
  async init(o) { await super.init(o); this.p.earth = this.program(QUAD_VS, EARTH); }
  place() { this.scroll.end = along(SINK, this.f); this.scroll.day = along(SKY, this.f); }
  frame(now) { const dt = Math.min(.05, (now - (this.last || now)) / 1000); this.f += (this.goal - this.f) * (1 - Math.exp(-dt * this.rush)); this.place(); super.frame(now); }
  quad(prog, x, y, w, h, vals = {}, opt) {
    if (prog === this.p.cloud) { const thin = 1 - smooth(1.7, 2.7, this.look.day); if (thin <= 0) return; vals = { ...vals, alpha: (vals.alpha ?? 1) * thin }; }
    super.quad(prog, x, y, w, h, vals, opt);
  }
  draw() { super.draw(); const k = smooth(1.7, 3, this.look.day); if (k > 0 && this.p.earth) this.full(this.p.earth, { noise: this.tex.soft, aspect: this.aspect, time: this.time, k }); }
}

const root = document.documentElement, reduced = matchMedia('(prefers-reduced-motion:reduce)');
const calm = () => S.cfg.still || reduced.matches;
const world = new Flight(document.querySelector('.world canvas'), { art: '../world/art/' });
const WEATHER = ['summer', 'monsoon', 'festival', 'winter'], files = {};
let dressed = '';

async function outfit() {
  const h = new Date().getHours(), night = root.dataset.theme === 'night', day = Math.floor((Date.now() / 6e4 - new Date().getTimezoneOffset()) / 1440);
  const id = WEATHER.includes(S.cfg.weather) ? S.cfg.weather : WEATHER[(day + 2) % 4]; // a new one each day
  const hour = night ? (h > 16 && h < 19 ? 2 : 3) : [5, 6, 16, 17].includes(h) ? 1 : 0, high = { ...FLAT, ...(night ? HIGH.night : hour ? HIGH.gold : HIGH.day) };
  const o = files[id] ??= await (await fetch(`../outfits/${id}.json`)).json(), pick = v => Array.isArray(v) ? v[hour] : v;
  root.style.setProperty('--still', `url(../world/art/still-${o.still || id}.webp)`);
  const w = Object.fromEntries(Object.entries(o.world).map(([k, v]) => [k, [pick(v), ...(high[k] || Array(3).fill(pick(v)))]]));
  w.fire = [0, 0, 0, 0]; // fireworks are kept for solved problems
  return { ...o, world: w, key: id + hour };
}
window.sky = {
  world,
  go(lift, rush = 1.1) { world.goal = lift; world.rush = rush; if (calm() && world.ready) { world.f = lift; world.place(); world.settle(); } },
  async dress() { if (!world.ready) return; const o = await outfit(); if (o.key !== dressed) { dressed = o.key; await world.setOutfit(o); if (calm()) setTimeout(() => { world.change = world.wipe = 1; world.settle(); }, 50); } },
  still() { if (!world.ready) return; if (calm()) { world.stop(); sky.go(world.goal); } else world.start(); },
  party() { if (calm() || !world.ready) return; for (let i = 0; i < 14; i++) setTimeout(() => world.burst((Math.random() - .5) * world.aspect * .95, .45 + Math.random() * .5), i * 260); }
};
try {
  const o = await outfit(); dressed = o.key;
  world.goal = world.f = flight().lift; world.place(); world.look = { ...world.scroll };
  if (calm() || world.f > 3 || location.hash.length > 7) world.intro = 1;
  await world.init(o); root.classList.add('lit');
  sky.still();
  addEventListener('resize', () => { clearTimeout(world.rs); world.rs = setTimeout(() => { world.resize(); if (calm()) world.settle(); }, 90); });
  addEventListener('pointermove', e => world.point(e.clientX, e.clientY), { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) world.stop(); else sky.still(); });
  document.addEventListener('pointerdown', e => { if (e.target.matches('html,body,main,.hall,.desk,aside')) world.poke(e.clientX, e.clientY); });
  world.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); world.stop(); world.ready = false; root.classList.remove('lit'); });
  world.canvas.addEventListener('webglcontextrestored', async () => { world.tex = {}; await world.init(world.outfit); root.classList.add('lit'); sky.still(); });
  setInterval(() => sky.dress(), 6e5); // the light changes with the hour
} catch (e) { console.warn('The painted sky could not start.', e); }
