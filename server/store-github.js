// Saves straight to your GitHub repository. Used when the site runs on a host such as Vercel, where nothing written to disk survives.
export function githubStore({ repo, token, branch = 'main', api = 'https://api.github.com' }) {
  const call = async (path, opt = {}) => {
    const r = await fetch(`${api}/repos/${repo}${path}`, { ...opt, headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'wardrobe', ...(opt.body && { 'content-type': 'application/json' }) }, body: opt.body && JSON.stringify(opt.body) });
    if (r.status === 404 && !opt.method) return null;
    if (!r.ok) { const e = new Error({ 401: 'GitHub did not accept the token. It may have expired. Make a new one and update GITHUB_TOKEN.', 403: 'The GitHub token is not allowed to do this. It needs read and write access to Contents.', 404: 'GitHub cannot find the repository. Check GITHUB_REPO and what the token can see.', 409: 'Someone else saved at the same moment. Try again.', 422: 'Someone else saved at the same moment. Try again.' }[r.status] || `GitHub answered with an error (${r.status}).`); e.status = 502; throw e; }
    return r.status === 204 ? {} : r.json();
  };
  const content = async (p, ref = branch) => { const f = await call(`/contents/${p.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(ref)}`); return f?.content ? Buffer.from(f.content, 'base64') : null; };
  return {
    name: 'github', read: p => content(p),
    async list(dir, ref = branch) { return ((await call(`/contents/${dir}?ref=${encodeURIComponent(ref)}`)) || []).map(f => f.name); },
    /** Uploads wait as loose blobs until the next save, so ten photos make one commit and one deploy, not ten. */
    async stage(path, data) { return { path, sha: (await call('/git/blobs', { method: 'POST', body: { content: data.toString('base64'), encoding: 'base64' } })).sha }; },
    async write(changes, what = 'Change', staged = []) {
      const ref = await call(`/git/ref/heads/${branch}`), head = ref.object.sha, base = (await call(`/git/commits/${head}`)).tree.sha;
      const tree = [...staged.map(s => ({ path: s.path, mode: '100644', type: 'blob', sha: s.sha }))];
      for (const c of changes) tree.push({ path: c.path, mode: '100644', type: 'blob', sha: c.data === null ? null : (await this.stage(c.path, Buffer.from(c.data))).sha });
      const t = await call('/git/trees', { method: 'POST', body: { base_tree: base, tree } });
      const commit = await call('/git/commits', { method: 'POST', body: { message: `Wardrobe: ${what}`, tree: t.sha, parents: [head] } });
      await call(`/git/refs/heads/${branch}`, { method: 'PATCH', body: { sha: commit.sha } });
      return { commit: commit.sha };
    },
    async history() { return ((await call(`/commits?path=content&sha=${encodeURIComponent(branch)}&per_page=30`)) || []).map(c => ({ id: c.parents[0]?.sha, when: c.commit.committer.date, what: c.commit.message.split('\n')[0].replace(/^Wardrobe: /, '') })).filter(h => h.id); },
    async restore(id) {
      if (!/^[0-9a-f]{40}$/.test(id)) return null;
      const files = (await this.list('content', id)).filter(f => f.endsWith('.json')); if (!files.length) return null;
      return Promise.all(files.map(async f => ({ path: 'content/' + f, data: await content('content/' + f, id) })));
    }
  };
}
