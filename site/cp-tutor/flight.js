'use strict';
/* What makes it easier to stay: short rounds, a balloon that climbs, and sound.
   None of this touches how the coach works. One minute of a round lifts you by 1; steps lift you too. */

const PLACES = [ // lift needed, real height in metres, name
  [0, 0, 'your rooftop'], [4, 73, 'the Taj Mahal'], [9, 182, 'the Statue of Unity'], [15, 330, 'the Eiffel Tower'], [22, 828, 'the Burj Khalifa'],
  [30, 2045, 'Darjeeling'], [39, 3776, 'Mount Fuji'], [49, 5364, 'Everest Base Camp'], [60, 8586, 'Kanchenjunga'], [72, 8849, 'Everest'],
  [85, 11000, 'the airliners'], [99, 18300, 'Concorde’s cruising height'], [114, 25929, 'the Blackbird’s height record'], [130, 33000, 'where weather balloons burst'],
  [147, 41419, 'the highest parachute jump'], [165, 100000, 'the edge of space'], [190, 408000, 'the space station']
];
const TAB = Math.random().toString(36).slice(2), cap = t => t[0].toUpperCase() + t.slice(1);
const tall = m => m < 1e5 ? `${Math.round(m).toLocaleString('en')} m` : `${Math.round(m / 1e3)} km`;
const quiet = () => S.cfg.still || matchMedia('(prefers-reduced-motion:reduce)').matches;
function metres(l) { const i = PLACES.findIndex(p => p[0] > l); if (i < 0) return PLACES.at(-1)[1]; const a = PLACES[i - 1], b = PLACES[i]; return a[1] + (b[1] - a[1]) * (l - a[0]) / (b[0] - a[0]); }
function flight() { if (S.flight?.d !== dk()) S.flight = { d: dk(), lift: 0, rounds: 0 }; return S.flight; } // a new flight every day

/* ---------- height ---------- */
const HEIGHT = '<div class="height"><b></b><span></span><i></i></div>';
let news = '', newsAt = 0;
function climb(n) {
  const f = flight(), was = f.lift; f.lift += n;
  for (const p of PLACES) if (p[0] > was && p[0] <= f.lift) { S.places[p[2]] ||= now(); news = `You passed ${p[2]}`; newsAt = now(); }
  if (f.lift > (S.best?.lift || 0)) S.best = { lift: f.lift, d: f.d };
  window.sky?.go(f.lift, n > 5 ? .55 : 1.1);
  showHeight(n >= .9 ? metres(f.lift) - metres(was) : 0);
}
function showHeight(gain = 0) {
  const l = flight().lift, i = PLACES.findIndex(p => p[0] > l), a = PLACES[i - 1], b = PLACES[i];
  document.querySelectorAll('.height').forEach(e => {
    const [m, t, bar] = e.children; m.textContent = tall(metres(l));
    t.textContent = news && now() - newsAt < 1e4 ? news : !b ? 'Nothing is higher than this' : running() ? `${cap(b[2])} in ${Math.ceil(b[0] - l)} min` : `Next: ${b[2]}`;
    bar.style.setProperty('--p', b ? (l - a[0]) / (b[0] - a[0]) : 1);
    if (gain && !quiet()) { const u = document.createElement('u'); u.textContent = `+${tall(gain)}`; e.append(u); setTimeout(() => u.remove(), 2200); }
  });
}

/* ---------- rounds and breaks ---------- */
const running = () => S.round && !S.round.left && !S.round.done;
function startRound() { const m = +S.cfg.mins || 15; S.rest = null; S.round = { end: now() + m * 6e4, at: now(), mins: m, tab: TAB }; save(); drawRound(); }
function pauseRound() { const r = S.round; if (r.left) { r.end = now() + r.left; r.at = now(); r.left = 0; } else r.left = Math.max(1, r.end - now()); save(); drawRound(); }
function takeBreak() { const n = flight().rounds, long = n > 0 && n % 4 === 0; S.round = null; S.rest = { end: now() + (long ? 10 : 3) * 6e4, long }; save(); render(); }
const restView = () => `<section class="rest"><h1 class="cut">${S.rest.over ? 'Ready when you are' : 'Look at the sky'}</h1><div class="slip">${HEIGHT}<p>${S.rest.over ? 'Your place is saved.' : S.rest.long ? 'Four rounds done, so this is a long one. Walk around, eat something.' : 'Stand up, stretch, drink some water. Your place is saved.'}</p>${S.rest.over ? '' : '<p class="big" id="restleft"></p>'}<p class="acts">${btn('next', 'Start the next round')}${btn('land', 'Stop for now', 'btn line')}</p></div></section>`;

