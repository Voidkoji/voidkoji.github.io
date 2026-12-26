'use strict';
/* The screens and the buttons. */

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clock = s => { const p = x => String(x | 0).padStart(2, '0'); return (s >= 3600 ? (s / 3600 | 0) + ':' + p(s % 3600 / 60) : s / 60 | 0) + ':' + p(s % 60); };
const when = t => new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const day = t => new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const APP = location.origin + location.pathname;
const COLORS = { easy: '#f4b400', fit: '#1d5fd6', hard: '#e5383b', wild: '#8a3ffc' };
const SLIPS = { misread: 'Misread it', wrong_idea: 'Went for a wrong idea', too_slow: 'Too slow a solution', bug: 'Bugs in the code', no_idea: 'No way in' };
const PICK = { warm: 'Warm-up', weak: 'Weak topic', reach: 'Stretch' };

let D = {}, busy = '', since = 0, sure = '', pop = '', trouble = '', checks = null, review = null, stuck = false;
const cur = () => S.sessions.find(s => s.id === S.cur);
const link = (c, i) => `https://codeforces.com/contest/${c}/problem/${i}`;
const rules = () => S.cfg.rules || RULEBOOK;

function parseId(t) {
  const m = t.match(/(?:contest|gym)\/(\d+)\/problem\/(\w{1,3})/) || t.match(/problemset\/problem\/(\d+)\/(\w{1,3})/) || t.trim().match(/^(\d{1,6})\s*[-/ ]?\s*([a-z]\d?)$/i);
  return m && { c: +m[1], i: m[2].toUpperCase() };
}
const isCode = t => { const l = t.split('\n').filter(x => x.trim()); return /#include|```/.test(t) || l.length > 3 && l.filter(x => /[;{}:]\s*$/.test(x)).length > l.length * .4; };

/* ---------- small pieces ---------- */
const balloon = (kind, hints = 0, text = '') => `<svg class="balloon${pop ? ' ' + pop : ''}" viewBox="0 0 100 120" aria-hidden="true" style="--air:${1 - hints * .11};--was:${1 - (hints - 1) * .11}"><g><path d="M50 4C22 4 8 26 8 50c0 27 24 50 42 56 18-6 42-29 42-56C92 26 78 4 50 4Z" fill="${COLORS[kind] || COLORS.fit}"/><path d="M23 46c1-13 8-21 17-24" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="6" stroke-linecap="round"/><path d="m50 104-8 14h16Z" fill="${COLORS[kind] || COLORS.fit}"/>${text ? `<text x="50" y="64" text-anchor="middle" fill="${kind === 'easy' ? '#10243e' : '#fff'}">${esc(text)}</text>` : ''}</g></svg>`;

function md(src) { // the little formatting the coach uses; everything is escaped first
  const keep = [], hold = h => `\u0001${keep.push(h) - 1}\u0001`;
  let t = String(src).replace(/```[^\n`]*\n?([\s\S]*?)```/g, (_, c) => `\n${hold(`<pre><code>${esc(c.replace(/\n$/, ''))}</code></pre>`)}\n`).replace(/`([^`\n]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`));
  t = esc(tidy(t)).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  const out = []; let list = '';
  for (const line of t.split('\n')) {
    const m = line.match(/^\s*(?:([-*•])|\d+[.)])\s+(.*)/), kind = m ? (m[1] ? 'ul' : 'ol') : '';
    if (kind !== list) { if (list) out.push(`</${list}>`); if (kind) out.push(`<${kind}>`); list = kind; }
    if (m) out.push(m[1] ? `<li>${m[2]}</li>` : `<li value="${parseInt(line)}">${m[2]}</li>`);
    else if (/^\u0001\d+\u0001$/.test(line.trim())) out.push(line.trim());
    else if (line.trim()) out.push(`<p>${line.replace(/^#+\s*(.*)/, '<strong>$1</strong>')}</p>`);
  }
  if (list) out.push(`</${list}>`);
  return out.join('').replace(/\u0001(\d+)\u0001/g, (_, i) => keep[i]);
}
const field = (id, label, o = {}) => `<label for="${id}">${label}</label>${o.help ? `<p class="help" id="${id}_h">${o.help}</p>` : ''}${o.rows
  ? `<textarea class="in${o.code ? ' code' : ''}" id="${id}" name="${id}" rows="${o.rows}" ${o.help ? `aria-describedby="${id}_h"` : ''} placeholder="${esc(o.ph || '')}">${esc(o.v || '')}</textarea>`
  : `<input class="in" id="${id}" name="${id}" type="${o.type || 'text'}" value="${esc(o.v || '')}" autocomplete="off" spellcheck="false" ${o.help ? `aria-describedby="${id}_h"` : ''} placeholder="${esc(o.ph || '')}">`}`;
const pickOne = (id, label, all, v) => `<label for="${id}">${label}</label><select class="in" id="${id}" name="${id}">${all.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
const btn = (act, label, cls = 'btn', off) => `<button type="button" class="${cls}" data-do="${act}" ${off ? 'disabled' : ''}>${label}</button>`;
function toast(t) { const e = $('#toast'); e.textContent = t; e.className = 'on'; clearTimeout(toast.t); toast.t = setTimeout(() => e.className = '', 6000); }
function twice(id, warning) { if (sure === id) { sure = ''; return true; } sure = id; toast(warning); return false; }
async function copy(t, done) { try { await navigator.clipboard.writeText(t); toast(done); } catch { toast('This browser blocked copying.'); } }

/* ---------- the session with the coach ---------- */
const slips = () => { const m = {}; S.sessions.slice(-30).forEach(s => Object.entries(s.slips).forEach(([k, n]) => m[k] = (m[k] || 0) + n)); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
const problemText = (s, n) => `PROBLEM ${s.pid} ${s.name}${s.r ? ` (rated ${s.r})` : ''}\n${cut(s.stmt, n)}`;

function brief(s, small) {
  const top = slips().filter(x => x[1] > 2).slice(0, 3).map(([k, n]) => `${STAGES[k].toLowerCase()} (${n} times)`).join(', ');
  return `${rules()}

THIS SESSION
Current hint level: ${s.lvl} (${LEVELS[s.lvl]}).
Student: Codeforces rating ${S.user?.rating || 'none yet'}, codes in ${S.cfg.lang}.${top ? ` Mistakes they repeat: ${top}.` : ''}
Time on this problem: ${Math.round(s.spent / 60)} minutes. Failed submissions: ${s.tries}.

${problemText(s, small ? 4000 : 14000)}

PRIVATE NOTES (for you only${s.sure === false ? '. Confidence is low, so check every claim yourself' : ''})
${s.notes ? cut(JSON.stringify(s.notes), small ? 2200 : 9000) : 'None. Nobody has solved this for you, so be careful and say when you are unsure.'}${s.edit && !small ? `\n\nEDITORIAL (private, correct)\n${cut(s.edit, 9000)}` : ''}${s.code ? `\n\nTHEIR LATEST CODE\n${cut(s.code, small ? 3000 : 12000)}` : ''}

