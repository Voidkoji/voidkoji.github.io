'use strict';
/* Memory, Codeforces, the AI services, and the maths that picks problems.
   Nothing here depends on Claude. Everything is kept in this browser. */

const DAY = 864e5, now = () => Date.now(), sleep = ms => new Promise(r => setTimeout(r, ms));
const cut = (t, n) => t.length > n ? t.slice(0, n) + '\n[cut short]' : t;
const dk = (t = now()) => { const d = new Date(t), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const read = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return d; } };

/* ---------- memory ---------- */
const blank = () => ({
  v: 1, cfg: { handle: '', lang: 'C++', goalRating: '', goalDate: '', first: 'gemini', rules: '', theme: '', mins: 15, weather: '', still: false, chime: true, sound: '' },
  user: null, hist: null, cur: null, sessions: [], contests: [], lock: null, vc: null, picks: null, skip: [], report: null, use: {},
  flight: null, best: null, round: null, rest: null, places: {}, days: {}
});
const fix = s => ({ ...blank(), ...s, cfg: { ...blank().cfg, ...s.cfg } });
let S = fix(read('cp-tutor', blank()));
let K = read('cp-tutor-keys', { gemini: { key: '' }, groq: { key: '' }, other: { key: '', base: '', model: '' } });

function save() {
  for (let i = 0; i < 60; i++) {
    try { localStorage.setItem('cp-tutor', JSON.stringify(S)); return true; }
    catch {
      // Out of room: drop the long texts of the oldest finished problem, keep what was learned.
      const o = S.sessions.find(s => s.done && s.stmt);
      if (!o) return false;
      o.stmt = o.edit = o.code = ''; o.msgs = [];
    }
  }
  return false;
}
const saveKeys = () => localStorage.setItem('cp-tutor-keys', JSON.stringify(K));

