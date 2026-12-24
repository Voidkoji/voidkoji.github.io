import { html, link, outside, small } from '../../lib/html.js';

export default {
  name: 'Reels',
  about: 'Short videos: edits, animations, ASCII pieces. Tall, like on a phone.',
  nav: 'Reels', ground: 'paper',
  settings: [
    { key: 'title', label: 'Heading', type: 'text', default: 'Reels' },
    { key: 'accent', label: 'Small vertical text', type: 'text', default: '映像' },
    { key: 'intro', label: 'Line under the heading', type: 'text', default: '' }
  ],
  items: {
    one: 'reel', many: 'reels', title: 'title', picture: 'poster',
    fields: [
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'video', label: 'Video file', type: 'video', help: 'MP4 works everywhere. Keep it under 25 MB, or paste a link below instead.' },
      { key: 'url', label: 'Or a link to it', type: 'url', help: 'Instagram, YouTube, anywhere.' },
      { key: 'poster', label: 'Still picture', type: 'image' },
      { key: 'note', label: 'How it was made', type: 'text' }
    ]
  },
  render({ settings: s, items }) {
    return html`<div class="wrap"><div class="title"><h2>${s.title}</h2>${s.accent ? html`<span class="accent" lang="ja" aria-hidden="true">${s.accent}</span>` : ''}</div>${s.intro ? html`<p class="lead">${s.intro}</p>` : ''}</div>
      <ul class="strip">${items.map((r, i) => { const pic = r.poster ? small(r.poster) : `world/art/card-${[4, 2, 6, 5, 3, 1][i % 6]}.webp`; return html`<li><div class="phone">${r.video
        ? html`<video src="${link(r.video)}" poster="${pic}" preload="none" controls playsinline loop></video>`
        : html`<a href="${link(r.url)}"${outside(r.url)} aria-label="Watch ${r.title}"><img src="${pic}" alt="" loading="lazy" decoding="async"><span class="play" aria-hidden="true"></span></a>`}</div><h3>${r.title}</h3><p>${r.note}</p></li>`; })}</ul>
      ${!items.length ? html`<p class="wrap empty">Nothing here yet.</p>` : ''}`;
  }
};