After your reply, add one last line in exactly this form, with one of these words: STAGE: ${Object.keys(STAGES).join(' | ')}`;
}
function talk(s, small) {
  const out = [];
  for (const m of s.msgs.filter(m => m.r !== 'err').slice(small ? -4 : -14)) {
    const r = m.r === 'coach' ? 'coach' : 'me';
    let t = m.r === 'cf' ? `Codeforces verdict: ${m.t}` : m.t;
    if (r === 'me' && isCode(t) && t !== s.code) t = '[an older version of my code]';
    else if (r === 'me' && t === s.code) t = '[my latest code, given above]';
    t = cut(t, small ? 900 : 6000);
    if (out.length && out.at(-1).r === r) out.at(-1).t += '\n\n' + t; else if (out.length || r === 'me') out.push({ r, t });
  }
  return out;
}

const prepping = {};
function prep(s) { // the coach solves the problem privately while the student thinks
  if (s.notes || s.done || prepping[s.id]) return prepping[s.id];
  const edit = s.edit;
  return prepping[s.id] = (async () => {
    let n = null;
    try {
      const { t } = await ask(() => PREP, small => [{ r: 'me', t: problemText(s, small ? 5000 : 16000) + (s.edit ? `\n\nEDITORIAL\n${cut(s.edit, small ? 3500 : 14000)}` : '') }], { json: true, think: 'medium' });
      n = parseJson(t) || { approach: cut(t, 6000), confidence: 'medium' };
    } catch { /* the coach still works, only less sure of itself */ }
    delete prepping[s.id];
    if (s.edit !== edit) return prep(s); // the editorial arrived meanwhile
    if (n) { s.notes = n; s.sure = !!s.edit || !/low/i.test(n.confidence || ''); save(); }
    if (cur() === s) render();
  })();
}
function work(label) { busy = label; since = now(); render(); }
async function answer(s, kind) {
  s.msgs = s.msgs.filter(m => m.r !== 'err');
  work('The coach is reading your work');
  try {
    if (!s.notes) await Promise.race([prep(s), sleep(15e3)]); // never hold the reply for long; the notes join in when ready
    const { t, by } = await ask(small => brief(s, small), small => talk(s, small), { think: s.notes ? 'low' : 'medium' });
    const stage = [...t.matchAll(/STAGE\s*[:=]\W*([a-z_]+)/gi)].pop()?.[1].toLowerCase();
    let text = t.replace(/[ \t]*[*_`]{0,2}\bSTAGE\s*[:=][^\n]*/gi, '').trim();
    if (text.split('```').length % 2 === 0) text += '\n```'; // close a code block that was cut off
    if (s.lvl < 5 && kind !== 'kit') text = text.replace(/```[\s\S]*?```/g, b => b.split('\n').length > 14 ? '**The coach wrote full code here. It stays hidden until the solution level.**' : b);
    s.msgs.push({ r: 'coach', t: text || 'I lost my thread. Say that again in one or two sentences.', by, at: now() });
    if (STAGES[stage] && kind !== 'kit') { s.stage = stage; if (SLIPS[stage]) s.slips[stage] = (s.slips[stage] || 0) + 1; }
  } catch (e) { s.msgs.push({ r: 'err', t: e.message, kind, at: now() }); }
  busy = ''; save(); render(); $('.talk > :last-child')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function say(s, t, k, more) {
  if (isCode(t) && k !== 'hint' && k !== 'kit') s.code = t;
  s.msgs.push({ r: 'me', t, k, at: now(), ...more }); save();
  return answer(s, k);
}

function start(f) {
  return (async () => {
    const id = parseId(f.f_id), stmt = tidy(f.f_stmt);
    if (!f.f_id.trim()) return toast('Add the Codeforces link, or the problem name if it is from another site.');
    if (stmt.length < 80) return toast('Paste the full statement, so the coach is not guessing.');
    work('Checking for live contests');
    let live = null;
    try { live = (await contests()).filter(c => c.phase === 'CODING'); } catch { /* asked below */ }
    busy = '';
    if (id && live?.some(c => c.id === id.c)) { render(); return toast('This problem is from a round that is running now. The coach opens it when the round ends.'); }
    if ((!live || !id && live.length) && !confirm(live ? `A round is live right now (${live[0].name}). Press OK only if this problem is not from a running contest.` : 'Codeforces did not answer, so the live contest check could not run. Press OK only if this problem is not from a running contest.')) return render();
    let s = id && S.sessions.find(x => !x.done && x.c === id.c && x.i === id.i);
    if (s) { if (!s.stmt) s.stmt = stmt; }
    else {
      const p = id && (await problems().catch(() => [])).find(x => x.c === id.c && x.i === id.i), first = stmt.split('\n')[0].replace(/^\w{1,2}\.\s*/, '');
      s = { id: now().toString(36), c: id?.c, i: id?.i, pid: id ? id.c + id.i : '', name: p?.n || (id ? (first.length < 70 ? first : 'Problem') : f.f_id.trim()), r: p?.r || 0, t: p?.t || [], kind: tone(p?.r), stmt, edit: tidy(f.f_edit), at: now(), spent: 0, lvl: 0, msgs: [], code: '', notes: null, stage: '', slips: {}, tries: 0 };
      S.sessions.push(s);
    }
    S.cur = s.id; D = {}; stuck = false; save(); render(); scrollTo(0, 0); prep(s);
  })();
}
async function checkVerdict(s) {
  work('Asking Codeforces');
  try {
    const x = (await cf('user.status', { handle: S.cfg.handle, from: 1, count: 50 })).find(u => u.creationTimeSeconds * 1e3 > s.at - 6e5 && (u.problem.contestId === s.c && u.problem.index === s.i || u.problem.name === s.name));
    if (!x) toast('No submission for this problem since you started it here.');
    else if (!x.verdict || x.verdict === 'TESTING') toast('Codeforces is still judging it. Check again in a few seconds.');
    else if (x.id === s.sub) toast('That is the same submission as last time.');
    else {
      s.sub = x.id;
      const v = x.verdict.replace(/_/g, ' ').toLowerCase(), t = v[0].toUpperCase() + v.slice(1);
      if (x.verdict === 'OK') {
        s.solved = x.creationTimeSeconds * 1e3; s.stage = 'solved'; pop = 'up'; s.msgs.push({ r: 'cf', t: 'Accepted', ok: 1, at: now() });
        if (S.hist) S.hist.p[s.pid] = { r: s.r, t: s.t, ok: 1, bad: s.tries, at: s.solved };
      } else {
        s.tries++; s.msgs.push({ r: 'cf', t: x.verdict === 'COMPILATION_ERROR' ? t : `${t} on test ${x.passedTestCount + 1}`, at: now() });
        toast('Find the bug yourself first. If you cannot, paste the code you submitted.');
      }
      save();
    }
  } catch (e) { toast(e.message); }
  busy = ''; render(); pop = '';
}
async function finish(s, f) {
  s.done = now(); s.solved ||= now(); s.learned = { key: f.d_key.trim(), clue: f.d_clue.trim() };
  if (SLIPS[f.d_slow]) s.slips[f.d_slow] = (s.slips[f.d_slow] || 0) + 1;
  if (s.lvl) s.again = { step: 0, due: now() + 3 * DAY };
  D = {}; save(); work('The coach is checking what you learned');
  try {
    s.card = (await ask(() => CARD, small => [{ r: 'me', t: `${problemText(s, small ? 3000 : 8000)}\n\nTRUE SOLUTION NOTES\n${cut(JSON.stringify(s.notes || {}), 4000)}\n\nSTUDENT'S KEY OBSERVATION\n${s.learned.key}\n\nCLUE THEY SAY THEY SHOULD HAVE SEEN\n${s.learned.clue}\n\nWHAT COST THEM TIME\n${SLIPS[f.d_slow] || 'nothing in particular'}. Hints used: ${s.lvl} of 5. Failed submissions: ${s.tries}. Minutes: ${Math.round(s.spent / 60)}.` }])).t;
  } catch { /* the lesson is saved without it */ }
  busy = ''; save(); render();
}
const portable = s => `${rules()}

HOW WE WORK HERE
Start at hint level ${s ? s.lvl : 0}. When I write "hint", raise the level by one, tell me the new level, and give only that hint. ${s ? 'Reply to my last message now.' : 'I will send a problem and my own logic. If I send a problem without my logic, ask for my logic first.'} I code in ${S.cfg.lang}.${s ? `

