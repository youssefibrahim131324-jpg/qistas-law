(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const nf = n => Number(n).toLocaleString('ar-EG');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // القائمة على الموبايل
  const bg = $('#bg'); if (bg) bg.onclick = () => { const o = $('#nav').classList.toggle('open'); bg.setAttribute('aria-expanded', o); };
  $$('#nav a').forEach(a => a.addEventListener('click', () => $('#nav').classList.remove('open')));
  // ظهور تدريجي
  const els = $$('.story-in,.side,.idx li,.cp-head,.cp-box,.steps li,.atty,.faq-g>*,.req-t,.rform,.apage-g>*,.spage-g');
  els.forEach(e => e.classList.add('rv'));
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion:reduce)').matches) { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .1 }); els.forEach((e, i) => { e.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(e); }); } else els.forEach(e => e.classList.add('in'));
  // صورة المجال عند المرور
  const peek = $('#peek img'), ptag = $('#peek-tag');
  if (peek) $$('.idx a').forEach(a => a.addEventListener('mouseenter', () => { const s = '/img/' + a.dataset.img + '.jpg'; if (ptag) ptag.textContent = a.querySelector('h3').textContent; if (!peek.src.endsWith(s)) { peek.style.opacity = 0; setTimeout(() => { peek.src = s; peek.style.opacity = 1; }, 180); } }));
  // ميلان الملف مع المؤشر
  const dos = $('#dossier');
  if (dos && matchMedia('(pointer:fine)').matches) {
    const hero = $('.hero');
    hero.addEventListener('mousemove', e => { const r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; dos.style.transform = `rotate(${-1.2 + x * 2.4}deg) translate(${x * -10}px,${y * -8}px)`; });
    hero.addEventListener('mouseleave', () => dos.style.transform = '');
  }
  // ---------- بيانات البوصلة والمعالج (توجيه عام، ليست استشارة قانونية) ----------
  const CMP = {
    family: { name: 'الأسرة والأحوال الشخصية', qs: [
      { q: 'ما أقرب وصف لموضوعك؟', o: ['زواج أو طلاق', 'نفقة أو حضانة', 'ميراث وتركة'] },
      { q: 'هل يوجد اتفاق ودّي بين الطرفين حاليًا؟', o: ['نعم، تقريبًا', 'لا، يوجد خلاف', 'لا أعرف بعد'] },
      { q: 'هل الموضوع مطروح أمام جهة رسمية الآن؟', o: ['لا بعد', 'نعم، إجراءات قائمة', 'لست متأكدًا'] }],
      res: ['موضوعات الأسرة تحتاج هدوءًا وخصوصية قبل أي شيء', 'الجلسة الأولى تسمع قصتك كاملة وترتّب معك الصورة: ما الممكن وديًا وما قد يحتاج إجراءات رسمية. لا تتخذ خطوة أو توقّع ورقة قبل أن تفهم موقفك.', ['أي عقود أو أوراق رسمية تخص الموضوع', 'قائمة بأسئلتك مكتوبة مسبقًا', 'مواعيد أو مراسلات مهمة إن وجدت']] },
    commercial: { name: 'التجاري والشركات', qs: [
      { q: 'ما طبيعة موضوعك؟', o: ['تأسيس شركة أو نشاط', 'عقد أو شراكة', 'نزاع تجاري قائم'] },
      { q: 'هل العقد أو الاتفاق مكتوب؟', o: ['نعم، مكتوب', 'شفهي أو مراسلات', 'مزيج من الاثنين'] },
      { q: 'ما الذي تريده من الجلسة الأولى؟', o: ['مراجعة قبل التوقيع', 'فهم موقفي في نزاع', 'خطة عمل واضحة'] }],
      res: ['في المواضيع التجارية، الورقة المكتوبة جيدًا تساوي نصف الطريق', 'راجع أي عقد قبل التوقيع، واحتفظ بكل المراسلات. في الجلسة الأولى نقرأ الأوراق معك ونقول لك بوضوح أين تقف وما خياراتك.', ['العقود والمراسلات المتعلقة بالموضوع', 'مستندات النشاط أو الشركة إن وجدت', 'تسلسل زمني مكتوب للأحداث']] },
    realestate: { name: 'العقارات والتسجيل', qs: [
      { q: 'ما أقرب وصف لموضوعك؟', o: ['شراء أو بيع عقار', 'إيجار ونزاع عليه', 'تسجيل وملكية'] },
      { q: 'هل الأوراق والمستندات متوفرة لديك؟', o: ['نعم، أغلبها', 'بعضها فقط', 'لا أعرف ما المطلوب'] },
      { q: 'هل هناك طرف آخر في النزاع؟', o: ['لا يوجد نزاع', 'نعم، ونتحاور', 'نعم، والخلاف متصاعد'] }],
      res: ['في العقارات، فحص الأوراق قبل أي توقيع هو الخطوة التي توفر عليك أطول النزاعات', 'أحضر كل ما يخص العقار من عقود وإيصالات. في الجلسة الأولى نراجع سلامة الأوراق ونشرح لك الخطوات المناسبة لحالتك.', ['عقود الملكية أو الإيجار والإيصالات', 'أي مراسلات مع الطرف الآخر', 'صور أو بيانات العقار الأساسية']] },
    labor: { name: 'العمل والتأمينات', qs: [
      { q: 'هل أنت العامل أم صاحب العمل؟', o: ['العامل', 'صاحب العمل', 'استفسار عام'] },
      { q: 'ما طبيعة الموضوع؟', o: ['إنهاء خدمة أو استقالة', 'مستحقات متأخرة', 'عقد أو لائحة عمل'] },
      { q: 'هل لديك عقد مكتوب أو إثبات للعلاقة؟', o: ['نعم', 'لا', 'جزئيًا'] }],
      res: ['قضايا العمل تبدأ من الورق: عقدك ومراسلاتك وكشوفك هي أساس موقفك', 'اجمع ما يثبت علاقة العمل والمستحقات. في الجلسة الأولى نراجع أوراقك ونوضح لك الخيارات المتاحة وخطوات كل منها.', ['عقد العمل أو ما يثبت العلاقة', 'كشوف المرتبات أو الحوالات', 'أي خطابات أو قرارات رسمية']] },
    criminal: { name: 'الجنائي', qs: [
      { q: 'ما صفتك في الموضوع؟', o: ['مجني عليه / مبلّغ', 'متهم أو مشتبه به', 'أسرة أحد الطرفين'] },
      { q: 'أين وصل الموضوع الآن؟', o: ['بلاغ أو محضر فقط', 'تحقيقات قائمة', 'قضية منظورة'] },
      { q: 'هل لديك محامٍ يتابع حاليًا؟', o: ['لا', 'نعم وأريد رأيًا آخر', 'كانت هناك متابعة وتوقفت'] }],
      res: ['في المواضيع الجنائية، أول ما تحتاجه معرفة موقفك القانوني بالضبط قبل أي تصريح أو إجراء', 'لا تدلِ بأقوال أو توقّع أوراقًا دون مشورة. الجلسة الأولى تشرح لك الموقف والخطوات بسرية تامة.', ['صور المحاضر أو الإخطارات إن وجدت', 'أسماء وبيانات الأطراف كما تعرفها', 'تسلسل زمني مكتوب للأحداث']] },
    contracts: { name: 'العقود والإنذارات', qs: [
      { q: 'ما الذي تحتاجه؟', o: ['صياغة عقد جديد', 'مراجعة عقد موجود', 'إرسال إنذار رسمي'] },
      { q: 'هل الطرف الآخر معروف ومحدد؟', o: ['نعم', 'لا بعد', 'أكثر من طرف'] },
      { q: 'هل هناك موعد أو التزام قريب؟', o: ['نعم، قريب', 'لا يوجد', 'لست متأكدًا'] }],
      res: ['عقد مكتوب جيدًا يوفر عليك نزاعًا كاملًا، وإنذار مصاغ صحيحًا يحفظ حقك قبل أي خصومة', 'أحضر مسودات العقود والمراسلات. في الجلسة الأولى نحدد ما الذي يجب أن يقوله العقد ليحميك أنت تحديدًا.', ['مسودة العقد أو المراسلات', 'بيانات الطرف الآخر', 'ما تريد أن يضمنه العقد لك مكتوبًا']] }
  };
  const resHtml = (slug, ans) => { const c = CMP[slug]; if (!c) return ''; return `<h4>${esc(c.res[0])}</h4><p>${esc(c.res[1])}</p><b style="color:var(--green)">ماذا تحضر عادةً للجلسة الأولى:</b><ul>${c.res[2].map(x => `<li>${esc(x)}</li>`).join('')}</ul><small>هذا توجيه عام لترتيب أفكارك، وليس رأيًا قانونيًا في موضوعك؛ التقييم يكون في الجلسة بعد مراجعة أوراقك.</small>`; };
  const qHtml = (slug, prefix) => { const c = CMP[slug]; return c.qs.map((x, i) => `<div class="qq" data-q="${prefix}-${i}"><p>${esc(x.q)}</p><div class="opts">${x.o.map(o => `<button type="button" data-a="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`).join(''); };
  // البوصلة
  const cp1 = $('#cp-s1'), cp2 = $('#cp-s2'), cpr = $('#cp-res'), cpq = $('#cp-q');
  if (cp1) {
    let slug = null; const ans = {};
    cp1.addEventListener('click', e => { const b = e.target.closest('.cchip'); if (!b) return; slug = b.dataset.slug; Object.keys(ans).forEach(k => delete ans[k]); $$('.cchip', cp1).forEach(x => x.classList.toggle('on', x === b)); $('#cp-qt').textContent = '٢ — ' + CMP[slug].name; cpq.innerHTML = qHtml(slug, 'cp') + '<button type="button" class="btn gold" id="cp-go" disabled>أظهر التوجيه</button>'; cp1.hidden = true; cpr.hidden = true; cpr.innerHTML = ''; cp2.hidden = false; cp2.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
    cpq.addEventListener('click', e => { const b = e.target.closest('.opts button'); if (!b) return; const qq = b.closest('.qq'); $$('button', qq).forEach(x => x.classList.toggle('on', x === b)); ans[qq.dataset.q] = b.dataset.a; const go = $('#cp-go'); if (go) go.disabled = Object.keys(ans).length < CMP[slug].qs.length; if (e.target.id === 'cp-go') return; });
    cpq.addEventListener('click', e => { if (e.target.id !== 'cp-go' || e.target.disabled) return; cpr.innerHTML = resHtml(slug, ans) + `<a class="btn gold" href="/?area=${$('[data-slug="' + slug + '"]')?.dataset.id || ''}#request">أكمل بفتح ملف في هذا المجال</a>`; cpr.hidden = false; cpr.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
    $('#cp-back').onclick = () => { cp2.hidden = true; cpr.hidden = true; cp1.hidden = false; };
  }
  // ---------- معالج الطلب ----------
  const f = $('#rf');
  if (f) {
    const steps = $$('.wz-step', f), tabs = $$('.wz-tab', f), prev = $('#wz-prev'), next = $('#wz-next'), sub = $('#rs');
    let cur = 1, summaryTouched = false; const wzAns = {}; let wzSlug = null;
    const show = n => { cur = Math.min(3, Math.max(1, n)); steps.forEach(s => s.hidden = +s.dataset.step !== cur); tabs.forEach(t => t.classList.toggle('on', +t.dataset.go <= cur)); prev.hidden = cur === 1; next.hidden = cur === 3; sub.hidden = cur !== 3; if (cur === 3) buildRev(); err(''); };
    const err = m => { const e = $('#re'); e.textContent = m; e.style.display = m ? 'block' : 'none'; if (m) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
    const areaName = () => f.area_id.selectedOptions[0]?.textContent || '';
    const setArea = (id, slug) => { f.area_id.value = id || ''; wzSlug = slug || null; Object.keys(wzAns).forEach(k => delete wzAns[k]); $$('#wz-areas .cchip').forEach(x => x.classList.toggle('on', x.dataset.id == id && id)); const h = $('#wz-ahint'); const c = slug && CMP[slug]; if (c) { h.textContent = c.name + ': ' + c.res[0]; h.classList.add('on'); } else h.classList.remove('on'); const q = $('#wz-q'); q.innerHTML = c ? qHtml(slug, 'wz') : '<p style="color:var(--mute)">اختر المجال أولًا من الخطوة السابقة لعرض أسئلة موجهة لموضوعك.</p>'; };
    f.area_id.addEventListener('change', () => { const o = f.area_id.selectedOptions[0]; const chip = $$('#wz-areas .cchip').find(x => x.dataset.id === f.area_id.value); setArea(f.area_id.value, chip ? chip.dataset.slug : null); });
    $('#wz-areas').addEventListener('click', e => { const b = e.target.closest('.cchip'); if (!b) return; setArea(b.dataset.id, b.dataset.slug); });
    $('#wz-q').addEventListener('click', e => { const b = e.target.closest('.opts button'); if (!b) return; const qq = b.closest('.qq'); $$('button', qq).forEach(x => x.classList.toggle('on', x === b)); wzAns[qq.dataset.q] = { q: $('p', qq).textContent, a: b.dataset.a }; if (!summaryTouched) { const c = CMP[wzSlug]; const lines = Object.values(wzAns).map(x => x.q + ' ' + x.a); f.summary.value = (c ? 'موضوع ' + c.name + '.\n' : '') + lines.join('\n'); f.summary.dispatchEvent(new Event('input', { bubbles: true })); } });
    f.summary.addEventListener('input', () => { summaryTouched = true; $('#cnt').textContent = nf(f.summary.value.length) + ' / ' + nf(1200); });
    const validStep = n => { if (n === 1 && !f.area_id.value) return 'اختر نوع الموضوع أولًا'; if (n === 2 && f.summary.value.trim().length < 15) return 'اشرح موضوعك في ١٥ حرفًا على الأقل'; return ''; };
    next.onclick = () => { const m = validStep(cur); if (m) return err(m); show(cur + 1); f.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    prev.onclick = () => show(cur - 1);
    tabs.forEach(t => t.onclick = () => { const n = +t.dataset.go; if (n <= cur) return show(n); for (let i = cur; i < n; i++) { const m = validStep(i); if (m) return err(m); } show(n); });
    const buildRev = () => { const r = $('#rev'); const bits = [['المجال', areaName()], ['الاسم', f.name.value.trim()], ['الموبايل', f.phone.value.trim()], ['الوقت المفضل', [f.pref_day.value, f.pref_period.value].filter(Boolean).join(' ') || 'بدون تفضيل']].filter(x => x[1]); r.innerHTML = '<b>مراجعة سريعة قبل الإرسال:</b><br>' + bits.map(x => esc(x[0]) + ': ' + esc(x[1])).join(' · '); r.hidden = false; };
    const q0 = new URLSearchParams(location.search).get('area'); if (q0 && f.area_id.querySelector(`option[value="${CSS.escape(q0)}"]`)) { const chip = $$('#wz-areas .cchip').find(x => x.dataset.id === q0); setArea(q0, chip ? chip.dataset.slug : null); }
    let busy = false;
    f.addEventListener('submit', async e => {
      e.preventDefault(); if (busy) return; err('');
      const d = Object.fromEntries(new FormData(f)); d.consent = f.consent.checked;
      busy = true; sub.disabled = true; sub.textContent = 'جارٍ الإرسال...';
      try {
        const r = await fetch('/api/request', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) }); const j = await r.json(); if (!r.ok) throw new Error(j.error || 'تعذر الإرسال');
        $('#ref').textContent = j.ref; $('#stl').href = '/status?ref=' + encodeURIComponent(j.ref); f.hidden = true; $('#done').hidden = false; $('#done').scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch (x) { err(x.message); if (x.message.includes('قضية') || x.message.includes('الموضوع')) show(1); } finally { busy = false; sub.disabled = false; sub.textContent = 'إرسال الطلب'; }
    });
    const cpb = $('#ref-copy'); if (cpb) cpb.onclick = async () => { try { await navigator.clipboard.writeText($('#ref').textContent); cpb.textContent = 'تم النسخ ✓'; setTimeout(() => cpb.textContent = 'نسخ الرقم', 1800); } catch { } };
    show(1);
  }
  // ---------- صفحة المتابعة ----------
  const sf = $('#sf');
  if (sf) {
    const out = $('#sr'), flow = ['new', 'contacted', 'proposed', 'scheduled'], lab = { new: 'فُتح الملف واستلمنا الطلب', contacted: 'راجعنا الطلب واتصلنا بك', proposed: 'اقترحنا موعدًا', scheduled: 'موعد متفق عليه' };
    async function look(code) {
      out.innerHTML = '';
      try {
        const r = await fetch('/api/request/' + encodeURIComponent(code.trim())); const j = await r.json(); if (!r.ok) throw new Error(j.error);
        const idx = flow.indexOf(j.status), closed = j.status === 'closed' || j.status === 'declined';
        out.innerHTML = `<div class="sres"><h3>حالة الملف: ${esc(j.status_ar)}</h3>${j.status === 'declined' ? '<p>تعذر على المكتب قبول هذا الطلب. يمكنك الرجوع إلى نقابة المحامين أو مكتب آخر.</p>' : ''}${!closed ? `<ul class="track">${flow.map((s, i) => `<li class="${i <= idx ? 'on' : ''}">${lab[s]}</li>`).join('')}</ul>` : '<p>أُغلق هذا الملف.</p>'}${j.proposed && !closed ? `<div class="pbox"><b>الموعد المقترح من المكتب:</b> ${esc(j.proposed)}<br><small>لا يُعتبر مؤكدًا قبل اتفاقك معنا هاتفيًا.</small></div>` : ''}${j.pref_day || j.pref_period ? `<p style="color:var(--mute);font-size:15px;margin-top:14px">تفضيلك: ${esc([j.pref_day, j.pref_period].filter(Boolean).join(' '))}</p>` : ''}</div>`;
      } catch (x) { out.innerHTML = `<div class="err" style="display:block">${esc(x.message)}</div>`; }
    }
    sf.addEventListener('submit', e => { e.preventDefault(); const c = $('#sc').value.trim(); if (c) { history.replaceState({}, '', '/status?ref=' + encodeURIComponent(c)); look(c); } });
    const p = new URLSearchParams(location.search).get('ref'); if (p) { $('#sc').value = p; look(p); }
  }
})();
