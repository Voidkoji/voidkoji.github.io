// The Wardrobe: where you add photos, episodes and everything else without touching code.
// Every form here is drawn from the "settings" and "items" lists inside each piece, so new pieces get their forms for free.
import { prepare, fileName } from './camera.js';
import { small, day, today, daysUntil } from '../lib/html.js';
import { schedule } from '../lib/seasons.js';

/* ---------- tiny helpers ---------- */
const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && !k.startsWith('aria') && k !== 'list' && k !== 'form') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat(9).filter(x => x != null && x !== false)); return e;
};
const app = document.getElementById('app'), copy = v => JSON.parse(JSON.stringify(v)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let tt; const toast = m => { const t = document.querySelector('.toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); };
async function api(method, path, body, raw) {
  let r; try { r = await fetch('../api/' + path, { method, credentials: 'same-origin', headers: { ...(method !== 'GET' && { 'x-wardrobe': '1' }), ...(body && { 'content-type': raw ? 'application/octet-stream' : 'application/json' }) }, body: raw ? body : body && JSON.stringify(body) }); } catch { throw new Error(me?.mode === 'cloud' ? 'No connection. Check your internet and try again.' : 'The program is not running. Open start.bat or start.command again, then come back here.'); }
  const type = r.headers.get('content-type') || ''; if (!type.includes('json')) throw Object.assign(new Error('static'), { static: true });
  const d = await r.json(); if (!r.ok) { if (r.status === 401 && path !== 'login') { door(); } throw new Error(d.error || 'That did not work.'); } return d;
}

/* ---------- state ---------- */
let me, S; // S: { now, saved, pieces, outfits, staged, view, open }
const local = new Map(); // pictures just uploaded, so they show up before the site is rebuilt
const pic = src => local.get(src) || (/^(https?:|\.\.)/.test(src || '') ? src : '../' + small(src));
const changed = () => Object.keys(S.now).filter(k => !same(S.now[k], S.saved[k]));
const piece = id => S.pieces.find(p => p.id === id);
const site = () => S.now.site;
const samples = () => S.now.photos?.items.some(i => i.sample);
function touch() { const n = changed().length; bar.classList.toggle('on', n > 0); document.title = (n ? '* ' : '') + 'Wardrobe'; }
addEventListener('beforeunload', e => { if (S && changed().length) e.preventDefault(); });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (S) save(); } });