${problemText(s, 14000)}

OUR CONVERSATION SO FAR
${s.msgs.filter(m => m.r !== 'err').slice(-10).map(m => (m.r === 'coach' ? 'Coach: ' : m.r === 'cf' ? 'Codeforces: ' : 'Me: ') + m.t).join('\n\n')}` : ''}`;

/* ---------- screens ---------- */
const due = () => S.sessions.filter(s => s.again && s.again.due <= now()).sort((a, b) => a.again.due - b.again.due);
const title = s => esc(`${s.pid} ${s.name}`.trim());

function setup() {
  return `<section class="sheet narrow"><h1>Set up your coach</h1><p>Two free keys and your handle. You do this once.</p>
<form id="setup"><ol class="steps"><li>${field('k_handle', 'Your Codeforces handle', { v: S.cfg.handle, help: 'The tutor reads your public rating and solved problems. It never asks for a password.' })}</li>
<li>${field('k_gemini', 'Gemini key', { type: 'password', help: '<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Create a free key in Google AI Studio</a> and paste it here.' })}</li>
<li>${field('k_groq', 'Groq key, as the backup', { type: 'password', help: '<a href="https://console.groq.com/keys" target="_blank" rel="noopener">Create a free key in the Groq console</a>. You can add it later.' })}</li></ol>
<button class="btn">Start training</button></form><p class="help">Keys stay in this browser. They are sent only to Google and Groq. On free plans these companies may use what you send to improve their models, so paste only problems and code.</p></section>`;
}

const idHelp = id => id ? `<a href="${link(id.c, id.i)}" target="_blank">Open ${id.c + id.i} on Codeforces</a>` : 'From another site? Write the problem name.';
function home() {
  const d = due().length, open = S.sessions.filter(s => !s.done), p = S.picks?.l || [], id = parseId(D.f_id || ''), left = S.cfg.goalDate ? Math.ceil((new Date(S.cfg.goalDate) - now()) / DAY) : 0;
  const isDone = x => S.hist?.p[x.c + x.i]?.ok || S.sessions.some(s => s.pid === x.c + x.i && s.done), all = p.length && p.every(isDone);
  const timed = S.contests.some(c => c.at > now() - 7 * DAY);
  return `<section class="hall"><h1>${all ? 'Done for today' : 'Today’s problems'}</h1>
<p>${[left > 0 ? `${many(left, 'day')} to club selection.` : '', S.user ? (S.user.rating ? `Your rating is ${S.user.rating}${S.cfg.goalRating > S.user.rating ? `, ${S.cfg.goalRating - S.user.rating} below your target` : ''}.` : 'You have no rating yet, so these start easy.') : '', trouble ? esc(trouble) : ''].filter(Boolean).join(' ')}</p>
${p.length ? `<ul class="picks">${p.map(x => `<li>${balloon(x.k === 'warm' ? 'easy' : x.k === 'weak' ? 'fit' : 'hard', 0, x.r)}<i></i><div><h2>${PICK[x.k]}</h2><p><a href="${link(x.c, x.i)}" target="_blank">${esc(x.c + x.i + ' ' + x.n)}</a></p><p>${isDone(x) ? 'Solved' : btn('use:' + x.c + x.i, 'Train this', 'btn line') + btn('swap:' + x.k, 'Swap', 'text')}</p></div></li>`).join('')}</ul>` : `<p>${trouble ? btn('retry', 'Try again', 'text') : 'Choosing problems from your Codeforces history...'}</p>`}
${all ? btn('swap:all', 'Three more', 'btn line') : ''}</section>
${d ? `<p class="note"><a href="#review">${many(d, 'problem is', 'problems are')} due for review.</a> Do that before anything new.</p>` : ''}${timed ? '' : '<p class="note">No timed contest in the last 7 days. <a href="#contest">Do one this week.</a></p>'}
${open.length ? `<section class="sheet"><h2>Unfinished</h2><ul class="rows">${open.map(s => `<li><span>${title(s)}</span><span>${s.stage ? STAGES[s.stage] : 'Just started'}</span>${btn('open:' + s.id, 'Continue', 'text')}${btn('drop:' + s.id, 'Remove', 'text')}</li>`).join('')}</ul></section>` : ''}
<section class="sheet" id="bring"><h2>Bring a problem</h2><form id="start">
${field('f_id', 'Codeforces link or number', { ph: '1352C', help: idHelp(id) })}
${field('f_stmt', 'Statement', { rows: 6, help: 'Quickest way: use the <a href="#settings">Send to tutor bookmark</a> on the problem page. Copying by hand can turn 10^5 into 105.' })}
<details ${D.f_edit ? 'open' : ''}><summary>Add the editorial (makes the coach more reliable)</summary>${field('f_edit', 'Editorial', { rows: 4, help: 'Copy it without reading. Only the coach sees it.' })}</details>
<button class="btn" ${busy ? 'disabled' : ''}>${busy ? esc(busy) + '...' : 'Start thinking'}</button></form></section>`;
}

