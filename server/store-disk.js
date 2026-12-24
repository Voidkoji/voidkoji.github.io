// Saves to the folders on this computer. Keeps a copy of your content before every change, so you can go back.
import { readFile, writeFile, mkdir, readdir, rm, rename } from 'node:fs/promises';
import { join, dirname } from 'node:path';

const KEEP = 60;
export function diskStore(root) {
  const past = join(root, '.history'), at = p => join(root, p);
  const read = p => readFile(at(p)).catch(e => { if (e.code === 'ENOENT') return null; throw e; });
  async function put(p, data) { await mkdir(dirname(at(p)), { recursive: true }); const tmp = at(p) + '.saving'; await writeFile(tmp, data);
    for (let n = 0; ; n++) try { return await rename(tmp, at(p)); } catch (e) { if (n > 8 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e; await new Promise(r => setTimeout(r, 40 * (n + 1))); } // Windows: a virus scanner or OneDrive may hold the file for a moment
  } // writing beside it and renaming means a crash never leaves half a file
  return {
    name: 'disk', read,
    async list(dir) { return (await readdir(at(dir)).catch(() => [])).filter(f => !f.startsWith('.')); },
    async write(changes, what = 'Change') {
      const id = new Date().toISOString().replace(/[:.]/g, '-'), content = changes.filter(c => c.path.startsWith('content/'));
      if (content.length) {
        const dir = join(past, id); await mkdir(dir, { recursive: true });
        for (const f of await readdir(at('content'))) if (f.endsWith('.json')) await writeFile(join(dir, f), await readFile(at('content/' + f)));
        await writeFile(join(dir, '_what.txt'), what);
        for (const old of (await readdir(past)).sort().slice(0, -KEEP)) await rm(join(past, old), { recursive: true, force: true });
      }
      for (const c of changes) if (c.data === null) await rm(at(c.path), { force: true }); else await put(c.path, c.data);
      return {};
    },
    async history() {
      const out = [];
      for (const id of (await readdir(past).catch(() => [])).sort().reverse()) out.push({ id, when: id.replace(/T(\d\d)-(\d\d)-(\d\d)-(\d+)Z/, 'T$1:$2:$3.$4Z'), what: String(await readFile(join(past, id, '_what.txt'), 'utf8').catch(() => 'Change')) });
      return out;
    },
    async restore(id) {
      if (!/^[\dTZ-]{20,30}$/.test(id)) return null;
      const files = (await readdir(join(past, id)).catch(() => [])).filter(f => f.endsWith('.json')); if (!files.length) return null;
      return Promise.all(files.map(async f => ({ path: 'content/' + f, data: await readFile(join(past, id, f)) })));
    }
  };
}