let saving = false;
async function save(quiet) {
  const names = changed(); if (!names.length || saving) return true; saving = true; bar.classList.add('busy');
  try {
    const r = await api('PUT', 'content', { docs: Object.fromEntries(names.map(n => [n, S.now[n]])), staged: S.staged });
    for (const n of names) { S.now[n] = copy(r.docs[n]); S.saved[n] = copy(r.docs[n]); }
    S.staged = []; if (!quiet) toast(me.mode === 'cloud' ? 'Saved. Your site updates in about a minute' : 'Saved'); touch(); if (!quiet) draw(); refresh(); return true;
  } catch (e) { toast(e.message); return false; } finally { saving = false; bar.classList.remove('busy'); }
}
async function upload(file, onStep) {
  if (/^video\//.test(file.type)) { const ext = file.type.includes('webm') ? 'webm' : 'mp4'; if (file.size > me.maxUpload) throw new Error(`${file.name} is ${Math.round(file.size / 1048576)} MB. The limit here is ${Math.round(me.maxUpload / 1048576)} MB. Put it on YouTube or Instagram and paste the link instead.`); const r = await api('POST', `media/${fileName(file.name)}.${ext}`, file, true); if (r.staged) S.staged.push(r.staged); local.set(r.src, URL.createObjectURL(file)); return { src: r.src }; }
  const p = await prepare(file, me.maxUpload * .95); onStep?.();
  const a = await api('POST', `media/${p.name}.${p.ext}`, p.large, true), b = await api('POST', `media/${p.name}-s.${p.ext}`, p.small, true);
  for (const r of [a, b]) if (r.staged) S.staged.push(r.staged); local.set(a.src, URL.createObjectURL(p.small)); return { src: a.src, w: p.w, h: p.h, color: p.color, settings: p.settings };
}
const pickFiles = (accept, multiple, done) => { const i = h('input', { type: 'file', accept, multiple, hidden: true, onchange: () => { done([...i.files]); i.remove(); } }); document.body.append(i); i.click(); };

/* ---------- form fields ---------- */
let uid = 0;
function field(f, value, set) {
  const id = `f${++uid}`, put = v => { set(v); touch(); }, wrap = (ctl, extra) => h('div', { class: `field ${f.type}` }, h('label', { for: id }, f.label, f.required ? h('i', {}, ' needed') : null), ctl, f.help ? h('small', {}, f.help) : null, extra);
  const input = (type, more = {}) => h('input', { id, type, value: value ?? '', autocomplete: 'off', oninput: e => put(e.target.value), ...more });
  switch (f.type) {
    case 'long': { const t = h('textarea', { id, rows: 6, value: value || '', oninput: e => { grow(); put(e.target.value); } }), grow = () => { t.style.height = 'auto'; t.style.height = Math.min(560, t.scrollHeight + 4) + 'px'; }; requestAnimationFrame(grow); return wrap(t, h('small', { class: 'how' }, 'Leave an empty line for a new paragraph. **bold**, *italic*, [text](https://link), ## heading, - list')); }
    case 'toggle': return h('div', { class: 'field toggle' }, h('label', { class: 'switch' }, h('input', { id, type: 'checkbox', checked: !!value, onchange: e => put(e.target.checked) }), h('span', { 'aria-hidden': 'true' }), f.label), f.help ? h('small', {}, f.help) : null);
    case 'date': return wrap(input('date'));
    case 'url': return wrap(input('text', { inputMode: 'url', placeholder: 'https://', spellcheck: false }));
    case 'number': if (f.key === 'season') { const list = S.now.episodes?.settings.seasons || []; return wrap(h('select', { id, onchange: e => put(Number(e.target.value)) }, list.map((s, i) => h('option', { value: i + 1, selected: Number(value) === i + 1 }, s.label || `Semester ${i + 1}`)))); } return wrap(input('number', { min: f.min, max: f.max, oninput: e => put(Number(e.target.value)) }));
    case 'choice': return h('fieldset', { class: 'field choice' }, h('legend', {}, f.label), h('div', {}, f.options.map(o => h('label', {}, h('input', { type: 'radio', name: id, value: o, checked: value === o, onchange: () => put(o) }), h('span', {}, o)))));
    case 'list': {
      const chips = h('div', { class: 'chips' }), items = [...(value || [])], box = h('input', { id, type: 'text', placeholder: items.length ? 'Add another' : 'Type one and press Enter', autocomplete: 'off', onkeydown: e => { if ((e.key === 'Enter' || e.key === ',') && box.value.trim()) { e.preventDefault(); add(); } else if (e.key === 'Backspace' && !box.value && items.length) { items.pop(); put([...items]); paint(); } }, onblur: () => box.value.trim() && add() });
      const add = () => { items.push(...box.value.split(',').map(s => s.trim()).filter(Boolean)); box.value = ''; put([...items]); paint(); }, paint = () => { chips.replaceChildren(...items.map((t, i) => h('span', {}, t, h('button', { type: 'button', 'aria-label': `Remove ${t}`, onclick: () => { items.splice(i, 1); put([...items]); paint(); } }, '×'))), box); }; paint(); return wrap(chips);
    }
    case 'rows': {
      const rows = copy(value || []), body = h('div', { class: 'rows' }), send = () => put(copy(rows));
      const paint = () => body.replaceChildren(...rows.map((r, i) => h('div', { class: 'row' }, f.fields.map(q => field(q, r[q.key], v => { r[q.key] = v; send(); })), h('div', { class: 'row-tools' }, i ? h('button', { type: 'button', class: 'mini', 'aria-label': 'Move up', onclick: () => { rows.splice(i - 1, 0, rows.splice(i, 1)[0]); send(); paint(); } }, '↑') : null, h('button', { type: 'button', class: 'mini', 'aria-label': 'Remove this row', onclick: () => { rows.splice(i, 1); send(); paint(); } }, '×')))), h('button', { type: 'button', class: 'btn quiet', onclick: () => { rows.push(Object.fromEntries(f.fields.map(q => [q.key, q.default ?? (q.type === 'toggle' ? false : '')]))); send(); paint(); body.querySelector('.row:last-of-type input')?.focus(); } }, 'Add a row')); paint();
      return h('fieldset', { class: 'field rows-field' }, h('legend', {}, f.label), f.help ? h('small', {}, f.help) : null, body);
    }
    case 'image': case 'video': {
      const box = h('div', { class: 'picker' }), vid = f.type === 'video';
      const take = async files => { const file = files[0]; if (!file) return; box.classList.add('busy'); try { const r = await upload(file); put(r.src, r); value = r.src; paint(); f.after?.(r); } catch (e) { toast(e.message); } box.classList.remove('busy'); };
      const pick = () => pickFiles(vid ? 'video/mp4,video/webm' : 'image/*', false, take);
      const paint = () => box.replaceChildren(value ? (vid ? h('video', { src: local.get(value) || '../' + value, controls: true, preload: 'metadata' }) : h('img', { src: pic(value), alt: '' })) : h('p', {}, vid ? 'No video yet' : 'No picture yet'), h('div', {}, h('button', { id, type: 'button', class: 'btn quiet', onclick: pick }, value ? 'Replace' : vid ? 'Choose a video' : 'Choose a picture'), value && !f.required ? h('button', { type: 'button', class: 'btn quiet', onclick: () => { value = ''; put(''); paint(); } }, 'Remove') : null)); paint();
      drops(box, take); return wrap(box);
    }
    default: if (!f.lines) return wrap(input('text')); return wrap(h('textarea', { id, rows: f.lines, value: value || '', onkeydown: e => e.key === 'Enter' && e.preventDefault(), oninput: e => put(e.target.value) }));
  }
}
const form = (list, values, after) => h('div', { class: 'form' }, list.map(f => field({ ...f, after: f.type === 'image' ? after : null }, values[f.key], v => { values[f.key] = v; })));
function drops(el, take) { el.addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); el.classList.add('over'); } }); el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) el.classList.remove('over'); }); el.addEventListener('drop', e => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); e.stopPropagation(); el.classList.remove('over'); take([...e.dataTransfer.files]); }); }