function message(m) {
  if (m.r === 'cf') return `<p class="verdict ${m.ok ? 'ok' : 'no'}">Codeforces: ${esc(m.t)}</p>`;
  if (m.r === 'err') return `<p class="verdict no">${esc(m.t)} ${btn('again', 'Try again', 'text')}</p>`;
  if (m.k === 'hint') return `<p class="mark">Hint ${m.n} taken: ${LEVELS[m.n].toLowerCase()}</p>`;
  if (m.k === 'kit') return '<p class="mark">You asked for a stress test</p>';
  return m.r === 'me' ? `<div class="me">${isCode(m.t) ? `<pre><code>${esc(m.t)}</code></pre>` : esc(m.t)}</div>` : `<div class="coach">${md(m.t)}<p class="by">${esc(m.by)}</p></div>`;
}
function desk(s) {
  const first = !s.msgs.length, wait = busy ? `<p class="wait" role="status">${esc(busy)}<span id="waited"></span></p>` : '';
  let foot;
  if (s.done) foot = `<div class="learned"><h2>What to remember</h2>${s.card ? md(s.card) : ''}<p><strong>Your key observation:</strong> ${esc(s.learned.key)}</p><p><strong>The clue:</strong> ${esc(s.learned.clue)}</p>${s.again ? `<p>This one comes back on ${day(s.again.due)}.</p>` : ''}</div>${wait || btn('park', 'Back to today’s problems')}`;
  else if (s.solved) foot = `<form id="debrief" class="learned"><h2>Before you move on</h2><p>This is the part that raises your rating.</p>${field('d_key', 'The key observation, in one sentence', { rows: 2 })}${field('d_clue', 'What in the statement should have told you?', { rows: 2 })}${pickOne('d_slow', 'What cost you the most time?', [['', 'Nothing much'], ...Object.entries(SLIPS)], '')}<button class="btn">Save and finish</button></form>`;
  else if (first) foot = `<form id="logic"><h2>Your logic first</h2><div class="tabs" role="group" aria-label="Where are you?"><button type="button" data-do="idea" aria-pressed="${!stuck}">I have an idea</button><button type="button" data-do="stuck" aria-pressed="${stuck}">I am stuck</button></div>${stuck
    ? field('l_own', 'The problem in your own words', { rows: 2 }) + field('l_brute', 'The slowest way that would still be correct', { rows: 2 }) + field('l_small', 'The answers for the smallest cases, worked out by hand', { rows: 3 })
    : field('l_idea', 'What would you do, why does it work, and how many steps does it take?', { rows: 6, ph: 'Sort the array, then ... This works because ... It takes O(n log n).' })}<button class="btn" ${busy ? 'disabled' : ''}>Show the coach</button></form>${wait}`;
  else foot = `${wait || (s.msgs.at(-1).r === 'me' ? `<p class="wait">This message has no answer yet. ${btn('again', 'Ask the coach again', 'text')}</p>` : '')}<form id="chat"><label for="msg">Your answer, or your code</label><textarea class="in${isCode(D.msg || '') ? ' code' : ''}" id="msg" name="msg" rows="4"></textarea><div class="acts"><button class="btn" ${busy ? 'disabled' : ''}>Send</button>${s.c && S.cfg.handle ? btn('verdict', 'Check my submission', 'btn line', busy) : ''}${s.code ? btn('kit', 'Make a stress test', 'btn line', busy) : ''}</div></form>`;
  const next = s.lvl === 4 ? 'Show the solution' : s.lvl > 4 ? 'Solution shown' : 'Take a hint';
  return `<div class="desk"><aside><div class="tether">${balloon(s.kind, s.lvl)}<ol class="string">${LEVELS.slice(1).map((n, i) => `<li class="${i < s.lvl ? 'on' : ''}">${n}</li>`).join('')}</ol></div>
<p class="level">${s.lvl ? `Hint ${s.lvl} of 5: ${LEVELS[s.lvl].toLowerCase()}` : 'No hints used'}</p>${s.done || s.solved ? '' : btn('hint', next, 'btn', first || busy || s.lvl > 4)}
${s.done ? '' : `<div class="side">${s.solved ? '' : btn('solved', 'I solved it', 'text')}${btn('park', 'Leave it for later', 'text')}${first ? '' : btn('copy', 'Copy for another chatbot', 'text')}</div>`}</aside>
<section class="sheet"><h1>${title(s)}</h1><p class="meta">${s.r ? `Rated ${s.r}. ` : ''}Time on it: <span id="clock">${clock(s.spent)}</span>. ${s.stage ? STAGES[s.stage] + '. ' : ''}${s.c ? `<a href="${link(s.c, s.i)}" target="_blank">Open on Codeforces</a>` : ''}</p>
<details class="stmt" ${first ? 'open' : ''}><summary>Statement</summary><div>${esc(s.stmt)}</div></details>
${s.done || s.solved ? '' : `<details class="stmt" ${first && s.sure === false && !s.edit || D.e_edit ? 'open' : ''}><summary>${s.edit ? 'Editorial saved, hidden from you' : s.sure === false ? 'Add the editorial (the coach is unsure about this one)' : 'Add the editorial'}</summary><form id="editorial">${s.sure === false && !s.edit ? '<p class="verdict no">The coach is not sure it solved this one. With the editorial it can coach you properly.</p>' : ''}${field('e_edit', 'Editorial', { rows: 3, help: 'Copy it without reading. Only the coach sees it.' })}<button class="btn line">Give it to the coach</button></form></details>`}
<div class="talk">${s.msgs.map(message).join('')}</div>${foot}</section></div>`;
}
function lockView() {
  const l = S.lock;
  return `<section class="sheet narrow"><h1>Contest running</h1><p>${esc(l.name)}. The coach is locked so this counts as real practice.</p><p class="big" id="left">${clock((l.end - now()) / 1e3)}</p><p>Read every problem before you code. If one has you stuck for 25 minutes, move on and come back.</p><p><a class="btn" href="https://codeforces.com/contest/${l.id}" target="_blank">Open the contest</a> ${btn('endearly', 'End it early', 'text')}</p></section>`;
}

