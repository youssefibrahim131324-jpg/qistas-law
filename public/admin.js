(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], root = $('#root');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = n => Number(n).toLocaleString('ar-EG');
  const fdt = s => s ? new Date(s).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  let ME = null, DEMO = false, view = 'dash', FILTER = { status: '', q: '' };
  async function api(p, m = 'GET', b) {
    const r = await fetch('/api' + p, { method: m, headers: b ? { 'content-type': 'application/json' } : {}, body: b ? JSON.stringify(b) : undefined });
    if (r.status === 401 && p !== '/login') { ME = null; boot(); throw new Error('انتهت الجلسة، سجّل الدخول من جديد'); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'خطأ'); return j;
  }
  let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
  const wrap = async fn => { try { return await fn(); } catch (e) { toast(e.message); } };
  const MARK = '<svg class="mk" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 5v27M9 12h22M9 12l-5 11a5 5 0 0 0 10 0zM31 12l-5 11a5 5 0 0 0 10 0zM13 34h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function modal(html) {
    const m = document.createElement('div'); m.className = 'mod'; m.innerHTML = '<div>' + html + '</div>'; document.body.appendChild(m);
    const close = v => { m.remove(); m._res && m._res(v); }; m.addEventListener('mousedown', e => { if (e.target === m) close(false); });
    m.close = close; m.wait = () => new Promise(res => m._res = res); return m;
  }
  const ask = async (title, text, okLabel, danger) => { const m = modal(`<h3 style="margin-top:0;font-size:24px">${esc(title)}</h3><p>${esc(text)}</p><div class="acts"><button class="ab ${danger ? 'r' : 'g'}" id="y">${esc(okLabel)}</button><button class="ab o" id="n">رجوع</button></div>`); $('#y', m).onclick = () => m.close(true); $('#n', m).onclick = () => m.close(false); return m.wait(); };

  async function boot() {
    let st; try { st = await (await fetch('/api/setup-status')).json(); } catch { return root.textContent = 'تعذر الاتصال بالخادم'; }
    if (st.needed) return setup();
    try { const j = await api('/me'); ME = j.user; DEMO = j.demo; shell(); } catch { login(); }
  }
  const authPane = (title, sub, form) => `<div class="lgn"><div class="l"><div class="brand">${MARK}<span>قسطاس</span></div><div><h1>إدارة الطلبات<br><em>بهدوء ونظام</em></h1><p>لوحة موظفي المكتب: طلبات الاستشارة، المواعيد المقترحة، المحامون ومحتوى الموقع.</p></div><small>لوحة داخلية. لا تشارك بيانات الدخول.</small></div><div class="r"><form id="af"><h2>${title}</h2><p style="color:var(--mute);margin:0">${sub}</p><div class="aerr" id="ae"></div>${form}</form></div></div>`;
  function login() {
    root.innerHTML = authPane('دخول الموظفين', 'ادخل بحسابك لمتابعة طلبات العملاء', '<label>اسم المستخدم</label><input name="username" autocomplete="username" required><label>كلمة المرور</label><input name="password" type="password" autocomplete="current-password" required><button class="ab g" style="width:100%;margin-top:18px;padding:12px" type="submit">دخول</button><p style="margin-top:16px;font-size:14px"><a href="/" style="color:var(--brass);font-weight:700">← العودة إلى الموقع</a></p>');
    $('#af').onsubmit = async e => { e.preventDefault(); try { await api('/login', 'POST', Object.fromEntries(new FormData(e.target))); boot(); } catch (x) { $('#ae').textContent = x.message; $('#ae').style.display = 'block'; } };
  }
  function setup() {
    root.innerHTML = authPane('الإعداد الأول', 'أنشئ حساب مالك المكتب. هذه الشاشة تظهر مرة واحدة.', '<label>الاسم</label><input name="name" required><label>اسم المستخدم (إنجليزي)</label><input name="username" dir="ltr" required><label>كلمة المرور (10 أحرف على الأقل)</label><input name="password" type="password" minlength="10" autocomplete="new-password" required><button class="ab g" style="width:100%;margin-top:18px;padding:12px" type="submit">إنشاء الحساب</button>');
    $('#af').onsubmit = async e => { e.preventDefault(); try { const f = Object.fromEntries(new FormData(e.target)); await api('/setup', 'POST', f); await api('/login', 'POST', { username: f.username, password: f.password }); boot(); } catch (x) { $('#ae').textContent = x.message; $('#ae').style.display = 'block'; } };
  }
  const NAV = [['dash', '◈', 'الملخص'], ['reqs', '☰', 'الطلبات'], ['content', '✎', 'محتوى الموقع'], ['team', '☺', 'الفريق', 'owner'], ['audit', '⌛', 'السجل', 'owner'], ['set', '⚙', 'الإعدادات']];
  async function shell() {
    let counts = {}; try { counts = (await api('/admin/requests')).counts; } catch { }
    const nav = NAV.filter(n => !n[3] || n[3] === ME.role);
    root.innerHTML = `<div class="shell"><aside class="sbar" id="sb"><div class="brand">${MARK}<span>قسطاس</span></div><button class="mt" id="mt" aria-expanded="false">☰ القائمة</button><h6>المكتب</h6>${nav.map(([k, i, t]) => `<a data-v="${k}" class="${view === k ? 'on' : ''}"><i>${i}</i>${t}${k === 'reqs' && counts.new ? `<span class="n">${nf(counts.new)}</span>` : ''}</a>`).join('')}<h6>روابط</h6><a href="/" target="_blank" rel="noopener"><i>↗</i>الموقع العام</a><div class="me"><b>${esc(ME.name)}</b>${ME.role === 'owner' ? 'مالك' : 'موظف'}<br><a id="out">تسجيل الخروج</a></div></aside><main class="mn" id="mn"></main></div>`;
    $$('.sbar [data-v]').forEach(a => a.onclick = () => { view = a.dataset.v; shell(); });
    $('#mt').onclick = () => { const o = $('#sb').classList.toggle('open'); $('#mt').setAttribute('aria-expanded', o); };
    $('#out').onclick = async () => { await api('/logout', 'POST'); ME = null; login(); };
    await wrap(() => ({ dash, reqs, content, team, audit, set })[view]());
  }
  const pill = (s, t) => `<span class="pl s-${esc(s)}">${esc(t)}</span>`;
  const head = (t, p, extra = '') => `<div class="mh"><div><h1>${t}</h1><p>${p}</p></div><div>${extra}</div></div>`;

  async function dash() {
    const j = await api('/admin/requests'), c = j.counts, tot = Object.values(c).reduce((a, b) => a + b, 0);
    const K = [['new', 'جديدة', '#b08a3e'], ['contacted', 'تم الاتصال', '#1d5aa6'], ['proposed', 'موعد مقترح', '#6b3fa0'], ['scheduled', 'متفق عليها', '#1e7a4f'], ['closed', 'مغلقة', '#5b6a64']];
    $('#mn').innerHTML = head('الملخص', 'نظرة سريعة على طلبات الاستشارة', '<a class="ab g" href="/api/admin/export.xlsx">تصدير Excel</a>') +
      `<div class="kp">${K.map(([s, t, col]) => `<div class="k" data-s="${s}" style="--c:${col}"><small>${t}</small><b>${nf(c[s] || 0)}</b></div>`).join('')}</div>
    <div class="cols"><div class="cd"><h3>أحدث الطلبات <span style="font-size:14px;color:var(--mute);font-family:var(--sans)">${nf(tot)} طلب</span></h3>${j.requests.length ? `<table class="tb"><thead><tr><th>الاسم</th><th>المجال</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>${j.requests.slice(0, 6).map(q => `<tr data-id="${q.id}"><td><b>${esc(q.name)}</b></td><td>${esc(q.area || '')}</td><td>${pill(q.status, q.status_ar)}</td><td>${esc(fdt(q.created))}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد طلبات بعد</div>'}</div>
    <div class="cd"><h3>تحتاج انتباهك</h3>${(() => { const n = j.requests.filter(q => q.status === 'new'); return n.length ? n.slice(0, 5).map(q => `<div class="cnt" data-id="${q.id}" style="cursor:pointer"><div><b>${esc(q.name)}</b><br><small style="color:var(--mute)">${esc(q.area || '')} · ${esc(fdt(q.created))}</small></div>${q.conflict ? '<span class="fl" style="margin-inline-start:auto">رقم مكرر</span>' : ''}</div>`).join('') : '<div class="empty">لا توجد طلبات جديدة</div>'; })()}</div></div>`;
    $$('#mn .k').forEach(k => k.onclick = () => { FILTER.status = k.dataset.s; view = 'reqs'; shell(); });
    $$('#mn [data-id]').forEach(r => r.onclick = () => openReq(r.dataset.id));
  }
  async function reqs() {
    const qs = new URLSearchParams({ status: FILTER.status, q: FILTER.q }), j = await api('/admin/requests?' + qs);
    $('#mn').innerHTML = head('الطلبات', 'اضغط على أي طلب لفتحه وتغيير حالته', '<a class="ab g" href="/api/admin/export.xlsx">تصدير Excel</a>') +
      `<div class="bar"><input id="q" placeholder="بحث بالاسم أو الموبايل أو الرقم المرجعي" value="${esc(FILTER.q)}"><select id="st"><option value="">كل الحالات</option>${Object.entries(j.statuses).map(([k, v]) => `<option value="${k}" ${FILTER.status === k ? 'selected' : ''}>${v} (${nf(j.counts[k] || 0)})</option>`).join('')}</select></div>
      <div class="cd" style="padding:0">${j.requests.length ? `<table class="tb"><thead><tr><th>المرجع</th><th>الاسم</th><th>الموبايل</th><th>المجال</th><th>الموعد المفضل</th><th>الحالة</th><th>المحامي</th><th>التاريخ</th></tr></thead><tbody>${j.requests.map(q => `<tr data-id="${q.id}"><td><span class="mono">${esc(q.ref)}</span></td><td><b>${esc(q.name)}</b>${q.conflict ? '<br><span class="fl">رقم مكرر</span>' : ''}</td><td><span class="mono">${esc(q.phone)}</span></td><td>${esc(q.area || '')}</td><td>${esc([q.pref_day, q.pref_period].filter(Boolean).join(' '))}</td><td>${pill(q.status, q.status_ar)}</td><td>${esc(q.attorney || '')}</td><td>${esc(fdt(q.created))}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">لا توجد طلبات مطابقة</div>'}</div>`;
    let t; $('#q').oninput = e => { clearTimeout(t); t = setTimeout(() => { FILTER.q = e.target.value; reqs().catch(x => toast(x.message)); }, 350); };
    $('#st').onchange = e => { FILTER.status = e.target.value; reqs(); };
    $$('#mn tbody tr').forEach(r => r.onclick = () => openReq(r.dataset.id));
  }
  async function openReq(id) {
    const [j, ct] = await Promise.all([api('/admin/requests/' + id), api('/admin/content')]), q = j.request;
    $('.drw')?.remove(); const d = document.createElement('aside'); d.className = 'drw';
    d.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center"><h2 style="font-size:28px">طلب <span class="mono">${esc(q.ref)}</span></h2><button class="ab o sm" id="cl">إغلاق</button></div><div style="margin:8px 0">${pill(q.status, q.status_ar)}${q.conflict ? ' <span class="fl">رقم الموبايل ظهر في طلبات أخرى، راجع تعارض المصالح</span>' : ''}</div>
    <dl class="kv"><dt>الاسم</dt><dd>${esc(q.name)}</dd><dt>الموبايل</dt><dd><span class="mono">${esc(q.phone)}</span></dd>${q.email ? `<dt>البريد</dt><dd><span class="mono">${esc(q.email)}</span></dd>` : ''}<dt>المجال</dt><dd>${esc(q.area || '')}</dd><dt>المدينة</dt><dd>${esc(q.city)}</dd><dt>الموعد المفضل</dt><dd>${esc([q.pref_day, q.pref_period].filter(Boolean).join(' ') || 'غير محدد')} <small style="color:var(--mute)">(تفضيل، غير مؤكد)</small></dd><dt>وصل في</dt><dd>${esc(fdt(q.created))}</dd></dl>
    <b>الموضوع</b><div class="box">${esc(q.summary)}</div>
    ${j.same_phone.length ? `<b>طلبات أخرى بنفس الرقم</b><div class="box">${j.same_phone.map(x => `<span class="mono">${esc(x.ref)}</span> · ${esc(x.status_ar)} · ${esc(fdt(x.created))}`).join('\n')}</div>` : ''}
    <div class="fld"><label>المحامي المسؤول</label><select id="at"><option value="">غير معيّن</option>${ct.attorneys.filter(a => a.active).map(a => `<option value="${a.id}" ${a.id === q.attorney_id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
    <div class="fld"><label>الموعد المقترح للعميل (يظهر في صفحة متابعته)</label><input id="pr" maxlength="80" value="${esc(q.proposed)}" placeholder="مثال: الأحد 11:00 صباحًا"></div>
    <div class="fld"><label>ملاحظات داخلية (لا تظهر للعميل)</label><textarea id="nt" rows="3" maxlength="1500">${esc(q.note)}</textarea></div>
    <div class="acts"><button class="ab g" id="sv">حفظ التغييرات</button></div>
    ${q.next.length ? `<b>نقل الطلب إلى</b><div class="acts">${q.next.map(n => `<button class="ab ${['declined', 'closed'].includes(n.s) ? 'o' : ''}" data-to="${n.s}">${esc(n.ar)}</button>`).join('')}</div>` : '<p style="color:var(--mute)">هذا الطلب في حالة نهائية.</p>'}
    ${ME.role === 'owner' && q.name !== '[محذوف]' ? '<hr style="border:0;border-top:1px dashed var(--line);margin:18px 0"><button class="ab r sm" id="pg">مسح البيانات الشخصية</button>' : ''}`;
    document.body.appendChild(d);
    $('#cl', d).onclick = () => d.remove();
    const payload = () => ({ attorney_id: $('#at', d).value, proposed: $('#pr', d).value, note: $('#nt', d).value });
    $('#sv', d).onclick = () => wrap(async () => { await api('/admin/requests/' + id, 'POST', payload()); toast('تم الحفظ'); d.remove(); shell(); });
    $$('[data-to]', d).forEach(b => b.onclick = () => wrap(async () => {
      const to = b.dataset.to; if (to === 'proposed' && !$('#pr', d).value.trim()) return toast('اكتب الموعد المقترح أولًا');
      if (['declined', 'closed'].includes(to) && !(await ask(to === 'declined' ? 'رفض الطلب' : 'إغلاق الطلب', 'لا يمكن إعادة فتح الطلب بعد ذلك. هل أنت متأكد؟', 'نعم، تأكيد', true))) return;
      await api('/admin/requests/' + id, 'POST', { ...payload(), status: to }); toast('تم نقل الطلب'); d.remove(); shell();
    }));
    const pg = $('#pg', d); if (pg) pg.onclick = () => wrap(async () => {
      const m = modal(`<h3 style="margin-top:0;font-size:24px">مسح البيانات الشخصية</h3><p>سيُمسح الاسم والموبايل والبريد والموضوع والملاحظات نهائيًا، ويبقى سجل الطلب فارغًا. اكتب الرقم المرجعي للتأكيد.</p><input id="cf" dir="ltr" autocomplete="off" placeholder="${esc(q.ref)}"><div class="acts"><button class="ab r" id="y">مسح نهائي</button><button class="ab o" id="n">رجوع</button></div>`);
      $('#n', m).onclick = () => m.close(false); $('#y', m).onclick = async () => { try { await api('/admin/requests/' + id + '/purge', 'POST', { confirm: $('#cf', m).value.trim() }); m.close(true); toast('تم المسح'); d.remove(); shell(); } catch (x) { toast(x.message); } };
    });
  }
  async function content() {
    const j = await api('/admin/content'), own = ME.role === 'owner';
    $('#mn').innerHTML = head('محتوى الموقع', own ? 'عدّل نصوص المجالات وأضف المحامين' : 'عرض فقط. التعديل للمالك') +
      `<div class="cd"><h3>مجالات العمل</h3>${j.areas.map(a => `<div class="cnt"><div style="flex:1"><b>${esc(a.title)}</b> ${a.active ? '' : '<span class="pl s-closed">مخفي</span>'}<br><small style="color:var(--mute)">${esc(a.summary)}</small></div>${own ? `<button class="ab o sm" data-a="${a.id}">تعديل</button>` : ''}</div>`).join('')}</div>
      <div class="cd"><h3>المحامون ${own ? '<button class="ab g sm" id="na">+ إضافة محامٍ</button>' : ''}</h3>${j.attorneys.length ? j.attorneys.map(a => `<div class="cnt"><div style="flex:1"><b>${esc(a.name)}</b> · ${esc(a.title)} ${a.active ? '' : '<span class="pl s-closed">مخفي</span>'}<br><small style="color:var(--mute)">${esc(a.focus)}</small></div>${own ? `<button class="ab o sm" data-t="${a.id}">تعديل</button>` : ''}</div>`).join('') : '<div class="empty">لا يوجد محامون. أضف أول محامٍ ليظهر قسم الفريق في الموقع.</div>'}</div>`;
    $$('[data-a]').forEach(b => b.onclick = () => editArea(j.areas.find(x => x.id == b.dataset.a)));
    $$('[data-t]').forEach(b => b.onclick = () => editAtty(j.attorneys.find(x => x.id == b.dataset.t)));
    const na = $('#na'); if (na) na.onclick = () => editAtty(null);
  }
  function editArea(a) {
    const m = modal(`<h3 style="margin-top:0;font-size:24px">تعديل مجال العمل</h3><div class="fld"><label>العنوان</label><input id="t" maxlength="80" value="${esc(a.title)}"></div><div class="fld"><label>سطر التعريف</label><input id="s" maxlength="220" value="${esc(a.summary)}"></div><div class="fld"><label>الشرح</label><textarea id="b" rows="4" maxlength="1200">${esc(a.body)}</textarea></div><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="v" ${a.active ? 'checked' : ''} style="width:auto"> ظاهر في الموقع</label><div class="acts"><button class="ab g" id="y">حفظ</button><button class="ab o" id="n">إلغاء</button></div>`);
    $('#n', m).onclick = () => m.close(false); $('#y', m).onclick = () => wrap(async () => { await api('/admin/areas/' + a.id, 'POST', { title: $('#t', m).value, summary: $('#s', m).value, body: $('#b', m).value, active: $('#v', m).checked }); m.close(true); toast('تم الحفظ'); shell(); });
  }
  function editAtty(a) {
    a = a || { name: '', title: '', focus: '', bio: '', active: 1 };
    const m = modal(`<h3 style="margin-top:0;font-size:24px">${a.id ? 'تعديل محامٍ' : 'إضافة محامٍ'}</h3><div class="row2"><div class="fld"><label>الاسم</label><input id="n1" maxlength="60" value="${esc(a.name)}"></div><div class="fld"><label>المسمى</label><input id="n2" maxlength="40" value="${esc(a.title)}"></div></div><div class="fld"><label>التخصص</label><input id="n3" maxlength="60" value="${esc(a.focus)}"></div><div class="fld"><label>نبذة قصيرة</label><textarea id="n4" rows="3" maxlength="400">${esc(a.bio)}</textarea></div>${a.id ? `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="v" ${a.active ? 'checked' : ''} style="width:auto"> ظاهر في الموقع</label>` : ''}<div class="acts"><button class="ab g" id="y">حفظ</button><button class="ab o" id="n">إلغاء</button></div>`);
    $('#n', m).onclick = () => m.close(false); $('#y', m).onclick = () => wrap(async () => { const b = { name: $('#n1', m).value, title: $('#n2', m).value, focus: $('#n3', m).value, bio: $('#n4', m).value }; if (a.id) { b.active = $('#v', m).checked; await api('/admin/attorneys/' + a.id, 'POST', b); } else await api('/admin/attorneys', 'POST', b); m.close(true); toast('تم الحفظ'); shell(); });
  }
  async function team() {
    const j = await api('/admin/users');
    $('#mn').innerHTML = head('الفريق', 'حسابات موظفي المكتب', '<button class="ab g" id="nu">+ إضافة موظف</button>') + `<div class="cd" style="padding:0"><table class="tb"><thead><tr><th>الاسم</th><th>المستخدم</th><th>الدور</th><th>الحالة</th><th></th></tr></thead><tbody>${j.users.map(u => `<tr style="cursor:default"><td><b>${esc(u.name)}</b></td><td><span class="mono">${esc(u.username)}</span></td><td>${u.role === 'owner' ? 'مالك' : 'موظف'}</td><td>${u.active ? pill('scheduled', 'نشط') : pill('closed', 'معطّل')}</td><td>${u.id !== ME.id ? `<button class="ab o sm" data-u="${u.id}" data-on="${u.active ? 0 : 1}">${u.active ? 'تعطيل' : 'تفعيل'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-u]').forEach(b => b.onclick = () => wrap(async () => { if (b.dataset.on === '0' && !(await ask('تعطيل الحساب', 'سيُسجَّل خروج الموظف فورًا ولن يستطيع الدخول.', 'تعطيل', true))) return; await api('/admin/users/' + b.dataset.u + '/active', 'POST', { active: b.dataset.on === '1' }); toast('تم'); team(); }));
    $('#nu').onclick = () => { const m = modal(`<h3 style="margin-top:0;font-size:24px">موظف جديد</h3><div class="fld"><label>الاسم</label><input id="a1" maxlength="60"></div><div class="fld"><label>اسم المستخدم</label><input id="a2" dir="ltr" maxlength="40"></div><div class="fld"><label>كلمة المرور (10 أحرف على الأقل)</label><input id="a3" type="password" autocomplete="new-password"></div><div class="acts"><button class="ab g" id="y">إضافة</button><button class="ab o" id="n">إلغاء</button></div>`); $('#n', m).onclick = () => m.close(false); $('#y', m).onclick = () => wrap(async () => { await api('/admin/users', 'POST', { name: $('#a1', m).value, username: $('#a2', m).value, password: $('#a3', m).value }); m.close(true); toast('تمت الإضافة'); team(); }); };
  }
  
  async function audit() {
    const j = await api('/admin/audit');
    $('#mn').innerHTML = head('السجل', 'آخر 100 إجراء في اللوحة') + `<div class="cd" style="padding:0"><table class="tb"><thead><tr><th>الوقت</th><th>المستخدم</th><th>الإجراء</th><th>تفاصيل</th></tr></thead><tbody>${j.rows.map(r => `<tr style="cursor:default"><td>${esc(fdt(r.at))}</td><td><span class="mono">${esc(r.who)}</span></td><td>${esc(r.what)}</td><td>${esc(r.detail)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  async function set() {
    $('#mn').innerHTML = head('الإعدادات', 'حسابك والتصدير') + `<div class="cols"><div class="cd"><h3>تغيير كلمة المرور</h3><form id="pf"><div class="fld"><label>الحالية</label><input name="current" type="password" autocomplete="current-password" required></div><div class="fld"><label>الجديدة (10 أحرف على الأقل)</label><input name="next" type="password" autocomplete="new-password" required></div><button class="ab g" type="submit">تغيير</button></form></div><div class="cd"><h3>تصدير</h3><p>ملف Excel بكل الطلبات. النصوص التي تبدأ برموز الصيغ تُحفظ كنص عادي.</p><a class="ab g" href="/api/admin/export.xlsx" style="display:inline-block">تصدير الطلبات Excel</a></div></div>`;
    $('#pf').onsubmit = e => { e.preventDefault(); wrap(async () => { await api('/admin/password', 'POST', Object.fromEntries(new FormData(e.target))); e.target.reset(); toast('تم تغيير كلمة المرور'); }); };
  }
  boot();
})();