let acted = now(), tugged = 0, ticks = 0;
function tick() {
  const r = S.round;
  if (running() && r.tab === TAB) {
    const t = Math.min(now(), r.end), d = (t - r.at) / 6e4;
    if (d > 0) { r.at = t; S.days[dk()] = (S.days[dk()] || 0) + d; climb(d); }
    if (now() >= r.end) { r.done = 1; flight().rounds++; save(); ding([659, 784, 1047]); }
    else if (++ticks % 20 === 0) save();
    if (!document.hidden && now() - Math.max(acted, tugged) > 24e4) { tugged = now(); swing.v += 4; $('.now')?.classList.add('hey'); } // quiet for 4 minutes: a tug on the string
  }
  if (S.rest && !S.rest.over && now() > S.rest.end) { S.rest.over = 1; save(); ding([784, 1047]); render(); }
  drawRound();
}
function drawRound() {
  const r = S.round, b = $('#round'), on = running(), left = r ? Math.max(0, (r.left || r.end - now()) / 1e3) : 0, p = !r ? 0 : r.done ? 1 : 1 - left / (r.mins * 60);
  b.textContent = !r ? `Start ${+S.cfg.mins || 15} min` : r.done ? 'Take a break' : r.left ? `Resume ${clock(left)}` : clock(left);
  b.title = on ? 'Pause the round' : ''; b.className = `tag${r?.done ? ' go call' : ''}`; b.hidden = !!S.rest || locked();
  $('#stop').hidden = !(r && (r.left || r.done));
  document.body.classList.toggle('flying', !!on);
  const c = $('#crow'); c.toggleAttribute('hidden', !r); c.style.left = `${3 + p * 93}%`; c.style.top = `${20 * (1 - p) ** 2 + 2 * 34 * p * (1 - p) + 16 * p * p}px`;
  document.title = on ? `${clock(left)} ${cur()?.name || 'CP Tutor'}` : r?.done ? 'Round done' : S.rest?.over ? 'Ready when you are' : 'CP Tutor';
  const e = $('#restleft'); if (e) e.textContent = clock(Math.max(0, (S.rest.end - now()) / 1e3));
}

