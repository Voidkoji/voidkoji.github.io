import { html, today } from '../../lib/html.js';
import { airing } from '../../lib/seasons.js';

export default {
  name: 'Opening',
  about: 'The first screen: your name in the sky, and one line about you as a subtitle.',
  nav: '', ground: 'sky', fixed: 'first',
  settings: [
    { key: 'showAiring', label: 'Show which semester is on air', type: 'toggle', default: true }
  ],
  render({ site, settings, all }) {
    const words = String(site.name || 'Your Name').trim().split(/\s+/), lines = words.length > 3 ? [words.slice(0, -1).join(' '), words.at(-1)] : words;
    const seasons = all.episodes?.settings?.seasons, air = settings.showAiring !== false && seasons ? airing(seasons) : null;
    return html`
      <h1 class="name" style="--em:${(Math.max(3, ...lines.map(l => [...l].length)) * .72).toFixed(2)};--n:${lines.length}" aria-label="${site.name}">${lines.map(l => html`<span class="l">${l}</span>`)}</h1>
      ${site.nameAccent ? html`<p class="alt cut${/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(site.nameAccent) ? ' down' : ''}">${site.nameAccent}</p>` : ''}
      ${air?.text ? html`<p class="air${air.live ? ' live' : ''}"><b>${air.text}</b><span>${air.detail}</span></p>` : ''}
      <p class="sub">${site.tagline}</p>`;
  },
  mount(el, { all, world }) {
    const box = el.querySelector('.air'), seasons = all.episodes?.settings?.seasons;
    if (box && seasons) { const a = airing(seasons, today()); box.classList.toggle('live', a.live); box.firstElementChild.textContent = a.text; box.lastElementChild.textContent = a.detail; box.hidden = !a.text; }
    // The letters are painted into the world, between the clouds and the wires, exactly where the heading sits.
    const h = el.querySelector('.name');
    const paint = () => {
      if (!world?.gl) return;
      const cs = getComputedStyle(h), size = parseFloat(cs.fontSize), lh = parseFloat(cs.lineHeight), r = h.getBoundingClientRect(), y0 = r.top + scrollY;
      const c = document.createElement('canvas').getContext('2d'); c.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
      const m = c.measureText('Hg'), up = m.fontBoundingBoxAscent ?? size * .88, down = m.fontBoundingBoxDescent ?? size * .2;
      const lines = [...h.querySelectorAll('.l')].map(s => { const q = s.getBoundingClientRect(); return { text: s.textContent, x: q.left - r.left, y: q.top + scrollY - y0 + (lh - up - down) / 2 + up }; });
      world.setTitle({ rect: { x: r.left, y: y0, w: r.width, h: r.height }, lines, font: c.font, size, spacing: parseFloat(cs.letterSpacing) || 0 });
    };
    const fit = () => { // measure the real letters once the font is here, so any name fills the sky without touching the edge
      const c = document.createElement('canvas').getContext('2d'); c.font = `100px ${getComputedStyle(h).fontFamily}`;
      h.style.setProperty('--em', Math.max(1.6, ...[...h.querySelectorAll('.l')].map(s => c.measureText(s.textContent).width / 100)).toFixed(3)); paint();
    };
    addEventListener('relayout', paint); (document.fonts ? document.fonts.load(`100px Reggae`, h.textContent).catch(() => {}) : Promise.resolve()).then(fit); world?.whenReady.then(paint, () => {});
    // the terrace answers when you touch it
    el.addEventListener('click', e => { if (e.target.closest('a,button')) return; const hit = world?.poke?.(e.clientX, e.clientY); if (hit === 'student') document.dispatchEvent(new CustomEvent('say', { detail: 'Click. That one’s a keeper.' })); });
  }
};
