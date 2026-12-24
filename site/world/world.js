// The world behind the page: a painted rooftop town that lives through one day as you scroll.
// No libraries. Everything here is WebGL2; without it the page falls back to a still painting.
import * as SH from './shaders.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------- colour: outfits are blended in OKLab so no hour of the day goes muddy ---------- */
const toLin = c => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
const toGam = c => (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055);
function lab(hex) {
  const [r, g, b] = [1, 3, 5].map(i => toLin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .7936177850 * m - .0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .8086757660 * s];
}
function rgb([L, a, b]) {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.2914855480 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.7076147010 * s].map(c => toGam(clamp(c)));
}
const isHex = v => typeof v === 'string' && v[0] === '#';
/** One outfit file -> { key: [4 stops] }, colours already in OKLab. */
function readOutfit(o) {
  const out = {};
  for (const [k, v] of Object.entries(o.world)) out[k] = (Array.isArray(v) ? v : [v, v, v, v]).map(x => (isHex(x) ? lab(x) : x));
  return out;
}
function sample(p, t) {
  const i = Math.min(2, Math.floor(t)), k = smooth(0, 1, t - i), out = {};
  for (const [key, v] of Object.entries(p)) out[key] = typeof v[0] === 'number' ? mix(v[i], v[i + 1], k) : v[i].map((c, n) => mix(c, v[i + 1][n], k));
  return out;
}
function blend(a, b, k) {
  const out = {};
  for (const key of Object.keys(b)) { const x = a[key] ?? b[key], y = b[key]; out[key] = typeof y === 'number' ? mix(x, y, k) : y.map((c, n) => mix(x[n], c, k)); }
  return out;
}

/* ---------- where each painting hangs: u from the middle, v from the bottom, in window heights ---------- */
const LAYERS = { far: [-1.35, .20, 2.7, .25, .50], mid: [-1.35, .06, 2.7, .44, .62], near: [-1.35, -.06, 2.7, .76, 1], wash: [-.62, .06, .84, .25, 1] };
const TRAIN = { w: 61.7 * 1.4 / 81.6, h: 5.8 * 1.4 / 81.6, v: .30 + (1.65 - 2.65) * 1.4 / 81.6 };
const POLE = { u: -.766, v: [.654, .5955] };
const WIRES = [
  [POLE.u - .095, POLE.v[0], 1.75, 1.30, .17], [POLE.u - .046, POLE.v[0], 1.85, 1.22, .17], [POLE.u + .046, POLE.v[0], 1.95, 1.14, .17], [POLE.u + .095, POLE.v[0], 2.05, 1.06, .17],
  [POLE.u - .078, POLE.v[1], 1.9, .90, .13], [POLE.u + .078, POLE.v[1], 2.0, .82, .13],
  [POLE.u - .095, POLE.v[0], -2.1, .98, .06], [POLE.u + .046, POLE.v[0], -2.2, .90, .06], [POLE.u - .078, POLE.v[1], -2.2, .80, .05]
];
const wireAt = (w, t) => [mix(w[0], w[2], t), mix(w[1], w[3], t) - w[4] * 4 * t * (1 - t)];
const SKY_CLOUDS = [ // map, u, v, width, depth, flip, speed
  ['cumB', -.98, 1.16, .46, .20, 0, .0016], ['cumC', .62, 1.02, .30, .24, 1, .0022], ['cumA', -.62, 1.42, .80, .26, 0, .0018],
  ['cumB', .34, 1.70, .62, .30, 1, .0026], ['cumC', -1.02, 1.92, .40, .28, 0, .0030], ['cumA', .30, 2.22, .92, .34, 1, .0020], ['cumB', -.86, 2.42, .70, .32, 0, .0024]
];
const PERIOD = 1.9;
const STUDENT = { u: .42, v: .2785, h: .2315 * 1130 / 900, ratio: 500 / 1130 };

export class World {
  constructor(canvas, { art = './world/art/', still = false } = {}) {
    this.canvas = canvas; this.art = art; this.still = still;
    this.scroll = { top: 0, end: 9, day: 0 }; this.look = { ...this.scroll };
    this.pan = { x: 0, y: 0, tx: 0, ty: 0 }; this.pointer = null;
    this.intro = still ? 1 : 0; this.wipe = 1; this.change = 1; this.time = 7; this.night = 0;
    this.tex = {}; this.sparks = []; this.lanterns = []; this.flash = 0; this.shoot = -4;
    this.quality = 1; this.slow = 0; this.good = 0; this.trust = 11; this.beats = []; this.catJump = 0;
  }