const V = {
  train() { return locked() ? lockView() : !brains().length ? setup() : cur() ? desk(cur()) : home(); },
  review() {
    const list = due(), s = review && S.sessions.find(x => x.id === review.id), next = S.sessions.filter(x => x.again && x.again.due > now()).sort((a, b) => a.again.due - b.again.due);
    if (s) return `<section class="sheet narrow"><h1>${title(s)}</h1>${s.c ? `<p><a href="${link(s.c, s.i)}" target="_blank">Read the statement again on Codeforces</a></p>` : s.stmt ? `<details class="stmt"><summary>Statement</summary><div>${esc(s.stmt)}</div></details>` : ''}
${review.shown ? `<h2>From memory</h2><p class="me">${esc(D.r_mem)}</p><h2>The answer</h2><p>${esc(s.notes?.key || s.learned.key)}</p>${s.notes?.approach ? `<p class="pre">${esc([].concat(s.notes.approach).join('\n'))}</p><p>${esc(s.notes.complexity)}</p>` : ''}<p class="acts">${btn('had', 'I had it')}${btn('missed', 'I missed it', 'btn line')}</p>` : `<form id="recall">${field('r_mem', 'Write the key idea and the complexity from memory', { rows: 5 })}<button class="btn">Show the answer</button></form>`}</section>`;
    return `<section class="sheet narrow"><h1>Review</h1>${list.length ? `<p>You needed help on these. Solve them again without it.</p><ul class="rows">${list.map(x => `<li><span>${title(x)}</span><span>${many(x.lvl, 'hint')} last time</span>${btn('recall:' + x.id, 'Review', 'text')}</li>`).join('')}</ul>` : '<p>Nothing is due. Problems you needed hints on come back here after 3, 10 and 30 days.</p>'}
${next.length ? `<h2>Coming back later</h2><ul class="rows">${next.slice(0, 12).map(x => `<li><span>${title(x)}</span><span>${day(x.again.due)}</span></li>`).join('')}</ul>` : ''}</section>`;
  },
  contest() {
    if (locked()) return lockView();
    const up = (C?.l || []).filter(c => c.phase === 'BEFORE' && c.s > now()).sort((a, b) => a.s - b.s).slice(0, 4), last = S.contests.at(-1), todo = last?.rows.find(r => !r.ok);
    return `<section class="sheet narrow"><h1>Contest</h1>${S.lock ? `<p>Time is up on ${esc(S.lock.name)}.</p><p>${btn('result', busy ? esc(busy) + '...' : 'See how it went', 'btn', busy)}${btn('forget', 'Skip this one', 'text')}</p>` : `<h2>Practice contest</h2><p>One a week, timed, with the coach locked.</p>${S.vc ? `<p><strong>${esc(S.vc.name)}</strong><br>${clock(S.vc.d / 1e3)} long. On its page, press "Start virtual contest", then start the clock here.</p><p class="acts"><a class="btn line" href="https://codeforces.com/contest/${S.vc.id}" target="_blank">Open it on Codeforces</a>${btn('lock', 'Start the clock')}${btn('othervc', 'Choose another', 'text')}</p>` : `<p>${trouble ? esc(trouble) + ' ' + btn('retry', 'Try again', 'text') : 'Finding one at your level...'}</p>`}`}
${last ? `<h2>${esc(last.name)}</h2><p>${many(last.rows.filter(r => r.ok).length, 'problem')} solved on ${day(last.at)}.</p><div class="scroll"><table><thead><tr><th>Problem</th><th>Rated</th><th>Result</th></tr></thead><tbody>${last.rows.map(r => `<tr><td>${esc(r.i + '. ' + r.n)}</td><td>${r.r || ''}</td><td>${r.ok ? `Solved at ${r.min} min${r.bad ? `, ${many(r.bad, 'wrong try', 'wrong tries')}` : ''}` : r.bad ? many(r.bad, 'wrong try', 'wrong tries') : 'Not tried'}</td></tr>`).join('')}</tbody></table></div>${todo ? `<p>Now solve the first one you missed, with no clock. ${btn('use:' + last.id + todo.i, `Train ${esc(todo.i)}`)}</p>` : ''}` : ''}
<h2>Coming up on Codeforces</h2>${up.length ? `<ul class="rows">${up.map(c => `<li><span><a href="https://codeforces.com/contests" target="_blank">${esc(c.name)}</a></span><span>${when(c.s)}</span></li>`).join('')}</ul>` : `<p>${C ? 'None announced yet.' : 'Reading the schedule...'}</p>`}</section>`;
  },
  progress() {
    const w = week(0), b = week(1), done = S.sessions.filter(s => s.done), t = topics(), worst = Object.entries(w.slips).sort((x, y) => y[1] - x[1])[0];
    const versus = (x, y) => y === x ? 'same as last week' : `${y} last week`;
    return `<section class="hall"><h1>Progress</h1>${done.length ? `<ul class="wall">${done.map(s => `<li title="${title(s)}, ${many(s.lvl, 'hint')}">${balloon(s.kind, s.lvl)}</li>`).join('')}</ul><p>One balloon for each problem you finished here. Smaller means more hints. Yellow was easy for you at the time, blue at your level, red above it, purple far above.</p>` : '<p>Each problem you finish here puts up a balloon. Hints let the air out.</p>'}</section>
<section class="sheet"><h2>This week</h2><dl class="nums"><div><dt>Solved on Codeforces</dt><dd>${w.solved}</dd><dd>${versus(w.solved, b.solved)}</dd></div><div><dt>Trained here</dt><dd>${w.trained}</dd><dd>${versus(w.trained, b.trained)}</dd></div><div><dt>Without a hint</dt><dd>${w.alone}</dd><dd>${versus(w.alone, b.alone)}</dd></div><div><dt>Timed contests</dt><dd>${w.contests}</dd><dd>${versus(w.contests, b.contests)}</dd></div></dl>${worst ? `<p>Your most common slip this week: ${SLIPS[worst[0]].toLowerCase()}.</p>` : ''}
${S.report ? `<h3>Coach’s report, ${day(S.report.at)}</h3>${md(S.report.t)}` : ''}<p>${btn('report', busy ? esc(busy) + '...' : S.report ? 'Write a new report' : 'Write this week’s report', 'btn line', busy || !brains().length)}</p></section>
${done.length ? `<section class="sheet"><h2>What you learned</h2><p>Read these before a contest.</p><ul class="rows">${done.slice(-40).reverse().map(s => `<li><span>${title(s)}</span><span>${esc(s.learned.key)}</span>${btn('open:' + s.id, 'Open', 'text')}</li>`).join('')}</ul></section>` : ''}
<section class="sheet"><h2>Topics, weakest first</h2><div class="scroll"><table><thead><tr><th>Topic</th><th>Solved</th><th>Tried, not solved</th><th>Wrong tries</th></tr></thead><tbody>${t.map(x => `<tr><td>${x.tag}</td><td>${x.ok}</td><td>${x.open}</td><td>${x.bad}</td></tr>`).join('')}</tbody></table></div><p class="help">These are the topics that matter up to rating ${level() + 200}. The weakest one feeds your daily weak-topic problem.</p></section>`;
  },
  settings() {
    const c = S.cfg, use = S.use[dk()] || {};
    return `<section class="sheet narrow"><h1>Settings</h1><form id="settings"><h2>You</h2>${field('c_handle', 'Codeforces handle', { v: c.handle })}${pickOne('c_lang', 'Language', [['C++', 'C++'], [FROM_C, 'C++, coming from C'], ['C', 'C'], ['Python', 'Python'], ['Java', 'Java']], c.lang)}${field('c_goalRating', 'Target rating', { type: 'number', v: c.goalRating })}${field('c_goalDate', 'Club selection date', { type: 'date', v: c.goalDate })}
<h2>AI services</h2><p>The coach asks the first one. When a free limit runs out it moves to the next.</p>${field('c_gemini', 'Gemini key', { type: 'password', v: K.gemini.key, help: '<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a>' })}${field('c_groq', 'Groq key', { type: 'password', v: K.groq.key, help: '<a href="https://console.groq.com/keys" target="_blank" rel="noopener">Groq console</a>' })}
<details ${K.other.base ? 'open' : ''}><summary>Add another service</summary><p class="help">Anything that speaks the OpenAI format works: OpenRouter, Cerebras, Mistral, or Ollama on your laptop.</p>${field('c_base', 'Address', { v: K.other.base, ph: 'https://openrouter.ai/api/v1' })}${field('c_model', 'Model', { v: K.other.model })}${field('c_other', 'Key', { type: 'password', v: K.other.key })}</details>
${pickOne('c_first', 'Ask first', [['gemini', 'Gemini'], ['groq', 'Groq'], ['other', 'The other service']], c.first)}<div class="acts"><button class="btn">Save settings</button>${btn('check', busy ? esc(busy) + '...' : 'Check connections', 'btn line', busy)}</div></form>
${checks ? `<ul class="rows">${checks.map(x => `<li><span>${x[0]}</span><span class="${x[1] ? 'good' : 'badly'}">${esc(x[2])}</span></li>`).join('')}</ul>` : ''}<p class="help">Used today: ${Object.entries(use).map(([k, n]) => `${NAMES[k]} ${n}`).join(', ') || 'nothing yet'}.</p>
<h2>Send to tutor bookmark</h2><p>Drag this button to your bookmarks bar. On any Codeforces problem page, click it and the statement lands here with the maths intact.</p><p class="acts"><a class="btn" href="${esc(bookmark())}">Send to tutor</a>${btn('copymark', 'Copy it instead', 'text')}</p>
<h2>Rulebook</h2><p>What the coach is told. Change it if it helps too much or too little.</p><form id="rules">${field('g_rules', 'Rules', { rows: 12, v: rules() })}<div class="acts"><button class="btn">Save rules</button>${btn('resetrules', 'Restore the original', 'text')}${btn('copyall', 'Copy for any chatbot', 'text')}</div></form>
<h2>Your record</h2><p>It lives in this browser only. Download it now and then, and to move to your phone. Keys are never included.</p><p class="acts">${btn('backup', 'Download record', 'btn line')}<label class="btn line" tabindex="0">Load record<input type="file" id="restore" accept="application/json" hidden></label></p></section>`;
  }
};
const bookmark = () => 'javascript:' + encodeURIComponent(`(()=>{const p=document.querySelector('.problem-statement');if(!p){alert('Open a Codeforces problem page first.');return}const c=p.cloneNode(true);c.querySelectorAll('.MathJax,.MathJax_Preview,.MathJax_Display,.MathJax_SVG,.input-output-copier').forEach(e=>e.remove());const w=n=>{if(n.nodeType===3)return n.data;if(n.nodeType!==1)return'';const g=n.nodeName;if(g==='SCRIPT')return/tex/.test(n.type)?'$'+n.textContent+'$':'';if(g==='BR')return'\\n';if(g==='IMG')return'[picture]';let t=[...n.childNodes].map(w).join('');if(g==='SUP')t='^'+t;if(g==='SUB')t='_'+t;return/^(DIV|P|LI|PRE|UL|OL|TR|TABLE|CENTER)$/.test(g)?t+'\\n':t};window.open('${APP}#add='+encodeURIComponent(JSON.stringify({u:location.href,t:w(c)})),'cptutor')})()`);