/** Drag to reorder, for a list or a grid. Works with mouse, pen and touch (press the handle). */
function sortable(box, handle, move) {
  box.addEventListener('pointerdown', e => {
    const grip = e.target.closest(handle), el = grip?.closest('[data-i]'); if (!el || e.button) return; e.preventDefault(); grip.setPointerCapture(e.pointerId);
    const from = Number(el.dataset.i); let to = from; el.classList.add('lift');
    const on = ev => { const over = document.elementsFromPoint(ev.clientX, ev.clientY).find(x => x.parentElement === box && x.dataset.i != null && x !== el); box.querySelectorAll('.mark').forEach(x => x.classList.remove('mark')); if (over) { to = Number(over.dataset.i); over.classList.add('mark'); } else to = from; };
    const off = () => { grip.removeEventListener('pointermove', on); el.classList.remove('lift'); box.querySelectorAll('.mark').forEach(x => x.classList.remove('mark')); if (to !== from) move(from, to); };
    grip.addEventListener('pointermove', on); grip.addEventListener('pointerup', off, { once: true }); grip.addEventListener('pointercancel', off, { once: true });
  });
}
const shift = (list, a, b) => list.splice(b, 0, list.splice(a, 1)[0]);
const confirmBtn = (label, sure, run) => { let armed; const b = h('button', { type: 'button', class: 'btn quiet danger', onclick: () => { if (armed) { clearTimeout(armed); run(); } else { b.textContent = sure; b.classList.add('armed'); armed = setTimeout(() => { armed = 0; b.textContent = label; b.classList.remove('armed'); }, 3500); } } }, label); return b; };

