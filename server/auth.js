// Who may open the Wardrobe. On your own computer it is just you. Anywhere else it needs the password.
import { createHmac, scryptSync, timingSafeEqual, randomBytes } from 'node:crypto';

const DAY = 864e5, COOKIE = 'wardrobe';
export function createAuth({ password = '', open = false } = {}) {
  const key = password ? scryptSync(password, 'wardrobe-session-v1', 32) : randomBytes(32), sign = v => createHmac('sha256', key).update(v).digest('base64url');
  const same = (a, b) => { const x = createHmac('sha256', key).update(a).digest(), y = createHmac('sha256', key).update(b).digest(); return timingSafeEqual(x, y); };
  const tries = new Map(); // address -> [failures, locked until]
  return {
    open, ready: open || password.length >= 8,
    signedIn(req) {
      if (open) return true; if (!password) return false;
      const c = /(?:^|;\s*)wardrobe=([^;]+)/.exec(req.headers.cookie || '')?.[1] || '', [exp, mac] = c.split('.');
      return !!exp && !!mac && Number(exp) > Date.now() && same(mac, sign(exp));
    },
    login(address, attempt) {
      const [n, until] = tries.get(address) || [0, 0];
      if (until > Date.now()) return { wait: Math.ceil((until - Date.now()) / 6e4) };
      if (password && same(String(attempt ?? ''), password)) { tries.delete(address); const exp = String(Date.now() + 30 * DAY); return { cookie: `${exp}.${sign(exp)}` }; }
      if (tries.size > 5000) tries.clear();
      tries.set(address, n + 1 >= 5 ? [0, Date.now() + 15 * 6e4] : [n + 1, 0]); return { wrong: true };
    },
    header: (value, secure) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${value ? 30 * 86400 : 0}${secure ? '; Secure' : ''}`
  };
}
