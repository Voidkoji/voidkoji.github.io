// Starts the painted world, connects it to scrolling, and wakes up each piece on the page.
import { World } from './world/world.js';

const data = JSON.parse(document.getElementById('data').textContent);
if (location.search === '?home') history.replaceState(null, '', location.pathname + location.hash); // old addresses arrive with ?home so that the browser fetches a fresh page
const root = document.documentElement, $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };

let toastTimer;
const toast = msg => { const t = $('.toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2200); };
document.addEventListener('say', e => toast(e.detail));

const tags = $$('.tag[href^="#"]:not(.who)'), spots = tags.map(t => document.getElementById(t.getAttribute('href').slice(1)));

/* ---------- outfits ---------- */
const cache = {};
const fetchOutfit = async id => (cache[id] ??= { id, ...await (await fetch(`outfits/${id}.json`)).json() });
const colours = o => { const [top, mid, low] = ['top', 'mid', 'low'].map(k => [].concat(o.world[k])[0]);
  for (const [k, v] of Object.entries({ '--sky': `linear-gradient(${top}, ${mid} 75%, ${low})`, '--still': `url(world/art/still-${o.still || 'summer'}.webp)`, '--accent': o.ui.accent, '--accent-ink': o.ui.accentInk, '--accent-text': o.ui.accentText || o.ui.accent, '--train': o.ui.train, '--band': o.ui.band, '--stripe': o.ui.stripe })) root.style.setProperty(k, v); const m = $('meta[name=theme-color]'); if (m) m.content = top; };
let wearing = data.site.outfit;
async function wear(id, quiet) {
  if (id === wearing && !quiet) return;
  try {
    const o = await fetchOutfit(id); wearing = id; colours(o);
    const b = $('.dress'); if (b) { $('img', b).src = `world/art/hang-${o.hanger || 'plain'}.svg`; b.setAttribute('aria-label', `Change outfit, now ${o.name}`); }
    document.dispatchEvent(new CustomEvent('outfit', { detail: o }));
    if (!quiet) { world.setOutfit(o); store.set('outfit', id); }
  } catch { toast('That outfit did not load. Try again.'); }
}
$('.dress')?.addEventListener('click', () => { const ids = data.outfits.map(o => o.id), next = data.outfits[(ids.indexOf(wearing) + 1) % ids.length]; wear(next.id); toast(next.name); });

/* ---------- the world ---------- */
const world = new World($('.world canvas'), { still: !!calm });
world.whenReady = (async () => {
  const saved = $('.dress') && data.outfits.some(o => o.id === store.get('outfit')) ? store.get('outfit') : data.site.outfit;
  const o = await fetchOutfit(saved);
  if (saved !== data.site.outfit) await wear(saved, true); else { wearing = saved; }
  await world.init(o);
})();
// if the paint takes long to arrive, show the still picture first and skip the opening camera move, so nothing jumps
const late = setTimeout(() => root.classList.add('still'), calm ? 0 : 1500);
world.whenReady.then(() => {
  clearTimeout(late); measure(); if (scrollY > innerHeight * .5 || root.classList.contains('still')) world.intro = 1;
  root.classList.add('lit'); dispatchEvent(new Event('relayout'));
  if (calm) world.settle(); else if (!document.hidden) world.start();
}).catch(e => { console.warn('The painted world could not start, showing a still instead.', e); root.classList.add('no-gl'); });

// phones sometimes take the graphics away while the tab is in the background; paint it again when they give it back
world.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); world.stop(); world.ready = false; root.classList.remove('lit'); root.classList.add('still'); });
world.canvas.addEventListener('webglcontextrestored', () => { world.tex = {}; world.init(world.outfit).then(() => { root.classList.add('lit'); relayout(); if (calm) world.settle(); else world.start(); }).catch(() => root.classList.add('no-gl')); });

let covers = [], zones = [], docH = 0, last = '';
function measure() { docH = root.scrollHeight; covers = $$('.paper').map(p => { const r = p.getBoundingClientRect(); return [r.top + scrollY + 64, r.bottom + scrollY]; }); zones = spots.map(e => { const r = e?.getBoundingClientRect(); return r ? [r.top + scrollY, r.bottom + scrollY] : [0, 0]; }); place(); }
function place() {
  const y = scrollY, h = innerHeight, end = Math.max(0, docH - h - y), day = 3 * clamp((y - h * .55) / Math.max(1, docH - h * 2.3));
  mark(y, h);
  world.hidden = covers.some(([a, b]) => a <= y && b >= y + h);
  if (world.gl) { world.setScroll(y, end, day); if (calm && world.ready) world.settle(); }
  const n = (world.ready ? world.nightAt(day) : clamp((day - 1) / 2)).toFixed(2); if (n !== last) root.style.setProperty('--night', last = n);
}
let queued = false;
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; place(); }); } }, { passive: true });
let rs; const relayout = () => { clearTimeout(rs); rs = setTimeout(() => { if (world.gl) world.resize(); measure(); dispatchEvent(new Event('relayout')); }, 90); };
addEventListener('resize', relayout);
if ('ResizeObserver' in window) new ResizeObserver(() => { if (Math.abs(root.scrollHeight - docH) > 2) measure(); }).observe(document.body);
addEventListener('pointermove', e => world.gl && world.point(e.clientX, e.clientY), { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) world.stop(); else if (world.ready) world.start(); });

/* ---------- menu ---------- */
let marked;
/** Marks the section that crosses the middle of the window. */
function mark(y, h) {
  const now = zones.findIndex(([a, b]) => a <= y + h * .47 && b > y + h * .47); if (now === marked) return; marked = now;
  tags.forEach((t, i) => (i === now ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current')));
  const t = tags[now], row = t?.parentElement; row?.scrollBy({ left: t.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - t.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
}
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && self === top) $('.pegs')?.insertAdjacentHTML('beforeend', '<a class="tag" href="wardrobe/">Edit</a>');

/* ---------- wake up the pieces ---------- */
for (const el of $$('[data-piece]')) {
  const id = el.dataset.piece;
  import(`./pieces/${id}/piece.js`).then(({ default: p }) => p.mount?.(el, { ...data.all[id], all: data.all, site: data.site, world, wear, toast })).catch(e => console.error(`Piece "${id}" could not start:`, e));
}
measure(); addEventListener('load', measure);
