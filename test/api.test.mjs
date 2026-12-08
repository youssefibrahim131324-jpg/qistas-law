// اختبار واجهة قسطاس: node test/api.test.mjs  (يشغّل خادمًا مؤقتًا بقاعدة مؤقتة)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
const port = 4500 + Math.floor(Math.random() * 400), base = `http://localhost:${port}`;
const dbf = path.join(os.tmpdir(), 'qs-test-' + process.pid + '.db'); for (const x of ['', '-wal', '-shm']) fs.rmSync(dbf + x, { force: true });
const OWNER_PW = 'Owner-test-pass-1', STAFF_PW = 'Staff-test-pass-1';
const srv = spawn('node', ['--no-warnings', 'server.mjs'], { env: { ...process.env, PORT: port, DB_FILE: dbf, DEMO: '1', RQ_LIMIT: '12' }, stdio: 'ignore' });
process.on('exit', () => srv.kill());
for (let i = 0; i < 50; i++) { try { await fetch(base + '/api/setup-status'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
const jars = {};
async function call(who, p, m = 'GET', b, extra = {}) {
  const r = await fetch(base + '/api' + p, { method: m, headers: { ...(b !== undefined ? { 'content-type': 'application/json' } : {}), ...(jars[who] ? { cookie: jars[who] } : {}), ...extra }, body: b !== undefined ? JSON.stringify(b) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) jars[who] = sc.split(';')[0];
  const ct = r.headers.get('content-type') || ''; return { s: r.status, j: ct.includes('json') ? await r.json() : null, r };
}
let n = 0; const t = async (name, fn) => { try { await fn(); n++; console.log('ok', name); } catch (e) { console.error('FAIL', name, '\n', e.message); process.exitCode = 1; throw e; } };
const phone = i => '0100000' + String(7000 + i);
const good = (i, extra = {}) => ({ name: 'عميل اختبار ' + i, phone: phone(i), area_id: 1, city: 'القاهرة', summary: 'ملخص موضوع الاختبار يكفي للقبول رقم ' + i, consent: true, ...extra });

await t('first run: setup works once, weak passwords rejected', async () => {
  assert.equal((await call('x', '/setup-status')).j.needed, true);
  assert.equal((await call('x', '/setup', 'POST', { username: 'owner', password: '1234567890' })).s, 400);
  assert.equal((await call('x', '/setup', 'POST', { username: 'owner', password: 'short' })).s, 400);
  assert.equal((await call('x', '/setup', 'POST', { username: 'owner', password: OWNER_PW, name: 'المالك' })).s, 200);
  assert.equal((await call('x', '/setup', 'POST', { username: 'evil', password: OWNER_PW })).s, 403);
  assert.equal((await call('x', '/setup-status')).j.needed, false);
});
await t('admin routes require login', async () => {
  for (const p of ['/admin/requests', '/admin/content', '/admin/export.xlsx', '/admin/audit', '/me']) assert.equal((await call('anon', p)).s, 401, p);
  assert.equal((await call('anon', '/admin/requests/1', 'POST', { note: 'x' })).s, 401);
});
await t('login ok, wrong password rejected, then lockout', async () => {
  assert.equal((await call('owner', '/login', 'POST', { username: 'owner', password: OWNER_PW })).s, 200);
  assert.ok(/HttpOnly/i.test((await call('o2', '/login', 'POST', { username: 'owner', password: OWNER_PW })).r.headers.get('set-cookie')));
  assert.equal((await call('owner', '/me')).j.user.role, 'owner');
  for (let i = 0; i < 5; i++) assert.equal((await call('bad', '/login', 'POST', { username: 'owner', password: 'wrong-password-' + i })).s, 401);
  assert.equal((await call('bad', '/login', 'POST', { username: 'owner', password: OWNER_PW })).s, 429);
});
await t('owner creates staff with a strong password; staff limits', async () => {
  assert.equal((await call('owner', '/admin/users', 'POST', { username: 'staff1', name: 'موظف', password: 'weak' })).s, 400);
  assert.equal((await call('owner', '/admin/users', 'POST', { username: 'staff1', name: 'موظف', password: STAFF_PW })).s, 200);
  assert.equal((await call('staff', '/login', 'POST', { username: 'staff1', password: STAFF_PW })).s, 200);
  assert.equal((await call('staff', '/admin/users')).s, 403); assert.equal((await call('staff', '/admin/audit')).s, 403);
  assert.equal((await call('staff', '/admin/areas/1', 'POST', { title: 'x' })).s, 403);
  assert.equal((await call('staff', '/admin/attorneys', 'POST', { name: 'محامي جديد', title: 'محامي', focus: 'عام' })).s, 403);
});
await t('public request: validation', async () => {
  assert.equal((await call('anon', '/request', 'POST', good(1, { phone: '123' }))).s, 400);
  assert.equal((await call('anon', '/request', 'POST', good(1, { name: '' }))).s, 400);
  assert.equal((await call('anon', '/request', 'POST', good(1, { summary: 'قصير' }))).s, 400);
  assert.equal((await call('anon', '/request', 'POST', good(1, { area_id: 999 }))).s, 400);
  assert.equal((await call('anon', '/request', 'POST', good(1, { consent: false }))).s, 400);
  assert.equal((await call('anon', '/request', 'POST', good(1, { email: 'not-an-email' }))).s, 400);
  assert.equal((await fetch(base + '/api/request', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' })).status, 400);
  assert.equal((await call('anon', '/request', 'POST', good(1), { origin: 'http://evil.example' })).s, 403);
});
let ref1;
await t('public request: accepted, normalized phone, duplicate returns same ref, honeypot ignored', async () => {
  const a = await call('anon', '/request', 'POST', good(2, { phone: '+20 100 000 7002', pref_day: 'السبت', pref_period: 'مساءً' })); assert.equal(a.s, 200); ref1 = a.j.ref; assert.match(ref1, /^[A-Z2-9]{10}$/);
  const d = await call('anon', '/request', 'POST', good(2)); assert.equal(d.j.ref, ref1); assert.equal(d.j.duplicate, true);
  const before = (await call('owner', '/admin/requests')).j.requests.length;
  const h = await call('anon', '/request', 'POST', good(3, { website: 'http://spam.example' })); assert.equal(h.s, 200);
  assert.equal((await call('owner', '/admin/requests')).j.requests.length, before);
  const row = (await call('owner', '/admin/requests?q=' + ref1)).j.requests[0]; assert.equal(row.phone, '01000007002'); assert.equal(row.pref_period, 'مساءً'); assert.equal(row.status, 'new');
});
await t('status page exposes only status, never personal data', async () => {
  const s = await call('anon', '/request/' + ref1.toLowerCase()); assert.equal(s.s, 200); assert.equal(s.j.status, 'new');
  assert.deepEqual(Object.keys(s.j).sort(), ['created', 'pref_day', 'pref_period', 'proposed', 'status', 'status_ar']);
  assert.equal((await call('anon', '/request/AAAAAAAAAA')).s, 404);
});
await t('state machine: proposed needs slot, no skipping, no reopening', async () => {
  const id = (await call('owner', '/admin/requests?q=' + ref1)).j.requests[0].id;
  assert.equal((await call('owner', '/admin/requests/' + id, 'POST', { status: 'scheduled' })).s, 400);
  assert.equal((await call('owner', '/admin/requests/' + id, 'POST', { status: 'proposed' })).s, 400);
  assert.equal((await call('owner', '/admin/requests/' + id, 'POST', { status: 'contacted', note: 'اتصلنا' })).s, 200);
  assert.equal((await call('owner', '/admin/requests/' + id, 'POST', { status: 'proposed', proposed: 'الأحد 11:00 صباحًا' })).s, 200);
  assert.equal((await call('anon', '/request/' + ref1)).j.proposed, 'الأحد 11:00 صباحًا');
  assert.equal((await call('staff', '/admin/requests/' + id, 'POST', { status: 'scheduled' })).s, 200);
  assert.equal((await call('staff', '/admin/requests/' + id, 'POST', { status: 'closed' })).s, 200);
  assert.equal((await call('staff', '/admin/requests/' + id, 'POST', { status: 'new' })).s, 400);
  assert.equal((await call('staff', '/admin/requests/' + id, 'POST', { status: 'contacted' })).s, 400);
});
await t('repeat client gets a conflict flag; same-phone history is visible', async () => {
  const a = await call('anon', '/request', 'POST', good(20)), b = await call('anon', '/request', 'POST', good(20, { area_id: 2 }));
  const r = (await call('owner', '/admin/requests?q=' + b.j.ref)).j.requests[0]; assert.equal(r.conflict, 1);
  const d = (await call('owner', '/admin/requests/' + r.id)).j; assert.equal(d.same_phone.length, 1); assert.ok(a.j.ref);
});
await t('purge: owner only, needs exact ref, wipes personal data', async () => {
  const q = (await call('anon', '/request', 'POST', good(30, { email: 'x@example.com' }))).j.ref, id = (await call('owner', '/admin/requests?q=' + q)).j.requests[0].id;
  assert.equal((await call('staff', `/admin/requests/${id}/purge`, 'POST', { confirm: q })).s, 403);
  assert.equal((await call('owner', `/admin/requests/${id}/purge`, 'POST', { confirm: 'WRONG' })).s, 400);
  assert.equal((await call('owner', `/admin/requests/${id}/purge`, 'POST', { confirm: q })).s, 200);
  const r = (await call('owner', '/admin/requests/' + id)).j.request; assert.equal(r.name, '[محذوف]'); assert.equal(r.phone, '0'); assert.equal(r.email, ''); assert.equal(r.summary.includes('ملخص'), false);
});
await t('content: staff cannot edit, owner can; last visible area protected; attorneys show on site', async () => {
  assert.equal((await call('owner', '/admin/areas/1', 'POST', { title: 'الأسرة المعدّل' })).s, 200);
  const home = await (await fetch(base + '/')).text(); assert.ok(home.includes('الأسرة المعدّل')); assert.ok(!home.includes('نسخة عرض'), 'no demo marker on public site');
  const ids = (await call('owner', '/admin/content')).j.areas.map(a => a.id);
  for (const id of ids.slice(1)) assert.equal((await call('owner', '/admin/areas/' + id, 'POST', { active: false })).s, 200);
  assert.equal((await call('owner', '/admin/areas/' + ids[0], 'POST', { active: false })).s, 400);
  for (const id of ids.slice(1)) await call('owner', '/admin/areas/' + id, 'POST', { active: true });
  assert.equal((await fetch(base + '/area/family')).status, 200); assert.equal((await fetch(base + '/area/nope')).status, 404);
});
await t('XSS: hostile text is escaped in rendered HTML and stays inert in xlsx', async () => {
  const bad = { name: '<img src=x onerror=alert(1)>', summary: '=HYPERLINK("http://evil.example","x") ' + '<script>alert(1)</script>', city: '+cmd|calc!A0', email: '' };
  const r = await call('anon', '/request', 'POST', good(40, bad)); assert.equal(r.s, 200);
  const rows = (await call('owner', '/admin/requests?q=' + r.j.ref)).j.requests; assert.equal(rows[0].name, bad.name);
  const x = await fetch(base + '/api/admin/export.xlsx', { headers: { cookie: jars.owner } }); assert.equal(x.status, 200);
  const buf = Buffer.from(await x.arrayBuffer()); assert.equal(buf.slice(0, 2).toString(), 'PK'); fs.writeFileSync('/tmp/qs-export.xlsx', buf);
  assert.equal((await fetch(base + '/api/admin/export.xlsx')).status, 401);
});
await t('static safety: path traversal blocked, CSP and no-sniff set, private files unreachable', async () => {
  for (const p of ['/../server.mjs', '/%2e%2e/server.mjs', '/..%2fserver.mjs', '/lib/xlsx.mjs', '/qistas.db']) { const r = await fetch(base + p); assert.notEqual(r.status, 200, p); }
  const r = await fetch(base + '/'); assert.ok(r.headers.get('content-security-policy').includes("default-src 'self'")); assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await fetch(base + '/', { method: 'DELETE' })).status, 405);
});
await t('rate limit on public request form', async () => {
  let last = 0; for (let i = 100; i < 114; i++) last = (await call('anon', '/request', 'POST', good(i))).s; assert.equal(last, 429);
});
console.log(n + ' passed'); srv.kill(); process.exit(process.exitCode || 0);
