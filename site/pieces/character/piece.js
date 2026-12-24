import { html, text, link } from '../../lib/html.js';

// The pencil notes. For each drawing: where a note sits, what it points at, and (rarely) where its line starts, in the drawing's own units.
const PINS = {
  summer: [[462, 556, 391, 546], [452, 40, 281, 231], [452, 296, 351, 334]], // camera, bag, shirt
  monsoon: [[470, 176, 482, 92, 508, 168], [452, 470, 333, 542], [452, 770, 334, 852]], // umbrella, raincoat, boots
  festival: [[486, 606, 428, 640], [452, 296, 353, 338], [452, 36, 341, 122]], // sparkler, kurta, a thought
  winter: [[462, 556, 367, 546], [462, 76, 404, 194], [452, 330, 357, 374]] // chai, scarf, hoodie
};
const marks = o => {
  const pins = PINS[o.student] || PINS.summer, notes = [0, 1, 2].filter(i => o.notes?.[i]);
  return html`<svg class="arrows" viewBox="40 -140 665 1130" aria-hidden="true">${notes.map(i => { const [x, y, tx, ty, sx = x - 11, sy = y + 17] = pins[i], bend = Math.abs(sx - tx) < 40 ? `${sx} ${(sy + ty) / 2}` : `${(sx + tx) / 2} ${sy}`; return html`<path pathLength="1" d="M${sx} ${sy}Q${bend} ${tx} ${ty}"/><circle cx="${tx}" cy="${ty}" r="4.6"/>`; })}</svg>
            <ul class="notes">${notes.map(i => html`<li style="left:${((pins[i][0] - 40) / 6.65).toFixed(1)}%;top:${((pins[i][1] + 140) / 11.3).toFixed(1)}%">${o.notes[i]}</li>`)}</ul>`;
};

export default {
  name: 'Character sheet',
  about: 'Who you are: a short bio, a few facts, and the rail of outfits.',
  nav: 'About', ground: 'paper',
  settings: [
    { key: 'title', label: 'Heading', type: 'text', default: 'Character sheet' },
    { key: 'accent', label: 'Small vertical text', type: 'text', default: 'キャラクター設定', help: 'Decoration in any language. Leave empty to hide it.' },
    { key: 'role', label: 'What you are', type: 'text', default: 'Engineering student, first year' },
    { key: 'bio', label: 'About you', type: 'long', default: '' },
    { key: 'portrait', label: 'Photo of you', type: 'image', help: 'Optional. Without one, the sheet says the face is still a secret.' },
    { key: 'facts', label: 'Facts', type: 'rows', fields: [{ key: 'label', label: 'Label', type: 'text' }, { key: 'value', label: 'Value', type: 'text' }] },
    { key: 'cv', label: 'Link to your CV', type: 'url', help: 'Optional. Adds a button.' }
  ],
  render({ site, settings: s, outfits, outfit }) {
    return html`<div class="wrap">
      <div class="title"><h2>${s.title}</h2>${s.accent ? html`<span class="accent" lang="ja" aria-hidden="true">${s.accent}</span>` : ''}</div>
      <div class="model">
        <figure class="figure" aria-label="The student who stands on the roof, drawn from behind, in the outfit you pick">
          <div class="heads" aria-hidden="true">${[7, 6, 5, 4, 3, 2, 1, 0].map(n => html`<i>${n || ''}</i>`)}</div>
          <div class="set">
            <div class="stand"><img class="now" src="world/art/student-${outfit.student}.svg" width="500" height="1130" alt=""><img class="was" src="world/art/student-${outfit.student}.svg" width="500" height="1130" alt="" hidden></div>
            <div class="marks">${marks(outfit)}</div>
          </div>
        </figure>
        <div class="bio">
          <h3>${site.name}</h3>
          <p class="role">${s.role}</p>
          ${s.portrait ? html`<img class="portrait" src="${link(s.portrait)}" alt="${site.name}" loading="lazy">` : ''}
          <div class="prose">${text(s.bio)}</div>
          ${s.facts?.length ? html`<dl class="facts">${s.facts.filter(f => f.label && f.value).map(f => html`<div><dt>${f.label}</dt><dd>${f.value}</dd></div>`)}</dl>` : ''}
          ${s.cv ? html`<p class="cv"><a class="btn main" href="${link(s.cv)}">Open my CV</a></p>` : ''}
        </div>
      </div>
      ${site.visitorsCanChange !== false && outfits.length > 1 ? html`<div class="rack">
        <div class="ask"><h3>Pick an outfit</h3><p>The student gets changed, and so does the weather over the whole site.</p></div>
        <div class="rail" role="radiogroup" aria-label="Outfits">${outfits.map(o => html`<button type="button" class="hanger" role="radio" aria-checked="${String(o.id === outfit.id)}" data-outfit="${o.id}" tabindex="${o.id === outfit.id ? 0 : -1}"><img src="world/art/hang-${o.hanger || 'plain'}.svg" alt="" width="150" height="230" loading="lazy"><b>${o.name}</b>${site.accents !== false && o.accent ? html`<span lang="ja">${o.accent}</span>` : ''}</button>`)}</div>
      </div>` : ''}
    </div>`;
  },
  mount(el, { wear }) {
    const now = el.querySelector('.now'), was = el.querySelector('.was'), pencil = el.querySelector('.marks'), rail = el.querySelector('.rail'); let timer;
    document.addEventListener('outfit', ({ detail: o }) => {
      if (!now.src.endsWith(`student-${o.student}.svg`)) {
        was.src = now.src; now.src = `world/art/student-${o.student}.svg`;
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          was.hidden = false; now.parentElement.classList.remove('change'); void now.offsetWidth; now.parentElement.classList.add('change');
          clearTimeout(timer); timer = setTimeout(() => { was.hidden = true; now.parentElement.classList.remove('change'); }, 1150);
        }
      }
      pencil.innerHTML = String(marks(o)); pencil.classList.add('fresh');
      rail?.querySelectorAll('.hanger').forEach(h => { const on = h.dataset.outfit === o.id; h.setAttribute('aria-checked', on); h.tabIndex = on ? 0 : -1; });
    });
    rail?.addEventListener('click', e => { const h = e.target.closest('.hanger'); if (h) wear(h.dataset.outfit); });
    rail?.addEventListener('keydown', e => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault();
      const all = [...rail.children], i = (all.indexOf(document.activeElement) + step + all.length) % all.length; all[i].focus(); wear(all[i].dataset.outfit);
    });
  }
};
