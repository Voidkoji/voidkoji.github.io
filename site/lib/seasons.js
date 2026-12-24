import { day, today, daysUntil } from './html.js';

/** Works out which semester is "on air" from the dates, so the site keeps itself up to date. */
export function schedule(seasons = [], now = today()) {
  const list = seasons.map((s, i) => ({ ...s, n: i + 1 }));
  const begun = list.filter(s => (s.start && s.start <= now) || s.finished || (s.end && s.end <= now));
  const live = [...begun].reverse().find(s => !s.finished && !(s.end && s.end < now));
  const next = list.find(s => !begun.includes(s) && (!s.start || s.start > now));
  for (const s of list) s.state = s === live ? 'live' : begun.includes(s) || (live && s.n < live.n) ? 'done' : 'soon';
  return { list, live, next };
}
export function airing(seasons, now = today()) {
  const { live, next } = schedule(seasons, now);
  if (live) return { live: true, text: `Season ${live.n} is on air`, detail: live.label || '' };
  if (next?.start) { const d = daysUntil(next.start); return { live: false, text: `Season ${next.n} premieres ${day(next.start)}`, detail: d === 1 ? 'tomorrow' : d > 1 ? `in ${d} days` : '' }; }
  return next ? { live: false, text: `Season ${next.n} is in production`, detail: '' } : { live: false, text: '', detail: '' };
}
