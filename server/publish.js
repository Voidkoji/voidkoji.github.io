// The Publish button: saves everything to Git and sends it to GitHub, which puts the site online.
import { execFile } from 'node:child_process';

export function publisher(root) {
  const git = (...args) => new Promise(ok => execFile('git', args, { cwd: root, timeout: 150000, maxBuffer: 1e7, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err, out, bad) => ok({ ok: !err, out: String(out).trim(), bad: String(bad).trim(), missing: err?.code === 'ENOENT' })));
  const own = async () => { const t = await git('rev-parse', '--show-toplevel'); if (!t.ok) return false; const { realpath } = await import('node:fs/promises'); return (await realpath(t.out).catch(() => t.out)).replace(/\\/g, '/').toLowerCase() === (await realpath(root)).replace(/\\/g, '/').toLowerCase(); };
  const guess = url => { const m = /github\.com[/:]([^/]+)\/(.+?)(?:\.git)?$/.exec(url || ''); return m ? { repo: `https://github.com/${m[1]}/${m[2]}`, site: m[2].toLowerCase() === `${m[1].toLowerCase()}.github.io` ? `https://${m[1].toLowerCase()}.github.io/` : `https://${m[1].toLowerCase()}.github.io/${m[2]}/` } : {}; };
  async function status() {
    const v = await git('--version'); if (v.missing || !v.ok) return { state: 'no-git' };
    if (!await own()) return { state: 'no-repo' };
    const url = (await git('remote', 'get-url', 'origin')).out, changed = (await git('status', '--porcelain')).out.split('\n').filter(Boolean).length;
    const ahead = Number((await git('rev-list', '--count', '@{u}..HEAD')).out) || 0, last = (await git('log', '-1', '--format=%cI')).out;
    return { state: url ? 'ready' : 'no-remote', url, changed, ahead, last, ...guess(url) };
  }
  async function publish({ url, message, name }) {
    let s = await status(); if (s.state === 'no-git') return { error: 'Git is not installed on this computer yet. Get it from git-scm.com, install it with the default options, then restart this program.' };
    if (s.state === 'no-repo') { const i = await git('init', '-b', 'main'); if (!i.ok) return { error: i.bad }; }
    if (url) {
      if (!/^(https:\/\/github\.com\/[\w.-]+\/[\w.-]+?(\.git)?\/?|git@github\.com:[\w.-]+\/[\w.-]+?(\.git)?)$/.test(url)) return { error: 'That does not look like a GitHub repository address. It should look like https://github.com/your-username/portfolio' };
      const clean = url.replace(/\/$/, ''), r = s.url ? await git('remote', 'set-url', 'origin', clean) : await git('remote', 'add', 'origin', clean); if (!r.ok) return { error: r.bad };
    }
    s = await status(); if (s.state !== 'ready') return { error: 'Paste the address of your GitHub repository first.', state: 'no-remote' };
    const who = []; if (!(await git('config', 'user.name')).out) who.push('-c', `user.name=${name || 'Portfolio'}`); if (!(await git('config', 'user.email')).out) who.push('-c', 'user.email=portfolio@users.noreply.github.com');
    await git('add', '-A'); const c = await git(...who, 'commit', '-m', message || 'Update the site'); if (!c.ok && !/nothing to commit|nothing added/i.test(c.out + c.bad)) return { error: c.bad || c.out };
    const p = await git('push', '-u', 'origin', 'HEAD');
    if (!p.ok) {
      if (/rejected|fetch first|non-fast-forward/i.test(p.bad)) return { error: 'GitHub has changes this computer does not have. Open a terminal in this folder, run "git pull --rebase origin main", then publish again.' };
      if (/without `?workflow`? scope/i.test(p.bad)) return { error: 'Your GitHub sign-in may not add the file that puts the site online. Sign in with GitHub Desktop, then publish again.' };
      if (/authentication|could not read|denied|403|terminal prompts/i.test(p.bad)) return { error: 'GitHub did not let this computer in. Install GitHub Desktop and sign in, add this folder to it, then publish again.' };
      if (/not found/i.test(p.bad)) return { error: 'GitHub cannot find that repository. Check the address, and that you are signed in to the right account.' };
      return { error: p.bad.split('\n').slice(-3).join(' ') || 'The push did not work.' };
    }
    return { ok: true, ...await status() };
  }
  return { status, publish };
}
