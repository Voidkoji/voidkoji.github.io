import { html, link, outside } from '../../lib/html.js';

const STATES = ['Unlocked', 'In training', 'Next up'];
const LOCK = [html`<path d="M7 12.5 11 16.5 18 8"/>`, html`<path d="M12.5 6v7l4.5 2.6"/>`, html`<path d="M8 12V9a4.5 4.5 0 0 1 9 0v3M7 12h11v7H7z"/>`];

export default {
  name: 'Abilities',
  about: 'What you can do, what you are learning, and what comes next. No made-up percentages.',
  nav: 'Skills', ground: 'paper',
  settings: [
    { key: 'title', label: 'Heading', type: 'text', default: 'Abilities' },
    { key: 'accent', label: 'Small vertical text', type: 'text', default: '技能' },
    { key: 'intro', label: 'Line under the heading', type: 'text', default: '' }
  ],
  items: {
    one: 'ability', many: 'abilities', title: 'name',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'state', label: 'Where are you with it?', type: 'choice', options: STATES, default: 'In training' },
      { key: 'proof', label: 'Proof', type: 'text', help: 'What you made with it. This is what people believe.' },
      { key: 'url', label: 'Link to the proof', type: 'url', help: 'An episode on this site works too, for example #ep-website' }
    ]
  },
  render({ settings: s, items }) {
    return html`<div class="wrap"><div class="title"><h2>${s.title}</h2>${s.accent ? html`<span class="accent" lang="ja" aria-hidden="true">${s.accent}</span>` : ''}</div>${s.intro ? html`<p class="lead">${s.intro}</p>` : ''}
      <div class="states">${STATES.map((st, i) => { const mine = items.filter(x => (x.state || STATES[1]) === st); return mine.length ? html`<section class="st${i}"><h3><svg viewBox="0 0 25 25" aria-hidden="true">${LOCK[i]}</svg>${st}</h3><ul>${mine.map(x => html`<li><b>${x.name}</b>${x.proof ? (x.url ? html`<a href="${link(x.url)}"${outside(x.url)}>${x.proof}</a>` : html`<span>${x.proof}</span>`) : ''}</li>`)}</ul></section>` : ''; })}</div></div>`;
  }
};
