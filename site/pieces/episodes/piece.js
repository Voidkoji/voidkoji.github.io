import { html, text, link, outside, day, small } from '../../lib/html.js';
import { schedule, airing } from '../../lib/seasons.js';

const SPINES = ['#e8432e', '#2f8f95', '#f2b01e', '#c4214f', '#1f7a68', '#5a6ea8', '#e07a4a', '#6b4a9c'];
const KINDS = ['Project', 'Hackathon', 'Win', 'Certificate', 'Event', 'Internship', 'Talk', 'Special'];
const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7);
const cover = e => (e.cover ? small(e.cover) : `world/art/card-${hash(e.id) % 6 + 1}.webp`);
const big = e => (e.cover ? link(e.cover) : cover(e));
const ago = (a, b) => (a.date || '').localeCompare(b.date || '');

export default {
  name: 'Episodes',
  about: 'Projects, hackathons, wins and certificates. One season for each semester.',
  nav: 'Work', ground: 'sky',
  settings: [
    { key: 'title', label: 'Heading', type: 'text', default: 'Episodes' },
    { key: 'accent', label: 'Small vertical text', type: 'text', default: '各話リスト' },
    { key: 'intro', label: 'Line under the heading', type: 'text', default: 'One season per semester. A new episode goes up whenever I finish something.' },
    { key: 'seasons', label: 'Semesters', type: 'rows', help: 'The site works out which one is on air from the dates.', fields: [{ key: 'label', label: 'Name', type: 'text' }, { key: 'start', label: 'Starts', type: 'date' }, { key: 'end', label: 'Ends', type: 'date' }, { key: 'finished', label: 'Finished', type: 'toggle' }] }
  ],
  items: {
    one: 'episode', many: 'episodes', title: 'title', picture: 'cover',
    fields: [
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'kind', label: 'What is it?', type: 'choice', options: KINDS, default: 'Project' },
      { key: 'season', label: 'Semester', type: 'number', min: 1, max: 12, default: 1 },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'summary', label: 'In one or two sentences', type: 'text', lines: 2, help: 'What you made or did, and for whom.' },
      { key: 'cover', label: 'Picture', type: 'image', help: 'Optional. Without one, the site paints a title card for you.' },
      { key: 'story', label: 'The story', type: 'long', help: 'The problem, what you built, what was hard. Employers read this part.' },
      { key: 'learned', label: 'What I learned', type: 'text', lines: 2 },
      { key: 'tools', label: 'Tools used', type: 'list' },
      { key: 'crew', label: 'Team', type: 'list', help: 'Names of teammates, if any.' },
      { key: 'links', label: 'Links', type: 'rows', fields: [{ key: 'label', label: 'Text', type: 'text' }, { key: 'url', label: 'Address', type: 'url' }] },
      { key: 'big', label: 'Put it first in its season, shown large', type: 'toggle' },
      { key: 'soon', label: 'Not finished yet (shows as a preview)', type: 'toggle' }
    ]
  },
  render({ settings: s, items, site }) {
    const { list } = schedule(s.seasons), done = items.filter(e => !e.soon), soon = items.filter(e => e.soon);
    const of = n => done.filter(e => Number(e.season || 1) === n).sort((a, b) => !!b.big - !!a.big), number = e => of(Number(e.season || 1)).slice().sort(ago).indexOf(e) + 1;
    const shown = list.filter(x => of(x.n).length).reverse(), next = airing(s.seasons), kinds = [...new Set(done.map(e => e.kind).filter(Boolean))];
    const label = n => list[n - 1]?.label || `Semester ${n}`;
    return html`<div class="wrap">
      <div class="top">
        <div><div class="title"><h2>${s.title}</h2>${s.accent ? html`<span class="accent" lang="ja" aria-hidden="true">${s.accent}</span>` : ''}</div><p class="lead">${s.intro}</p></div>
        <ol class="shelf" aria-label="Semesters">${list.map(x => { const n = of(x.n).length; return html`<li class="${x.state}" style="--c:${SPINES[(x.n - 1) % 8]};--eps:${Math.min(8, n)}">${n ? html`<a href="#season-${x.n}"><b>${x.n}</b><span>${x.label}</span></a>` : html`<div title="${x.state === 'soon' ? 'Not aired yet' : 'No episodes yet'}"><b>${x.n}</b><span>${x.label}</span></div>`}</li>`; })}</ol>
      </div>
      ${done.length > 8 && kinds.length > 1 ? html`<div class="kinds" role="group" aria-label="Show"><button type="button" aria-pressed="true" data-kind="">Everything</button>${kinds.map(k => html`<button type="button" aria-pressed="false" data-kind="${k}">${k}</button>`)}</div>` : ''}
      ${shown.map(x => html`<section class="season" id="season-${x.n}" aria-label="Season ${x.n}">
        <h3 class="cut">Season ${x.n}</h3><p class="when">${x.label}${x.state === 'live' ? html`<b>On air</b>` : ''}</p>
        <div class="grid fill${of(x.n).length % 3}">${of(x.n).map(e => html`<article class="ep" data-kind="${e.kind}">
          <a class="frame" href="#ep-${e.id}"><img src="${cover(e)}" alt="" loading="lazy" decoding="async"><strong class="cut">${e.title}</strong></a>
          <div class="cap"><p>${e.summary}</p><p class="meta"><b>${e.kind}</b>${e.date ? html`<time datetime="${e.date}">${day(e.date)}</time>` : ''}</p></div>
        </article>`)}</div>
      </section>`)}
      ${soon.length || next.text ? html`<section class="preview" aria-label="Next time">
        <img src="world/art/card-5.webp" alt="" loading="lazy" decoding="async">
        <div><h3 class="cut">Next time</h3>${soon.length ? soon.map(e => html`<p class="big-line">${e.title}</p><p>${e.summary}</p>`) : html`<p class="big-line air-text">${next.live ? 'The next episode is being made right now' : next.text}</p><p class="air-detail">${next.live ? next.text : next.detail}</p>`}</div>
      </section>` : ''}
    </div>
    ${done.map(e => html`<dialog class="ep-win" id="ep-${e.id}" aria-labelledby="ep-${e.id}-t">
      <button class="close" type="button" aria-label="Close"></button>
      <header><img src="${big(e)}" alt="" loading="lazy" decoding="async"><h3 class="cut" id="ep-${e.id}-t">${e.title}</h3></header>
      <div class="in">
        <div><p class="lead">${e.summary}</p><div class="prose">${text(e.story)}</div>${e.learned ? html`<p class="learned"><b>What I learned</b>${e.learned}</p>` : ''}</div>
        <dl><div><dt>Aired</dt><dd>${day(e.date) || label(Number(e.season || 1))}</dd></div><div><dt>Season ${e.season || 1}, episode ${number(e)}</dt><dd>${e.kind}</dd></div>
          ${e.tools?.length ? html`<div><dt>Tools</dt><dd>${e.tools.join(', ')}</dd></div>` : ''}${e.crew?.length ? html`<div><dt>Team</dt><dd>${e.crew.join(', ')}</dd></div>` : ''}
          ${e.links?.length ? html`<div class="go">${e.links.filter(l => l.url).map(l => html`<a class="btn" href="${link(l.url)}"${outside(l.url)}>${l.label || 'Open'}</a>`)}</div>` : ''}</dl>
      </div>
    </dialog>`)}`;
  },
  mount(el, { settings }) {
    const next = airing(settings.seasons), t = el.querySelector('.air-text'), d = el.querySelector('.air-detail');
    if (t) { t.textContent = next.live ? 'The next episode is being made right now' : next.text; d.textContent = next.live ? next.text : next.detail; }
    // each episode opens as its own window and has its own address (#ep-...), so you can send someone a link to it
    const route = () => {
      let id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* not one of ours */ }
      const want = id.startsWith('ep-') ? [...el.querySelectorAll('dialog')].find(w => w.id === id) : null;
      el.querySelectorAll('dialog[open]').forEach(w => w !== want && w.close());
      if (want && !want.open) { want.showModal(); want.scrollTop = 0; }
    };
    el.querySelectorAll('dialog').forEach(w => {
      w.querySelector('.close').addEventListener('click', () => w.close());
      w.addEventListener('click', e => { if (e.target === w) w.close(); });
      w.addEventListener('close', () => { if (location.hash === '#' + w.id) history.replaceState(null, '', location.pathname + location.search); });
    });
    el.addEventListener('click', e => { const a = e.target.closest('.frame'); if (!a) return; e.preventDefault(); history.replaceState(null, '', a.getAttribute('href')); route(); });
    addEventListener('hashchange', route); route();
    const kinds = el.querySelector('.kinds');
    kinds?.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      kinds.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      el.querySelectorAll('.ep').forEach(c => { c.hidden = !!b.dataset.kind && c.dataset.kind !== b.dataset.kind; });
      el.querySelectorAll('.season').forEach(q => { q.hidden = !q.querySelector('.ep:not([hidden])'); });
      dispatchEvent(new Event('resize'));
    });
  }
};