  async init(outfit) {
    const gl = this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: this.still });
    if (!gl) throw new Error('no webgl2');
    const small = Math.min(innerWidth, innerHeight) < 700 || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096;
    // Phones get half-size clouds and light maps, and half-size paint too when the screen or the connection would not show the difference.
    const thin = /2g|3g/.test(navigator.connection?.effectiveType || ''), half = small ? '-s' : '', paint = thin || (small && devicePixelRatio * innerHeight < 1700) ? '-s' : '';
    this.maxDpr = small ? 1.6 : 1.75;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const P = (fs, vs = SH.QUAD_VS) => this.program(vs, fs);
    this.p = { sky: P(SH.SKY_FS), cloud: P(SH.CLOUD_FS), ground: P(SH.GROUND_FS), far: P(SH.FAR_FS), sprite: P(SH.SPRITE_FS), title: P(SH.TITLE_FS), rain: P(SH.RAIN_FS), mist: P(SH.MIST_FS), glare: P(SH.GLARE_FS), line: P(SH.LINE_FS, SH.LINE_VS), spark: P(SH.SPARK_FS, SH.SPARK_VS) };
    this.quadBuf = this.buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    this.noise(); this.wires();
    this.lineBuf = gl.createBuffer(); this.sparkBuf = gl.createBuffer();
    this.birds = [[2, .20], [2, .225], [4, .30], [5, .165], [1, .285], [3, .42]].map(([w, t], i) => ({ w, t, home: true, x: 0, y: 0, vx: 0, vy: 0, wait: 0, flap: i * 1.7, dir: i % 3 ? 1 : -1 }));
    this.kite = { x: .1, y: .8, vx: 0, vy: 0, a: 0 };
    this.w = 0; this.setOutfit(outfit, true); this.resize();
    const load = (n, f) => this.texture(n, `${this.art}${f}.webp`), layer = (n, kinds) => kinds.map(k => load(n + k.toUpperCase(), `${n}-${k}${k === 'a' ? paint : half || paint}`));
    await Promise.all([
      ...['tower', 'bank', 'cumA', 'cumB', 'cumC'].map(n => load(n, `cloud-${n}${half || paint}`)), load('farA', 'far-a' + (half || paint)),
      ...layer('near', ['a', 'l', 'g']), ...layer('mid', ['a', 'l', 'g']), ...layer('train', ['a', 'l', 'g']), ...layer('wash', ['a', 'l']),
      load('bits', 'bits'), this.wear(outfit.student)
    ]);
    this.tex.student = this.tex['student-' + outfit.student]; this.tex.before = this.tex.student;
    this.ready = true;
  }

  /* ---------- small WebGL helpers ---------- */
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, a = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const x = gl.getActiveUniform(p, i); u[x.name] = [gl.getUniformLocation(p, x.name), x.type]; }
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) { const x = gl.getActiveAttrib(p, i); a[x.name] = gl.getAttribLocation(p, x.name); }
    return { p, u, a };
  }
  buffer(data, usage) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW); return b; }
  use(prog, vals) {
    const gl = this.gl; gl.useProgram(prog.p); let unit = 0;
    for (const [k, v] of Object.entries(vals)) {
      const u = prog.u[k]; if (!u) continue; const [loc, type] = u;
      if (type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v); gl.uniform1i(loc, unit++); }
      else if (type === gl.FLOAT) gl.uniform1f(loc, v);
      else gl[`uniform${v.length}fv`](loc, v);
    }
  }
  /** Draw one rectangle. x, y = lower left corner in window heights, x measured from the middle. */
  quad(prog, x, y, w, h, vals = {}, { uv = [0, 1, 1, -1], rot = 0, pivot = [.5, .5] } = {}) {
    const gl = this.gl, k = 2 / this.aspect;
    if (x * k > 1 || (x + w) * k < -1 || y > 1 || y + h < 0) return;
    this.use(prog, { ...vals, box: [x * k, y * 2 - 1, w * k, h * 2], uvBox: uv, spin: [Math.cos(rot), Math.sin(rot), this.aspect], pivot });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf); gl.enableVertexAttribArray(prog.a.p); gl.vertexAttribPointer(prog.a.p, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  full(prog, vals) { this.quad(prog, -this.aspect / 2, 0, this.aspect, 1, vals); }
  noise() {
    const gl = this.gl, n = 256, d = new Uint8Array(n * n * 4); let s = 1234567;
    for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; d[i] = s >>> 24; }
    const t = this.tex.noise = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); // repeats by default
    // soft noise for clouds and brush marks: the same grid, smoothly enlarged
    const m = 32, src = d, big = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) {
      let v = 0, amp = .55;
      for (let o = 0; o < 4; o++) {
        const g = 8 << o, fx = x / n * g, fy = y / n * g, xi = fx | 0, yi = fy | 0, a = fx - xi, b = fy - yi, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b);
        const at = (i, j) => src[(((j % g) * 71 + o * 13 + 3) % n * n + ((i % g) * 37 + c * 11 + o * 29) % n) * 4 + c] / 255;
        v += amp * mix(mix(at(xi, yi), at(xi + 1, yi), u), mix(at(xi, yi + 1), at(xi + 1, yi + 1), u), w); amp *= .5;
      }
      big[(y * n + x) * 4 + c] = clamp((v / 1.03 - .5) * 1.55 + .5) * 255;
    }
    const f = this.tex.soft = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, f);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, big); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  async texture(name, src) {
    if (this.tex[name]) return this.tex[name];
    const img = new Image(); img.decoding = 'async'; img.src = src; await img.decode();
    return (this.tex[name] = this.upload(img));
  }
  upload(img, old) {
    const gl = this.gl, t = old || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  wear(name) { return this.texture('student-' + name, `${this.art}student-${name}.webp`); }

  /* ---------- controls used by the page ---------- */
  resize() {
    const r = this.canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, this.maxDpr) * this.quality, w = r.width || innerWidth, h = r.height || innerHeight;
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.aspect = w / h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const a = this.aspect; this.zoom = Math.max(a / 2.62, mix(.80, 1, smooth(.5, 1.25, a)));
    this.focus = STUDENT.u - (a > 1.05 ? mix(.60, .47, smooth(1.05, 1.7, a)) : mix(.40, .60, smooth(.46, 1.05, a))) * a / 2 / this.zoom;
    this.tall = 1 - smooth(.75, 1.25, a);
    if (this.titleSpec) this.setTitle(this.titleSpec);
    if (this.ready && !this.still) this.draw(); // a canvas goes black when its size changes, so paint it again before anyone sees that
  }
  /** What one whole frame really costs, in milliseconds: paint it and wait until the graphics card is done. */
  cost() {
    const gl = this.gl, px = new Uint8Array(4), took = [];
    for (let i = 0; i < 3; i++) { const t = performance.now(); this.draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); took.push(performance.now() - t); }
    return Math.min(...took);
  }
  /** Gets the time between two screen refreshes. If they come too slowly and the painting is the reason, it is painted with fewer pixels. */
  pace(ms) {
    if (this.time < this.trust || ms > 400) return;
    this.beats.push(ms); const n = this.beats.length; if (n < 40 && (n < 8 || this.beats.reduce((a, b) => a + b) < 900)) return;
    const late = this.beats.sort((a, b) => a - b)[n >> 1] > 24; this.beats = [];
    this.slow = late ? this.slow + 1 : 0; this.good = late ? 0 : this.good + 1;
    if (this.slow > 1 && this.quality > .5) {
      const took = this.cost(); this.slow = 0;
      if (took < 13) this.trust = this.time + 30; // a battery saver or another program is holding the screen back, and fewer pixels would not help
      else { this.quality -= took > 40 && this.quality > .7 ? .34 : .17; this.resize(); }
    } else if (this.good > 11 && this.quality < 1) { this.good = 0; if (this.cost() / this.quality ** 2 < 11) { this.quality = 1; this.resize(); } } // it was only a rough moment
  }
  async setOutfit(o, now) {
    const next = readOutfit(o);
    if (now || !this.ready) { this.palA = this.palB = next; this.outfit = o; this.change = 1; return; }
    const from = this.palA, k = this.change; // keep whatever is on screen as the starting point
    this.palA = Object.fromEntries(Object.keys(next).map(key => [key, next[key].map((_, i) => { const a = (from[key] || next[key])[i], b = (this.palB[key] || next[key])[i]; return typeof b === 'number' ? mix(a, b, k) : b.map((c, n) => mix(a[n], c, k)); })]));
    this.palB = next; this.outfit = o; this.change = 0;
    await this.wear(o.student);
    if (this.outfit !== o) return;
    this.tex.before = this.tex.student; this.tex.student = this.tex['student-' + o.student]; this.wipe = 0; this.lanterns.length = 0;
    if (this.still) { this.change = 1; this.wipe = 1; this.palA = next; this.draw(); }
  }
  /** lines: [{ text, x, y }] in css px relative to rect; rect: position on the page in css px */
  setTitle(spec) {
    this.titleSpec = spec; if (!spec || !this.gl) return;
    const { rect, lines, font, size, spacing = 0 } = spec, pad = size * .5, k = Math.min(2, Math.max(1, this.dpr)), c = document.createElement('canvas');
    c.width = Math.min(2400, Math.ceil((rect.w + pad * 2) * k)); c.height = Math.ceil((rect.h + pad * 2) * k);
    const s = c.width / (rect.w + pad * 2), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.scale(s, s); x.fillStyle = '#fff'; x.font = font; x.textBaseline = 'alphabetic';
    if ('letterSpacing' in x) x.letterSpacing = spacing + 'px';
    for (const l of lines) x.fillText(l.text, pad + l.x, pad + l.y);
    this.tex.title = this.upload(c, this.tex.title);
    this.title = { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: c.height / s };
  }
  setScroll(top, end, day) { this.awake = performance.now(); this.scroll.top = top / this.h; this.scroll.end = end / this.h; this.scroll.day = day; }
  point(x, y) { this.awake = performance.now(); this.pointer = { x: (x / this.w - .5) * this.aspect, y: 1 - y / this.h, t: this.time }; this.pan.tx = x / this.w - .5; this.pan.ty = y / this.h - .5; }
  /** Things on the terrace that react to a click. Returns what was hit. */
  poke(x, y) {
    const p = { x: (x / this.w - .5) * this.aspect, y: 1 - y / this.h }, s = this.spot(STUDENT.u, STUDENT.v, 1);
    if (this.birds.some(b => b.home && Math.hypot(b.sx - p.x, b.sy - p.y) < .06)) { this.scatter(); return 'crows'; }
    if (Math.abs(p.x - s.x) < .06 && p.y > s.y && p.y < s.y + .26 * this.zoom) { this.flash = 1; return 'student'; }
    const c = this.spot(.335, .2785, 1); if (Math.abs(p.x - c.x) < .045 && p.y > c.y - .01 && p.y < c.y + .10) { this.catJump = 1; return 'cat'; }
    return null;
  }
  scatter() { this.birds.forEach((b, i) => { if (b.home) { b.home = false; b.wait = 0; b.vx = b.dir * (.20 + .06 * (i % 3)); b.vy = .20 + .05 * (i % 4); } }); }

  /* ---------- camera ---------- */
  get tilt() { const i = this.intro; return .42 * (i < .5 ? 1 - 4 * i ** 3 : (2 - 2 * i) ** 3 / 2); } // the opening shot: hold on the sky, then look down to the town
  lift(depth) { // how far a layer has moved up the window, from scrolling away from the top or toward the end
    const { top, end } = this.look;
    return (top < end ? top * depth : -end * depth) - this.tilt * depth;
  }
  spot(u, v, depth) { return { x: (u - this.focus) * this.zoom - this.pan.x * depth * .055, y: v * this.zoom + this.lift(depth) + this.pan.y * depth * .022 }; }

  /* ---------- one frame ---------- */
  frame(now) {
    const dt = Math.min(.05, (now - (this.last || now)) / 1000); this.last = now; this.time += dt;
    const e = 1 - Math.exp(-dt * 9), f = 1 - Math.exp(-dt * 3.2);
    for (const k of ['top', 'end']) this.look[k] = this.scroll[k]; // layers stay glued to the page
    this.look.day += (this.scroll.day - this.look.day) * e;
    this.pan.x += (this.pan.tx - this.pan.x) * f; this.pan.y += (this.pan.ty - this.pan.y) * f;
    if (this.intro < 1) this.intro = Math.min(1, this.intro + dt / 2.6);
    if (this.change < 1) this.change = Math.min(1, this.change + dt / .9);
    if (this.wipe < 1) this.wipe = Math.min(1, this.wipe + dt / 1.05);
    this.flash = Math.max(0, this.flash - dt * 2.4); this.catJump = Math.max(0, this.catJump - dt * 2.2);
    this.shoot += dt * (this.shoot < 0 ? .11 : 1.15); if (this.shoot > 1) this.shoot = -1 - Math.random() * 1.2;
    this.simulate(dt); this.draw();
  }

  draw() {
    const gl = this.gl, P = this.p, T = this.tex, A = this.aspect, Z = this.zoom, time = this.time;
    const raw = blend(sample(this.palA, this.look.day), sample(this.palB, this.look.day), smooth(0, 1, this.change)), c = {};
    for (const [k, v] of Object.entries(raw)) c[k] = typeof v === 'number' ? v : rgb(v);
    this.c = c; const golden = c.golden, night = this.night = c.night, boost = (v, k) => v.map(x => x * k);
    const { top, end } = this.look, showTop = top < end, near = Math.min(top, end);
    const sun = [A * .5 * .74, .40 * Z + this.lift(.18), .045, c.sunPower], moon = [-A * .5 * .56, mix(.80, .84, this.tall) + this.lift(.08), .052, smooth(.55, 1, night) * c.moon];

    this.full(P.sky, { noise: T.soft, grain: T.noise, top: c.top, mid: c.mid, low: c.low, glare: c.glare, sun, moon, aspect: A, time, stars: c.stars, lift: clamp(near, 0, 1.6) * .8, streaks: c.streaks, shoot: this.shoot });

    const cloud = (map, x, y, w, ratio, o) => this.quad(P.cloud, x, y, w, w * ratio, { map: T[map], noise: T.soft, lit: c.lit, shade: c.shade, deep: c.deep, haze: c.haze, golden, time, night, still: 1, seed: 0, alpha: 1, base: .2, ...o }, o.flip ? { uv: [1, 1, -1, -1] } : undefined);
    const veil = c.cover; // how much of the sky the outfit fills with cloud
    // clouds that drift past while you read
    for (const [map, u, v, w, d, flip, speed] of SKY_CLOUDS) {
      const h = w * (map === 'cumA' ? 590 / 1200 : map === 'cumB' ? 470 / 920 : 330 / 620);
      let y = v * Z + (showTop ? top : -end) * d - this.tilt * d; const loop = PERIOD * Z;
      if (near > .7) y = ((y % loop) + loop) % loop - .45; else if (v < 1.3 && this.tall > .5) continue;
      let x = (u + time * speed) * Math.max(1, A / 1.9); const span = Math.max(A, 1.6) + 1.2; x = ((x + span / 2) % span + span) % span - span / 2;
      cloud(map, x - this.pan.x * d * .05, y, w * Z, h / w, { flip, seed: u, base: .12, alpha: .97 });
    }
    if (near < 3) {
      const tw = mix(1.56, .98, this.tall), s = this.spot(mix(-.30, -.04, this.tall), mix(-.045, .150, this.tall), .16);
      cloud('tower', s.x, s.y, tw * Z, 1230 / 1760, { base: .80, seed: .3, alpha: c.tower * smooth(2, 1.4, near) });
      const b = this.spot(-1.45, .10, .20); cloud('bank', b.x + Math.sin(time * .01) * .02, b.y, 2.95 * Z, 470 / 2800, { base: .78, seed: .6, alpha: smooth(1.5, 1, near) });
    }
    if (c.tower < .5) { const s = this.spot(-1.5, .30, .15); for (let i = 0; i < 3; i++) cloud('bank', s.x + i * .4 - .3 + time * .002, s.y + .16 + i * .21, 3.3 * Z, 470 / 2800, { base: .35, seed: i * .37, alpha: (1 - c.tower) * .95, flip: i % 2 }); }

    this.fireworks(c);
    if (this.title && T.title && top < 1.3) {
      const t = this.title, sy = top * .72; // the name is there from the first frame, only the scene moves in behind it
      this.quad(P.title, (t.x / this.w - .5) * A - this.pan.x * .012, 1 - (t.y + t.h) / this.h + sy, t.w / this.h, t.h / this.h, { A: T.title, face: c.titleFace, foot: c.titleFoot, shadowC: c.titleShadow, alpha: smooth(1.1, .5, top) });
      const z = this.titleSpec.size / this.h, y = 1 - (t.y + t.h) / this.h + sy + z * .5, w = z * 1.15; // a wisp the letters stand in, never big enough to hide one
      cloud('cumC', (t.x / this.w - .5) * A + ((time * .006 + .10) % 1.1) * (t.w / this.h) - w * .6, y - w * 330 / 620 * .62, w, 330 / 620, { base: 0, seed: .9, alpha: .96 * smooth(.3, 1, this.intro) * (c.tower > .5 ? 1 : .5) });
    }
    if (near < 2.4) this.town(c, golden, night, boost); else this.floatLanterns(c);
    if (c.mist > .01) { this.full(P.mist, { noise: T.soft, tint: c.fogC, time, amount: c.mist * (near < 1.4 ? .75 : .35), aspect: A, seed: .2 }); }
    if (c.rain > .01) this.full(P.rain, { noise: T.noise, tint: c.rainC, time, amount: c.rain * (near < 1 ? .75 : .42), aspect: A });
    this.lights(c, near);
    if (c.sunPower > .01) this.full(P.glare, { glare: c.glare, sun, aspect: A });
    if (this.flash > 0) { const s = this.spot(STUDENT.u + .035, STUDENT.v + .13, 1); this.full(P.glare, { glare: [1, .98, .92], sun: [s.x, s.y, 0, this.flash ** 2 * 2.4], aspect: A }); }
  }

  town(c, golden, night, boost) {
    const P = this.p, T = this.tex, Z = this.zoom, time = this.time, sunC = boost(c.sun, 1.10), G = { grain: T.noise, sun: sunC, shadow: c.shadow, fogC: c.fogC, lamp: c.lamp, party: c.party, golden, night, time, sway: 0, wet: c.wet, partyOn: 0, lampAll: 0, hasG: 0 };
    const place = n => { const [u, v, w, h, d] = LAYERS[n], s = this.spot(u, v, d); return [s.x, s.y, w * Z, h * Z]; };
    this.quad(P.far, ...place('far'), { A: T.farA, lit: c.farLit, shade: c.farShade, haze: c.haze, lamp: c.lamp, golden, night, fog: c.fog * .85 });
    // the 11:40 local
    const run = 34, tt = (time * .75) % run, gone = tt / 13;
    if (gone < 1) { const dir = Math.floor(time * .75 / run) % 2 ? -1 : 1, u = mix(-2.5, 1.6, dir > 0 ? gone : 1 - gone), s = this.spot(u, TRAIN.v, .62); this.quad(P.ground, s.x, s.y, TRAIN.w * Z, TRAIN.h * Z, { ...G, A: T.trainA, L: T.trainL, G: T.trainG, hasG: 1, lampAll: 1, fog: c.fog * .6 + .16 }); }
    this.quad(P.ground, ...place('mid'), { ...G, A: T.midA, L: T.midL, G: T.midG, hasG: 1, partyOn: c.partyOn, fog: c.fog * .62 + c.air });
    this.flyKite(c); this.floatLanterns(c);
    this.quad(P.ground, ...place('near'), { ...G, A: T.nearA, L: T.nearL, G: T.nearG, hasG: 1, partyOn: c.partyOn, fog: c.fog * .10 });
    const s0 = this.spot(0, 0, 1); this.lines(this.wireBuf, this.wireCount, [s0.x, s0.y, Z, this.aspect], .0011, [...boost(c.ink, 1), .9]);
    this.quad(P.ground, ...place('wash'), { ...G, A: T.washA, L: T.washL, sway: .045 * c.wind, fog: c.fog * .08 });
    // crows, cat, student
    const amb = c.shadow.map((x, i) => mix(x, sunC[i], .80)), rim = golden > .3 ? [-.010, .002] : [.006, .005];
    const spr = (x, y, w, h, tex, o = {}, q) => this.quad(P.sprite, x, y, w, h, { A: tex, B: tex, amb, rim: c.rim, rimDir: [...rim, c.rimPower, 0], alpha: 1, wipe: 1, breeze: 0, time, glow: 0, ...o }, q);
    const cell = (i, flip) => ({ uv: flip ? [(i % 4 + 1) / 4, ((i >> 2) + 1) / 2, -.25, -.5] : [i % 4 / 4, ((i >> 2) + 1) / 2, .25, -.5] });
    for (const b of this.birds) {
      const dir = b.dir < 0; if (b.home) { const [u, v] = wireAt(WIRES[b.w], b.t), s = this.spot(u, v, 1); b.sx = s.x; b.sy = s.y; b.x = u; b.y = v; const z = .052 * Z; spr(s.x - z * .5, s.y - z * .20 + Math.sin(3.14 * b.t) * Math.sin(time * .9 + u * 3) * .0035, z, z, T.bits, { rimDir: [0, 0, 0, 0] }, cell(0, dir)); }
      else { const s = this.spot(b.x, b.y, 1), z = .060 * Z, f = Math.floor(b.flap) % 4; spr(s.x - z / 2, s.y - z / 2, z, z, T.bits, { rimDir: [0, 0, 0, 0] }, cell([1, 2, 3, 2][f], b.vx < 0)); }
    }
    const cat = this.spot(.335, .2765, 1), cz = .088 * Z, hop = Math.sin(this.catJump * Math.PI) * .03;
    spr(cat.x + cz * .10, cat.y - cz * .30 + hop, cz * .66, cz * .66, T.bits, { rimDir: [0, 0, 0, 0] }, { ...cell(7), rot: Math.sin(time * 1.3) * .22 + Math.sin(time * .47) * .16 - .15 + this.catJump, pivot: [.06, .78] });
    spr(cat.x - cz * .5, cat.y - cz * .025 + hop, cz, cz, T.bits, {}, cell(6));
    const s = this.spot(STUDENT.u, STUDENT.v, 1), h = STUDENT.h * Z, w = h * STUDENT.ratio;
    spr(s.x - w * .45, s.y - h * .024, w, h, T.student, { B: T.before, wipe: this.wipe, breeze: c.wind });
    this.hand = [s.x - w * .45 + w * (392 - 40) / 500, s.y - h * .024 + h * (1 - 780 / 1130)]; // tip of the sparkler
    this.cup = [s.x - w * .45 + w * (337 - 40) / 500, s.y - h * .024 + h * (1 - 655 / 1130)];
  }

  /* ---------- wires, kite ---------- */
  ribbon(points) { // [x, y, t] -> triangle strip data: position, side, t, normal
    const out = [];
    points.forEach(([x, y, t], i) => { const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; for (const s of [-1, 1]) out.push(x, y, s, t, -dy / l, dx / l); });
    return out;
  }
  wires() {
    const strips = WIRES.map(w => this.ribbon(Array.from({ length: 41 }, (_, i) => [...wireAt(w, i / 40), i / 40]))), all = [];
    strips.forEach((s, i) => { if (i) all.push(...all.slice(-6), ...s.slice(0, 6)); all.push(...s); });
    this.wireBuf = this.buffer(new Float32Array(all)); this.wireCount = all.length / 6;
  }
  lines(buf, count, cam, width, ink) {
    const gl = this.gl, p = this.p.line; this.use(p, { cam, px: [Math.max(width, .75 / (this.h * this.dpr)) * 1.25, this.time], ink });
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(p.a.a); gl.vertexAttribPointer(p.a.a, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(p.a.n); gl.vertexAttribPointer(p.a.n, 2, gl.FLOAT, false, 24, 16);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, count); gl.disableVertexAttribArray(p.a.n);
  }
  flyKite(c) {
    if (c.kite < .02) return; const gl = this.gl, k = this.kite, d = .7, s = this.spot(k.x, k.y, d), base = this.spot(-.20, .16, .62), z = .115 * this.zoom, n = 26, pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, sag = .10 * 4 * t * (1 - t); pts.push([mix(base.x, s.x, t), mix(base.y, s.y - z * .1, t) - sag + (s.x - base.x) * .04 * Math.sin(3.14 * t), t]); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.ribbon(pts)), gl.DYNAMIC_DRAW);
    this.lines(this.lineBuf, (n + 1) * 2, [0, 0, 1, this.aspect], .0007, [1, 1, 1, .55 * c.kite]);
    this.quad(this.p.sprite, s.x - z / 2, s.y - z / 2, z, z, { A: this.tex.bits, B: this.tex.bits, amb: c.shadow.map((x, i) => mix(x, c.sun[i] * 1.1, .85)), rim: c.rim, rimDir: [0, 0, 0, 0], alpha: c.kite, wipe: 1, breeze: 0, time: this.time, glow: 0 }, { uv: [0, 1, .25, -.5], rot: k.a });
  }

  /* ---------- everything that moves on its own ---------- */
  simulate(dt) {
    const t = this.time, k = this.kite, p = this.pointer && t - this.pointer.t < 4 && this.look.top < .8 ? this.pointer : null;
    const gx = p ? clamp(p.x / this.zoom + this.focus - .05, -1.15, .95) : this.focus + mix(.0, -.16, this.tall) + Math.sin(t * .31) * .07, gy = p ? clamp(p.y / this.zoom + .04, .42, 1.1) : mix(.82, .66, this.tall) + Math.sin(t * .47) * .05;
    k.vx += ((gx - k.x) * 3.2 - k.vx * 2.1 + Math.sin(t * 1.7) * .10) * dt; k.vy += ((gy - k.y) * 3.2 - k.vy * 2.1 + Math.cos(t * 1.3) * .08) * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.a += ((-k.vx * 1.1 + Math.sin(t * 2.1) * .10 - .12) - k.a) * Math.min(1, dt * 5);
    // crows leave when you come close, and come back
    for (const b of this.birds) {
      if (b.home) { if (this.pointer && t - this.pointer.t < .4 && Math.hypot(b.sx - this.pointer.x, b.sy - this.pointer.y) < .075) this.scatter(); continue; }
      b.flap += dt * 13; b.wait += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vy += (Math.sin(t * 2 + b.flap) * .1 - b.vy * .25) * dt;
      if (b.wait > 14) { const [u, v] = wireAt(WIRES[b.w], b.t); if (b.wait - dt <= 14) { b.x = u - b.dir * 1.6; b.y = v + .35; } b.vx = (u - b.x) * .9 + Math.sign(u - b.x) * .05; b.vy = (v - b.y) * .9; if (Math.hypot(u - b.x, v - b.y) < .012) b.home = true; }
    }
    // sparks: sparkler, steam and fireworks share one list
    const c = this.c; if (!c) return;
    for (const s of this.sparks) { s.life -= dt / s.span; s.x += s.vx * dt; s.y += s.vy * dt; s.vy -= s.g * dt; s.vx *= 1 - s.drag * dt; s.vy *= 1 - s.drag * dt; }
    this.sparks = this.sparks.filter(s => s.life > 0);
    if (this.outfit.student === 'festival' && this.wipe >= 1 && this.hand && this.hand[1] > -.1 && this.hand[1] < 1.1) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, v = .04 + Math.random() * .12; this.sparks.push({ x: this.hand[0], y: this.hand[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v + .03, g: .22, drag: 1.2, span: .35 + Math.random() * .35, life: 1, size: .0036, c: [1, .86, .45], soft: 0 }); }
    if (this.outfit.student === 'winter' && this.cup && Math.random() < dt * 5) this.sparks.push({ x: this.cup[0] + (Math.random() - .5) * .006, y: this.cup[1] + .012, vx: .004, vy: .022, g: -.004, drag: .3, span: 1.8, life: 1, size: .016, c: [1, 1, 1], soft: 1, a: .16 });
    if (c.fire > .3 && this.night > .5 && this.look.end < 1.3 && Math.random() < dt * 1.1) this.burst((Math.random() - .5) * this.aspect * .86, .56 + Math.random() * .34);
    const want = c.lanterns > .05 ? Math.round(16 * c.lanterns) : 0;
    while (this.lanterns.length < want) this.lanterns.push({ x: (Math.random() - .5) * 1.1, y: Math.random() * 1.25, d: .3 + Math.random() ** 2 * .7, s: Math.random() * 6 });
    if (this.lanterns.length > want) this.lanterns.length = want;
    for (const l of this.lanterns) { l.y += dt * (.010 + .016 * l.d); l.x += Math.sin(t * .4 + l.s) * dt * .006; if (l.y > 1.15) { l.y = -.12; l.x = (Math.random() - .5) * 1.1; } }
  }
  burst(x, y) {
    const hue = [[1, .75, .35], [1, .45, .55], [.55, .85, 1], [.75, 1, .6], [1, .6, .95]][Math.floor(Math.random() * 5)], n = 90, r = .16 + Math.random() * .12;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 * 3.0, ring = .45 + .55 * Math.sqrt((i % 30) / 30), v = r * ring * (2.3 + Math.random() * .3); this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: .10, drag: 2.3, span: 1.3 + Math.random() * .7, life: 1, size: .0062, c: Math.random() < .2 ? [1, 1, .9] : hue, soft: .5, sky: 1 }); }
  }
  points(list) {
    if (!list.length) return; const gl = this.gl, p = this.p.spark, d = new Float32Array(list.length * 8);
    list.forEach((s, i) => d.set([s.x, s.y, s.size * (s.grow ? 1 + (1 - s.life) * s.grow : 1), s.soft, ...s.c, (s.a || 1) * Math.min(1, s.life * 1.6)], i * 8));
    this.use(p, { view: [this.aspect, this.canvas.height] }); gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkBuf); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(p.a.a); gl.vertexAttribPointer(p.a.a, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(p.a.c); gl.vertexAttribPointer(p.a.c, 4, gl.FLOAT, false, 32, 16);
    gl.drawArrays(gl.POINTS, 0, list.length); gl.disableVertexAttribArray(p.a.c);
  }
  fireworks() { this.points(this.sparks.filter(s => s.sky)); }
  lights(c, near) {
    if (near < 1.2) this.points(this.sparks.filter(s => !s.sky));
  }
  floatLanterns(c) {
    for (const l of this.lanterns) { const z = .10 * l.d * this.zoom, x = l.x * this.aspect, y = l.y + (this.look.top < this.look.end ? this.look.top : 0) * .35 * l.d; this.quad(this.p.sprite, x - z / 2, y, z, z, { A: this.tex.bits, B: this.tex.bits, amb: [1, 1, 1], rim: c.rim, rimDir: [0, 0, 0, 0], alpha: c.lanterns * mix(.55, 1, l.d), wipe: 1, breeze: 0, time: this.time, glow: 1 }, { uv: [.25, 1, .25, -.5], rot: Math.sin(this.time * .6 + l.s) * .08 }); }
  }

  /* ---------- loop ---------- */
  start() {
    if (this.running || this.still || !this.ready) return; this.running = true; this.last = 0; let before = 0;
    const go = now => { // 60 frames a second while you do something, 30 once you stop, none when a sheet of paper covers it
      if (!this.running) return; requestAnimationFrame(go);
      const busy = now - (this.awake || 0) < 5000 || this.intro < 1;
      if (this.hidden) this.last = now; else { if (busy) this.pace(now - before); if (now - (this.last || 0) > (busy ? 10.5 : 30)) this.frame(now); }
      before = now;
    };
    requestAnimationFrame(go);
  }
  /** One finished picture with nothing moving, for people who prefer no motion. */
  settle() { this.look = { ...this.scroll }; this.draw(); }
  nightAt(day) { return blend(sample(this.palA, day), sample(this.palB, day), this.change).night; }
  stop() { this.running = false; }
}
