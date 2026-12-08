// Runs on GitHub Actions (outside Hetzner) every 5 minutes and writes status.json.
import fs from 'node:fs';
const UA = { 'User-Agent': 'WinBySkill-Status/1.0 (+https://status.winbyskill.eu)' };
async function probe(url, { method = 'GET', body, ok = (r) => r.status === 200 } = {}) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { method, headers: { ...UA, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body, signal: AbortSignal.timeout(15000) });
    return { ok: ok(r), status: r.status, ms: Date.now() - t0 };
  } catch (e) { return { ok: false, status: 0, ms: Date.now() - t0, error: String(e.name || e.message).slice(0, 40) }; }
}
const B = 'https://winbyskill.eu';
const checks = {
  website: await probe(`${B}/`),
  api: await probe(`${B}/api/health/public`),
  login: await probe(`${B}/api/auth/login`, { method: 'POST', body: '{"email":"status-probe@example.invalid","password":"x"}', ok: (r) => [400, 401, 403, 422, 429].includes(r.status) }),
  games: await probe(`${B}/api/practice/game-catalog`),
  tournaments: await probe(`${B}/api/tournaments`, { ok: (r) => r.status === 200 || r.status === 403 }), // 403 = pre-launch gate answered (server up)
};
const state = (c) => (c.ok ? (c.ms > 4000 ? 'slow' : 'ok') : 'down');
const components = Object.fromEntries(Object.entries(checks).map(([k, c]) => [k, { state: state(c), http: c.status, ms: c.ms }]));
const overall = Object.values(components).some((c) => c.state === 'down') ? (components.api.state === 'down' || components.website.state === 'down' ? 'outage' : 'degraded') : Object.values(components).some((c) => c.state === 'slow') ? 'degraded' : 'ok';
let history = [];
try { history = JSON.parse(fs.readFileSync('status.json', 'utf8')).history || []; } catch {}
history = [{ t: new Date().toISOString(), overall }, ...history].slice(0, 288);
fs.writeFileSync('status.json', JSON.stringify({ updated_at: new Date().toISOString(), overall, components, history }, null, 1));
console.log(overall, JSON.stringify(components));
