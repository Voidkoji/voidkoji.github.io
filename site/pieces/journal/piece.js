import { html, text, day } from '../../lib/html.js';

export default {
  name: 'Notes',
  about: 'A small journal: what you tried, broke and figured out.',
  nav: 'Notes', ground: 'paper',
  settings: [
    { key: 'title', label: 'Heading', type: 'text', default: 'Director’s notes' },
    { key: 'accent', label: 'Small vertical text', type: 'text', default: '監督日記' },
    { key: 'intro', label: 'Line under the heading', type: 'text', default: '' }
  ],
  items: {
    one: 'note', many: 'notes', title: 'title',
    fields: [
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'body', label: 'Note', type: 'long' }
    ]
  },
  render({ settings: s, items }) {
    return html`<div class="wrap"><div class="title"><h2>${s.title}</h2>${s.accent ? html`<span class="accent" lang="ja" aria-hidden="true">${s.accent}</span>` : ''}</div>${s.intro ? html`<p class="lead">${s.intro}</p>` : ''}
      <div class="diary">${items.map((n, i) => html`<details${i === 0 ? html` open` : ''}><summary><time datetime="${n.date}">${day(n.date)}</time><h3>${n.title}</h3></summary><div class="prose">${text(n.body)}</div></details>`)}</div></div>`;
  }
};
