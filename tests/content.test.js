// node --test tests/content.test.js   Checks what you typed in content/ before it goes live. Each message says what to fix.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, loadPieces, loadOutfits } from '../server/build.js';
import { cleanPiece, cleanSite } from '../server/check.js';
import { small } from '../site/lib/html.js';

const content = {}, unreadable = [], list = a => '\n\n' + a.map(x => '  ' + x).join('\n') + '\n';
for (const f of await readdir(join(ROOT, 'content'))) if (f.endsWith('.json')) {
  try { content[f.slice(0, -5)] = JSON.parse(await readFile(join(ROOT, 'content', f), 'utf8')); } catch (e) { unreadable.push(`content/${f}: ${e.message}. A comma or a quote mark is probably missing near there.`); }
}
const flat = v => String(v ?? '').replace(/\s+/g, ' ').trim();
/** What the Wardrobe would throw away or change: such a value would never show up right on the site. */
function lost(was, now, where, out) {
  if (was === undefined || was === null) return;
  if (Array.isArray(now)) { if (!Array.isArray(was)) out.push(`${where} must be a list in [ ]`); else { if (now.length < was.length) out.push(`${where}: ${was.length - now.length} of ${was.length} would not show. Something it needs is missing.`); now.forEach((n, i) => lost(was[i], n, `${where} ${i + 1}`, out)); } }
  else if (now && typeof now === 'object') for (const k of Object.keys(now)) lost(was[k], now[k], `${where}, "${k}"`, out);
  else if (flat(was) !== flat(now)) out.push(`${where}: "${flat(was).slice(0, 80)}" does not work${flat(now) ? `, it would become "${flat(now).slice(0, 80)}"` : ''}`);
}

test('every content file can be read', () => assert.ok(!unreadable.length, list(unreadable)));

test('everything you typed is something the site can show', async () => {
  const pieces = await loadPieces(), out = [];
  for (const [id, piece] of Object.entries(pieces)) if (content[id]) {
    const now = cleanPiece(piece, content[id]); lost(content[id].settings, now.settings, `content/${id}.json, settings`, out);
    (content[id].items || []).forEach((was, i) => { const name = flat(was.title || was.id) || `number ${i + 1}`; if (now.items[i]) lost(was, now.items[i], `content/${id}.json, "${name}"`, out); else out.push(`content/${id}.json, "${name}" would not show. Something it needs is missing.`); });
  }
  if (content.site) { const { order, ...now } = cleanSite(content.site, pieces, await loadOutfits()); lost(content.site, now, 'content/site.json', out); }
  assert.ok(!out.length, list(out) + '\n  Dates look like 2027-01-31. Links start with https://.\n');
});

test('every picture you named is in the folder', () => {
  const out = [];
  const walk = (v, where) => { if (Array.isArray(v)) v.forEach(x => walk(x, where)); else if (v && typeof v === 'object') for (const x of Object.values(v)) walk(x, where); else if (/^(media|world)\/\S+\.\w+$/.test(v)) {
    if (!existsSync(join(ROOT, 'site', v))) out.push(`${where} names site/${v}, but that file is not there. Capital letters count.`);
    else if (/\.(webp|jpe?g|png|gif)$/i.test(v) && !existsSync(join(ROOT, 'site', small(v)))) out.push(`${where}: site/${v} needs a small copy called site/${small(v)}. The same picture under that name works.`);
  } };
  for (const [id, c] of Object.entries(content)) walk(c, `content/${id}.json`);
  assert.ok(!out.length, list(out));
});