/* ---------- the balloon: poke it while you think ---------- */
const swing = { a: 0, v: 0, k: 1, kv: 0, id: '', t: 0 };
function sway(t) {
  requestAnimationFrame(sway);
  const g = $('#air'); if (!g || t - swing.t < 24) return;
  const dt = Math.min(.05, (t - swing.t) / 1e3), size = +g.dataset.k, w = swing; w.t = t;
  if (w.id !== g.dataset.s) { w.id = g.dataset.s; w.k = size; }
  w.v += (((quiet() ? 0 : Math.sin(t / 1400) * .11 + Math.sin(t / 530) * .03) - w.a) * 9 - w.v * 1.3) * dt; w.a += w.v * dt;
  w.kv += ((size - w.k) * 90 - w.kv * 7) * dt; w.k += w.kv * dt;
  const x = 100 + w.a * 85, y = 152 + Math.abs(w.a) * 16;
  g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(w.a * 36).toFixed(1)}) scale(${(w.k * (1 + w.kv * .03)).toFixed(3)} ${(w.k * (1 - w.kv * .03)).toFixed(3)})`);
  $('#cord').setAttribute('d', `M100 244Q${(100 - w.a * 30).toFixed(1)} 200 ${x.toFixed(1)} ${(y + 10 * w.k).toFixed(1)}`);
}
document.addEventListener('pointerdown', e => { acted = now(); if (e.target.closest('#air')) { swing.v += (Math.random() < .5 ? -1 : 1) * 3.2; swing.kv -= 3; if (S.cfg.sound) ding([330 + Math.random() * 120], .05); } });
document.addEventListener('pointermove', e => { acted = now(); if (e.target.closest?.('#air')) swing.v += Math.max(-1, Math.min(1, e.movementX * .05)); }, { passive: true });
document.addEventListener('keydown', () => { acted = now(); });
addEventListener('scroll', () => { acted = now(); }, { passive: true, capture: true });

function party() { // Codeforces said yes
  window.sky?.party(); ding([523, 659, 784, 1047]);
  if (quiet()) return;
  const box = document.createElement('div'), k = Object.keys(COLORS); box.className = 'party'; box.setAttribute('aria-hidden', 'true');
  box.innerHTML = Array.from({ length: 28 }, (_, i) => `<span style="left:${(Math.random() * 100).toFixed(1)}%;width:${(34 + Math.random() * 62).toFixed(0)}px;animation-delay:${(Math.random() * 1.8).toFixed(2)}s;animation-duration:${(3 + Math.random() * 2.6).toFixed(2)}s;--x:${(Math.random() * 160 - 80).toFixed(0)}px">${balloon(k[i % 4])}</span>`).join('');
  document.body.append(box); setTimeout(() => box.remove(), 8000);
}
function plane() { // your words fly to the coach
  const a = $('.work form .btn')?.getBoundingClientRect(), b = $('#air')?.getBoundingClientRect(); if (!a || !b || quiet()) return;
  const p = document.createElement('div'); p.className = 'plane'; p.innerHTML = '<svg viewBox="0 0 40 34" aria-hidden="true"><path d="M2 15 38 2 27 32 17 21Z"/><path d="m38 2-21 19v11l5-6"/></svg>'; document.body.append(p);
  const [x, y, u, v] = [a.x + a.width / 2, a.y, b.x + b.width / 2, b.y + b.height / 2];
  p.animate([{ transform: `translate(${x}px,${y}px) scale(-1,1)` }, { transform: `translate(${(x + u) / 2}px,${Math.min(y, v) - 40}px) scale(-1,1) rotate(-14deg)`, offset: .5 }, { transform: `translate(${u}px,${v}px) scale(-.4,.4)`, opacity: .3 }], { duration: 1100, easing: 'ease-in-out' }).onfinish = () => { p.remove(); swing.v -= 1.6; };
}

/* ---------- sound, made on the spot, nothing to download ---------- */
let ac = null, bed = null;
const SOUNDS = { '': 'Sound off', wind: 'Wind', rain: 'Rain', hum: 'Low hum' };
function audio() { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; }
function ding(notes, loud = .1) {
  if (!S.cfg.chime && notes.length > 1) return;
  try { const c = audio(); notes.forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .16; o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + 1.3); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 1.4); }); } catch { /* no sound here */ }
}
function playBed() {
  if (bed) { const { out, all } = bed; out.gain.setTargetAtTime(0, ac.currentTime, .3); setTimeout(() => all.forEach(x => x.stop()), 1500); bed = null; }
  const kind = S.cfg.sound; if (!kind) return;
  try {
    const c = audio(), n = c.sampleRate * 8, f = c.sampleRate, b = c.createBuffer(1, n, f), d = b.getChannelData(0), all = []; let l = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; d[i] = kind === 'rain' ? w : (l = (l + .02 * w) / 1.02) * 3.5; }
    for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); } // so the loop has no seam
    const s = c.createBufferSource(), a = c.createBiquadFilter(), out = c.createGain(); s.buffer = b; s.loop = true; s.loopEnd = 7; all.push(s);
    out.gain.value = 0; out.gain.setTargetAtTime({ wind: .5, rain: .07, hum: .5 }[kind], c.currentTime, .8);
    a.type = kind === 'rain' ? 'bandpass' : 'lowpass'; a.frequency.value = { wind: 520, rain: 2600, hum: 260 }[kind]; a.Q.value = kind === 'rain' ? .4 : .7;
    if (kind === 'wind') for (const [hz, amt] of [[.07, 260], [.19, 120]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz; g.gain.value = amt; o.connect(g).connect(a.frequency); o.start(); all.push(o); }
    s.connect(a).connect(out).connect(c.destination); s.start(); bed = { out, all };
  } catch { /* no sound here */ }
}
document.addEventListener('pointerdown', () => { if (S.cfg.sound && !bed) playBed(); }, { once: true }); // browsers wait for a click before any sound
