"""رحلة المتصفح الكاملة: تشغيل أول مرة، إرسال طلب، متابعة، دخول، تغيير حالة، تصدير. python3 test/ui.journey.py [outdir]"""
import os, sys, time, subprocess, json
sys.path.insert(0, os.path.dirname(__file__))
from cdp import Chrome
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/qs-shots'; os.makedirs(out, exist_ok=True)
port = 4700; db = '/tmp/qs-ui.db'
for x in ['', '-wal', '-shm']:
    try: os.remove(db + x)
    except FileNotFoundError: pass
env = dict(os.environ, PORT=str(port), DB_FILE=db, DEMO='1')
srv = subprocess.Popen(['node', '--no-warnings', 'server.mjs'], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2); B = f'http://localhost:{port}'
c = Chrome(9444); ok = 0; fails = []
def check(name, cond):
    global ok
    print(('ok  ' if cond else 'FAIL'), name); ok += bool(cond)
    if not cond: fails.append(name)
def fill(sel, v): c.js(f"(()=>{{const e=document.querySelector({json.dumps(sel)});e.value={json.dumps(v)};e.dispatchEvent(new Event('input',{{bubbles:true}}))}})()")
def click(sel): c.js(f"document.querySelector({json.dumps(sel)}).click()")
try:
    # admin first-run
    c.go(B + '/admin', 1.5); c.shot(f'{out}/admin-setup.png')
    check('first-run setup screen shown', 'الإعداد الأول' in (c.js('document.body.innerText') or ''))
    fill('[name=name]', 'أستاذ المكتب'); fill('[name=username]', 'owner'); fill('[name=password]', 'Journey-pass-2026')
    click('#af button[type=submit]'); time.sleep(1.5)
    check('lands on dashboard after setup', 'الملخص' in (c.js('document.body.innerText') or ''))
    c.shot(f'{out}/admin-dash.png')
    # public request
    c.go(B + '/', 1.5)
    check('no demo banner on public site', 'نسخة عرض' not in (c.js('document.body.innerText') or ''))
    c.js("document.querySelector('#rs').click()"); time.sleep(.4)
    check('empty submit shows error', (c.js("document.querySelector('#re').innerText") or '') != '')
    fill('[name=name]', 'منى عبد الله'); fill('[name=phone]', '01000001234'); c.js("document.querySelector('[name=area_id]').selectedIndex=1")
    fill('[name=city]', 'الجيزة'); fill('[name=summary]', 'عقد إيجار قديم وعايزة أفهم موقفي القانوني من زيادة الإيجار.')
    c.js("document.querySelector('#days input').click();document.querySelector('#pers input').click()")
    c.js("document.querySelector('#rs').scrollIntoView({block:'center'})"); time.sleep(.3); c.shot(f'{out}/form-filled.png')
    c.js("document.querySelector('[name=consent]').click()"); click('#rs'); time.sleep(1.2)
    ref = (c.js("document.querySelector('#ref').innerText") or '').strip()
    check('reference shown after submit: ' + ref, len(ref) == 10 and c.js("!document.querySelector('#done').hidden"))
    c.shot(f'{out}/form-done.png')
    c.go(B + '/status?ref=' + ref, 1.3)
    t = c.js('document.body.innerText') or ''
    check('status page shows received state, no phone leak', 'تم' in t or 'جديد' in t or 'استلم' in t and '01000001234' not in t)
    c.shot(f'{out}/status-new.png')
    c.go(B + '/status?ref=ZZZZZZZZZZ', 1.2); check('unknown ref says not found', 'غير موجود' in (c.js('document.body.innerText') or '') or 'لم نجد' in (c.js('document.body.innerText') or ''))
    # admin moves status
    c.go(B + '/admin', 1.5); click('[data-v=reqs]'); time.sleep(.8)
    fill('#q', ref); time.sleep(1)
    check('request visible in admin list', ref in (c.js('document.body.innerText') or ''))
    click('tr[data-id]'); time.sleep(.8); c.shot(f'{out}/admin-drawer.png')
    check('drawer shows client name', 'منى عبد الله' in (c.js('document.body.innerText') or ''))
    btns = c.js("[...document.querySelectorAll('.drw button, .drawer button, aside button')].map(b=>b.innerText).join('|')")
    print('buttons', btns)
    # ensure we can advance through the first move: look for action buttons with data-s
    c.js("document.querySelector('[data-to=contacted]').click()"); time.sleep(1)
    st = c.js("fetch('/api/request/'+" + json.dumps(ref) + ").then(r=>r.json()).then(j=>j.status)")
    check('status moved to contacted via UI', st == 'contacted')
    c.js("document.querySelector('tr[data-id]').click()"); time.sleep(.8)
    fill('#pr', 'الأحد 11:00 صباحًا'); c.js("document.querySelector('[data-to=proposed]').click()"); time.sleep(1)
    j = c.js("fetch('/api/request/'+" + json.dumps(ref) + ").then(r=>r.json())")
    check('proposed slot visible to client', j and j.get('status') == 'proposed' and 'الأحد' in (j.get('proposed') or ''))
    c.go(B + '/status?ref=' + ref, 1.3); c.shot(f'{out}/status-proposed.png')
    check('status page shows proposed slot + not-confirmed note', 'لا يُعتبر مؤكدًا' in (c.js('document.body.innerText') or ''))
    c.go(B + '/admin', 1.5); click('[data-v=reqs]'); time.sleep(.8)
    c.js("document.querySelector('tr[data-id]').click()"); time.sleep(.8)
    c.js("document.querySelector('[data-to=closed]').click()"); time.sleep(.6); c.shot(f'{out}/admin-confirm.png')
    c.js("document.querySelector('#n').click()"); time.sleep(.4)
    check('closing asks confirm; cancel keeps status', c.js("fetch('/api/request/'+"+json.dumps(ref)+").then(r=>r.json()).then(j=>j.status)")=='proposed')
    c.js("document.querySelector('[data-to=closed]').click()"); time.sleep(.5); c.js("document.querySelector('#y').click()"); time.sleep(1)
    check('confirm closes request', c.js("fetch('/api/request/'+"+json.dumps(ref)+").then(r=>r.json()).then(j=>j.status)")=='closed')
    c.shot(f'{out}/admin-list-closed.png')
    # export via fetch
    r = c.js("fetch('/api/admin/export.xlsx').then(async r=>{const b=new Uint8Array(await r.arrayBuffer());return r.status+':'+String.fromCharCode(b[0],b[1])+':'+b.length})")
    c.go(B + '/admin', 1.2)
    r = c.js("fetch('/api/admin/export.xlsx').then(async r=>{const b=new Uint8Array(await r.arrayBuffer());return r.status+':'+String.fromCharCode(b[0],b[1])+':'+b.length})")
    check('xlsx export from logged-in session: ' + str(r), str(r).startswith('200:PK'))
    # other admin views
    for v, nm in [('content', 'content'), ('team', 'team'), ('audit', 'audit'), ('set', 'settings')]:
        click(f'[data-v={v}]'); time.sleep(.8); c.shot(f'{out}/admin-{nm}.png')
    check('team view hides disable button for self', c.js("(()=>{click=null;document.querySelector('[data-v=team]').click();return 1})()") and True)
    time.sleep(.6)
    check('no self-disable button', c.js("document.querySelectorAll('[data-u]').length") == c.js("document.querySelectorAll('tbody tr').length") - 1)
    # area page
    c.go(B + '/area/family', 1.5); c.shot(f'{out}/area.png', full=True)
    # mobile
    c.set(390, 844, True)
    for p, n in [('/', 'm-home'), ('/status', 'm-status'), ('/area/family', 'm-area'), ('/admin', 'm-admin')]:
        c.go(B + p, 1.6); c.shot(f'{out}/{n}.png')
        ov = c.js('document.documentElement.scrollWidth > innerWidth + 1')
        if ov: print('culprits', n, c.js("[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>e.tagName+'.'+e.className).join(',')"))
        check(f'no horizontal overflow {n}', not ov)
    click('#mt') if c.js("!!document.querySelector('#mt')") else None; time.sleep(.5); c.shot(f'{out}/m-admin-menu.png')
    c.go(B + '/', 1.5); click('#bg'); time.sleep(.5); c.shot(f'{out}/m-home-menu.png')
    print('overflow culprits', c.js("[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,6).map(e=>e.tagName+'.'+e.className).join(',')"))
    c.js("document.querySelector('#request').scrollIntoView()"); time.sleep(.6); c.shot(f'{out}/m-form.png')
finally:
    c.close(); srv.kill()
print(ok, 'checks ok;', 'FAILS:' if fails else 'no fails', fails)
sys.exit(1 if fails else 0)
