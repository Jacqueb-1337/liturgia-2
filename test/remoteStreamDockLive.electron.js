const {app}=require('electron'),WS=require('ws'),assert=require('assert');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<100;i++){if(await fn())return;await delay(150);}throw Error('Timed out');}
let started=false;
app.on('browser-window-created',(_e,win)=>win.webContents.on('did-finish-load',async()=>{
 if(started||!win.webContents.getURL().endsWith('/index.html'))return;started=true;
 const run=js=>win.webContents.executeJavaScript(js);let ws;
 try{
 await until(()=>run("!!document.querySelector('#remote-stream-dock')"));
 await until(async()=>{try{return (await fetch('http://127.0.0.1:39848/discover')).ok}catch{return false}});
 assert(await run("document.querySelector('#remote-stream-dock').hidden"));
 ws=new WS('ws://127.0.0.1:39847');
 await new Promise((resolve,reject)=>{ws.on('open',()=>ws.send(JSON.stringify({type:'PAIR_REQUEST',clientType:'browser',deviceId:'dock-test-local',deviceName:'Dock verification'})));ws.on('message',b=>{if(JSON.parse(b).type==='AUTHENTICATED')resolve()});ws.on('error',reject);setTimeout(()=>reject(Error('Auth timeout')),5000).unref()});
 await until(()=>run("!document.querySelector('#remote-stream-dock').hidden"));
 await delay(700);await run("document.querySelector('#remote-stream-dock').click()");
 await delay(650);await run("document.querySelector('[data-next=stream]').click()");
 await until(()=>run("!!document.querySelector('[data-next=scenes]')"));
 console.log('LIVE dock:',await run("document.querySelector('#remote-stream-menu').innerText"));
 await run("document.querySelector('[data-next=scenes]').click()");
 await until(()=>run("document.querySelectorAll('.remote-dock-page').length===1&&document.querySelector('.remote-dock-page').dataset.page==='scenes'"));
 console.log('LIVE scenes:',await run("document.querySelector('.remote-dock-page').innerText"));
 assert(await run("document.querySelectorAll('.remote-dock-page button').length>=5"));
 await run("document.querySelector('.remote-dock-page header button').click()");
 await until(()=>run("document.querySelectorAll('.remote-dock-page').length===1&&document.querySelector('.remote-dock-page').dataset.page==='stream'"));
 await run("document.querySelector('[data-next=mixer]').click()");
 await until(()=>run("document.querySelectorAll('.remote-dock-page input[type=range]').length===3"));
 console.log('LIVE mixer: 3 channels');
 ws.close();await until(()=>run("document.querySelector('#remote-stream-dock').hidden"));
 console.log('PASS live Worship/Stream dock, scenes, mixer and disconnect');app.exit(0);
 }catch(e){console.error(e);ws?.terminate();app.exit(1);}
}));
app.setAppPath(require('path').resolve(__dirname,'..'));require('../main.js');