/* ---------- screens ---------- */
const views = {
  home() {
    const s = site(), eps = S.now.episodes?.items || [], real = (S.now.photos?.items || []).filter(p => !p.sample), sem = schedule(S.now.episodes?.settings.seasons || []);
    const todo = [
      ['Put your own name in the sky', s.name !== 'Your Name', 'you'], ['Say who you are in one line', !!s.tagline, 'you'], ['Add the email people should write to', !!s.email && s.email !== 'you@example.com', 'you'], ['Point the links at your own profiles', s.links.length > 0 && !s.links.some(l => l.url.includes('your-username')), 'you'],
      ['Hang your first photographs', real.length > 0, 'photos'], ['Write your first real episode', eps.some(e => e.id !== 'website'), 'episodes'], ['Put the site online', !!S.online, 'publish']
    ], left = todo.filter(t => !t[1]).length;
    return [head(left ? 'Good, it’s running' : 'Everything is hung up', left ? 'Work down this list and the site is yours. Nothing is public until you publish.' : 'Add to it whenever you finish something.'),
      h('div', { class: 'quick' }, h('button', { type: 'button', class: 'btn main', onclick: () => addPhotos() }, 'Add photos'), h('button', { type: 'button', class: 'btn', onclick: () => newItem('episodes') }, 'Add an episode'), h('button', { type: 'button', class: 'btn', onclick: () => go('outfits') }, 'Change outfit')),
      left ? h('ul', { class: 'todo' }, todo.map(([t, done, v]) => h('li', { class: done ? 'done' : '' }, h('button', { type: 'button', onclick: () => go(v) }, h('span', { 'aria-hidden': 'true' }, done ? '✓' : ''), t, done ? h('span', { class: 'sr' }, ' (done)') : null)))) : null,
      h('dl', { class: 'facts-now' }, fact('On air', sem.live ? sem.live.label : 'Between semesters'), fact('Next', sem.next ? `${sem.next.label}${sem.next.start ? `, ${daysUntil(sem.next.start) > 0 ? `in ${daysUntil(sem.next.start)} days` : day(sem.next.start)}` : ''}` : 'Nothing planned'), fact('Photos on the train', String(real.length)), fact('Episodes', String(eps.length)))];
  },
  you() {
    const s = site(), set = k => v => { s[k] = v; };
    return [head('You', 'Used across the whole site and in search results.'), h('div', { class: 'form' },
      field({ label: 'Your full name', type: 'text' }, s.name, set('name')), field({ label: 'What people call you', type: 'text', help: 'Optional. This goes on your name tag in the menu.' }, s.short, set('short')), field({ label: 'Your name in another script', type: 'text', help: 'Optional. Shown down the side of the first screen: বাংলা, हिन्दी, 日本語, anything.' }, s.nameAccent, set('nameAccent')),
      field({ label: 'One line about you', type: 'text', help: 'Set like a subtitle on the first screen. Keep it under 90 letters.' }, s.tagline, set('tagline')), field({ label: 'Email', type: 'text' }, s.email, set('email')),
      field({ label: 'Links', type: 'rows', fields: [{ key: 'label', label: 'Name', type: 'text' }, { key: 'url', label: 'Address', type: 'url' }] }, s.links, set('links'))),
      h('details', { class: 'more' }, h('summary', {}, 'When someone shares your site'), h('div', { class: 'form' }, field({ label: 'Address of your site', type: 'url', help: 'Fill this in once the site is online, so shared links show a picture.' }, s.address, set('address')), field({ label: 'Description for search engines', type: 'text', help: 'If you leave this empty, your one line is used.' }, s.description, set('description')), field({ label: 'Picture shown with the link', type: 'image' }, s.shareImage, set('shareImage'))), h('p', {}, h('button', { type: 'button', class: 'btn', onclick: e => sharePicture(e.currentTarget) }, 'Paint one with my name'))),
      h('p', { class: 'hint' }, 'Your bio, facts and CV are in ', h('button', { type: 'button', class: 'as-link', onclick: () => go('character') }, 'Character sheet'), '.')];
  },
  outfits() {
    const s = site();
    return [head('Outfits', 'An outfit is the weather, the colours and what the student on the roof is wearing. Visitors see the one you pick here first.'),
      h('div', { class: 'outfits' }, S.outfits.map(o => h('button', { type: 'button', class: 'outfit', 'aria-pressed': String(s.outfit === o.id), style: `--sky:linear-gradient(${o.sky.join(',')})`, onclick: () => { s.outfit = o.id; touch(); draw(); } }, h('span', { class: 'swatch' }, h('img', { src: `../world/art/hang-${o.hanger || 'plain'}.svg`, alt: '' })), h('b', {}, o.name), h('small', {}, o.about)))),
      h('div', { class: 'form' }, field({ label: 'Let visitors try on other outfits', type: 'toggle' }, s.visitorsCanChange, v => { s.visitorsCanChange = v; }), field({ label: 'Show the small Japanese decorations', type: 'toggle', help: 'You can also replace each one with Bengali, Hindi or anything else, inside each piece.' }, s.accents, v => { s.accents = v; })),
      h('p', { class: 'hint' }, 'To make a new outfit, copy one of the files in site/outfits, change the colours and restart. The guide in CLAUDE.md explains every line, and free Claude can write one for you.')];
  },
  publish() {
    const box = h('div', { class: 'pub' }, h('p', {}, 'Looking…')), past = h('div', { class: 'past' });
    const show = st => {
      S.pub = st; S.online = !!(st.state === 'cloud' || (st.state === 'ready' && st.last && !st.ahead)); const url = h('input', { id: 'repo', type: 'text', value: st.url || '', placeholder: 'https://github.com/your-username/portfolio', spellcheck: false, autocomplete: 'off' });
      const run = async b => { if (!await save(true)) return; b.disabled = true; b.textContent = 'Sending…'; try { const r = await api('POST', 'publish', { url: url.value }); show(r); toast('Published'); } catch (e) { b.disabled = false; b.textContent = 'Publish'; note.textContent = e.message; note.hidden = false; } }, note = h('p', { class: 'warn', role: 'alert', hidden: true });
      const btn = h('button', { type: 'button', class: 'btn main', onclick: () => run(btn) }, 'Publish');
      box.replaceChildren(...{
        cloud: () => [h('p', {}, 'This copy publishes itself. Each time you save, the site updates in about a minute.')],
        'no-git': () => [h('p', {}, 'Publishing needs a free program called Git. Install it with the default options, close this window, then start the site again.'), h('a', { class: 'btn main', href: 'https://git-scm.com/downloads', target: '_blank', rel: 'noopener' }, 'Get Git')],
        other: () => [h('p', {}, st.state === 'ready' ? (st.changed || st.ahead || changed().length ? 'You have changes that are not online yet.' : 'The site online matches this one.') : 'Connect this folder to GitHub once. After that, publishing is this one button.'),
          st.state === 'ready' ? null : h('ol', { class: 'steps' }, h('li', {}, h('a', { href: 'https://github.com/new', target: '_blank', rel: 'noopener' }, 'Make a new repository on GitHub'), '. Name it portfolio, choose Public, and leave every box unticked.'), h('li', {}, 'Paste its address here and press Publish.'), h('li', {}, 'In that repository open Settings, then Pages, and set Source to GitHub Actions.'), h('li', {}, 'Open the Actions tab, choose "Put the site online" and press Run workflow. Only needed this first time.')),
          h('div', { class: 'field' }, h('label', { for: 'repo' }, 'Address of your GitHub repository'), url), btn, note, st.site ? h('p', { class: 'hint' }, 'Your site: ', h('a', { href: st.site, target: '_blank', rel: 'noopener' }, st.site), st.last ? `. Last sent ${new Date(st.last).toLocaleString()}.` : '') : null]
      }[st.state === 'cloud' || st.state === 'no-git' ? st.state : 'other']().filter(Boolean));
    };
    api('GET', 'publish').then(show).catch(e => box.replaceChildren(h('p', { class: 'warn' }, e.message)));
    api('GET', 'history').then(({ list }) => past.replaceChildren(list.length ? h('ul', {}, list.slice(0, 20).map(v => h('li', {}, h('span', {}, h('b', {}, v.what), h('small', {}, new Date(v.when).toLocaleString())), confirmBtn('Undo from here', 'Yes, go back', async () => { try { await api('POST', 'restore', { id: v.id }); await load(); toast('Went back'); go('publish'); } catch (e) { toast(e.message); } })))) : h('p', {}, 'Nothing has been changed yet.'))).catch(() => {});
    return [head('Publish', 'Send your site to the internet.'), box, h('h3', { class: 'sub' }, 'Older versions'), h('p', { class: 'hint' }, 'Each line is a change you saved. Undoing one goes back to how everything was just before it.'), past];
  }
};
const head = (t, d) => h('header', { class: 'head' }, h('h2', { tabIndex: -1 }, t), d ? h('p', {}, d) : null);
const fact = (a, b) => h('div', {}, h('dt', {}, a), h('dd', {}, b));

