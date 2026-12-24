// Copy this folder, rename it (for example "gigs"), restart, and your new piece is in the Wardrobe's closet.
// The folder name is the piece's id. Folders that start with _ are ignored.
import { html, text, link, outside, day, small } from '../../lib/html.js';

export default {
  name: 'New piece',                       // shown in the Wardrobe
  about: 'What this piece is for.',        // shown in the Wardrobe
  nav: 'New',                              // label in the site menu, '' to stay out of it
  ground: 'paper',                         // 'paper' = white sheet, 'sky' = straight on the painted sky

  // Fields for the whole piece. Types: text, long, toggle, date, url, number, choice, list, rows, image, video
  settings: [
    { key: 'title', label: 'Heading', type: 'text', default: 'New piece' },
    { key: 'accent', label: 'Small vertical text', type: 'text', default: '' }
  ],

  // Things you add many of. Delete this block if the piece has no list.
  items: {
    one: 'thing', many: 'things', title: 'title', picture: 'image',
    fields: [
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'image', label: 'Picture', type: 'image' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'body', label: 'Text', type: 'long' },
      { key: 'url', label: 'Link', type: 'url' }
    ]
  },

  // Runs on the server and must return html`...`. No document or window in here.
  render({ settings: s, items, site }) {
    return html`<div class="wrap">
      <div class="title"><h2>${s.title}</h2>${s.accent ? html`<span class="accent" aria-hidden="true">${s.accent}</span>` : ''}</div>
      <ul class="things">${items.map(x => html`<li>
        ${x.image ? html`<img src="${small(x.image)}" alt="" loading="lazy">` : ''}
        <h3>${x.title}</h3><time datetime="${x.date}">${day(x.date)}</time>
        <div class="prose">${text(x.body)}</div>
        ${x.url ? html`<a class="btn" href="${link(x.url)}"${outside(x.url)}>Open</a>` : ''}
      </li>`)}</ul>
    </div>`;
  },

  // Optional. Runs in the browser, for clicks and animation. el is this piece's <section>.
  mount(el, { settings, items, site, world, wear, toast }) {}
};
