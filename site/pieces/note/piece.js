import { html, text, link, small } from '../../lib/html.js';

export default {
  name: 'Blank page',
  about: 'A heading, some text and a picture. For anything that does not fit elsewhere.',
  nav: '', ground: 'paper',
  settings: [
    { key: 'title', label: 'Heading', type: 'text', default: 'A blank page' },
    { key: 'accent', label: 'Small vertical text', type: 'text', default: '' },
    { key: 'body', label: 'Text', type: 'long', default: '' },
    { key: 'image', label: 'Picture', type: 'image' },
    { key: 'imageAlt', label: 'What is in the picture', type: 'text' },
    { key: 'left', label: 'Picture on the left', type: 'toggle' }
  ],
  render({ settings: s }) {
    return html`<div class="wrap spread${s.left ? ' left' : ''}${s.image ? ' with' : ''}"><div><div class="title"><h2>${s.title}</h2>${s.accent ? html`<span class="accent" lang="ja" aria-hidden="true">${s.accent}</span>` : ''}</div><div class="prose">${text(s.body)}</div></div>${s.image ? html`<img src="${small(s.image)}" srcset="${small(s.image)} 1000w, ${link(s.image)} 2000w" sizes="(max-width: 800px) 95vw, 560px" alt="${s.imageAlt}" loading="lazy" decoding="async">` : ''}</div>`;
  }
};