/* ---------- one piece ---------- */
function pieceView(id) {
  const p = piece(id), doc = S.now[id], o = site().order.find(x => x.piece === id), it = p.items, i = S.open;
  if (it && i != null && doc.items[i]) return itemView(p, doc, i);
  const settings = h('div', { class: 'form' }, form(p.settings.filter(f => f.type !== 'rows'), doc.settings), form(p.settings.filter(f => f.type === 'rows'), doc.settings));
  const out = [head(p.name, p.about), p.fixed ? null : h('div', { class: 'form tight' }, field({ label: o.on ? 'On the site' : 'In the closet, not on the site', type: 'toggle' }, o.on, v => { o.on = v; draw(); }), p.nav ? field({ label: 'Name in the menu', type: 'text', help: 'Empty keeps it out of the menu.' }, o.nav ?? p.nav, v => { o.nav = v; }) : null)];
  if (it) {
    const photos = it.kind === 'photos', list = h('ul', { class: photos ? 'wall' : 'stack' }, doc.items.map((x, n) => h('li', { 'data-i': n, class: x.hidden ? 'off' : '' }, h('button', { type: 'button', class: 'open', onclick: () => go(id, n) }, it.picture ? h('span', { class: 'thumb' }, x[it.picture] ? h('img', { src: pic(x[it.picture]), alt: '', loading: 'lazy' }) : null) : null, h('span', { class: 'what' }, h('b', {}, x[it.title] || (photos ? 'No title yet' : 'Untitled')), h('small', {}, [x.sample && 'Sample', x.hidden && 'Hidden', x.kind, x.album, x.date && day(x.date)].filter(Boolean).join(', ')))), h('button', { type: 'button', class: 'grip', 'aria-label': 'Drag to move', tabIndex: -1 }))));
    sortable(list, '.grip', (a, b) => { shift(doc.items, a, b); touch(); draw(); });
    const zone = h('div', { class: 'zone' }, h('button', { type: 'button', class: 'btn main', onclick: () => (photos ? addPhotos() : newItem(id)) }, photos ? 'Add photos' : `Add ${/^[aeiou]/.test(it.one) ? 'an' : 'a'} ${it.one}`), photos ? h('p', {}, 'Or drop them here. Camera settings are filled in for you, and the location hidden inside each photo is removed.') : null); if (photos) drops(zone, addPhotos);
    out.push(zone, photos && samples() && doc.items.some(x => !x.sample) ? h('p', { class: 'hint' }, 'The samples no longer show on your site. ', h('button', { type: 'button', class: 'as-link', onclick: () => { doc.items = doc.items.filter(x => !x.sample); touch(); draw(); } }, 'Clear them out')) : null, list, h('details', { class: 'more' }, h('summary', {}, 'Heading and settings'), settings));
  } else out.push(settings);
  return out;
}
function itemView(p, doc, i) {
  const x = doc.items[i], it = p.items, back = () => go(p.id), move = d => { shift(doc.items, i, i + d); touch(); go(p.id, i + d); };
  return [h('p', { class: 'crumb' }, h('button', { type: 'button', class: 'as-link', onclick: back }, `Back to ${p.name.toLowerCase()}`)), head(x[it.title] || `New ${it.one}`), form(it.fields, x, r => { if (r.w) Object.assign(x, { w: r.w, h: r.h, color: r.color }); if (it.kind === 'photos') delete x.sample; }),
    h('div', { class: 'item-tools' }, h('button', { type: 'button', class: 'btn quiet', onclick: () => { x.hidden = !x.hidden; touch(); draw(); } }, x.hidden ? 'Show on the site' : 'Hide from the site'), i ? h('button', { type: 'button', class: 'btn quiet', onclick: () => move(-1) }, 'Move earlier') : null, i < doc.items.length - 1 ? h('button', { type: 'button', class: 'btn quiet', onclick: () => move(1) }, 'Move later') : null, confirmBtn(`Delete this ${it.one}`, 'Yes, delete it', () => { doc.items.splice(i, 1); touch(); back(); }))];
}
function newItem(id) {
  const p = piece(id), sem = schedule(S.now.episodes?.settings.seasons || []), x = Object.fromEntries(p.items.fields.map(f => [f.key, f.key === 'date' ? today() : f.key === 'season' ? (sem.live || sem.next || { n: 1 }).n : f.default ?? (f.type === 'list' || f.type === 'rows' ? [] : f.type === 'toggle' ? false : '')]));
  S.now[id].items.unshift(x); const o = site().order.find(q => q.piece === id); if (!o.on) { o.on = true; toast(`${p.name} is on the site now`); } touch(); go(id, 0);
}
async function addPhotos(files) {
  if (!files) return pickFiles('image/*', true, addPhotos); files = files.filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|hei[cf])$/i.test(f.name)); if (!files.length) return toast('Those are not pictures.');
  if (S.view !== 'photos' || S.open != null) go('photos'); const doc = S.now.photos, note = h('p', { class: 'work', role: 'status' }); app.querySelector('.zone')?.append(note); let n = 0, bad = []; const album = doc.items.find(x => !x.sample)?.album || '';
  for (const f of files) { note.textContent = `Developing ${n + bad.length + 1} of ${files.length}`; try { const r = await upload(f); doc.items.splice(n, 0, { ...Object.fromEntries(piece('photos').items.fields.map(q => [q.key, ''])), album, src: r.src, w: r.w, h: r.h, color: r.color, ...r.settings }); n++; } catch (e) { bad.push(e.message); } }
  touch(); if (n) await save(true); draw(); toast(bad.length ? bad[0] : n === 1 ? 'Photo added. Give it a title' : `${n} photos added`);
}
async function sharePicture(btn) {
  btn.disabled = true; const text = btn.textContent; btn.textContent = 'Painting…';
  try {
    const { World } = await import('../world/world.js'), box = h('div', { style: 'position:fixed;left:-3000px;top:0;width:1200px;height:630px' }), c = h('canvas', { style: 'width:1200px;height:630px;display:block' }); box.append(c); document.body.append(box);
    const id = site().outfit, o = { id, ...await (await fetch(`../outfits/${id}.json`)).json() }, w = new World(c, { art: '../world/art/', still: true }); await w.init(o); w.maxDpr = 1; w.quality = 1 / Math.min(devicePixelRatio || 1, 1); w.resize(); await document.fonts.load('100px Reggae', site().name);
    const words = site().name.split(/\s+/), lines = words.length > 3 ? [words.slice(0, -1).join(' '), words.at(-1)] : words, m = document.createElement('canvas').getContext('2d'); m.font = '100px Reggae, sans-serif'; const size = Math.min(150, 400 / lines.length, 470 / Math.max(...lines.map(l => m.measureText(l).width / 100)));
    w.setTitle({ rect: { x: 130, y: 70, w: 520, h: size * .95 * lines.length }, lines: lines.map((t, i) => ({ text: t, x: 0, y: size * (.84 + i * .95) })), font: `${size}px Reggae, sans-serif`, size }); w.scroll = { top: 0, end: 9, day: 0 }; w.settle();
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .88)), name = `share-${Math.random().toString(36).slice(2, 7)}`; const r = await api('POST', `media/${name}.jpg`, blob, true); if (r.staged) S.staged.push(r.staged); local.set(r.src, URL.createObjectURL(blob)); site().shareImage = r.src; box.remove(); w.gl.getExtension('WEBGL_lose_context')?.loseContext(); touch(); draw(); app.querySelector('details.more')?.setAttribute('open', ''); toast('Painted. Save to keep it');
  } catch (e) { console.error(e); toast('This browser could not paint it. Try Chrome or Edge.'); btn.disabled = false; btn.textContent = text; }
}