function week(k) {
  const b = now() - k * 7 * DAY, a = b - 7 * DAY, d = S.sessions.filter(s => s.done > a && s.done <= b), m = {};
  d.forEach(s => Object.entries(s.slips).forEach(([x, n]) => m[x] = (m[x] || 0) + n));
  const ok = Object.values(S.hist?.p || {}).filter(p => p.ok && p.at > a && p.at <= b), rated = ok.filter(p => p.r);
  return { solved: ok.length, averageRating: rated.length ? Math.round(rated.reduce((x, p) => x + p.r, 0) / rated.length) : 0, trained: d.length, alone: d.filter(s => !s.lvl).length, hints: d.reduce((x, s) => x + s.lvl, 0), slips: m, contests: S.contests.filter(c => c.at > a && c.at <= b).length };
}

/* ---------- drawing the page ---------- */
const view = () => { const v = location.hash.slice(1); return V[v] ? v : 'train'; };
function render() {
  const a = document.activeElement, id = a?.id, v = view(); let sel = null;
  try { sel = [a.selectionStart, a.selectionEnd]; } catch { /* not a text field */ }
  const n = due().length;
  $('nav').innerHTML = Object.keys(V).map(k => `<a href="#${k}" ${k === v ? 'aria-current="page"' : ''}>${k[0].toUpperCase() + k.slice(1)}${k === 'review' && n ? ` <b>${n}</b>` : ''}</a>`).join('');
  $('main').innerHTML = V[v]();
  for (const [k, x] of Object.entries(D)) { const e = document.getElementById(k); if (e) e.value = x; }
  if (id && a.tagName !== 'BODY') { const e = document.getElementById(id); if (e) { e.focus({ preventScroll: true }); try { if (sel[0] != null) e.setSelectionRange(...sel); } catch { /* fine */ } } }
}

