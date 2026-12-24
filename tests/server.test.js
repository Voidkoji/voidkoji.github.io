// npm test   Checks the back end without touching your real content. Run it after changing anything in server/ or a piece.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, mkdir, cp, readFile, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, loadPieces, loadOutfits, renderPage, readContent } from '../server/build.js';
import { createApp } from '../server/app.js';
import { createAuth } from '../server/auth.js';
import { diskStore } from '../server/store-disk.js';
import { githubStore } from '../server/store-github.js';
import { publisher } from '../server/publish.js';
import { cleanPiece, cleanSite, sniff, mediaName, isDate } from '../server/check.js';
import { schedule, airing } from '../site/lib/seasons.js';
import { html, link, text } from '../site/lib/html.js';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
async function place() { const dir = await mkdtemp(join(tmpdir(), 'wardrobe-')); await cp(join(ROOT, 'content'), join(dir, 'content'), { recursive: true }); await mkdir(join(dir, 'site/media'), { recursive: true }); return dir; }
async function serve(app, t) { const s = http.createServer(app); await new Promise(r => s.listen(0, '127.0.0.1', r)); t.after(() => s.close()); const base = `http://127.0.0.1:${s.address().port}/api/`; return (method, path, body, headers = {}) => fetch(base + path, { method, headers: { ...(method !== 'GET' && { 'x-wardrobe': '1' }), ...headers }, body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body) }); }

