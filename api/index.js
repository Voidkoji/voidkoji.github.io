// The back end on Vercel. Needs three settings there: WARDROBE_PASSWORD, GITHUB_REPO (you/portfolio) and GITHUB_TOKEN.
import { createApp } from '../server/app.js';
import { createAuth } from '../server/auth.js';
import { githubStore } from '../server/store-github.js';

const { WARDROBE_PASSWORD = '', GITHUB_REPO = '', GITHUB_TOKEN = '', GITHUB_BRANCH = 'main', GITHUB_API } = process.env;
const missing = [['WARDROBE_PASSWORD', WARDROBE_PASSWORD.length >= 8], ['GITHUB_REPO', /^[\w.-]+\/[\w.-]+$/.test(GITHUB_REPO)], ['GITHUB_TOKEN', !!GITHUB_TOKEN]].filter(([, ok]) => !ok).map(([k]) => k);
const app = missing.length ? null : createApp({ mode: 'cloud', page: false, maxUpload: 4.2 * 1048576, auth: createAuth({ password: WARDROBE_PASSWORD }), store: githubStore({ repo: GITHUB_REPO, token: GITHUB_TOKEN, branch: GITHUB_BRANCH, ...(GITHUB_API && { api: GITHUB_API }) }) });

export const config = { api: { bodyParser: false } };
export default async function handler(req, res) {
  if (app) return app(req, res);
  res.statusCode = 503; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ error: `The Wardrobe is not set up on this host yet. Missing: ${missing.join(', ')}.` }));
}