/* ---------- frame around the screens ---------- */
let bar, frame, main, menu, previewOpen = false;
function go(view, open = null) { S.view = view; S.open = open; draw(); main.scrollTo?.(0, 0); if (innerWidth < 1000) scrollTo(0, 0); main.querySelector('h2')?.focus({ preventScroll: true }); refresh(true); }
function draw() {
  const at = main.scrollTop, v = S.view; main.replaceChildren(...(views[v] ? views[v]() : pieceView(v)).filter(Boolean)); main.scrollTop = at; drawMenu();
}
function drawMenu() {
  const item = (id, label, extra) => h('button', { type: 'button', class: 'nav', 'aria-current': S.view === id ? 'page' : null, onclick: () => go(id) }, label, extra), order = site().order, on = order.filter(o => o.on), off = order.filter(o => !o.on);
  const rail = h('ol', { class: 'rail-list' }, order.map((o, i) => (o.on ? h('li', { 'data-i': i, class: piece(o.piece).fixed ? 'fixed' : '' }, item(o.piece, piece(o.piece).name), piece(o.piece).fixed ? null : h('button', { type: 'button', class: 'grip', 'aria-label': `Drag ${piece(o.piece).name} to move it on the page`, tabIndex: -1 })) : null)));
  sortable(rail, '.grip', (a, b) => { const f = site().order, first = piece(f[b].piece).fixed; if (first) return; shift(f, a, b); touch(); drawMenu(); });
  menu.replaceChildren(item('home', 'Start'), item('you', 'You'), item('outfits', 'Outfits'), h('p', { class: 'group' }, 'On the rail'), rail, off.length ? h('p', { class: 'group' }, 'In the closet') : null, ...off.map(o => item(o.piece, piece(o.piece).name)), h('p', { class: 'group' }), item('publish', 'Publish')); if (!on.length) rail.remove();
}
let rt; function refresh(scrollOnly) { if (!frame) return; const id = S.view === 'opening' || !piece(S.view) ? 'top' : S.view, w = frame.contentWindow; clearTimeout(rt); if (scrollOnly) { try { const el = w.document.getElementById(id); if (el) w.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + w.scrollY - 60), behavior: 'instant' }); } catch { /* still loading */ } return; } if (me.mode === 'cloud') return; rt = setTimeout(() => { frame.src = `../?v=${Date.now()}`; }, 120); }
function shell() {
  main = h('main', { class: 'desk' }); menu = h('nav', { class: 'menu', 'aria-label': 'Wardrobe' });
  bar = h('div', { class: 'savebar' }, h('span', {}, 'You have changes that are not saved.'), h('button', { type: 'button', class: 'btn', onclick: () => { S.now = copy(S.saved); S.open = null; touch(); draw(); } }, 'Throw away'), h('button', { type: 'button', class: 'btn main', onclick: () => save() }, 'Save'));
  frame = h('iframe', { title: 'Preview of your site', src: '../', onload: () => refresh(true) }); // scrolled from here: a # in the address would drag this page along with it
  const size = m => { side.classList.toggle('tall', m); a.setAttribute('aria-pressed', !m); b.setAttribute('aria-pressed', m); }, a = h('button', { type: 'button', 'aria-pressed': 'true', onclick: () => size(false) }, 'Laptop'), b = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => size(true) }, 'Phone'), side = h('aside', { class: 'mirror' }, h('div', { class: 'mirror-top' }, h('b', {}, 'Mirror'), h('div', { class: 'seg' }, a, b), h('a', { class: 'btn', href: '../', target: '_blank' }, 'Open the site')), h('div', { class: 'glass-box' }, frame), h('p', { class: 'under-glass' }, 'Changes show up here when you save.'));
  app.replaceChildren(h('header', { class: 'top' }, h('h1', {}, 'Wardrobe'), menu, me.open ? null : h('button', { type: 'button', class: 'nav out', onclick: async () => { await api('POST', 'logout'); location.reload(); } }, 'Sign out')), h('div', { class: 'middle' }, main, bar), side);
  const fit = () => { const box = side.querySelector('.glass-box'), tall = side.classList.contains('tall'), room = side.clientHeight - side.querySelector('.mirror-top').offsetHeight - 60, w = tall ? 390 : 1360, k = Math.min(1, box.clientWidth / w, tall ? room / 780 : 9), H = tall ? room / k : Math.min(room / k, 860); box.style.height = `${H * k}px`; frame.style.cssText = `width:${w}px;height:${H}px;transform:scale(${k});left:${(box.clientWidth - w * k) / 2}px`; }; new ResizeObserver(fit).observe(side); new MutationObserver(fit).observe(side, { attributes: true, attributeFilter: ['class'] });
}
async function load() { const c = await api('GET', 'closet'); S = { ...(S || { view: 'home', open: null }), now: c.content, saved: copy(c.content), pieces: c.pieces, outfits: c.outfits, staged: [] }; if (S.open != null) S.open = null; if (bar) touch(); }
function door(error) {
  const pass = h('input', { id: 'pw', type: 'password', autocomplete: 'current-password', required: true }), msg = h('p', { class: 'warn', role: 'alert', hidden: !error }, error || '');
  app.replaceChildren(h('form', { class: 'door', onsubmit: async e => { e.preventDefault(); try { await api('POST', 'login', { password: pass.value }); start(); } catch (x) { msg.textContent = x.message; msg.hidden = false; pass.select(); } } }, h('img', { src: '../world/art/driver.svg', alt: '', width: 110 }), h('h1', {}, 'Wardrobe'), h('div', { class: 'field' }, h('label', { for: 'pw' }, 'Password'), pass), msg, h('button', { class: 'btn main' }, 'Open'))); pass.focus();
}
async function start() {
  try { me = await api('GET', 'me'); } catch (e) { app.replaceChildren(h('div', { class: 'door' }, h('img', { src: '../world/art/driver.svg', alt: '', width: 110 }), h('h1', {}, 'The wardrobe is locked'), h('p', {}, e.static ? 'This is the public copy of the site, so there is nothing to edit here. Open the project on your computer and double-click start.bat or start.command.' : e.message), h('a', { class: 'btn', href: '../' }, 'Back to the site'))); return; }
  if (!me.signedIn) return door(me.ready ? '' : 'No password has been set on this host yet.');
  try { await load(); shell(); api('GET', 'publish').then(st => { S.pub = st; S.online = !!(st.state === 'cloud' || (st.state === 'ready' && st.last && !st.ahead)); if (S.view === 'home') draw(); }).catch(() => {}); draw(); touch(); } catch (e) { app.replaceChildren(h('div', { class: 'door' }, h('h1', {}, 'That did not open'), h('p', {}, e.message))); }
}
start();
