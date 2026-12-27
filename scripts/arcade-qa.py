import contextlib, json, os, threading
from datetime import datetime,timezone
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
from functools import partial
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(Path('public').resolve())))
threading.Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_port}/arcade/'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME_BIN'),args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':820},has_touch=True,device_scale_factor=1)
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(url)
 assert page.get_by_text('Take a break.').is_visible()
 page.goto(url+'blackjack/')
 assert page.locator('#bjRoom').is_visible() and not page.locator('#lobby').is_visible() and not page.locator('#wheelRoom').is_visible()
 page.locator('#deal').click()
 if page.locator('#hit').is_enabled():page.locator('#hit').click()
 if page.locator('#stand').is_enabled():page.locator('#stand').click()
 old=page.evaluate("localStorage.getItem('jbs.arcade.v1.bj')")
 assert old
 page.reload()
 assert page.evaluate("localStorage.getItem('jbs.arcade.v1.bj')")==old
 page.screenshot(path='arcade-blackjack.png')
 page.goto(url+'prize-wheel/')
 assert page.locator('#wheelRoom').is_visible() and not page.locator('#bjRoom').is_visible()
 page.locator('#spin').click()
 page.wait_for_timeout(1850)
 assert page.evaluate("localStorage.getItem('jbs.arcade.v1.wheel')")
 page.screenshot(path='arcade-wheel.png')
 # Intercept SDK and API: local UI integration only, not actual Google sign-in.
 page.route('https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js',lambda r:r.fulfill(content_type='application/javascript',body='export const initializeApp=x=>x;'))
 sdk="""let cb;const user={getIdToken:async()=> 'synthetic-ui-test'};const a={currentUser:null};export const getAuth=()=>a;export class GoogleAuthProvider{};export function onAuthStateChanged(auth,fn){cb=fn;fn(localStorage.getItem('qa-user')?(a.currentUser=user):null)};export async function signInWithPopup(){localStorage.setItem('qa-user','1');a.currentUser=user;cb(user)};export async function signOut(){localStorage.removeItem('qa-user');a.currentUser=null;cb(null)};"""
 page.route('https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js',lambda r:r.fulfill(content_type='application/javascript',body=sdk))
 t={'day':datetime.now(timezone.utc).date().isoformat(),'claimId':'qa-ticket','prize':{'kind':'cash','amount':5000},'grid':['cash','Stone','Coal','cash','rare','Copper','cash','jackpot','Stone'],'claimed':False,'doubled':False,'open':[False]*9}
 issued=False;claims=0;reveals=0
 def api(route):
  global issued,claims,reveals
  if route.request.method=='OPTIONS':
   route.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization','Access-Control-Allow-Methods':'GET, POST, OPTIONS'});return
  path=route.request.url.split('.dev')[-1]
  if path=='/daily/claim':issued=True;claims+=1
  if path=='/daily/reveal':t['claimed']=True;t['open']=[True]*9;reveals+=1
  route.fulfill(status=200,content_type='application/json',headers={'Access-Control-Allow-Origin':'*'},body=json.dumps({'ticket':t if issued else None,'day':t['day']}))
 page.route('https://jbotts-arcade.jbottsstudio.workers.dev/**',api)
 page.goto(url+'daily-scratch/')
 page.locator('#googleSignIn').click()
 page.locator('#getTicket').click()
 page.locator('#ticketZone').wait_for(state='visible')
 assert page.locator('#grid .cell').count()==9
 page.locator('#reveal').click()
 page.wait_for_timeout(1700)
 assert page.locator('#ticketState').inner_text()=='Prize recorded',page.locator('#ticketState').inner_text()
 page.reload();page.locator('#ticketZone').wait_for(state='visible')
 assert page.locator('#ticketState').inner_text()=='Prize recorded'
 assert claims==1 and reveals==1,(claims,reveals)
 page.screenshot(path='arcade-scratch.png')
 page.locator('#signOut').click()
 assert page.locator('#googleSignIn').is_visible()
 print('PASS: separate pages, blackjack deal/stand/save, wheel spin/save, scratch sign-in/claim/reveal/reload/sign-out using mock SDK/worker',errors)
 assert not errors,errors
 b.close()
srv.shutdown()