const DO = {
  use(x) { const p = parseId(x); D = { f_id: x }; S.cur = null; save(); location.hash = '#train'; render(); window.open(link(p.c, p.i), '_blank'); $('#bring')?.scrollIntoView({ behavior: 'smooth' }); toast('Opened on Codeforces. Click your "Send to tutor" bookmark there, or paste the statement here.'); },
  async swap(k) { await picks(k).catch(e => toast(e.message)); render(); },
  retry() { trouble = ''; render(); boot(); },
  open(id) { location.hash = '#train'; S.cur = id; D = {}; stuck = false; save(); render(); scrollTo(0, 0); prep(cur()); },
  drop(id) { if (twice('drop' + id, 'This removes the problem and its conversation. Press again to remove it.')) { S.sessions = S.sessions.filter(s => s.id !== id); save(); render(); } },
  park() { S.cur = null; D = {}; save(); render(); scrollTo(0, 0); },
  idea() { stuck = false; render(); }, stuck() { stuck = true; render(); },
  hint() {
    const s = cur(), left = s.hintAt ? Math.ceil((s.hintAt + 3e5 - now()) / 6e4) : 0;
    if (s.lvl === 4 ? !twice('hint' + s.id, 'This shows the full solution, and the problem comes back for review. Press again to see it.') : left > 0 && !twice('hint' + s.id, `Think for ${many(left, 'more minute')} first. Press again to take the hint now.`)) return;
    s.lvl++; s.hintAt = now(); pop = 'down';
    say(s, `I pressed Take a hint. The hint level is now ${s.lvl} (${LEVELS[s.lvl]}). Give me that hint and nothing beyond it.`, 'hint', { n: s.lvl }); pop = '';
  },
  again() { const s = cur(), e = s.msgs.at(-1); answer(s, e.kind || e.k); },
  verdict() { checkVerdict(cur()); },
  kit() { say(cur(), KIT(S.cfg.lang.split(' (')[0]), 'kit'); },
  solved() { const s = cur(); if (twice('solved' + s.id, s.c && S.cfg.handle ? '"Check my submission" confirms it with Codeforces. Press again if it was accepted somewhere else.' : 'Press again if the judge accepted it.')) { s.solved = now(); s.stage = 'solved'; pop = 'up'; save(); render(); pop = ''; } },
  copy() { copy(portable(cur()), 'Copied. Paste it into any chatbot to carry on there.'); },
  copyall() { copy(portable(), 'Copied. Paste it into any chatbot, then send a problem and your logic.'); },
  copymark() { copy(bookmark(), 'Copied. Make a new bookmark and paste this as its address.'); },
  recall(id) { review = { id }; D = {}; render(); },
  had() { graded(true); }, missed() { graded(false); },
  async othervc() { S.vc = null; await chooseContest(); render(); },
  lock() { S.lock = { ...S.vc, start: now(), end: now() + S.vc.d }; S.vc = null; save(); render(); },
  endearly() { if (twice('end', 'Finishing the full time is what trains you. Press again to end it.')) { S.lock.end = now() - 1; save(); location.hash = '#contest'; render(); } },
  forget() { S.lock = null; save(); render(); boot(); },
  async result() {
    const l = S.lock; work('Asking Codeforces');
    try {
      const subs = await cf('contest.status', { contestId: l.id, handle: S.cfg.handle, from: 1, count: 300 }), by = {};
      for (const x of subs.reverse()) {
        const t = x.creationTimeSeconds * 1e3; if (t < l.start - 6e5 || t > l.start + l.d + 6e5) continue;
        const o = by[x.problem.index] ||= { bad: 0 }; if (o.ok) continue;
        if (x.verdict === 'OK') { o.ok = 1; o.min = Math.max(1, Math.round((t - l.start) / 6e4)); } else if (x.verdict !== 'COMPILATION_ERROR') o.bad++;
      }
      const rows = (await problems()).filter(p => p.c === l.id).sort((a, b) => a.i < b.i ? -1 : 1).map(p => ({ i: p.i, n: p.n, r: p.r, bad: 0, ...by[p.i] }));
      S.contests.push({ id: l.id, name: l.name, at: l.start, rows }); S.lock = null; save(); sync(true).then(render, () => { });
    } catch (e) { toast(e.message); }
    busy = ''; render(); boot();
  },
  async report() {
    work('Writing');
    try {
      const data = { rating: S.user?.rating || 'unrated', trainingLevel: level(), targetRating: S.cfg.goalRating || 'not set', selectionDate: S.cfg.goalDate || 'not set', today: dk(), thisWeek: week(0), lastWeek: week(1), weakestTopics: topics().slice(0, 5), lastContest: S.contests.at(-1) };
      S.report = { at: now(), t: (await ask(() => REPORT, () => [{ r: 'me', t: JSON.stringify(data) }])).t }; save();
    } catch (e) { toast(e.message); }
    busy = ''; render();
  },
  async check() {
    work('Checking'); checks = [];
    const probe = async (name, url, head, key) => {
      try { const r = await fetch(url, { headers: head }); checks.push([name, r.ok, r.ok ? 'Working' : key ? `Reached, but the key was refused (${r.status})` : 'Reached. Add a key to use it.']); }
      catch { checks.push([name, false, 'Could not reach it from this browser']); }
      render();
    };
    await probe('Gemini', GEMINI + 'models?pageSize=1', { 'x-goog-api-key': K.gemini.key || 'none' }, K.gemini.key);
    await probe('Groq', GROQ + '/models', { Authorization: 'Bearer ' + (K.groq.key || 'none') }, K.groq.key);
    if (K.other.base) await probe('Other service', K.other.base.replace(/\/+$/, '') + '/models', K.other.key ? { Authorization: 'Bearer ' + K.other.key } : {}, K.other.key);
    try { const [u] = await cf('user.info', { handles: S.cfg.handle || 'MikeMirzayanov' }); checks.push(['Codeforces', true, S.cfg.handle ? `Working. ${u.handle}, ${u.rating ? 'rated ' + u.rating : 'no rating yet'}` : 'Working. Add your handle.']); }
    catch (e) { checks.push(['Codeforces', false, e.message]); }
    busy = ''; render();
  },
  resetrules() { S.cfg.rules = ''; delete D.g_rules; save(); render(); toast('Original rules restored.'); },
  backup() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = `cp-tutor-record-${dk()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3); },
  theme() { const n = document.documentElement.dataset.theme !== 'night'; S.cfg.theme = n ? 'night' : 'day'; save(); paint(); }
};
function graded(ok) {
  const s = S.sessions.find(x => x.id === review.id), a = s.again;
  if (ok) { a.step++; if (a.step > 2) delete s.again; else a.due = now() + [3, 10, 30][a.step] * DAY; } else { a.step = 0; a.due = now() + 3 * DAY; }
  review = null; D = {}; save(); render();
  toast(!ok ? 'It comes back in 3 days.' : s.again ? `It comes back in ${[3, 10, 30][a.step]} days.` : 'You know this one now. It will not come back.');
}
const FORM = {
  setup(f) {
    if (!f.k_gemini.trim() && !f.k_groq.trim()) return toast('Add at least one key so the coach can answer.');
    S.cfg.handle = f.k_handle.trim(); K.gemini.key = f.k_gemini.trim(); K.groq.key = f.k_groq.trim(); S.user = S.hist = S.picks = S.vc = null;
    D = Object.fromEntries(Object.entries(D).filter(([k]) => k.startsWith('f_'))); save(); saveKeys(); render(); boot();
  },
  start,
  logic(f) {
    const bits = stuck ? [f.l_own, f.l_brute, f.l_small] : [f.l_idea];
    if (stuck ? bits.some(x => x.trim().length < 8) : bits[0].trim().length < 40) return toast(stuck ? 'Fill in all three. They are how you find a way in.' : 'Say a little more: what you do, why it works, and how long it takes.');
    const s = cur(); D = {}; say(s, stuck ? `I am stuck.\nThe problem in my own words: ${f.l_own}\nBrute force: ${f.l_brute}\nSmall cases by hand: ${f.l_small}` : f.l_idea.trim());
  },
  chat(f) { if (!f.msg.trim() || busy) return; D = {}; say(cur(), f.msg.trim()); },
  editorial(f) { if (f.e_edit.trim().length < 40) return toast('Paste the full editorial.'); const s = cur(); s.edit = tidy(f.e_edit); s.notes = null; delete s.sure; delete D.e_edit; save(); render(); prep(s); toast('Saved. The coach now works from the official solution.'); },
  debrief(f) { if (f.d_key.trim().length < 15 || f.d_clue.trim().length < 8) return toast('Write both. Use your own words.'); finish(cur(), f); },
  recall(f) { if (f.r_mem.trim().length < 15) return toast('Write what you remember first, even if you are unsure.'); D.r_mem = f.r_mem; review.shown = true; render(); },
  settings(f) {
    const old = S.cfg.handle;
    Object.assign(S.cfg, { handle: f.c_handle.trim(), lang: f.c_lang, goalRating: f.c_goalRating, goalDate: f.c_goalDate, first: f.c_first });
    if (K.gemini.key !== f.c_gemini.trim()) K.gemini = { key: f.c_gemini.trim() };
    if (K.groq.key !== f.c_groq.trim()) K.groq = { key: f.c_groq.trim() };
    K.other = { base: f.c_base.trim(), model: f.c_model.trim(), key: f.c_other.trim() };
    if (old !== S.cfg.handle) S.user = S.hist = S.picks = S.vc = null;
    for (const k in cool) delete cool[k];
    D = {}; save(); saveKeys(); render(); toast('Settings saved.'); boot();
  },
  rules(f) { S.cfg.rules = f.g_rules.trim() === RULEBOOK ? '' : f.g_rules.trim(); delete D.g_rules; save(); toast('Rules saved.'); }
};

async function chooseContest() {
  const L = level(), kind = L < 1000 ? /Div\. [34]\b/ : L < 1400 ? /Div\. 3\b/ : L < 1900 ? /Div\. 2\b/ : /Div\. 1\b/, seen = new Set([...(S.hist?.c || []), ...S.contests.map(c => c.id)]);
  const l = (await contests()).filter(c => c.phase === 'FINISHED' && kind.test(c.name) && !seen.has(c.id) && c.s > now() - 900 * DAY && c.d <= 3 * 36e5);
  const c = l[Math.random() * l.length | 0]; if (c) S.vc = { id: c.id, name: c.name, d: c.d }; save();
}
async function boot() {
  if (cur()) prep(cur());
  if (!brains().length) return; // wait for the setup, so the first problems fit the real rating
  try { await sync(); render(); await picks(); render(); await contests(); if (!S.vc && !S.lock) await chooseContest(); trouble = ''; }
  catch (e) { trouble = e.message; }
  render();
}
function paint() {
  const t = S.cfg.theme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'night' : 'day');
  document.documentElement.dataset.theme = t; $('#theme').textContent = t === 'night' ? 'Day' : 'Night'; $('#theme').ariaLabel = `Switch to ${t === 'night' ? 'day' : 'night'} colours`;
}
function takeImport() { // a problem sent by the bookmark
  const m = location.hash.match(/^#add=([\s\S]+)/); if (!m) return;
  history.replaceState(null, '', '#train');
  try {
    const x = JSON.parse(decodeURIComponent(m[1])), id = parseId(String(x.u)), s = id && S.sessions.find(q => !q.done && q.c === id.c && q.i === id.i);
    if (s) { S.cur = s.id; s.stmt ||= tidy(String(x.t)); } else { S.cur = null; D = { f_id: id ? id.c + id.i : String(x.u), f_stmt: tidy(String(x.t)) }; }
    save(); render(); $('#bring')?.scrollIntoView(); toast('Problem added.');
  } catch { toast('That problem did not arrive whole. Paste the statement instead.'); }
}

document.addEventListener('click', e => { if (e.target.closest('a[href^="javascript:"]')) { e.preventDefault(); return toast('Drag this button to your bookmarks bar, then click it on a Codeforces problem page.'); } const b = e.target.closest('[data-do]'); if (!b) return; const [f, ...x] = b.dataset.do.split(':'); $('#toast').className = ''; if (sure && !b.dataset.do.match(/^(hint|solved|drop|endearly)/)) sure = ''; DO[f](x.join(':')); });
document.addEventListener('submit', e => { e.preventDefault(); $('#toast').className = ''; const f = e.target; FORM[f.id]?.(Object.fromEntries(new FormData(f))); });
document.addEventListener('input', e => { if (e.target.id && e.target.type !== 'file') D[e.target.id] = e.target.value; });
document.addEventListener('change', e => {
  if (e.target.id === 'f_id') $('#f_id_h').innerHTML = idHelp(parseId(e.target.value));
  if (e.target.id !== 'restore') return;
  e.target.files[0].text().then(t => { const x = JSON.parse(t); if (x.v !== 1 || !Array.isArray(x.sessions)) throw 0; S = fix(x); S.cur = null; save(); render(); toast(`Loaded ${many(x.sessions.length, 'problem')}.`); }).catch(() => toast('That file is not a CP Tutor record.'));
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.form) e.target.form.requestSubmit(); if (e.key === 'Enter' && e.target.matches('label.btn')) e.target.click(); });
addEventListener('hashchange', () => { takeImport(); pop = ''; render(); scrollTo(0, 0); });
addEventListener('storage', e => { if (e.key === 'cp-tutor') { S = fix(read('cp-tutor', blank())); render(); } if (e.key === 'cp-tutor-keys') K = read('cp-tutor-keys', K); });
onWait = t => { if (t) busy = t; else busy = 'Trying again'; render(); };
setInterval(() => {
  const s = cur(), w = $('#waited'), l = $('#left');
  if (w) { const n = Math.round((now() - since) / 1e3); w.textContent = `, ${n} s${n > 14 ? '. Slow right now, still working' : ''}`; }
  if (l) { l.textContent = clock(Math.max(0, (S.lock.end - now()) / 1e3)); if (!locked()) { location.hash = '#contest'; render(); } }
  if (s && !s.solved && !s.done && !locked() && view() === 'train' && document.visibilityState === 'visible') { s.spent++; const c = $('#clock'); if (c) c.textContent = clock(s.spent); if (s.spent % 20 === 0) save(); }
}, 1000);

window.name = 'cptutor';
paint(); takeImport(); render(); boot();
