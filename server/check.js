// Everything that gets saved passes through here first, so a typo or a bad request can never break the site.
import { slug, link } from '../site/lib/html.js';

const str = (v, max) => String(v ?? '').replace(/\u0000/g, '').slice(0, max);
const line = (v, max = 300) => str(v, max).replace(/[\r\n]+/g, ' ').trim();
const FILE = /^(media\/[a-z0-9][a-z0-9-]{1,90}\.(webp|jpe?g|png|gif|mp4|webm|pdf)|world\/art\/[a-z0-9-]+\.(webp|svg|jpg))$/i;
export const isDate = v => { if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const [y, m, d] = v.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };

function one(f, v) {
  switch (f.type) {
    case 'long': return str(v, 20000).replace(/\r\n/g, '\n');
    case 'toggle': return v === true || v === 'true';
    case 'number': { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(f.max ?? 1e6, Math.max(f.min ?? -1e6, n)) : f.default ?? 0; }
    case 'date': return isDate(line(v, 10)) ? line(v, 10) : '';
    case 'choice': return f.options.includes(v) ? v : f.default ?? f.options[0];
    case 'url': { const u = line(v, 500); return u && link(u) !== '#' ? u : u.startsWith('#') ? u : ''; }
    case 'image': case 'video': { const u = line(v, 500); return FILE.test(u) || /^https:\/\//i.test(u) ? u : ''; }
    case 'list': return (Array.isArray(v) ? v : String(v ?? '').split(',')).map(x => line(x, 80)).filter(Boolean).slice(0, 40);
    case 'rows': return (Array.isArray(v) ? v : []).slice(0, 40).map(r => fields(f.fields, r));
    default: return line(v, f.max || 400);
  }
}
export const fields = (list, values = {}) => Object.fromEntries((list || []).map(f => [f.key, one(f, values?.[f.key])]));

export function cleanPiece(piece, body) {
  const out = { settings: fields(piece.settings, body?.settings), items: [] }, seen = new Set();
  if (!piece.items) return out;
  for (const raw of (Array.isArray(body?.items) ? body.items : []).slice(0, 600)) {
    const it = fields(piece.items.fields, raw); let id = slug(raw?.id || it[piece.items.title] || piece.items.one), n = 2;
    while (seen.has(id)) id = `${slug(raw?.id || it[piece.items.title] || piece.items.one)}-${n++}`;
    seen.add(id);
    const item = { id, ...it }; if (raw?.hidden) item.hidden = true; if (raw?.sample) item.sample = true;
    if (piece.items.kind === 'photos') { for (const k of ['w', 'h']) { const v = Math.round(Number(raw?.[k])); if (v > 0 && v < 30000) item[k] = v; } if (/^#[0-9a-f]{6}$/i.test(raw?.color || '')) item.color = raw.color; if (!item.src) continue; }
    out.items.push(item);
  }
  return out;
}

export function cleanSite(body, pieces, outfits) {
  const b = body || {}, seen = new Set();
  const order = (Array.isArray(b.order) ? b.order : []).filter(o => pieces[o?.piece] && !seen.has(o.piece) && seen.add(o.piece)).map(o => ({ piece: o.piece, on: !!o.on, ...(typeof o.nav === 'string' && { nav: line(o.nav, 24) }) }));
  for (const id of Object.keys(pieces)) if (!seen.has(id)) order.splice(-1, 0, { piece: id, on: false }); // new pieces wait in the closet, switched off
  const rank = o => (pieces[o.piece].fixed === 'first' ? 0 : pieces[o.piece].fixed === 'last' ? 2 : 1); order.sort((x, y) => rank(x) - rank(y));
  const email = line(b.email, 200);
  return {
    name: line(b.name, 60) || 'Your Name', short: line(b.short, 30), nameAccent: line(b.nameAccent, 40), tagline: line(b.tagline, 200),
    email: /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) ? email : '',
    links: (Array.isArray(b.links) ? b.links : []).slice(0, 20).map(l => ({ label: line(l?.label, 40), url: one({ type: 'url' }, l?.url) })).filter(l => l.label && l.url),
    address: /^https?:\/\/[^\s"<>]+$/i.test(line(b.address, 200)) ? line(b.address, 200) : '', description: line(b.description, 300), shareImage: one({ type: 'image' }, b.shareImage),
    outfit: outfits.some(o => o.id === b.outfit) ? b.outfit : outfits[0].id, visitorsCanChange: b.visitorsCanChange !== false, accents: b.accents !== false, order
  };
}

/** Looks at the first bytes, not the file name, to decide what an upload really is. */
export function sniff(buf) {
  const h = buf.subarray(0, 16), a = h.toString('latin1');
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return 'jpg';
  if (a.startsWith('\x89PNG\r\n\x1a\n')) return 'png';
  if (a.startsWith('RIFF') && a.slice(8, 12) === 'WEBP') return 'webp';
  if (/^GIF8[79]a/.test(a)) return 'gif';
  if (a.slice(4, 8) === 'ftyp') return /^(heic|heix|mif1|avif)/.test(a.slice(8, 12)) ? 'heic' : 'mp4';
  if (h[0] === 0x1a && h[1] === 0x45 && h[2] === 0xdf && h[3] === 0xa3) return 'webm';
  if (a.startsWith('%PDF-')) return 'pdf';
  return null;
}
export const mediaName = n => { const m = /^([a-z0-9][a-z0-9-]{1,90})\.(webp|jpe?g|png|gif|mp4|webm|pdf)$/.exec(String(n || '').toLowerCase()); return m ? { base: m[1], ext: m[2].replace('jpeg', 'jpg'), file: `${m[1]}.${m[2].replace('jpeg', 'jpg')}` } : null; };
