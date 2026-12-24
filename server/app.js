// The back end. The same code answers on your computer and in the cloud; only the storage behind it differs.
//   GET  /api/me                who am I, where am I running
//   POST /api/login, /api/logout
//   GET  /api/closet            all content, plus the description of every piece and outfit
//   PUT  /api/content           save one or more pieces, and the site details
//   POST /api/media/:file       upload a picture or video   DELETE /api/media/:file
//   GET  /api/history           POST /api/restore
//   GET  /api/publish           POST /api/publish           (only on your computer)
import { loadPieces, loadOutfits, renderPage } from './build.js';
import { cleanPiece, cleanSite, sniff, mediaName } from './check.js';

const problem = (status, message) => Object.assign(new Error(message), { status });
export async function readBody(req, max) {
  if (req.body !== undefined && req.body !== null && !req.readable) return Buffer.isBuffer(req.body) ? req.body : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body)); // some hosts read it first
  const parts = []; let size = 0;
  for await (const p of req) { size += p.length; if (size > max) throw problem(413, `That file is too big. The limit here is ${Math.round(max / 1048576)} MB.`); parts.push(p); }
  return Buffer.concat(parts);
}

export function createApp({ store, auth, mode = 'local', publisher = null, maxUpload = 60 * 1048576, page = true }) {
  let queue = Promise.resolve(); // one save at a time, so two tabs cannot trample each other
  const inTurn = job => (queue = queue.then(job, job));
  const readJson = async p => { const b = await store.read(p); return b ? JSON.parse(b.toString('utf8')) : null; };
  const allContent = async () => { const names = (await store.list('content')).filter(f => f.endsWith('.json')), out = {}; await Promise.all(names.map(async f => { out[f.slice(0, -5)] = await readJson('content/' + f); })); return out; };
  const text = v => Buffer.from(JSON.stringify(v, null, 2) + '\n');
  async function save(changes, what, staged) {
    if (page) { // refresh the page visitors see, using the new content
      const content = await allContent(); for (const c of changes) if (c.path.startsWith('content/')) content[c.path.slice(8, -5)] = JSON.parse(c.data.toString('utf8'));
      changes = [...changes, { path: 'site/index.html', data: Buffer.from(renderPage({ content, pieces: await loadPieces(), outfits: await loadOutfits() })) }];
    }
    return store.write(changes, what, staged);
  }
  const describe = pieces => Object.entries(pieces).map(([id, { name, about, nav, ground, fixed, settings = [], items = null }]) => ({ id, name, about, nav, ground, fixed, settings, items }));

  const routes = {
    'GET me': async (req) => ({ mode, signedIn: auth.signedIn(req), ready: auth.ready, open: auth.open, canPublish: !!publisher, maxUpload }),
    'POST login': async (req, res) => {
      const { password } = JSON.parse((await readBody(req, 4096)).toString() || '{}'), who = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
      await new Promise(r => setTimeout(r, 350)); const r = auth.login(who, password);
      if (r.wait) throw problem(429, `Too many tries. Wait ${r.wait} minutes.`); if (r.wrong) throw problem(401, 'That is not the password.');
      res.setHeader('set-cookie', auth.header(r.cookie, req.headers['x-forwarded-proto'] === 'https')); return { ok: true };
    },
    'POST logout': async (req, res) => { res.setHeader('set-cookie', auth.header('', req.headers['x-forwarded-proto'] === 'https')); return { ok: true }; },
    'GET closet': async () => {
      const [pieces, outfits, content] = await Promise.all([loadPieces(), loadOutfits(), allContent()]);
      for (const [id, p] of Object.entries(pieces)) content[id] = cleanPiece(p, content[id] ? content[id] : { settings: Object.fromEntries((p.settings || []).map(f => [f.key, f.default])) });
      content.site = cleanSite(content.site, pieces, outfits); return { content, pieces: describe(pieces), outfits: outfits.map(({ world, ...o }) => ({ ...o, sky: [world.top[0], world.mid[0], world.low[0]] })) };
    },
    'PUT content': async (req) => { // { docs: { site: {...}, photos: {...} }, staged: [...], what: '...' }
      const body = JSON.parse((await readBody(req, 4 * 1048576)).toString('utf8')), [pieces, outfits] = await Promise.all([loadPieces(), loadOutfits()]), clean = {};
      for (const [name, data] of Object.entries(body.docs || {})) {
        if (name !== 'site' && !Object.hasOwn(pieces, name)) throw problem(404, `There is no piece called ${name}.`);
        clean[name] = name === 'site' ? cleanSite(data, pieces, outfits) : cleanPiece(pieces[name], data);
      }
      const names = Object.keys(clean); if (!names.length) throw problem(400, 'There is nothing to save.');
      const staged = (Array.isArray(body.staged) ? body.staged : []).filter(s => mediaName(String(s?.path).replace(/^site\/media\//, '')) && /^[0-9a-f]{40}$/.test(s?.sha)).map(s => ({ path: s.path, sha: s.sha }));
      const what = names.map(n => (n === 'site' ? 'Site details' : pieces[n].name)).join(', ').slice(0, 80);
      return inTurn(async () => ({ ok: true, docs: clean, ...await save(names.map(n => ({ path: `content/${n}.json`, data: text(clean[n]) })), what, staged) }));
    },
    'POST media': async (req, res, name) => {
      const n = mediaName(name); if (!n) throw problem(400, 'That file name does not work here.');
      const data = await readBody(req, maxUpload), kind = sniff(data);
      if (kind === 'heic') throw problem(415, 'This is a HEIC photo, which browsers cannot show. Set your phone camera to "Most compatible", or export it as JPEG.');
      if (!kind || kind !== n.ext) throw problem(415, 'Only JPEG, PNG, WebP, GIF, MP4, WebM and PDF files work here.');
      const path = 'site/media/' + n.file;
      if (store.stage) return { src: 'media/' + n.file, staged: await store.stage(path, data) };
      if (await store.read(path)) throw problem(409, 'A file with that name is already here.');
      await inTurn(() => store.write([{ path, data }])); return { src: 'media/' + n.file };
    },
    'DELETE media': async (req, res, name) => {
      const n = mediaName(name); if (!n) throw problem(400, 'That file name does not work here.');
      const files = [n.file, `${n.base}-s.${n.ext}`]; await inTurn(() => store.write(files.map(f => ({ path: 'site/media/' + f, data: null })), 'Removed ' + n.file)); return { ok: true };
    },
    'GET history': async () => ({ list: await store.history() }),
    'POST restore': async (req) => {
      const { id } = JSON.parse((await readBody(req, 4096)).toString()), files = await store.restore(String(id || '')); if (!files) throw problem(404, 'That version is not there any more.');
      return inTurn(async () => ({ ok: true, ...await save(files, 'Went back to an older version') }));
    },
    'GET publish': async () => (publisher ? publisher.status() : { state: 'cloud' }),
    'POST publish': async (req) => { if (!publisher) throw problem(400, 'This copy publishes itself.'); const b = JSON.parse((await readBody(req, 8192)).toString() || '{}'), site = await readJson('content/site.json'); const r = await inTurn(() => publisher.publish({ url: String(b.url || '').trim(), message: String(b.message || '').slice(0, 120), name: site?.name })); if (r.error) throw problem(400, r.error); return r; }
  };
  const free = new Set(['GET me', 'POST login', 'POST logout']);

  return async function handle(req, res) {
    const url = new URL(req.url, 'http://x'), [, , route = '', ...rest] = url.pathname.split('/'), key = `${req.method} ${route}`, arg = rest.map(decodeURIComponent).join('/');
    res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.setHeader('x-content-type-options', 'nosniff');
    try {
      const run = routes[key]; if (!run) throw problem(404, 'Nothing lives at this address.');
      if (req.method !== 'GET') { // only our own pages may change things
        const from = req.headers.origin; if (req.headers['x-wardrobe'] !== '1' || (from && new URL(from).host !== (req.headers['x-forwarded-host'] || req.headers.host))) throw problem(403, 'This request did not come from the Wardrobe.');
      }
      if (!free.has(key) && !auth.signedIn(req)) throw problem(auth.ready ? 401 : 503, auth.ready ? 'Sign in first.' : 'The Wardrobe is closed: no password has been set on this host.');
      res.statusCode = 200; res.end(JSON.stringify(await run(req, res, arg)));
    } catch (e) {
      const bad = e instanceof SyntaxError ? problem(400, 'The request was not readable.') : e; if (!bad.status) console.error(e);
      res.statusCode = bad.status || 500; res.end(JSON.stringify({ error: bad.status ? bad.message : 'Something went wrong while saving. Look at the terminal window for the reason.' }));
    }
  };
}
