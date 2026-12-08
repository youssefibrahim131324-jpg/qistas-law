import json, subprocess, time, base64, urllib.request, websocket, sys
class Chrome:
    def __init__(s, port=9333, w=1440, h=900):
        s.p = subprocess.Popen(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',f'--remote-debugging-port={port}',f'--window-size={w},{h}','about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        for _ in range(50):
            try:
                t=json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json')); break
            except Exception: time.sleep(.2)
        pg=[x for x in t if x['type']=='page'][0]
        s.ws=websocket.create_connection(pg['webSocketDebuggerUrl'],timeout=30); s.i=0
        s.send('Page.enable'); s.set(w,h)
    def send(s,m,**p):
        s.i+=1; s.ws.send(json.dumps({'id':s.i,'method':m,'params':p}))
        while True:
            r=json.loads(s.ws.recv())
            if r.get('id')==s.i: return r.get('result',{})
    def set(s,w,h,mobile=False): s.send('Emulation.setDeviceMetricsOverride',width=w,height=h,deviceScaleFactor=1,mobile=mobile)
    def go(s,u,wait=1.2): s.send('Page.navigate',url=u); time.sleep(wait)
    def js(s,e):
        r=s.send('Runtime.evaluate',expression=e,awaitPromise=True,returnByValue=True)
        if 'exceptionDetails' in r: print('JSERR',r['exceptionDetails'].get('text'),r['exceptionDetails'].get('exception',{}).get('description','')[:200])
        return r.get('result',{}).get('value')
    def shot(s,path,full=False):
        if full:
            h=s.js('document.documentElement.scrollHeight'); w=s.js('innerWidth'); s.set(w,min(h,2600))
            time.sleep(.3)
        d=s.send('Page.captureScreenshot',format='png'); open(path,'wb').write(base64.b64decode(d['data']))
    def close(s): s.p.terminate()
