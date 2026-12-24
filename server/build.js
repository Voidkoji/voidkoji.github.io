// Turns your content into the page visitors get: content/*.json + site/pieces/* -> site/index.html
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { html, raw, link } from '../site/lib/html.js';

export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const byId = async dir => (await readdir(join(ROOT, 'site', dir), { withFileTypes: true }));

/** Every folder in site/pieces with a piece.js is a piece. Folders starting with _ are ignored. */
export async function loadPieces(fresh = false) {
  const out = {};
  for (const d of await byId('pieces')) {
    const file = join(ROOT, 'site/pieces', d.name, 'piece.js');
    if (!d.isDirectory() || d.name.startsWith('_') || !existsSync(file)) continue;
    out[d.name] = (await import(pathToFileURL(file).href + (fresh ? `?t=${Date.now()}` : ''))).default;
  }
  return out;
}
/** Every .json in site/outfits is an outfit. */
export async function loadOutfits() {
  const out = [];
  for (const f of await byId('outfits')) if (f.name.endsWith('.json')) out.push({ id: f.name.slice(0, -5), ...JSON.parse(await readFile(join(ROOT, 'site/outfits', f.name), 'utf8')) });
  const first = ['summer', 'monsoon', 'festival', 'winter'], rank = o => (first.indexOf(o.id) + 1 || 99);
  return out.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}
export const withDefaults = (fields, values = {}) => Object.fromEntries((fields || []).map(f => [f.key, values[f.key] ?? f.default ?? (f.type === 'rows' || f.type === 'list' ? [] : f.type === 'toggle' ? false : '')]));

/** All content, with the gaps filled in from each piece's own defaults. */
export function complete(content, pieces) {
  const all = {};
  for (const [id, p] of Object.entries(pieces)) { const c = content[id] || {}; all[id] = { settings: { ...c.settings, ...withDefaults(p.settings, c.settings) }, items: (c.items || []).filter(i => !i.hidden) }; }
  return all;
}

