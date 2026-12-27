// Only documented public Firebase client configuration is bundled.
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";
const config = {apiKey:"AIzaSyA0NnXQeFnfGhHmecLEV8KJr-FM4SgQ9Pc",authDomain:"jbottsstudio-arcade.firebaseapp.com",projectId:"jbottsstudio-arcade",appId:"1:41793373839:web:cb9940032053c86d3212fa",messagingSenderId:"41793373839"};
if(location.hostname==='jbotts-astra.github.io')location.replace('https://jbottsstudio.com/arcade/daily-scratch/');
const auth=getAuth(initializeApp(config));
const provider=new GoogleAuthProvider();
const worker='https://jbotts-arcade.jbottsstudio.workers.dev';
const by=id=>document.getElementById(id),status=by('authStatus');
let activeUser=null,issuedDay=null,loading=false;
async function request(path,method='GET'){
 const user=auth.currentUser;if(!user)throw new Error('Sign in first.');
 const token=await user.getIdToken();
 const r=await fetch(worker+path,{method,headers:{Authorization:'Bearer '+token},credentials:'omit',cache:'no-store'});
 if(!r.ok)throw new Error('Daily tickets temporarily unavailable.');
 if(auth.currentUser!==user)throw new Error('Account changed.');
 return await r.json();
}
window.arcadeScratchApi=request;
function showTicket(ticket){issuedDay=ticket.day;window.dispatchEvent(new CustomEvent('arcade-ticket',{detail:ticket}));}
function resetPanel(){issuedDay=null;window.dispatchEvent(new Event('arcade-signed-out'))}
async function loadStatus(){
 if(loading||!activeUser)return;loading=true;
 by('getTicket').disabled=true;
 try{
  const data=await request('/daily/status');
  if(data.ticket){showTicket(data.ticket);status.textContent='';}
  else{resetPanel();by('getTicket').hidden=false;status.textContent='Your free ticket is ready.';}
 }catch{resetPanel();by('getTicket').hidden=false;status.textContent='Unable to connect. Try again in a moment.';}
 finally{loading=false;by('getTicket').disabled=false}
}
by('googleSignIn').addEventListener('click',async()=>{
 by('googleSignIn').disabled=true;status.textContent='Connecting to Google…';
 try{await signInWithPopup(auth,provider);}
 catch{status.textContent='Sign-in was not completed. Please try again.'}
 finally{by('googleSignIn').disabled=false}
});
by('signOut').addEventListener('click',()=>signOut(auth));
by('getTicket').addEventListener('click',async()=>{
 if(loading||!activeUser)return;loading=true;by('getTicket').disabled=true;status.textContent='Creating your daily ticket…';
 try{const data=await request('/daily/claim','POST');if(!data.ticket)throw Error('No ticket');showTicket(data.ticket)}
 catch{status.textContent='Ticket unavailable. Please try again.'}
 finally{loading=false;by('getTicket').disabled=false}
});
onAuthStateChanged(auth,user=>{
 activeUser=user;resetPanel();
 by('googleSignIn').hidden=!!user;by('signOut').hidden=!user;by('getTicket').hidden=true;
 if(user){status.textContent='Checking your daily ticket…';void loadStatus()}
 else status.textContent='Sign in to claim one free ticket per account per UTC day.';
});
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&activeUser&&issuedDay&&issuedDay!==new Date().toISOString().slice(0,10))void loadStatus()
});
setInterval(()=>{if(activeUser&&issuedDay&&issuedDay!==new Date().toISOString().slice(0,10)&&!document.hidden)void loadStatus()},30000);
