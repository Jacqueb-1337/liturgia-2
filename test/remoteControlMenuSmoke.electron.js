const {app,BrowserWindow}=require('electron');const path=require('path'),assert=require('assert');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:true,webPreferences:{nodeIntegration:true,contextIsolation:false,backgroundThrottling:false}});
 await win.loadURL('data:text/html,<body></body>');
 await win.webContents.insertCSS(require('fs').readFileSync(path.resolve(__dirname,'../operator-notifications.css'),'utf8')+require('fs').readFileSync(path.resolve(__dirname,'../remote-dock.css'),'utf8'));const modulePath=path.resolve(__dirname,'../lib/remoteControlMenu.js');
 const run=js=>win.webContents.executeJavaScript(js);
 await run("window.calls=[];window.mode='liturgia';window.ipc={on(){},send(){},async invoke(cmd,arg){calls.push([cmd,arg]);if(cmd==='load-settings')return {remote:{browserAccess:mode}};if(cmd==='remote-get-info')return {running:true,addresses:['192.168.1.1'],httpPort:39848};if(cmd==='remote-get-paired-devices')return [{id:'test',name:'Phone'}];if(cmd==='remote-set-access-mode')mode=arg;return true;}};require("+JSON.stringify(modulePath)+").createRemoteControl({doc:document,ipc,clipboard:{writeText(){}}});document.getElementById('remote-control-phone').click()");

 await delay(100);
 assert(await run("document.querySelector('#remote-control-phone').style.opacity==='0'"));
 await delay(600);
 assert(await run("Number(getComputedStyle(document.querySelector('#remote-control-menu')).zIndex)>Number(getComputedStyle(document.querySelector('#remote-control-launcher')).zIndex)"));
 assert(await run("Number(getComputedStyle(document.querySelector('#remote-control-menu')).zIndex)>1000"));
 assert(await run("!document.querySelector('#remote-control-menu').hidden&&document.querySelectorAll('.rc-page button').length===5"));
 await run("document.querySelector('[data-next=pair]').click()");await delay(650);
 assert(await run("document.querySelector('.rc-qr').src.startsWith('data:image/')"));
 await run("document.querySelector('.rc-heading button').click()");await delay(650);
 await run("document.querySelector('[data-next=auth]').click()");await delay(650);
 await run("document.querySelector('[data-mode=credentials]').click()");await delay(400);
 assert(await run("document.querySelector('[data-mode=credentials]').getAttribute('aria-checked')==='true'"));
 await run("document.querySelector('.rc-heading button').click()");await delay(650);
 await run("document.querySelector('[data-next=sessions]').click()");await delay(650);
 await run("document.querySelector('[data-next=device]').click()");await delay(650);
 await run("[...document.querySelectorAll('.rc-page button')].find(b=>b.textContent==='Revoke access').click()");await delay(650);
 assert(await run("calls.some(x=>x[0]==='remote-revoke-device'&&x[1]==='test')"));
 await run("document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));true");
 for(const ms of [50,80,80,80,80]){await delay(ms);assert(await run("(()=>{const b=document.querySelector('#remote-control-phone');return !document.querySelector('#remote-control-menu').hidden&&b.hasAttribute('data-morph-owned')&&getComputedStyle(b).visibility==='hidden'&&getComputedStyle(b).opacity==='0'})()"));}
 await delay(350);
 assert(await run("(()=>{const b=document.querySelector('#remote-control-phone');return !b.hasAttribute('data-morph-owned')&&getComputedStyle(b).visibility==='visible'&&getComputedStyle(b).opacity==='1'})()"));
 assert(await run("document.querySelector('#remote-control-menu').hidden"));
 console.log('PASS compact menu, QR, authentication, revoke, nested morph');app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});