export function renderPage({ content, pieces, outfits }) {
  const site = content.site, all = complete(content, pieces), outfit = outfits.find(o => o.id === site.outfit) || outfits[0];
  if (site.accents === false) for (const p of Object.values(all)) { p.settings.accent = ''; p.settings.lastAccent = ''; }
  const order = site.order.filter(o => o.on && pieces[o.piece]);
  order.sort((a, b) => (pieces[a.piece].fixed === 'first' ? -1 : 0) - (pieces[b.piece].fixed === 'first' ? -1 : 0) || (pieces[a.piece].fixed === 'last' ? 1 : 0) - (pieces[b.piece].fixed === 'last' ? 1 : 0));
  const idOf = p => (p === 'opening' ? 'top' : p), about = site.description || site.tagline || '', address = String(site.address || '').replace(/\/+$/, '');
  const share = (address ? address + '/' : '') + (site.shareImage || 'world/art/share.jpg');
  const person = { '@context': 'https://schema.org', '@type': 'Person', name: site.name, description: about, ...(address && { url: address }), sameAs: (site.links || []).map(l => link(l.url)).filter(u => u.startsWith('http')) };
  const safeJson = v => raw(JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'));
  const hex = /^#[0-9a-f]{3,8}$/i;
  const send = { site: { name: site.name, outfit: outfit.id }, outfits: outfits.map(({ world, ...o }) => o), all: Object.fromEntries(Object.entries(all).map(([id, a]) => [id, { settings: a.settings, items: id === 'photos' && order.some(o => o.piece === id) ? a.items : [] }])) };
  const nav = order.map(o => ({ id: idOf(o.piece), label: o.nav ?? pieces[o.piece].nav })).filter(n => n.label);
  const body = order.map(({ piece }) => html`
<section class="piece piece-${piece} ${pieces[piece].ground || 'paper'}" id="${idOf(piece)}" data-piece="${piece}">${pieces[piece].render({ site, outfit, outfits, all, ...all[piece] })}</section>`);

  return String(html`<!DOCTYPE html>
<html lang="${site.lang || 'en'}">
<head>
<meta charset="utf-8">
<title>${site.name}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${about}">
${address ? html`<link rel="canonical" href="${address}/">` : ''}
<meta property="og:type" content="website"><meta property="og:title" content="${site.name}"><meta property="og:description" content="${about}"><meta property="og:image" content="${share}">${address ? html`<meta property="og:url" content="${address}/">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${[].concat(outfit.world.top)[0]}">
<link rel="icon" href="world/art/icon.svg" type="image/svg+xml">
<link rel="preload" href="fonts/reggae-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="fonts/zenmaru-500-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="base.css">
${order.map(o => html`<link rel="stylesheet" href="pieces/${o.piece}/piece.css">\n`)}<style>:root{${raw(`--sky:linear-gradient(${['top', 'mid', 'low'].map((k, i) => { const v = [].concat(outfit.world[k])[0]; return (hex.test(v) ? v : '#3f8fe9') + (i === 1 ? ' 75%' : ''); }).join()});--still:url(world/art/still-${/^[\w-]+$/.test(outfit.still) ? outfit.still : 'summer'}.webp);` + Object.entries({ '--accent': outfit.ui.accent, '--accent-ink': outfit.ui.accentInk, '--accent-text': outfit.ui.accentText || outfit.ui.accent, '--train': outfit.ui.train, '--band': outfit.ui.band, '--stripe': outfit.ui.stripe }).map(([k, v]) => `${k}:${hex.test(v) ? v : '#d4341e'}`).join(';'))}}</style>
<link rel="modulepreload" href="main.js"><link rel="modulepreload" href="world/world.js">
<script type="application/ld+json">${safeJson(person)}</script>
</head>
<body>
<a class="skip" href="#${nav[0]?.id || 'top'}">Skip to the page</a>
<div class="world" aria-hidden="true"><canvas></canvas></div>
<header class="line">
<svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><path d="M-1 2.2Q50 9.4 101 2.2" fill="none" stroke="#1c2342" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>
<nav class="pegs" aria-label="Main"><a class="tag who" href="#top">${site.short || site.name}</a>${nav.map(n => html`<a class="tag" href="#${n.id}">${n.label}</a>`)}${site.visitorsCanChange !== false && outfits.length > 1 ? html`<button class="tag dress" type="button" aria-label="Change outfit"><img src="world/art/hang-${outfit.hanger || 'plain'}.svg" alt="" width="24" height="24"><span class="word">Outfit</span></button>` : ''}</nav>
</header>
<main>${body}
</main>
<div class="toast" role="status" aria-live="polite"></div>
<script id="data" type="application/json">${safeJson(send)}</script>
<script>if(location.protocol==='file:')document.body.insertAdjacentHTML('afterbegin','<p style="position:fixed;z-index:99;inset:70px 16px auto;margin:auto;max-width:560px;background:#fff;border:3px solid #1c2342;border-radius:12px;padding:18px 22px;font:700 17px/1.5 sans-serif">Browsers block the painted world when a page is opened straight from a folder. Close this and double-click <b>start.bat</b> (Windows) or <b>start.command</b> (Mac) instead.</p>')</script>
<script type="module" src="main.js"></script>
</body>
</html>
`);
}

export async function readContent(dir = join(ROOT, 'content')) {
  const out = {};
  for (const f of await readdir(dir)) if (f.endsWith('.json')) out[f.slice(0, -5)] = JSON.parse(await readFile(join(dir, f), 'utf8'));
  return out;
}
export async function build() {
  const page = renderPage({ content: await readContent(), pieces: await loadPieces(), outfits: await loadOutfits() });
  await writeFile(join(ROOT, 'site/index.html'), page); return page.length;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(`Wrote site/index.html (${Math.round(await build() / 1024)} KB)`);
