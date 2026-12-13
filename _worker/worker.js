// Admin login server (Cloudflare Worker) for karthikvarma.us/admin.
// It checks Karthik's username and password, then makes changes in the GitHub repo with a key only this Worker holds.
// Secrets (set with `wrangler secret put`, never in this file): ADMIN_USER, ADMIN_PASSWORD, GITHUB_TOKEN, SESSION_SECRET.
// Changing SESSION_SECRET signs every device out.
const REPO_API = 'https://api.github.com/repos/karthikvarma7227/my-website';
const ORIGINS = ['https://karthikvarma.us', 'https://www.karthikvarma.us', 'http://127.0.0.1:8765'];
const SESSION_SECONDS = 12 * 3600;
const enc = new TextEncoder();

const sha256 = s => crypto.subtle.digest('SHA-256', enc.encode(s));
// Compare digests so lengths always match and timing reveals nothing
const same = async (a, b) => crypto.subtle.timingSafeEqual(await sha256(a), await sha256(b));

async function sign(env, exp) {
  const key = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(String(exp))));
  return `${exp}.${btoa(String.fromCharCode(...mac))}`;
}

async function signedIn(req, env) {
  const session = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const exp = Number(session.split('.')[0]);
  return exp > Date.now() / 1000 && same(session, await sign(env, exp));
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin');
    const cors = {
      'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, PUT, DELETE, POST',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      Vary: 'Origin'
    };
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    // A missing secret would otherwise let an empty username and password match
    if (!env.ADMIN_USER || !env.ADMIN_PASSWORD || !env.SESSION_SECRET || !env.GITHUB_TOKEN) return reply(503, { message: 'Admin is not set up yet.' });
    const url = new URL(req.url);

    if (url.pathname === '/login' && req.method === 'POST') {
      const ip = req.headers.get('CF-Connecting-IP') || 'local';
      if (!(await env.LOGIN_LIMIT.limit({ key: ip })).success) return reply(429, { message: 'Too many tries. Wait a minute and try again.' });
      const { username = '', password = '' } = await req.json().catch(() => ({}));
      const ok = (await same(String(username), env.ADMIN_USER)) & (await same(String(password), env.ADMIN_PASSWORD)); // check both, always
      if (!ok) return reply(401, { message: 'Wrong username or password.' });
      return reply(200, { session: await sign(env, Math.floor(Date.now() / 1000) + SESSION_SECONDS) });
    }

    // Only the repo's file API, and only for a signed-in admin
    if (url.pathname.startsWith('/gh/contents/') && ['GET', 'PUT', 'DELETE'].includes(req.method)) {
      if (!(await signedIn(req, env))) return reply(401, { message: 'Signed out. Please sign in again.' });
      const res = await fetch(REPO_API + url.pathname.slice(3) + url.search, {
        method: req.method,
        body: req.method === 'GET' ? undefined : await req.text(),
        headers: {
          Authorization: `Bearer ${env.GITHUB_TOKEN}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'karthikvarma.us-admin',
          'Content-Type': 'application/json'
        }
      });
      // GitHub's 401 means our stored key is bad, not that the admin is signed out
      if (res.status === 401) return reply(502, { message: "The site's GitHub key has expired or was revoked. Make a new one and update the Worker." });
      return new Response(res.body, { status: res.status, headers: { ...cors, 'Content-Type': 'application/json' } });
    }

    return reply(404, { message: 'Not found' });
  }
};
