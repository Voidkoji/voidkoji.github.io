import { html, link, outside, day, small } from '../../lib/html.js';

const PER_COACH = 6;
const ratio = p => Math.min(2.3, Math.max(.6, (p.w || 3) / (p.h || 2)));
const file = p => link(p.src);

/** Photos with the same album ride together; long albums get more than one coach. */
function coaches(items) {
  const out = [];
  for (const p of items) {
    const last = out.at(-1), album = p.album || '';
    if (last && last.album === album && last.photos.length < PER_COACH) last.photos.push(p);
    else out.push({ album, photos: [p], more: last?.album === album });
  }
  return out;
}
const WHEEL = html`<svg class="wheel" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21.5"/><circle cx="24" cy="24" r="15"/><path d="M24 9V39M9 24H39M13.4 13.4 34.6 34.6M34.6 13.4 13.4 34.6"/><circle cx="24" cy="24" r="5"/></svg>`;
const UNDER = html`<div class="under" aria-hidden="true"><div class="bogie">${WHEEL}${WHEEL}</div><i></i><div class="bogie">${WHEEL}${WHEEL}</div></div>`;

export default {
  name: 'Photos',
  about: 'Your photographs, as the windows of a passing local train. Add photos and the train gets longer.',
  nav: 'Photos', ground: 'sky',
  settings: [
    { key: 'title', label: 'Heading', type: 'text', default: 'Photos' },
    { key: 'accent', label: 'Small vertical text', type: 'text', default: '写真館' },
    { key: 'intro', label: 'Line under the heading', type: 'text', default: 'Every window is a photograph. The train gets longer as I shoot more.' },
    { key: 'board', label: 'Destination board on the engine', type: 'text', default: 'Photo local' },
    { key: 'more', label: 'Where people can see more', type: 'url', help: 'For example your Instagram. It becomes a button next to the photos.' },
    { key: 'moreLabel', label: 'Words on that button', type: 'text', default: 'More on Instagram' },
    { key: 'waiting', label: 'Line under the heading while only the samples are up', type: 'text', default: 'These windows are painted stand-ins until my own photographs are up.' },
    { key: 'grid', label: 'Start with the grid instead of the train', type: 'toggle' }
  ],
  items: {
    one: 'photo', many: 'photos', title: 'title', picture: 'src', kind: 'photos',
    fields: [
      { key: 'src', label: 'Photo', type: 'image', required: true },
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'note', label: 'A line about it', type: 'text' },
      { key: 'album', label: 'Album', type: 'text', help: 'Photos with the same album name ride in the same coach.' },
      { key: 'place', label: 'Place', type: 'text' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'alt', label: 'What is in the picture', type: 'text', help: 'Read aloud to people who cannot see it. Also helps search engines.' },
      { key: 'camera', label: 'Camera', type: 'text' }, { key: 'lens', label: 'Lens', type: 'text' },
      { key: 'shutter', label: 'Shutter', type: 'text' }, { key: 'aperture', label: 'Aperture', type: 'text' },
      { key: 'iso', label: 'ISO', type: 'text' }, { key: 'focal', label: 'Focal length', type: 'text' }
    ]
  },
  render({ settings: s, items }) {
    const real = items.filter(p => !p.sample), list = real.length ? real : items, sample = !real.length && items.length > 0;
    let n = -1;
    return html`<div class="wrap head">
        <div><div class="title"><h2>${s.title}</h2>${s.accent ? html`<span class="accent" lang="ja" aria-hidden="true">${s.accent}</span>` : ''}</div>
        <p class="lead">${(sample && s.waiting) || s.intro}</p></div>
        ${list.length || s.more ? html`<div class="tools">${list.length ? html`<button class="btn step" type="button" data-step="-1" aria-label="Previous photo">‹</button><button class="btn step" type="button" data-step="1" aria-label="Next photo">›</button><button class="btn view" type="button" aria-pressed="${String(!!s.grid)}">See them all</button>` : ''}${s.more ? html`<a class="btn" href="${link(s.more)}"${outside(s.more)}>${s.moreLabel || 'More photos'}</a>` : ''}</div>` : ''}
      </div>
      <div class="route${s.grid ? ' as-grid' : ''}">
        <div class="track" tabindex="0" role="region" aria-label="Photo train, scroll sideways">
          <div class="train">
            <div class="cab" aria-hidden="true"><div class="roof"></div><div class="skin"><div class="shell"></div><div class="glass"><img src="world/art/driver.svg" alt="" width="172" height="222"></div><div class="board"><span>${s.board || s.title}</span></div><i class="lamp"></i></div><div class="under"><div class="bogie">${WHEEL}${WHEEL}</div></div></div>
            ${coaches(list).map(c => html`<div class="coach"><div class="roof" aria-hidden="true"></div>
              <div class="skin">${c.album && !c.more ? html`<div class="plate"><b>${c.album}</b><span>${list.filter(p => (p.album || '') === c.album).length} ${list.filter(p => (p.album || '') === c.album).length === 1 ? (sample ? 'painting' : 'photo') : (sample ? 'paintings' : 'photos')}</span></div>` : ''}
                ${c.photos.map(p => { n++; return html`<figure class="win" style="--r:${ratio(p).toFixed(3)}"><a href="${file(p)}" data-n="${n}"><img src="${small(p.src)}" srcset="${small(p.src)} 1000w, ${file(p)} 2000w" sizes="(max-width: 640px) 90vw, ${Math.round(46 * ratio(p))}vh" width="${p.w || 1200}" height="${p.h || 800}" alt="${p.alt || p.title || 'Photograph'}" loading="${n < 3 ? 'eager' : 'lazy'}" decoding="async" style="background:${/^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#33415f'}">${sample ? html`<em>Painted</em>` : ''}</a><figcaption>${p.title || raw_(p)}</figcaption></figure>`; })}
              </div>${UNDER}</div>`)}
            ${!list.length ? html`<div class="coach"><div class="roof" aria-hidden="true"></div><div class="skin"><p class="none">No photos on board yet.</p></div>${UNDER}</div>` : ''}
            <div class="tail" aria-hidden="true"><div class="roof"></div><div class="skin"></div></div>
          </div>
        </div>
        <div class="deck" aria-hidden="true"></div>
      </div>`;
  },
  mount(el, { items }) {
    const real = items.filter(p => !p.sample), list = real.length ? real : items, track = el.querySelector('.track'), train = el.querySelector('.train'), route = el.querySelector('.route');
    if (!list.length) return;
    const wins = [...el.querySelectorAll('.win')], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const mid = w => { const r = w.getBoundingClientRect(); return r.left + r.width / 2 - track.getBoundingClientRect().left + track.scrollLeft; }; // the middle of a window, measured along the train
    const parked = () => { train.classList.remove('wait', 'in'); track.classList.remove('free'); };
    const to = (w, behavior) => { parked(); track.scrollTo({ left: mid(w) - track.clientWidth / 2, behavior: calm ? 'instant' : behavior }); };

    // it stops with the whole first photo in view; on a phone the driver rolls past before that
    const half = wins[0].offsetWidth / 2, stop = Math.max(0, Math.min(mid(wins[0]) - track.clientWidth / 2, mid(wins[0]) + half + Math.min(110, innerWidth * .07) - track.clientWidth));
    track.scrollLeft = stop; train.style.setProperty('--far', `calc(105vw + ${Math.round(stop)}px)`); train.style.setProperty('--spin', `${Math.round((innerWidth * 1.05 + stop) * 2.4)}deg`);
    // the train pulls in once, the first time you reach it
    if (!calm && 'IntersectionObserver' in window && route.getBoundingClientRect().top > innerHeight * .6) {
      train.classList.add('wait'); track.classList.add('free'); // free: no snapping while the train itself is moving
      new IntersectionObserver((es, io) => es.forEach(e => { if (e.isIntersecting) { io.disconnect(); train.classList.replace('wait', 'in'); setTimeout(parked, 3100); } }), { threshold: .3 }).observe(route);
    }
    track.addEventListener('scroll', () => train.style.setProperty('--roll', `${-track.scrollLeft * 2.4}deg`), { passive: true });

    // drag with a mouse; touch screens already know how
    let from = null, moved = 0;
    track.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) { from = { x: e.clientX, s: track.scrollLeft }; moved = 0; } });
    addEventListener('pointermove', e => { if (!from) return; moved = Math.max(moved, Math.abs(e.clientX - from.x)); if (moved > 5) { track.classList.add('drag'); track.scrollLeft = from.s - (e.clientX - from.x); } });
    addEventListener('pointerup', () => { from = null; track.classList.remove('drag'); });
    track.addEventListener('dragstart', e => e.preventDefault());
    const at = () => { const c = track.scrollLeft + track.clientWidth / 2, d = wins.map(w => Math.abs(mid(w) - c)); return d.indexOf(Math.min(...d)); };
    const go = step => to(wins[Math.min(wins.length - 1, Math.max(0, at() + step))], 'smooth');
    el.querySelectorAll('.step').forEach(b => b.addEventListener('click', () => go(Number(b.dataset.step))));
    track.addEventListener('keydown', e => { if (e.target === track && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1); } });

    const view = el.querySelector('.view'), setView = on => { route.classList.toggle('as-grid', on); view.setAttribute('aria-pressed', on); view.textContent = on ? 'Back to the train' : 'See them all'; el.querySelectorAll('.step').forEach(b => { b.hidden = on; }); dispatchEvent(new Event('resize')); };
    view.addEventListener('click', () => setView(!route.classList.contains('as-grid'))); if (route.classList.contains('as-grid')) setView(true);

    // the darkroom: one photo at a time, full window
    const room = document.createElement('dialog'); room.className = 'room'; room.setAttribute('aria-label', 'Photo viewer');
    room.innerHTML = '<button class="close" type="button" aria-label="Close"></button><div class="reel" tabindex="0"></div><button class="turn back" type="button" aria-label="Previous photo">‹</button><button class="turn on" type="button" aria-label="Next photo">›</button><div class="slate"><div><h3></h3><p></p></div><dl></dl></div>';
    el.append(room);
    const reel = room.querySelector('.reel'), slate = room.querySelector('.slate'); let cur = 0;
    const build = () => { if (reel.childElementCount) return; list.forEach(p => { const d = document.createElement('div'), i = new Image(); i.alt = p.alt || p.title || 'Photograph'; i.loading = 'lazy'; i.decoding = 'async'; i.width = p.w || 1200; i.height = p.h || 800; i.style.background = p.color || '#33415f'; i.src = file(p); d.append(i); reel.append(d); }); };
    const tell = i => {
      cur = i; const p = list[i]; slate.querySelector('h3').textContent = p.title || ''; slate.querySelector('p').textContent = p.note || '';
      const rows = [['Shutter', p.shutter], ['Aperture', p.aperture], ['ISO', p.iso], ['Focal length', p.focal], ['Camera', p.camera], ['Lens', p.lens], ['Place', p.place], ['Date', day(p.date)]].filter(r => r[1]), dl = slate.querySelector('dl');
      dl.replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); return d; }));
      room.querySelector('.back').disabled = i === 0; room.querySelector('.on').disabled = i === list.length - 1;
    };
    const show = (i, smooth) => reel.scrollTo({ left: i * reel.clientWidth, behavior: smooth && !calm ? 'smooth' : 'instant' });
    const open = i => { build(); room.showModal(); document.documentElement.style.overflow = 'hidden'; show(i); tell(i); reel.focus({ preventScroll: true }); };
    el.addEventListener('click', e => { const a = e.target.closest('.win a'); if (!a) return; e.preventDefault(); if (moved > 5) return; open(Number(a.dataset.n)); });
    reel.addEventListener('scroll', () => { const i = Math.round(reel.scrollLeft / reel.clientWidth); if (i !== cur && list[i]) tell(i); }, { passive: true });
    room.addEventListener('keydown', e => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); const i = Math.min(list.length - 1, Math.max(0, cur + s)); show(i, true); tell(i); } });
    room.querySelector('.back').addEventListener('click', () => show(Math.max(0, cur - 1), true)); room.querySelector('.on').addEventListener('click', () => show(Math.min(list.length - 1, cur + 1), true));
    room.querySelector('.close').addEventListener('click', () => room.close());
    reel.addEventListener('click', e => { if (e.target.tagName !== 'IMG') { room.close(); return; } const im = e.target, r = im.getBoundingClientRect(); im.style.transformOrigin = `${(e.clientX - r.left) / r.width * 100}% ${(e.clientY - r.top) / r.height * 100}%`; im.classList.toggle('close-up'); });
    reel.addEventListener('pointermove', e => { const im = e.target; if (e.pointerType !== 'mouse' || !im.classList?.contains('close-up')) return; const d = im.parentElement.getBoundingClientRect(); im.style.transformOrigin = `${(e.clientX - d.left) / d.width * 100}% ${(e.clientY - d.top) / d.height * 100}%`; });
    room.addEventListener('close', () => { document.documentElement.style.overflow = ''; reel.querySelectorAll('.close-up').forEach(i => i.classList.remove('close-up')); const w = wins[cur]; if (w && !route.classList.contains('as-grid')) to(w, 'instant'); w?.querySelector('a').focus({ preventScroll: true }); });
  }
};
const raw_ = p => p.place || day(p.date) || '';