/* ---------- turning LaTeX into plain text ---------- */
const TEX = [
  [/\\(?:text|textbf|textit|textrm|mathrm|mathbf|mathit|mathtt|texttt|operatorname)\s*\{([^{}]*)\}/g, '$1'],
  [/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)'], [/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)'],
  [/\\leq?(?:slant)?(?![a-z])/g, '≤'], [/\\geq?(?:slant)?(?![a-z])/g, '≥'], [/\\neq?(?![a-z])/g, '≠'],
  [/\\[lcd]?dots(?![a-z])/g, '...'], [/\\cdot(?![a-z])/g, '·'], [/\\times(?![a-z])/g, '×'], [/\\oplus(?![a-z])/g, ' xor '],
  [/\\(?:p|b)?mod(?![a-z])/g, ' mod '], [/\\(?:to|rightarrow)(?![a-z])/g, '->'], [/\\infty(?![a-z])/g, 'infinity'],
  [/\\lfloor(?![a-z])/g, 'floor('], [/\\lceil(?![a-z])/g, 'ceil('], [/\\r(?:floor|ceil)(?![a-z])/g, ')'],
  [/\\(?:left|right|displaystyle|limits|big|Big|bigl|bigr)(?![a-z])/g, ''], [/\\([{}%_#&|])/g, '$1'], [/\\[,;:! ]/g, ' '], [/~/g, ' '],
  [/([\^_])\{(\d+|\w)\}/g, '$1$2'], [/([\^_])\{([^{}]*)\}/g, '$1($2)'], [/\\([a-zA-Z]+)/g, '$1']
];
const plainTex = x => TEX.reduce((t, [a, b]) => t.replace(a, b), x).trim();
const tidy = t => t.replace(/\r/g, '')
  .replace(/(\${1,3})([^$\n]+?)\1/g, (_, d, x) => plainTex(x))
  .replace(/\\\((.+?)\\\)|\\\[([\s\S]+?)\\\]/g, (_, a, b) => plainTex(a || b))
  .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/* ---------- Codeforces (public data, no password) ---------- */
let queue = Promise.resolve(), lastCall = 0;
function cf(method, params = {}) {
  const run = async () => {
    await sleep(Math.max(0, lastCall + 2100 - now())); // Codeforces allows one call every 2 seconds
    lastCall = now();
    let j;
    try { j = await (await fetch(`https://codeforces.com/api/${method}?${new URLSearchParams(params)}`)).json(); }
    catch { throw Error('Codeforces is not answering right now.'); }
    if (j.status !== 'OK') throw Error('Codeforces says: ' + (j.comment || 'request refused'));
    return j.result;
  };
  return queue = queue.then(run, run);
}

let P = null;
async function problems() {
  if (P) return P;
  const c = read('cp-tutor-problems', { at: 0 });
  if (now() - c.at < 7 * DAY) return P = c.p.map(a => ({ c: a[0], i: a[1], n: a[2], r: a[3], s: a[4], t: a[5].map(x => c.tags[x]) }));
  const r = await cf('problemset.problems'), count = {}, tags = [];
  r.problemStatistics.forEach(x => count[x.contestId + x.index] = x.solvedCount);
  P = r.problems.filter(p => p.contestId).map(p => ({ c: p.contestId, i: p.index, n: p.name, r: p.rating || 0, s: count[p.contestId + p.index] || 0, t: p.tags }));
  const id = t => { let k = tags.indexOf(t); return k < 0 ? tags.push(t) - 1 : k; };
  try { localStorage.setItem('cp-tutor-problems', JSON.stringify({ at: now(), p: P.map(p => [p.c, p.i, p.n, p.r, p.s, p.t.map(id)]), tags })); } catch { /* it will be fetched again next time */ }
  return P;
}

let C = null;
async function contests() {
  if (C && now() - C.at < 3e5) return C.l;
  const r = await cf('contest.list', { gym: false });
  C = { at: now(), l: r.map(c => ({ id: c.id, name: c.name, phase: c.phase, s: c.startTimeSeconds * 1e3, d: c.durationSeconds * 1e3 })) };
  return C.l;
}

async function sync(force) {
  if (!S.cfg.handle || !force && S.hist && now() - S.hist.at < 6 * 36e5) return;
  const [u] = await cf('user.info', { handles: S.cfg.handle });
  const subs = await cf('user.status', { handle: S.cfg.handle, from: 1, count: 5000 }), p = {}, c = new Set();
  for (const s of subs) {
    const q = s.problem; if (!q.contestId) continue;
    c.add(q.contestId);
    const o = p[q.contestId + q.index] ||= { r: q.rating || 0, t: q.tags, ok: 0, bad: 0, at: 0 };
    if (s.verdict === 'OK') { o.ok = 1; o.at = s.creationTimeSeconds * 1e3; } // ends on the first accepted one
    else if (s.verdict && !/COMPILATION|TESTING|SKIPPED/.test(s.verdict)) o.bad++;
  }
  S.user = { rating: u.rating || 0, max: u.maxRating || 0, rank: u.rank || '' };
  S.hist = { at: now(), p, c: [...c] };
  save();
}

/* ---------- what to train next ---------- */
function level() {
  if (S.user?.rating) return Math.max(800, S.user.rating);
  const r = Object.values(S.hist?.p || {}).filter(x => x.ok && x.r).map(x => x.r).sort((a, b) => a - b);
  return r.length > 4 ? r[Math.floor(r.length * .75)] : 800;
}
const TOPICS = [
  [0, ['implementation', 'math', 'greedy', 'brute force', 'strings', 'sortings']],
  [1000, ['constructive algorithms', 'two pointers', 'binary search', 'number theory']],
  [1300, ['dp', 'bitmasks', 'dfs and similar', 'graphs', 'data structures', 'combinatorics']],
  [1700, ['trees', 'dsu', 'shortest paths', 'divide and conquer', 'probabilities']],
  [2000, ['geometry', 'hashing', 'flows', 'games', 'matrices']]
];
function topics() { // weakest first
  const L = level(), h = Object.values(S.hist?.p || {});
  return TOPICS.filter(([r]) => r <= L + 200).flatMap(x => x[1]).map(tag => {
    let ok = 0, open = 0, bad = 0, hints = 0;
    for (const p of h) if (p.t.includes(tag)) { p.ok ? ok++ : open++; bad += p.bad; }
    for (const s of S.sessions) if (s.done && s.t.includes(tag)) hints += s.lvl;
    return { tag, ok, open, bad, hints, w: (1 + open * 2 + bad * .4 + hints * .6) / (ok + 2) };
  }).sort((a, b) => b.w - a.w);
}
const tone = r => { const d = r ? r - level() : 100; return d <= 0 ? 'easy' : d <= 200 ? 'fit' : d <= 400 ? 'hard' : 'wild'; };

async function picks(swap) {
  const today = dk();
  if (!swap && S.picks?.d === today) return;
  const all = await problems(), L = Math.min(3200, Math.round(level() / 100) * 100), weak = topics()[0]?.tag;
  if (swap && swap !== 'all') S.skip = [...S.skip, ...S.picks.l.filter(p => p.k === swap).map(p => p.c + p.i)].slice(-200);
  const used = new Set([...Object.keys(S.hist?.p || {}), ...S.sessions.map(s => s.pid), ...S.skip, ...(S.picks?.l || []).map(p => p.c + p.i)]);
  const one = (k, lo, hi, tag) => {
    const pool = (t, top) => all.filter(p => p.r >= lo && p.r <= top && p.c >= 1200 && p.s >= 400 && !used.has(p.c + p.i) && !p.t.includes('*special') && (!t || p.t.includes(t))).sort((a, b) => b.s - a.s).slice(0, 80);
    let l = pool(tag, hi);
    if (!l.length) l = pool(tag, hi + 100);
    if (!l.length) l = pool('', hi + 100);
    const p = l[Math.random() * l.length | 0];
    if (p) used.add(p.c + p.i);
    return p && { k, c: p.c, i: p.i, n: p.n, r: p.r };
  };
  const make = { warm: () => one('warm', L - 100, L), weak: () => one('weak', L, L + 200, weak), reach: () => one('reach', L + 200, L + 300) };
  const old = S.picks?.l || [];
  S.picks = { d: today, l: Object.keys(make).map(k => swap && swap !== 'all' && k !== swap ? old.find(p => p.k === k) : make[k]()).filter(Boolean) };
  save();
}

/* ---------- the AI services ---------- */
const NAMES = { gemini: 'Gemini', groq: 'Groq', other: 'Your other service' };
const MODELS = { gemini: ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'], groq: ['openai/gpt-oss-120b'] };
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/', GROQ = 'https://api.groq.com/openai/v1';
const locked = () => S.lock && S.lock.end > now();

function brains() { // the order they are tried in
  const g = K.gemini.key ? (K.gemini.found || MODELS.gemini).map(m => ['gemini', m]) : [];
  const q = K.groq.key ? (K.groq.found || MODELS.groq).map(m => ['groq', m]) : [];
  const o = K.other.base && K.other.model ? [['other', K.other.model]] : [];
  if (S.cfg.first === 'other') return [...o, ...g.slice(0, 2), ...q, ...g.slice(2)];
  if (S.cfg.first === 'groq') return [...q, ...g, ...o];
  return [...g.slice(0, 2), ...q, ...o, ...g.slice(2)];
}

const fail = (status, message, wait) => Object.assign(Error(message), { status, wait });
async function post(url, head, body, o) {
  const c = new AbortController(), timer = setTimeout(() => c.abort(), o.ms);
  o.stops?.push(() => c.abort());
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...head }, body: JSON.stringify(body), signal: c.signal });
    const x = await r.text(); let j = {};
    try { j = JSON.parse(x); } catch { /* not JSON */ }
    if (r.ok) return j;
    const a = x.match(/"retryDelay":\s*"([\d.]+)s"/), b = x.match(/try again in (?:(\d+)h)?(?:(\d+)m)?([\d.]+)s/i);
    const wait = /PerDay/i.test(x) ? 3 * 36e5 : a ? a[1] * 1e3 : b ? ((b[1] || 0) * 3600 + (b[2] || 0) * 60 + +b[3]) * 1e3 : 6e4;
    throw fail(r.status, (Array.isArray(j) ? j[0] : j)?.error?.message || `Error ${r.status}`, wait);
  } catch (e) {
    if (e.name === 'AbortError') throw fail(408, 'The model took too long to answer.');
    if (e instanceof TypeError) throw fail(0, 'No connection to the model.');
    throw e;
  } finally { clearTimeout(timer); }
}
async function callGemini(id, model, sys, msgs, o, plain) {
  const j = await post(`${GEMINI}models/${model}:generateContent`, { 'x-goog-api-key': K.gemini.key }, {
    systemInstruction: { parts: [{ text: sys }] },
    contents: msgs.map(m => ({ role: m.r === 'me' ? 'user' : 'model', parts: [{ text: m.t }] })),
    generationConfig: { ...(o.json && { responseMimeType: 'application/json' }), ...(!plain && { thinkingConfig: { thinkingLevel: o.think } }) }
  }, o).catch(e => { if (!plain && e.status === 400 && /think/i.test(e.message)) return null; throw e; });
  if (!j) return callGemini(id, model, sys, msgs, o, true); // this model has no thinking setting
  return (j.candidates?.[0]?.content?.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join('');
}
async function callOpenAI(id, model, sys, msgs, o) { // Groq and anything else that speaks the OpenAI format
  const j = await post((id === 'groq' ? GROQ : K.other.base.replace(/\/+$/, '')) + '/chat/completions', K[id].key ? { Authorization: 'Bearer ' + K[id].key } : {}, {
    model, messages: [{ role: 'system', content: sys }, ...msgs.map(m => ({ role: m.r === 'me' ? 'user' : 'assistant', content: m.t }))],
    ...(id === 'groq' && { max_completion_tokens: o.json ? 4500 : o.think === 'low' ? 2200 : 3000 }), // the free plan counts tokens per minute
    ...(/gpt-oss/.test(model) && { reasoning_effort: o.think })
  }, o);
  return j.choices?.[0]?.message?.content || '';
}
async function discover(id) { // a model was retired: ask the service what it offers now
  if (id === 'other') return false;
  const r = await fetch(id === 'gemini' ? GEMINI + 'models?pageSize=1000' : GROQ + '/models', { headers: id === 'gemini' ? { 'x-goog-api-key': K.gemini.key } : { Authorization: 'Bearer ' + K.groq.key } });
  const j = await r.json(), v = n => parseFloat(n.match(/^gemini-([\d.]+)/)?.[1] || 0), big = n => /gpt-oss-120|kimi|deepseek|qwen|llama.*70/.test(n) ? 0 : 1;
  let l = (j.models || j.data || []).filter(m => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent')).map(m => (m.name || m.id).replace('models/', ''));
  l = id === 'gemini'
    ? l.filter(n => /^gemini-\d/.test(n) && !/tts|image|live|audio|embed|robot|computer|transcribe|decision|-pro|exp/.test(n)).sort((a, b) => /lite/.test(a) - /lite/.test(b) || v(b) - v(a)).slice(0, 7)
    : l.filter(n => !/whisper|tts|guard|orpheus|compound/i.test(n)).sort((a, b) => big(a) - big(b)).slice(0, 3);
  if (!l.length || String(l) === String(K[id].found)) return false;
  K[id].found = l; saveKeys(); return true;
}

const cool = {}; // models that are resting until a time
let onWait = () => {};
/* The first success among running calls, or null when all of them failed or the time is up. */
const first = (runs, ms) => new Promise(done => {
  let left = runs.length;
  runs.forEach(p => p.then(r => { if (r) done(r); else if (!--left) done(null); }));
  if (ms) setTimeout(() => done(null), ms);
});
/* sys and msgs are functions: they get true when the answer must fit a small free limit.
   If a service is slow, a second one is asked as well and the first answer wins. */
async function ask(sys, msgs, o = {}) {
  o = { think: 'low', ms: o.json ? 12e4 : 6e4, patience: o.json ? 4e4 : 12e3, ...o };
  if (locked()) throw Error('Your contest is still running. The coach comes back when it ends.');
  for (let round = 0; ; round++) {
    const rest = brains(), dead = {}, runs = [], stops = [];
    let err = null, refused = null, limited = false, soon = Infinity, again = false, over = false;
    if (!rest.length) throw Error('Add a free key in Settings to turn the coach on.');
    const attempt = async ([id, model]) => {
      const key = id + model, small = id === 'groq';
      try {
        const t = (await (id === 'gemini' ? callGemini : callOpenAI)(id, model, sys(small), msgs(small), { ...o, stops })).replace(/<think>[\s\S]*?<\/think>/g, '').trim();
        if (!t) throw fail(204, `${model} sent an empty answer.`);
        if (over) return null;
        const d = dk(); S.use = { [d]: { ...S.use[d], [id]: (S.use[d]?.[id] || 0) + 1 } };
        return { t, by: model.split('/').pop() };
      } catch (e) {
        if (over) return null; // stopped because another one answered first
        if (!('status' in e)) e.status = -1;
        if (e.status === 429) { limited = true; cool[key] = now() + e.wait; soon = Math.min(soon, e.wait); }
        else if (e.status === 404) { cool[key] = now() + DAY; again = await discover(id).catch(() => false) || again; }
        else if (e.status === 408 || e.status >= 500) cool[key] = now() + 3e4;
        else if ([401, 403].includes(e.status) || e.status === 400 && /key/i.test(e.message)) { dead[id] = true; refused = e; }
        if (e.status !== 429) err ||= e;
        e.id = id;
        return null;
      }
    };
    let slow = '', won = null;
    while (rest.length && !won) {
      const at = slow ? Math.max(0, rest.findIndex(b => b[0] !== slow)) : 0, [b] = rest.splice(at, 1), key = b[0] + b[1];
      if (dead[b[0]]) continue;
      if (cool[key] > now()) { limited = true; soon = Math.min(soon, cool[key] - now()); continue; }
      const run = attempt(b); let ended = false; run.then(() => ended = true);
      runs.push(run);
      won = await first(runs, o.patience);
      slow = ended ? '' : b[0]; // still thinking: ask a different service next
    }
    won ||= runs.length ? await first(runs) : null;
    if (won) { over = true; stops.forEach(f => f()); return won; }
    if (again && round < 2) continue;
    if (soon < 45e3 && round < 2) { onWait(`Free limit reached. Trying again in ${Math.ceil(soon / 1e3)} seconds.`); await sleep(soon + 400); onWait(''); continue; }
    err = refused || !limited && err;
    if (err) throw Error(`${NAMES[err.id]}: ${err.message}`);
    throw Error('The free limits are used up for now. Wait a while, add another free key in Settings, or use "Copy to a chatbot" to carry on there.');
  }
}
function parseJson(t) { try { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch { return null; } }