test('every piece describes itself and draws with its own defaults', async () => {
  const pieces = await loadPieces(), outfits = await loadOutfits(); assert.ok(Object.keys(pieces).length >= 9); assert.ok(outfits.length >= 4);
  const order = Object.keys(pieces).map(piece => ({ piece, on: true })), page = renderPage({ content: { site: cleanSite({ name: 'Test Person', short: 'Tess', order }, pieces, outfits) }, pieces, outfits });
  assert.ok(page.includes('href="#top">Tess</a>') && page.includes('<title>Test Person</title>'), 'the short name goes on the name tag, the full name in the title');
  for (const id of Object.keys(pieces)) { assert.ok(page.includes(`data-piece="${id}"`), id); assert.ok(!page.includes('undefined') && !page.includes('[object Object]'), `${id} prints something odd`); }
  for (const o of outfits) for (const [k, v] of Object.entries(o.world)) assert.ok(!Array.isArray(v) || v.length === 4, `${o.id}: ${k} needs four stops`);
});
test('the real content builds a page', async () => { const page = renderPage({ content: await readContent(), pieces: await loadPieces(), outfits: await loadOutfits() }); assert.match(page, /^<!DOCTYPE html>/); assert.ok(!page.includes('undefined')); });
test('typed text can never become markup', async () => {
  assert.equal(String(html`<b>${'<img onerror=x>'}</b>`), '<b>&lt;img onerror=x&gt;</b>'); assert.equal(link('javascript:alert(1)'), '#'); assert.equal(link('//evil.com'), '#'); assert.ok(!String(text('[x](javascript:alert(1))')).includes('javascript:'));
  const pieces = await loadPieces(), outfits = await loadOutfits(), evil = '"><script>alert(1)</script>', content = await readContent();
  content.site.name = evil; content.site.tagline = evil; content.character.settings.bio = evil; content.episodes.items[0].title = evil; content.photos.items[0].title = evil;
  assert.ok(!renderPage({ content, pieces, outfits }).includes('<script>alert(1)'));
});
test('bad input is cleaned, not stored', async () => {
  const pieces = await loadPieces(), outfits = await loadOutfits(), e = cleanPiece(pieces.episodes, { settings: {}, items: [{ title: 'A', kind: 'Nonsense', season: 99, date: '2026-02-31', links: [{ label: 'x', url: 'javascript:1' }], cover: '../../etc/passwd', extra: 1 }, { title: 'A' }] });
  assert.equal(e.items[0].kind, 'Project'); assert.equal(e.items[0].season, 12); assert.equal(e.items[0].date, ''); assert.equal(e.items[0].links[0].url, ''); assert.equal(e.items[0].cover, ''); assert.equal(e.items[0].extra, undefined); assert.notEqual(e.items[0].id, e.items[1].id);
  const s = cleanSite({ email: 'no', order: [{ piece: 'photos', on: true }, { piece: 'photos', on: true }, { piece: 'ghost', on: true }] }, pieces, outfits); assert.equal(s.email, ''); assert.equal(s.order.filter(o => o.piece === 'photos').length, 1); assert.equal(s.order[0].piece, 'opening'); assert.equal(s.order.at(-1).piece, 'ending'); assert.ok(isDate('2028-02-29') && !isDate('2027-02-29'));
  assert.equal(sniff(PNG), 'png'); assert.equal(sniff(Buffer.from('<svg onload=alert(1)>')), null); assert.equal(mediaName('../x.png'), null); assert.equal(mediaName('a.php'), null); assert.equal(mediaName('photo-1.JPEG').file, 'photo-1.jpg');
});
test('the semester calendar follows the dates', () => {
  const s = [{ label: 'Semester 1', finished: true }, { label: 'Semester 2', start: '2027-01-02' }, { label: 'Semester 3', start: '2027-07-20' }, { label: 'Semester 4' }];
  assert.equal(schedule(s, '2026-12-25').live, undefined); assert.equal(airing(s, '2026-12-25').text, 'Season 2 premieres 2 January 2027'); assert.equal(airing(s, '2027-01-02').text, 'Season 2 is on air'); assert.equal(airing(s, '2027-08-01').text, 'Season 3 is on air'); assert.deepEqual(schedule(s, '2027-08-01').list.map(x => x.state), ['done', 'done', 'live', 'soon']); assert.equal(airing([]).text, '');
});
test('save, upload, go back, on disk', async t => {
  const dir = await place(), call = await serve(createApp({ store: diskStore(dir), auth: createAuth({ open: true }) }), t);
  const { content } = await (await call('GET', 'closet')).json(); content.site.name = 'Meera Nair';
  let r = await call('PUT', 'content', { docs: { site: content.site } }); assert.equal(r.status, 200); assert.equal(JSON.parse(await readFile(join(dir, 'content/site.json'))).name, 'Meera Nair'); assert.match(await readFile(join(dir, 'site/index.html'), 'utf8'), /<title>Meera Nair<\/title>/);
  r = await call('POST', 'media/a-photo.png', PNG); assert.equal((await r.json()).src, 'media/a-photo.png'); assert.equal((await call('POST', 'media/a-photo.png', PNG)).status, 409); assert.equal((await call('POST', 'media/fake.png', Buffer.from('not a picture'))).status, 415); assert.equal((await call('POST', 'media/..%2fx.png', PNG)).status, 400);
  assert.equal((await call('DELETE', 'media/a-photo.png')).status, 200); assert.deepEqual(await readdir(join(dir, 'site/media')), []);
  const { list } = await (await call('GET', 'history')).json(); assert.ok(list.length); r = await call('POST', 'restore', { id: list.at(-1).id }); assert.equal(r.status, 200); assert.notEqual(JSON.parse(await readFile(join(dir, 'content/site.json'))).name, 'Meera Nair');
  assert.equal((await call('PUT', 'content', { docs: { ghost: {} } })).status, 404); assert.equal((await call('PUT', 'content', Buffer.from('{oops'))).status, 400); assert.equal((await call('GET', 'nothing')).status, 404);
  const [a, b] = await Promise.all([call('PUT', 'content', { docs: { site: { ...content.site, name: 'One' } } }), call('PUT', 'content', { docs: { site: { ...content.site, name: 'Two' } } })]); assert.ok(a.ok && b.ok); JSON.parse(await readFile(join(dir, 'content/site.json')));
});
test('other websites and strangers are kept out', async t => {
  const dir = await place(), call = await serve(createApp({ store: diskStore(dir), auth: createAuth({ password: 'mango-pickle-42' }) }), t);
  assert.equal((await call('GET', 'closet')).status, 401); assert.equal((await call('PUT', 'content', { docs: {} })).status, 401);
  assert.equal((await call('POST', 'login', { password: 'mango-pickle-42' }, { origin: 'https://evil.example' })).status, 403); assert.equal((await call('POST', 'login', { password: 'mango-pickle-42' }, { 'x-wardrobe': '' })).status, 403);
  const ok = await call('POST', 'login', { password: 'mango-pickle-42' }); assert.equal(ok.status, 200); const c = ok.headers.get('set-cookie'); assert.match(c, /HttpOnly/); assert.match(c, /SameSite=Strict/); const cookie = c.split(';')[0];
  assert.equal((await call('GET', 'closet', undefined, { cookie })).status, 200); assert.equal((await call('GET', 'closet', undefined, { cookie: cookie.slice(0, -3) + 'abc' })).status, 401); assert.equal((await call('GET', 'closet', undefined, { cookie: 'wardrobe=9999999999999.x' })).status, 401);
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', 'login', { password: 'guess' + i })).status, 401); assert.equal((await call('POST', 'login', { password: 'mango-pickle-42' })).status, 429);
  const closed = await serve(createApp({ store: diskStore(dir), auth: createAuth({ password: '' }) }), t); assert.equal((await closed('GET', 'closet')).status, 503);
});
test('saving to GitHub makes one commit with the photos in it', async t => {
  const blobs = new Map(), trees = new Map(), commits = new Map(); let head = 'c'.repeat(40), n = 0; const sha = () => (++n).toString(16).padStart(40, '0'); // a pretend GitHub
  trees.set('t0', Object.fromEntries(await Promise.all((await readdir(join(ROOT, 'content'))).map(async f => ['content/' + f, await readFile(join(ROOT, 'content', f))])))); commits.set(head, { tree: 't0', parents: [], message: 'start' });
  const gh = http.createServer(async (q, r) => {
    const parts = []; for await (const p of q) parts.push(p); const body = parts.length ? JSON.parse(Buffer.concat(parts)) : null, u = new URL(q.url, 'http://x'), p = decodeURIComponent(u.pathname.replace('/repos/me/site', '')), send = (c, v) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(v)); };
    if (q.headers.authorization !== 'Bearer tok') return send(401, {}); const files = trees.get(commits.get(u.searchParams.get('ref')?.length === 40 ? u.searchParams.get('ref') : head).tree);
    if (p === '/contents/content') return send(200, Object.keys(files).filter(f => f.startsWith('content/')).map(f => ({ name: f.slice(8) }))); if (p.startsWith('/contents/')) { const f = files[p.slice(10)]; return f ? send(200, { content: f.toString('base64') }) : send(404, {}); }
    if (p === '/git/blobs') { const s = sha(); blobs.set(s, Buffer.from(body.content, 'base64')); return send(201, { sha: s }); } if (p === '/git/ref/heads/main') return send(200, { object: { sha: head } }); if (p.startsWith('/git/commits/')) return send(200, { tree: { sha: commits.get(p.slice(13)).tree } });
    if (p === '/git/trees') { const s = sha(), next = { ...trees.get(body.base_tree) }; for (const e of body.tree) if (e.sha === null) delete next[e.path]; else next[e.path] = blobs.get(e.sha); trees.set(s, next); return send(201, { sha: s }); } if (p === '/git/commits') { const s = sha(); commits.set(s, { tree: body.tree, parents: body.parents, message: body.message }); return send(201, { sha: s }); }
    if (p === '/git/refs/heads/main') { head = body.sha; return send(200, {}); } if (p === '/commits') { const out = []; for (let c = head; c; c = commits.get(c).parents[0]) out.push({ sha: c, parents: commits.get(c).parents.map(x => ({ sha: x })), commit: { message: commits.get(c).message, committer: { date: '2027-01-01T00:00:00Z' } } }); return send(200, out); } send(404, {});
  }); await new Promise(r => gh.listen(0, '127.0.0.1', r)); t.after(() => gh.close()); const api = `http://127.0.0.1:${gh.address().port}`;
  const call = await serve(createApp({ mode: 'cloud', page: false, store: githubStore({ repo: 'me/site', token: 'tok', api }), auth: createAuth({ open: true }) }), t), { content } = await (await call('GET', 'closet')).json();
  const a = await (await call('POST', 'media/sky.png', PNG)).json(), b = await (await call('POST', 'media/sky-s.png', PNG)).json(); assert.equal(commits.size, 1, 'uploads alone must not commit');
  content.photos.items.unshift({ src: a.src, title: 'Sky', w: 1, h: 1 }); const r = await call('PUT', 'content', { docs: { photos: content.photos, site: { ...content.site, name: 'Cloud' } }, staged: [a.staged, b.staged] }); assert.equal(r.status, 200); assert.equal(commits.size, 2);
  const now = trees.get(commits.get(head).tree); assert.ok(now['site/media/sky.png'].equals(PNG) && now['site/media/sky-s.png']); assert.equal(JSON.parse(now['content/photos.json']).items[0].title, 'Sky'); assert.equal(JSON.parse(now['content/site.json']).name, 'Cloud');
  const { list } = await (await call('GET', 'history')).json(); assert.equal((await call('POST', 'restore', { id: list[0].id })).status, 200); assert.notEqual(JSON.parse(trees.get(commits.get(head).tree)['content/site.json']).name, 'Cloud');
  const bad = await serve(createApp({ mode: 'cloud', page: false, store: githubStore({ repo: 'me/site', token: 'old', api }), auth: createAuth({ open: true }) }), t), x = await bad('GET', 'closet'); assert.equal(x.status, 502); assert.match((await x.json()).error, /token/);
});
test('works on hosts that read the request before we do', async t => { // Vercel does this
  const dir = await place(), app = createApp({ store: diskStore(dir), auth: createAuth({ open: true }) }), call = await serve(async (q, r) => { const parts = []; for await (const p of q) parts.push(p); const b = Buffer.concat(parts), type = q.headers['content-type']; q.body = !b.length ? undefined : type === 'application/json' ? JSON.parse(b) : type === 'application/octet-stream' ? b : undefined; return app(q, r); }, t);
  assert.equal((await call('POST', 'media/early.png', PNG, { 'content-type': 'application/octet-stream' })).status, 200); const { content } = await (await call('GET', 'closet')).json();
  assert.equal((await call('PUT', 'content', { docs: { site: { ...content.site, name: 'Early' } } }, { 'content-type': 'application/json' })).status, 200); assert.equal(JSON.parse(await readFile(join(dir, 'content/site.json'))).name, 'Early');
});
test('publishing sends the folder to a repository', async t => {
  try { execFileSync('git', ['--version']); } catch { return t.skip('git is not installed'); }
  const dir = await place(), far = await mkdtemp(join(tmpdir(), 'remote-')); execFileSync('git', ['init', '--bare', '-b', 'main', far]); const p = publisher(dir);
  assert.equal((await p.status()).state, 'no-repo'); assert.match((await p.publish({ url: 'https://example.com/x' })).error, /GitHub/); assert.equal((await p.publish({})).state, 'no-remote');
  execFileSync('git', ['remote', 'add', 'origin', far], { cwd: dir }); assert.equal((await p.publish({ name: 'Test' })).ok, true); await writeFile(join(dir, 'new.txt'), 'x'); const s = await p.status(); assert.equal(s.state, 'ready'); assert.equal(s.changed, 1); assert.equal((await p.publish({})).ok, true); assert.equal((await p.publish({})).ok, true, 'publishing twice with no changes is fine'); assert.match(execFileSync('git', ['ls-tree', '--name-only', 'main'], { cwd: far }).toString(), /new\.txt/);
});
