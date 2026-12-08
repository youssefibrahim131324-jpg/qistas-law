// قسطاس: موقع مكتب محاماة (واجهة العملاء) + لوحة إدارة الطلبات. Node 22، بدون مكتبات خارجية.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { buildXlsx } from './lib/xlsx.mjs';

const __dir = path.dirname(fileURLToPath(import.meta.url));
const HERO_HL = 'ميزانًا لا يميل'; // عنوان الهيرو كنص واحد؛ كل كلمة تُلف في span للتحكم في المسافات
const hlSplit = t => t.split(' ').filter(Boolean).map(w => '<span>' + w + '</span>').join('');
const PORT = Number(process.env.PORT || 4330);
const DEMO = process.env.DEMO === '1';
const db = new DatabaseSync(process.env.DB_FILE || path.join(__dir, 'qistas.db'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
db.exec(`
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN('owner','staff')), pw TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS areas(id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL, body TEXT NOT NULL, img TEXT NOT NULL DEFAULT 'scales', pos INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS attorneys(id INTEGER PRIMARY KEY, name TEXT NOT NULL, title TEXT NOT NULL, focus TEXT NOT NULL, bio TEXT NOT NULL, pos INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY, ref TEXT UNIQUE NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', area_id INTEGER REFERENCES areas(id), city TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL, pref_day TEXT NOT NULL DEFAULT '', pref_period TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new', attorney_id INTEGER REFERENCES attorneys(id), note TEXT NOT NULL DEFAULT '', proposed TEXT NOT NULL DEFAULT '', conflict INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL, updated TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS rq_status ON requests(status, created);
CREATE INDEX IF NOT EXISTS rq_phone ON requests(phone);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, at TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '');
`);
const now = () => new Date().toISOString();
const audit = (who, what, detail = '') => db.prepare('INSERT INTO audit(at,who,what,detail) VALUES(?,?,?,?)').run(now(), who, what, String(detail).slice(0, 300));
const getMeta = k => db.prepare('SELECT v FROM meta WHERE k=?').get(k)?.v;
const setMeta = (k, v) => db.prepare('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(k, String(v));

// ---------- محتوى الموقع ----------
const AREAS = [
  ['family', 'الأسرة والأحوال الشخصية', 'عقود الزواج والطلاق والنفقة والحضانة والرؤية والميراث.', 'نتعامل مع ملفات الأسرة بهدوء وخصوصية. نشرح لك الخطوات والمستندات المطلوبة قبل أي إجراء، ونوضح ما يمكن حله بالتراضي وما يحتاج إلى دعوى.', 'books'],
  ['commercial', 'التجاري والشركات', 'تأسيس الشركات، العقود التجارية، الشيكات والكمبيالات، والنزاعات بين الشركاء.', 'نراجع العقود قبل التوقيع، ونرتب أوراق التأسيس، ونتابع النزاعات التجارية من الإنذار إلى الحكم.', 'facade'],
  ['realestate', 'العقارات والتسجيل', 'عقود البيع والإيجار، التسجيل، النزاع على الملكية، وإخلاء العين المؤجرة.', 'نفحص المستندات والسلسلة القانونية للملكية قبل الشراء، ونتولى دعاوى الإيجار والحيازة وصحة التوقيع.', 'columns'],
  ['labor', 'العمل والتأمينات', 'عقود العمل، إنهاء الخدمة، المستحقات، والتأمينات الاجتماعية.', 'نمثل العامل أو صاحب العمل في المطالبات العمالية، ونراجع لوائح العمل وعقوده.', 'gavel'],
  ['criminal', 'الجنائي', 'البلاغات والمحاضر والدفاع أمام النيابة والمحاكم الجنائية.', 'نحضر التحقيقات ونعد الدفاع ونتابع الإجراءات. أول ما تحتاجه معرفة موقفك القانوني بالضبط، وهذا ما نبدأ به.', 'scales'],
  ['contracts', 'العقود والإنذارات', 'صياغة ومراجعة العقود، الإنذارات الرسمية، والتحكيم.', 'عقد مكتوب جيدًا يوفر نزاعًا كاملًا. نصيغ ونراجع ونرسل الإنذارات بالصيغة التي تحفظ حقك.', 'library']
];
const ATTORNEYS = [
  ['أ. ليلى حمدان', 'شريكة مؤسسة', 'الأسرة والعقود', 'تعمل في قضايا الأسرة والعقود، وتحب أن يخرج العميل من الجلسة الأولى وهو يعرف خطواته.'],
  ['أ. كريم فاروق', 'شريك', 'التجاري والشركات', 'يتابع تأسيس الشركات والنزاعات التجارية، ويركز على مراجعة العقود قبل التوقيع.'],
  ['أ. نادين سالم', 'محامية', 'العقارات والعمل', 'تتولى ملفات الإيجار والتسجيل والمطالبات العمالية.'],
  ['أ. عمر منصور', 'محامٍ', 'الجنائي', 'يحضر التحقيقات ويتابع القضايا الجنائية أمام المحاكم.']
];
function seed() {
  if (!db.prepare('SELECT COUNT(*) c FROM areas').get().c) AREAS.forEach((a, i) => db.prepare('INSERT INTO areas(slug,title,summary,body,img,pos) VALUES(?,?,?,?,?,?)').run(a[0], a[1], a[2], a[3], a[4], i));
  if (DEMO && !getMeta('demo_seeded')) {
    ATTORNEYS.forEach((a, i) => db.prepare('INSERT INTO attorneys(name,title,focus,bio,pos) VALUES(?,?,?,?,?)').run(a[0], a[1], a[2], a[3], i));
    const rows = [['منى شريف', 1, 'القاهرة', 'أريد معرفة خطوات رفع دعوى نفقة وما المستندات المطلوبة.', 'new'], ['طارق فؤاد', 2, 'الجيزة', 'عقد شراكة مع زميل ونريد مراجعته قبل التوقيع.', 'contacted'], ['دينا عادل', 3, 'الإسكندرية', 'مستأجر يرفض الإخلاء بعد انتهاء العقد.', 'proposed'], ['مصطفى رضا', 4, 'المنصورة', 'فصل من العمل بدون إخطار ومستحقات متأخرة.', 'new'], ['ليلى أيمن', 6, 'طنطا', 'إنذار رسمي لمقاول تأخر في التسليم.', 'closed']];
    rows.forEach((r, i) => { const t = new Date(Date.now() - (i + 1) * 3.6e6 * 5).toISOString(); db.prepare('INSERT INTO requests(ref,name,phone,area_id,city,summary,pref_day,pref_period,status,proposed,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(newRef(), r[0], '0100 000 00' + String(10 + i), r[1], r[2], r[3], 'السبت', ['صباحًا', 'ظهرًا', 'مساءً'][i % 3], r[4], r[4] === 'proposed' ? 'الأحد 11:00 صباحًا' : '', t, t); });
    setMeta('demo_seeded', '1');
  }
}
const REFA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newRef() { const b = crypto.randomBytes(10); let s = ''; for (const x of b) s += REFA[x % REFA.length]; return s; }

// ---------- أدوات ----------
class HttpErr extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const bad = m => new HttpErr(400, m), forbid = () => new HttpErr(403, 'غير مسموح');
const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const trackRate = new Map();
function rateHas(k, max, ms) { const n = Date.now(); return (trackRate.get(k) || []).filter(t => n - t < ms).length < max; }
function rate(k, max, ms) { const n = Date.now(), a = (trackRate.get(k) || []).filter(t => n - t < ms); if (a.length >= max) return false; a.push(n); trackRate.set(k, a); if (trackRate.size > 5000) for (const [kk, v] of trackRate) if (!v.some(t => n - t < ms)) trackRate.delete(kk); return true; }
const hashPw = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const checkPw = (pw, st) => { const [s, h] = String(st).split(':'); const x = crypto.scryptSync(pw, s, 32).toString('hex'); return crypto.timingSafeEqual(Buffer.from(x), Buffer.from(h)); };
const normPhone = p => { let d = String(p || '').replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[^\d+]/g, ''); if (d.startsWith('+20')) d = '0' + d.slice(3); else if (d.startsWith('0020')) d = '0' + d.slice(4); return /^01[0125]\d{8}$/.test(d) ? d : null; };
const STATUS = { new: 'جديد', contacted: 'تم الاتصال', proposed: 'موعد مقترح', scheduled: 'موعد متفق عليه', closed: 'مغلق', declined: 'مرفوض' };
const NEXT = { new: ['contacted', 'proposed', 'declined', 'closed'], contacted: ['proposed', 'scheduled', 'declined', 'closed'], proposed: ['scheduled', 'contacted', 'declined', 'closed'], scheduled: ['closed', 'proposed'], closed: [], declined: [] };
const PERIODS = ['صباحًا', 'ظهرًا', 'مساءً'], DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'];

// ---------- جلسات ----------
const COOKIE = 'qs_sid';
function getUser(req) {
  const m = /(?:^|;\s*)qs_sid=([a-f0-9]{64})/.exec(req.headers.cookie || ''); if (!m) return null;
  const s = db.prepare('SELECT s.token,s.expires,u.id,u.username,u.name,u.role,u.active FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=?').get(m[1]);
  if (!s || s.expires < Date.now() || !s.active) return null; return s;
}
function startSession(userId) { const t = crypto.randomBytes(32).toString('hex'); db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(t, userId, Date.now() + 8 * 3600e3); db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now()); return `${COOKIE}=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`; }
const STAFF = ['owner', 'staff'], OWNER = ['owner'];
const routes = [];
const R = (m, p, roles, h) => routes.push({ m, re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), roles, h });
const pwOk = pw => typeof pw === 'string' && pw.length >= 10 && pw.length <= 200 && /[^\d]/.test(pw);

// ---------- API عامة ----------
R('GET', '/api/setup-status', null, () => ({ needed: db.prepare('SELECT COUNT(*) c FROM users').get().c === 0 }));
R('POST', '/api/setup', null, (r) => {
  if (!rate('setup:' + r.ip, 5, 600e3)) throw new HttpErr(429, 'محاولات كثيرة');
  if (db.prepare('SELECT COUNT(*) c FROM users').get().c) throw forbid();
  const u = clean(r.body.username, 40).toLowerCase(), n = clean(r.body.name, 60) || u;
  if (!/^[a-z0-9._-]{3,40}$/.test(u)) throw bad('اسم المستخدم 3 إلى 40 حرفًا إنجليزيًا أو أرقامًا');
  if (!pwOk(r.body.password)) throw bad('كلمة المرور 10 أحرف على الأقل ولا تكون أرقامًا فقط');
  db.prepare("INSERT INTO users(username,name,role,pw) VALUES(?,?,'owner',?)").run(u, n, hashPw(r.body.password)); audit(u, 'إنشاء حساب المالك'); return { ok: true };
});
R('POST', '/api/login', null, (r) => {
  const ipk = 'login:' + r.ip; if (!rate(ipk, 20, 600e3)) throw new HttpErr(429, 'محاولات كثيرة، حاول بعد قليل');
  const u = db.prepare('SELECT * FROM users WHERE username=?').get(clean(r.body.username, 40).toLowerCase());
  const pw = typeof r.body.password === 'string' ? r.body.password.slice(0, 200) : '';
  if (u && u.locked_until > Date.now()) throw new HttpErr(429, 'الحساب مقفل مؤقتًا بعد محاولات خاطئة');
  let ok = false; try { ok = !!u && !!u.active && checkPw(pw, u.pw); } catch { ok = false; }
  if (!ok) { if (u) { const f = u.fails + 1; db.prepare('UPDATE users SET fails=?, locked_until=? WHERE id=?').run(f >= 5 ? 0 : f, f >= 5 ? Date.now() + 5 * 60e3 : 0, u.id); } throw new HttpErr(401, 'بيانات الدخول غير صحيحة'); }
  db.prepare('UPDATE users SET fails=0, locked_until=0 WHERE id=?').run(u.id); audit(u.username, 'دخول');
  return { user: { name: u.name, role: u.role }, __cookie: startSession(u.id) };
});
R('POST', '/api/logout', null, (r) => { if (r.user) db.prepare('DELETE FROM sessions WHERE token=?').run(r.user.token); return { ok: true, __cookie: `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0` }; });
R('GET', '/api/me', STAFF, (r) => ({ user: { id: r.user.id, name: r.user.name, role: r.user.role, username: r.user.username }, demo: DEMO }));

R('POST', '/api/request', null, (r) => {
  const b = r.body;
  if (b.website) return { ok: true, ref: newRef() }; // فخ الروبوتات
  const RQL = Number(process.env.RQ_LIMIT || 5); if (!rateHas('rq:' + r.ip, RQL, 3600e3)) throw new HttpErr(429, 'أرسلت طلبات كثيرة، حاول لاحقًا');
  const name = clean(b.name, 80), phone = normPhone(b.phone), email = clean(b.email, 120), city = clean(b.city, 60), summary = clean(b.summary, 1200);
  if (name.length < 2) throw bad('اكتب اسمك');
  if (!phone) throw bad('اكتب رقم موبايل مصري صحيحًا');
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw bad('البريد الإلكتروني غير صحيح');
  const area = db.prepare('SELECT id FROM areas WHERE id=? AND active=1').get(Number(b.area_id)); if (!area) throw bad('اختر نوع القضية');
  if (summary.length < 15) throw bad('اشرح موضوعك في 15 حرفًا على الأقل');
  if (!b.consent) throw bad('يلزم الموافقة على شروط الطلب');
  const day = DAYS.includes(b.pref_day) ? b.pref_day : '', period = PERIODS.includes(b.pref_period) ? b.pref_period : '';
  const dup = db.prepare("SELECT ref FROM requests WHERE phone=? AND area_id=? AND created>? AND status IN('new','contacted','proposed')").get(phone, area.id, new Date(Date.now() - 24 * 3600e3).toISOString());
  if (dup) return { ok: true, ref: dup.ref, duplicate: true };
  const conflict = db.prepare("SELECT COUNT(*) c FROM requests WHERE phone=? AND status<>'declined'").get(phone).c > 0 ? 1 : 0;
  rate('rq:' + r.ip, RQL, 3600e3);
  const ref = newRef(), t = now();
  db.prepare('INSERT INTO requests(ref,name,phone,email,area_id,city,summary,pref_day,pref_period,conflict,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(ref, name, phone, email, area.id, city, summary, day, period, conflict, t, t);
  return { ok: true, ref };
});
R('GET', '/api/request/:ref', null, (r) => { if (!rate('st:' + r.ip, 60, 600e3)) throw new HttpErr(429, 'محاولات كثيرة'); const q = db.prepare('SELECT status,proposed,pref_day,pref_period,created FROM requests WHERE ref=?').get(r.params.ref.toUpperCase()); if (!q) throw new HttpErr(404, 'رقم الطلب غير موجود'); return { status: q.status, status_ar: STATUS[q.status], proposed: q.proposed, pref_day: q.pref_day, pref_period: q.pref_period, created: q.created }; });

// ---------- API الإدارة ----------
const reqRow = q => ({ ...q, status_ar: STATUS[q.status], next: NEXT[q.status].map(s => ({ s, ar: STATUS[s] })) });
const SEL = 'SELECT r.*, a.title area, t.name attorney FROM requests r LEFT JOIN areas a ON a.id=r.area_id LEFT JOIN attorneys t ON t.id=r.attorney_id';
R('GET', '/api/admin/requests', STAFF, (r) => {
  const w = [], p = []; if (STATUS[r.query.status]) { w.push('r.status=?'); p.push(r.query.status); }
  const q = clean(r.query.q, 60); if (q) { w.push('(r.name LIKE ? OR r.phone LIKE ? OR r.ref LIKE ? OR r.summary LIKE ?)'); const l = '%' + q.replace(/[%_]/g, '') + '%'; p.push(l, l, l, l); }
  const rows = db.prepare(`${SEL} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY r.created DESC LIMIT 300`).all(...p).map(reqRow);
  const c = Object.fromEntries(db.prepare('SELECT status,COUNT(*) c FROM requests GROUP BY status').all().map(x => [x.status, x.c]));
  return { requests: rows, counts: c, statuses: STATUS };
});
R('GET', '/api/admin/requests/:id', STAFF, (r) => { const q = db.prepare(SEL + ' WHERE r.id=?').get(r.params.id); if (!q) throw new HttpErr(404, 'غير موجود'); const same = db.prepare('SELECT id,ref,status,created FROM requests WHERE phone=? AND id<>? ORDER BY created DESC LIMIT 10').all(q.phone, q.id); return { request: reqRow(q), same_phone: same.map(x => ({ ...x, status_ar: STATUS[x.status] })) }; });
R('POST', '/api/admin/requests/:id', STAFF, (r) => {
  const q = db.prepare('SELECT * FROM requests WHERE id=?').get(r.params.id); if (!q) throw new HttpErr(404, 'غير موجود');
  const b = r.body, sets = [], p = [];
  if (b.status !== undefined && b.status !== q.status) {
    if (!NEXT[q.status].includes(b.status)) throw bad('لا يمكن الانتقال من «' + STATUS[q.status] + '» إلى هذه الحالة');
    if (b.status === 'proposed' && !clean(b.proposed ?? q.proposed, 80)) throw bad('اكتب الموعد المقترح أولًا');
    sets.push('status=?'); p.push(b.status);
  }
  if (b.proposed !== undefined) { sets.push('proposed=?'); p.push(clean(b.proposed, 80)); }
  if (b.note !== undefined) { sets.push('note=?'); p.push(clean(b.note, 1500)); }
  if (b.attorney_id !== undefined) { const a = b.attorney_id ? db.prepare('SELECT id FROM attorneys WHERE id=? AND active=1').get(Number(b.attorney_id)) : { id: null }; if (!a) throw bad('المحامي غير موجود'); sets.push('attorney_id=?'); p.push(a.id); }
  if (!sets.length) throw bad('لا يوجد تغيير');
  sets.push('updated=?'); p.push(now()); db.prepare(`UPDATE requests SET ${sets.join(',')} WHERE id=?`).run(...p, q.id);
  audit(r.user.username, 'تعديل طلب ' + q.ref, Object.keys(b).join(',') + (b.status ? ' → ' + b.status : '')); return { ok: true };
});
R('POST', '/api/admin/requests/:id/purge', OWNER, (r) => {
  const q = db.prepare('SELECT * FROM requests WHERE id=?').get(r.params.id); if (!q) throw new HttpErr(404, 'غير موجود');
  if (r.body.confirm !== q.ref) throw bad('اكتب رقم الطلب للتأكيد');
  db.prepare("UPDATE requests SET name='[محذوف]',phone='0',email='',city='',summary='[محذوف بطلب]',note='',proposed='',updated=?, status='closed' WHERE id=?").run(now(), q.id); audit(r.user.username, 'مسح بيانات شخصية', q.ref); return { ok: true };
});
R('GET', '/api/admin/content', STAFF, () => ({ areas: db.prepare('SELECT * FROM areas ORDER BY pos').all(), attorneys: db.prepare('SELECT * FROM attorneys ORDER BY pos').all() }));
R('POST', '/api/admin/areas/:id', OWNER, (r) => {
  const a = db.prepare('SELECT * FROM areas WHERE id=?').get(r.params.id); if (!a) throw new HttpErr(404, 'غير موجود');
  const t = clean(r.body.title ?? a.title, 80), s = clean(r.body.summary ?? a.summary, 220), bd = clean(r.body.body ?? a.body, 1200); if (t.length < 3 || s.length < 5 || bd.length < 10) throw bad('بيانات ناقصة');
  const active = r.body.active === undefined ? a.active : (r.body.active ? 1 : 0);
  if (!active && db.prepare('SELECT COUNT(*) c FROM areas WHERE active=1 AND id<>?').get(a.id).c === 0) throw bad('يجب أن يبقى مجال واحد ظاهرًا على الأقل');
  db.prepare('UPDATE areas SET title=?,summary=?,body=?,active=? WHERE id=?').run(t, s, bd, active, a.id); audit(r.user.username, 'تعديل مجال', a.slug); return { ok: true };
});
R('POST', '/api/admin/attorneys', OWNER, (r) => { const n = clean(r.body.name, 60), t = clean(r.body.title, 40), f = clean(r.body.focus, 60), b = clean(r.body.bio, 400); if (n.length < 3 || t.length < 2 || f.length < 2) throw bad('الاسم والمسمى والتخصص مطلوبة'); const x = db.prepare('INSERT INTO attorneys(name,title,focus,bio,pos) VALUES(?,?,?,?,(SELECT COALESCE(MAX(pos),0)+1 FROM attorneys))').run(n, t, f, b); audit(r.user.username, 'إضافة محامٍ', n); return { id: Number(x.lastInsertRowid) }; });
R('POST', '/api/admin/attorneys/:id', OWNER, (r) => { const a = db.prepare('SELECT * FROM attorneys WHERE id=?').get(r.params.id); if (!a) throw new HttpErr(404, 'غير موجود'); const active = r.body.active === undefined ? a.active : (r.body.active ? 1 : 0); db.prepare('UPDATE attorneys SET name=?,title=?,focus=?,bio=?,active=? WHERE id=?').run(clean(r.body.name ?? a.name, 60) || a.name, clean(r.body.title ?? a.title, 40) || a.title, clean(r.body.focus ?? a.focus, 60) || a.focus, clean(r.body.bio ?? a.bio, 400), active, a.id); audit(r.user.username, 'تعديل محامٍ', a.name); return { ok: true }; });
R('GET', '/api/admin/users', OWNER, () => ({ users: db.prepare('SELECT id,username,name,role,active FROM users ORDER BY id').all() }));
R('POST', '/api/admin/users', OWNER, (r) => {
  const u = clean(r.body.username, 40).toLowerCase(), n = clean(r.body.name, 60) || u;
  if (!/^[a-z0-9._-]{3,40}$/.test(u)) throw bad('اسم المستخدم غير صالح'); if (!pwOk(r.body.password)) throw bad('كلمة المرور 10 أحرف على الأقل ولا تكون أرقامًا فقط');
  if (db.prepare('SELECT 1 FROM users WHERE username=?').get(u)) throw bad('اسم المستخدم موجود'); db.prepare("INSERT INTO users(username,name,role,pw) VALUES(?,?,'staff',?)").run(u, n, hashPw(r.body.password)); audit(r.user.username, 'إضافة موظف', u); return { ok: true };
});
R('POST', '/api/admin/users/:id/active', OWNER, (r) => {
  const t = db.prepare('SELECT * FROM users WHERE id=?').get(r.params.id); if (!t) throw new HttpErr(404, 'غير موجود');
  if (t.id === r.user.id) throw bad('لا يمكنك تعطيل حسابك'); db.prepare('UPDATE users SET active=? WHERE id=?').run(r.body.active ? 1 : 0, t.id); if (!r.body.active) db.prepare('DELETE FROM sessions WHERE user_id=?').run(t.id); audit(r.user.username, r.body.active ? 'تفعيل موظف' : 'تعطيل موظف', t.username); return { ok: true };
});
R('POST', '/api/admin/password', STAFF, (r) => {
  const u = db.prepare('SELECT * FROM users WHERE id=?').get(r.user.id); let ok = false; try { ok = checkPw(String(r.body.current || ''), u.pw); } catch { }
  if (!ok) throw new HttpErr(401, 'كلمة المرور الحالية غير صحيحة'); if (!pwOk(r.body.next)) throw bad('كلمة المرور الجديدة 10 أحرف على الأقل ولا تكون أرقامًا فقط');
  db.prepare('UPDATE users SET pw=? WHERE id=?').run(hashPw(r.body.next), u.id); db.prepare('DELETE FROM sessions WHERE user_id=? AND token<>?').run(u.id, r.user.token); audit(u.username, 'تغيير كلمة المرور'); return { ok: true };
});
R('GET', '/api/admin/audit', OWNER, () => ({ rows: db.prepare('SELECT at,who,what,detail FROM audit ORDER BY id DESC LIMIT 100').all() }));
R('GET', '/api/admin/export.xlsx', STAFF, (r) => {
  const rows = db.prepare(SEL + ' ORDER BY r.created DESC').all();
  const head = ['الرقم المرجعي', 'الاسم', 'الموبايل', 'البريد', 'المجال', 'المدينة', 'الحالة', 'الموعد المفضل', 'الموعد المقترح', 'المحامي', 'تكرار رقم', 'الموضوع', 'ملاحظات داخلية', 'تاريخ الطلب'];
  const data = rows.map(q => [q.ref, q.name, q.phone, q.email, q.area || '', q.city, STATUS[q.status], [q.pref_day, q.pref_period].filter(Boolean).join(' '), q.proposed, q.attorney || '', q.conflict ? 'نعم' : '', q.summary, q.note, q.created.slice(0, 16).replace('T', ' ')]);
  audit(r.user.username, 'تصدير Excel', data.length + ' طلب');
  return { __file: buildXlsx([{ name: 'الطلبات', widths: [14, 20, 15, 24, 22, 14, 16, 18, 20, 18, 10, 50, 36, 17], rows: [head, ...data] }]), name: 'requests.xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
});

// ---------- صفحات الموقع (تُولَّد على الخادم) ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const SEC = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
const nfAr = n => Number(n).toLocaleString('ar-EG');
const MARK = '<svg class="mk" viewBox="0 0 44 44" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 6v29M10 13h24"/><path class="mk-beam" d="M10 13l-6 12a6 6 0 0 0 12 0zM34 13l-6 12a6 6 0 0 0 12 0z"/><path d="M15 38h14"/></g></svg>';
const SEAL = '<svg class="seal-svg" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="3 4"/><circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" stroke-width="2"/><text x="50" y="46" text-anchor="middle" font-size="15" fill="currentColor" font-family="Reem">مكتب</text><text x="50" y="66" text-anchor="middle" font-size="20" font-weight="700" fill="currentColor" font-family="Amiri">قسطاس</text></svg>';
function shell(title, desc, body, extra = '') {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 44 44'%3E%3Crect width='44' height='44' rx='10' fill='%231f3d2b'/%3E%3Cg fill='none' stroke='%23b0883c' stroke-width='2.5' stroke-linecap='round'%3E%3Cpath d='M22 10v24M12 16h20'/%3E%3Cpath d='M12 16l-5 10a5 5 0 0 0 10 0zM32 16l-5 10a5 5 0 0 0 10 0z'/%3E%3Cpath d='M16 36h12'/%3E%3C/g%3E%3C/svg%3E"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="stylesheet" href="/site.css"></head><body>
<header class="top"><a class="brand" href="/">${MARK}<span class="bw">قسطاس<small>للمحاماة والاستشارات</small></span></a><nav id="nav"><a href="/#areas">الأوراق</a><a href="/#compass">البوصلة</a><a href="/#path">كيف نمضي</a><a href="/#team">المحامون</a><a href="/#faq">أسئلة</a><a href="/status">متابعة طلب</a></nav><a class="cta" href="/#request">افتح ملفك</a><a class="cta wa" href="https://wa.me/201508723611" target="_blank" rel="noopener">واتساب</a><button class="burger" id="bg" aria-label="القائمة" aria-expanded="false"><i></i><i></i><i></i></button></header>
${body}
<footer class="foot"><div class="wrap"><div class="f1">${MARK}<b>قسطاس</b><p>المحتوى في هذا الموقع معلومات عامة وليس استشارة قانونية. إرسال طلب لا ينشئ علاقة بين محامٍ وموكل، ولا يعني قبول القضية، والموعد لا يُعتبر مؤكدًا إلا بعد اتصال المكتب بك.</p></div><div class="f2"><b>روابط</b><a href="/#request">طلب استشارة</a><a href="/status">متابعة طلب موجود</a><a href="/admin">دخول الموظفين</a></div><div class="f3"><b>تواصل</b><a href="https://wa.me/201508723611" target="_blank" rel="noopener">واتساب · <span class="num">0150 872 3611</span></a><a href="tel:+201508723611">اتصال هاتفي · <span class="num">0150 872 3611</span></a></div></div><div class="fbase">قسطاس للمحاماة والاستشارات</div></footer>
<script src="/site.js"></script>${extra}</body></html>`;
}
const CHAP = (n, t) => `<div class="chap"><i>${n}</i><span>${t}</span></div>`;
function home() {
  const areas = db.prepare('SELECT * FROM areas WHERE active=1 ORDER BY pos').all(), team = db.prepare('SELECT * FROM attorneys WHERE active=1 ORDER BY pos').all();
  const idx = areas.map((a, i) => `<li><a href="/area/${esc(a.slug)}" data-img="${esc(a.img)}"><i>${nfAr(i + 1).padStart(2, '٠')}</i><div><h3>${esc(a.title)}</h3><p>${esc(a.summary)}</p></div><span class="arr">←</span></a></li>`).join('');
  const people = team.map(t => `<article class="atty"><div class="aseal"><span>${esc([...t.name.replace(/^أ\.\s*/, '')][0])}</span></div><h3>${esc(t.name)}</h3><em>${esc(t.title)}</em><b>${esc(t.focus)}</b><p>${esc(t.bio)}</p></article>`).join('');
  const opts = areas.map(a => `<option value="${a.id}">${esc(a.title)}</option>`).join('');
  const chips = areas.map(a => `<button type="button" class="cchip" data-slug="${esc(a.slug)}" data-id="${a.id}">${esc(a.title)}</button>`).join('');
  const marq = areas.map(a => `<span>${esc(a.title)}</span><b>✦</b>`).join('');
  return shell('قسطاس للمحاماة والاستشارات القانونية', 'مكتب محاماة: الأسرة، التجاري، العقارات، العمل، الجنائي والعقود. افتح ملفك واختر الوقت المناسب لك.', `
<section class="hero"><div class="wrap hero-w"><div class="hero-t">${CHAP('الملف يُفتح الآن', 'مكتب محاماة واستشارات قانونية')}<h1>قصتك تستحق<br><em>${hlSplit(HERO_HL)}</em></h1><p class="lead">في قسطاس نسمع قصتك كاملة قبل أي حرف في الملف. نشرح لك موقفك بلغة واضحة، ونقول لك ما الذي في يدك وما الذي في يدنا، ثم نمضي معك خطوة بخطوة.</p><div class="hero-a"><a class="btn gold" href="#request">افتح ملفك الآن</a><a class="btn line" href="#compass">جرّب البوصلة أولًا</a><a class="btn line" href="https://wa.me/201508723611" target="_blank" rel="noopener">كلمنا على واتساب</a></div><ul class="facts"><li><b>${nfAr(6)}</b>مجالات عمل يومية</li><li><b>٤ خطوات</b>من الطلب حتى قرارك</li><li><b>لا مستندات</b>ولا أسرار في النموذج</li><li><b>رقم مرجعي</b>لمتابعة طلبك بنفسك</li></ul></div>
<div class="hero-v"><div class="dossier" id="dossier"><div class="d-tab">ملف رقم ٠١</div><div class="d-card back2"></div><div class="d-card back1"></div><div class="d-card front"><div class="d-head"><span>قسطاس — للمحاماة والاستشارات</span><span class="d-dot"></span></div><div class="d-body"><div class="mz" id="mz"><svg viewBox="0 0 200 150" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M100 12v104M100 22v0"/><g class="mz-beam"><path d="M34 34h132"/><path d="M34 34l-17 38a19 19 0 0 0 34 0zM166 34l-17 38a19 19 0 0 0 34 0z"/></g><path d="M78 130h44M64 142h72"/></g></svg></div><p class="d-line">«الحق لا يُنتَزع… يُروى بحرفية»</p><img class="d-photo" src="/img/columns.jpg" alt="أعمدة قاعة محكمة"></div><div class="d-foot"><span>الحالة: قيد الإصغاء</span><span>الخصوصية: تامة</span></div></div><div class="d-seal">${SEAL}</div></div></div></div>
<div class="marq" aria-hidden="true"><div class="marq-in">${marq}${marq}</div></div></section>
<section class="story"><div class="wrap"><div class="story-in">${CHAP('الفصل الأول', 'القصة')}<p class="big">معظم الناس لا يخسرون قضاياهم في قاعة المحكمة؛ يخسرونها <em>حين لا يجدون من يُصغي</em> إلى قصتهم كاملة. نبدأ من هنا: نسمع، نفهم، ثم نتحرك.</p><div class="story-s"><span>نسمع أولًا</span><span>نشرح بوضوح</span><span>نتحرك بخطوة</span></div></div></div></section>
<section class="areas" id="areas"><div class="wrap">${CHAP('الفصل الثاني', 'الأوراق')}<div class="areas-g"><div class="side"><h2>أوراق نعرف كيف نرتّبها</h2><p>ستة مجالات نعمل فيها يوميًا. مرّر على أي مجال لترى صورته، وافتح صفحته لتعرف كيف نعمل فيه بالضبط.</p><div class="peek" id="peek"><img src="/img/${esc(areas[0]?.img || 'scales')}.jpg" alt=""><span class="peek-tag" id="peek-tag">${esc(areas[0]?.title || '')}</span></div></div><ol class="idx">${idx}</ol></div></div></section>
<section class="compass" id="compass"><div class="wrap">${CHAP('الفصل الثالث', 'البوصلة')}<div class="cp-head"><h2>مستكشف الموقف</h2><p>ثلاث أسئلة قصيرة تساعدك ترتّب أفكارك وتعرف من أين تبدأ. <b>أداة تعريفية لترتيب الأفكار فقط؛ ليست رأيًا قانونيًا ولا تحدد نتيجة أي قضية.</b></p></div><div class="cp-box"><div class="cp-step" id="cp-s1"><h4>١ — ما أقرب مجال لموضوعك؟</h4><div class="cp-areas">${chips}</div></div><div class="cp-step" id="cp-s2" hidden><div class="cp-crumb"><button type="button" class="cp-back" id="cp-back">→ تغيير المجال</button><h4 id="cp-qt"></h4></div><div class="cp-q" id="cp-q"></div></div><div class="cp-res" id="cp-res" hidden></div></div></div></section>
<section class="path" id="path"><div class="wrap">${CHAP('الفصل الرابع', 'كيف نمضي')}<h2>أربع خطوات، لا مفاجآت</h2><ol class="steps"><li><i>١</i><h3>تفتح ملفك</h3><p>نموذج قصير: نوع الموضوع، ملخص بسيط، ووقت يناسبك. دقيقتان لا أكثر.</p></li><li><i>٢</i><h3>نتصل بك</h3><p>يراجع المكتب طلبك ويتصل بك لفهم التفاصيل. الرقم المرجعي يصلك فورًا.</p></li><li><i>٣</i><h3>نقترح موعدًا</h3><p>نحدد معك الجلسة الأولى وما تحضره من أوراق. الموعد لا يتأكد إلا باتصال.</p></li><li><i>٤</i><h3>أنت تقرر</h3><p>تسمع تقييمنا وخطواتنا وتكاليف المتابعة بوضوح، والقرار لك دائمًا.</p></li></ol></div></section>
${team.length ? `<section class="team" id="team"><div class="wrap">${CHAP('الفصل الخامس', 'الأيادي')}<h2>من يمسك ملفك</h2><div class="bench">${people}</div></div></section>` : ''}
<section class="faq" id="faq"><div class="wrap"><div class="faq-g"><div>${CHAP('ملحق الملف', 'أسئلة شائعة')}<h2>قبل أن تسأل</h2></div><div class="qa"><details open><summary>هل الطلب استشارة قانونية؟</summary><p>لا. الطلب يحجز مكانك في قائمة المكتب فقط. الرأي القانوني يُقدَّم في الجلسة بعد مراجعة موضوعك.</p></details><details><summary>هل الموعد مؤكد بعد الإرسال؟</summary><p>لا. الوقت الذي تختاره هو تفضيلك. يتصل بك المكتب ويقترح موعدًا، ولا يُعتبر مؤكدًا قبل اتفاقك عليه.</p></details><details><summary>هل أرسل مستنداتي هنا؟</summary><p>لا ترسل مستندات أو أسرارًا أو كلمات مرور في الطلب. نطلب منك الأوراق في الجلسة الأولى بالطريقة المناسبة.</p></details><details><summary>كيف أتابع طلبي؟</summary><p>بعد الإرسال تحصل على رقم مرجعي من عشر خانات. ضعه في صفحة المتابعة لتعرف الحالة والموعد المقترح لحظة بلحظة.</p></details></div></div></div></section>
<section class="req" id="request"><div class="wrap">${CHAP('الفصل الأخير', 'ملفك')}<div class="req-g"><div class="req-t"><h2>افتح ملفك</h2><p>ثلاث خطوات قصيرة ويصل طلبك إلى مكتبنا. الأسئلة الموجهة تساعدك تكتب ملخصًا واضحًا حتى لو لم تعرف المصطلحات.</p><ul class="req-points"><li>رقم مرجعي فوري للمتابعة</li><li>أسئلة موجهة حسب نوع الموضوع</li><li>مراجعة قبل الإرسال</li></ul><div class="req-art"><img src="/img/books.jpg" alt="مراجع قانونية على مكتب"></div></div>
<form id="rf" class="rform" novalidate><div class="wz-head" id="wz-head"><button type="button" class="wz-tab on" data-go="1">١ المجال</button><button type="button" class="wz-tab" data-go="2">٢ التفاصيل</button><button type="button" class="wz-tab" data-go="3">٣ التواصل والإرسال</button></div><div class="err" id="re" role="alert"></div>
<div class="wz-step" data-step="1"><h4>ما نوع الموضوع؟</h4><div class="wz-areas" id="wz-areas">${chips}</div><label class="sel-l">أو اختر من القائمة<select name="area_id" required><option value="">اختر نوع الموضوع</option>${opts}</select></label><p class="wz-hint" id="wz-ahint"></p></div>
<div class="wz-step" data-step="2" hidden><h4>احكِ لنا أكثر</h4><div class="cp-q wz-q" id="wz-q"></div><label>ملخص الموضوع بأسلوبك<textarea name="summary" rows="5" maxlength="1200" required placeholder="اشرح الموضوع في عدة أسطر، بدون مستندات أو بيانات حساسة."></textarea><small id="cnt">٠ / ١٢٠٠</small></label></div>
<div class="wz-step" data-step="3" hidden><h4>كيف نتواصل معك؟</h4><div class="two"><label>الاسم<input name="name" maxlength="80" autocomplete="name" required></label><label>الموبايل<input name="phone" inputmode="tel" maxlength="20" dir="ltr" placeholder="01XXXXXXXXX" autocomplete="tel" required></label></div><div class="two"><label>المدينة<input name="city" maxlength="60" autocomplete="address-level2"></label><label>البريد الإلكتروني (اختياري)<input name="email" type="email" maxlength="120" dir="ltr" autocomplete="email"></label></div><fieldset><legend>الوقت الذي يناسبك للاتصال (اختياري، تفضيل غير مؤكد)</legend><div class="chips" id="days">${DAYS.map(d => `<label><input type="radio" name="pref_day" value="${d}"><span>${d}</span></label>`).join('')}</div><div class="chips" id="pers">${PERIODS.map(d => `<label><input type="radio" name="pref_period" value="${d}"><span>${d}</span></label>`).join('')}</div></fieldset><div class="rev" id="rev" hidden></div><label class="chk"><input type="checkbox" name="consent" required><span>أفهم أن هذا الطلب ليس استشارة قانونية، وأن الموعد لا يتأكد إلا باتصال المكتب، وأنني لن أرسل مستندات أو أسرارًا هنا.</span></label></div>
<div class="wz-nav"><button type="button" class="btn line" id="wz-prev" hidden>السابق</button><button type="button" class="btn gold" id="wz-next">التالي</button><button class="btn gold" id="rs" type="submit" hidden>إرسال الطلب</button></div><input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"></form>
<div class="done" id="done" hidden><div class="d-seal ok">${SEAL}</div><h3>ملفك فُتح</h3><p>رقمك المرجعي — احتفظ به لمتابعة الطلب</p><div class="ref-row"><div class="ref" id="ref" dir="ltr"></div><button type="button" class="btn line" id="ref-copy">نسخ الرقم</button></div><p>سيتصل بك المكتب لاقتراح موعد. تابع حالة طلبك في أي وقت من صفحة المتابعة.</p><a class="btn gold" id="stl" href="/status">متابعة الطلب</a></div></div></div></section>`);
}
function areaPage(slug) {
  const a = db.prepare('SELECT * FROM areas WHERE slug=? AND active=1').get(slug); if (!a) return null;
  const others = db.prepare('SELECT slug,title FROM areas WHERE active=1 AND slug<>? ORDER BY pos').all(slug);
  return shell(a.title + ' | قسطاس', a.summary, `<section class="apage"><div class="wrap apage-g"><div class="at"><a class="back" href="/#areas">→ كل الأوراق</a>${CHAP('ورقة من الملف', 'مجال عمل')}<h1>${esc(a.title)}</h1><p class="lead">${esc(a.summary)}</p><p class="abody">${esc(a.body)}</p><p class="note">هذه معلومات عامة، وليست رأيًا قانونيًا في قضيتك. لكل قضية ظروفها.</p><div class="hero-a"><a class="btn gold" href="/?area=${a.id}#request">افتح ملفًا في هذا المجال</a><a class="btn line" href="/#compass">جرّب البوصلة</a></div></div><div class="ai"><div class="d-tab">${esc(a.title)}</div><img src="/img/${esc(a.img)}.jpg" alt=""></div></div><div class="wrap more"><b>أوراق أخرى</b><div class="more-c">${others.map(o => `<a href="/area/${esc(o.slug)}">${esc(o.title)}</a>`).join('')}</div></div></section>`);
}
function statusPage() {
  return shell('متابعة طلب | قسطاس', 'تابع حالة طلب الاستشارة برقمك المرجعي.', `<section class="spage"><div class="wrap spage-g">${CHAP('أرشيف الملفات', 'متابعة طلب')}<h1>أين وصل ملفك؟</h1><p class="lead">اكتب الرقم المرجعي الذي وصلك بعد إرسال الطلب (عشر خانات)، وستظهر لك رحلة طلبك خطوة بخطوة.</p><form id="sf" class="sform"><input id="sc" maxlength="12" dir="ltr" placeholder="مثال: A7K2M9P4QX" autocomplete="off" required><button class="btn gold" type="submit">أظهر الملف</button></form><div id="sr" aria-live="polite"></div></div></section>`);
}

const send = (res, c, b, h = {}) => { res.writeHead(c, { ...SEC, ...h }); res.end(b); };
const HTML = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'), ip = req.socket.remoteAddress || '';
    if (url.pathname.startsWith('/api/')) {
      let body = {};
      if (req.method !== 'GET') {
        if (!String(req.headers['content-type'] || '').startsWith('application/json')) throw bad('نوع المحتوى غير مقبول');
        const o = req.headers.origin; if (o && new URL(o).host !== req.headers.host) throw forbid();
        const ch = []; let sz = 0; for await (const c of req) { sz += c.length; if (sz > 30e3) throw new HttpErr(413, 'الطلب كبير'); ch.push(c); }
        try { body = JSON.parse(Buffer.concat(ch).toString() || '{}'); } catch { throw bad('JSON غير صالح'); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('طلب غير صالح');
      }
      const user = getUser(req);
      for (const rt of routes) {
        if (rt.m !== req.method) continue; const m = rt.re.exec(url.pathname); if (!m) continue;
        if (rt.roles) { if (!user) throw new HttpErr(401, 'سجّل الدخول أولًا'); if (!rt.roles.includes(user.role)) throw forbid(); }
        const out = await rt.h({ params: Object.fromEntries(Object.entries(m.groups || {}).map(([k, v]) => [k, decodeURIComponent(v)])), query: Object.fromEntries(url.searchParams), body, user, ip });
        if (out && out.__file) return send(res, 200, out.__file, { 'Content-Type': out.type, 'Content-Disposition': `attachment; filename="${out.name}"`, 'Cache-Control': 'no-store' });
        const hdr = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
        if (out && out.__cookie) { hdr['Set-Cookie'] = out.__cookie; delete out.__cookie; }
        return send(res, 200, JSON.stringify(out), hdr);
      }
      throw new HttpErr(404, 'غير موجود');
    }
    const p = url.pathname;
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpErr(405, 'غير مسموح');
    if (p === '/') return send(res, 200, home(), HTML);
    if (p === '/status') return send(res, 200, statusPage(), HTML);
    const am = /^\/area\/([a-z0-9-]+)$/.exec(p); if (am) { const h = areaPage(am[1]); return h ? send(res, 200, h, HTML) : send(res, 404, shell('غير موجود', '', '<section class="spage"><div class="wrap narrow"><h1>الصفحة غير موجودة</h1><p><a href="/">العودة للرئيسية</a></p></div></section>'), HTML); }
    const f0 = p === '/admin' ? '/admin.html' : p;
    const f = path.join(__dir, 'public', path.normalize(f0).replace(/^(\.\.[\\/])+/, ''));
    if (!f.startsWith(path.join(__dir, 'public') + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return send(res, 404, 'غير موجود', { 'Content-Type': 'text/plain; charset=utf-8' });
    send(res, 200, fs.readFileSync(f), { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': path.extname(f) === '.ttf' || path.extname(f) === '.jpg' ? 'public, max-age=86400' : 'no-cache' });
  } catch (e) {
    const c = Number.isInteger(e.code) ? e.code : 500; if (c === 500) console.error(e);
    send(res, c, JSON.stringify({ error: c === 500 ? 'خطأ داخلي' : e.message }), { 'Content-Type': 'application/json; charset=utf-8' });
  }
});
seed();
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(PORT, () => console.log('قسطاس على المنفذ ' + PORT));
export { server, db };
