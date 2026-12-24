import { html, link, outside, today } from '../../lib/html.js';
import { airing } from '../../lib/seasons.js';

export default {
  name: 'Ending',
  about: 'The last scene: how to reach you, your links and the credits, with the town at night.',
  nav: 'Contact', ground: 'sky', fixed: 'last',
  settings: [
    { key: 'title', label: 'Heading', type: 'text', default: 'Say hello' },
    { key: 'accent', label: 'Small vertical text', type: 'text', default: 'エンディング' },
    { key: 'text', label: 'Invitation', type: 'text', lines: 2, default: '' },
    { key: 'credits', label: 'Credits', type: 'rows', help: 'Write {name} to use your own name.', fields: [{ key: 'label', label: 'Job', type: 'text' }, { key: 'value', label: 'Who', type: 'text' }] },
    { key: 'last', label: 'Last words', type: 'text', default: 'To be continued' },
    { key: 'lastAccent', label: 'Last words, in another language', type: 'text', default: 'つづく' }
  ],
  render({ site, settings: s, all }) {
    const me = v => String(v || '').replaceAll('{name}', site.name), air = airing(all.episodes?.settings?.seasons || []);
    return html`<div class="wrap">
      <div class="title"><h2>${s.title}</h2>${s.accent ? html`<span class="accent" lang="ja" aria-hidden="true">${s.accent}</span>` : ''}</div>
      ${s.text ? html`<p class="lead">${s.text}</p>` : ''}
      <div class="reach">
        ${site.email ? html`<p class="mail"><a href="mailto:${site.email}">${site.email}</a><button class="btn main copy" type="button" data-copy="${site.email}">Copy address</button></p>` : ''}
        ${site.links?.length ? html`<ul class="links">${site.links.filter(l => l.url).map(l => html`<li><a class="btn" href="${link(l.url)}"${outside(l.url)}>${l.label}</a></li>`)}</ul>` : ''}
      </div>
      ${s.credits?.length ? html`<dl class="roll">${s.credits.filter(c => c.value).map(c => html`<div><dt>${c.label}</dt><dd>${me(c.value)}</dd></div>`)}</dl>` : ''}
    </div>
    <p class="tbc"><span class="cut">${s.last}</span>${s.lastAccent ? html`<span class="cut" lang="ja">${s.lastAccent}</span>` : ''}<small class="air-end">${air.text}${air.detail && !air.live ? html`, ${air.detail}` : ''}</small></p>`;
  },
  mount(el, { all, toast }) {
    const a = airing(all.episodes?.settings?.seasons || [], today()), end = el.querySelector('.air-end'); if (end) end.textContent = a.text + (a.detail && !a.live ? `, ${a.detail}` : '');
    el.querySelector('.copy')?.addEventListener('click', async e => {
      const v = e.currentTarget.dataset.copy;
      try { await navigator.clipboard.writeText(v); toast('Address copied'); }
      catch { const r = document.createRange(); r.selectNodeContents(el.querySelector('.mail a')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('Address selected, press Ctrl+C to copy'); }
    });
  }
};
