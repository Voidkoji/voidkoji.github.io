// Small helpers shared by the server (which writes the page) and the browser (which brings it to life).

export class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(String(s ?? ''));
const escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const print = v => (v == null || v === true || v === false ? '' : Array.isArray(v) ? v.map(print).join('') : v instanceof Raw ? v.s : escape(v));

/** html`<p>${text}</p>`: anything you put in ${} is made safe, so typed text can never break the page. */
export const html = (parts, ...values) => raw(parts.reduce((out, s, i) => out + s + (i < values.length ? print(values[i]) : ''), ''));

/** Only real links get through. */
export function link(u) {
  u = String(u || '').trim();
  if (/^(https?:\/\/|mailto:|tel:|#|\.?\/(?!\/)|(media|world)\/)/i.test(u)) return u;
  if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(u)) return 'mailto:' + u;
  if (/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(u)) return 'https://' + u;
  return '#';
}
/** Every uploaded picture has a small copy next to it: media/x.webp -> media/x-s.webp. Only the painted share-*.jpg has none. */
export const small = u => (/^media\/(?!share-)/.test(u || '') ? u.replace(/(\.\w+)$/, '-s$1') : link(u));
export const outside = u => (/^https?:/i.test(link(u)) ? raw(' target="_blank" rel="noopener"') : '');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** '2027-01-02' -> '2 January 2027'. Also takes '2027-01' and '2027'. */
export function day(d) {
  const [y, m, n] = String(d || '').split('-').map(Number);
  return !y ? '' : [n || '', MONTHS[(m || 0) - 1] || '', y].filter(Boolean).join(' ');
}
export const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
export const daysUntil = d => { const [y, m, n] = d.split('-').map(Number), t = new Date(); return Math.round((new Date(y, m - 1, n) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5); };
export const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'item';

/** The simple text formatting used in stories and notes: **bold**, *italic*, `code`, links, images, lists, ## headings, > quotes, ``` code. */
export function text(src) {
  const inline = s => escape(s)
    .replace(/`([^`]+)`/g, (_, c) => `<code>${c}</code>`)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, a, u) => `<img src="${escape(link(u))}" alt="${a}" loading="lazy">`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, a, u) => { const l = link(u.replace(/&amp;/g, '&')); return `<a href="${escape(l)}"${/^https?:/.test(l) ? ' target="_blank" rel="noopener"' : ''}>${a}</a>`; })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  const out = [];
  const blocks = String(src || '').replace(/\r/g, '').split(/(```[\s\S]*?```)/);
  for (const b of blocks) {
    if (b.startsWith('```')) { out.push(`<pre><code>${escape(b.replace(/^```[^\n]*\n?/, '').replace(/\n?```$/, ''))}</code></pre>`); continue; }
    for (const p of b.split(/\n\s*\n/)) {
      const lines = p.split('\n').filter(l => l.trim()); if (!lines.length) continue;
      if (/^#{1,4}\s/.test(lines[0])) { out.push(`<h4>${inline(lines[0].replace(/^#+\s/, ''))}</h4>`); lines.shift(); if (!lines.length) continue; }
      if (lines.every(l => /^\s*[-*]\s/.test(l))) out.push(`<ul>${lines.map(l => `<li>${inline(l.replace(/^\s*[-*]\s/, ''))}</li>`).join('')}</ul>`);
      else if (lines.every(l => /^\s*\d+[.)]\s/.test(l))) out.push(`<ol>${lines.map(l => `<li>${inline(l.replace(/^\s*\d+[.)]\s/, ''))}</li>`).join('')}</ol>`);
      else if (lines.every(l => /^>\s?/.test(l))) out.push(`<blockquote>${inline(lines.map(l => l.replace(/^>\s?/, '')).join(' '))}</blockquote>`);
      else out.push(`<p>${lines.map(inline).join('<br>')}</p>`);
    }
  }
  return raw(out.join('\n'));
}
export const plain = s => String(s || '').replace(/[*_`#>]|\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
