const {app,BrowserWindow}=require('electron');
const fs=require('fs'),path=require('path'),http=require('http'),WS=require('ws'),assert=require('assert');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let server,wss;
const songs=[{index:0,title:'Test hymn',author:'',lyrics:[{section:'Verse',text:'First lyric\n\nSecond lyric\n\nThird lyric'}]}];
let lyricIndex=0;
const grants=Object.fromEntries(['presentation.view','presentation.goLiveSongs','presentation.goLiveVerses','verses.view','verses.select','songs.view','schedule.view','schedule.goLive','bible.view'].map(k=>[k,true]));
const permissions=Object.fromEntries(['live','verses','songs','schedule','bible'].map(k=>[k,'change']));
const state=()=>({songs:[{title:'Test hymn',songIndex:0,lyricIndex,section:'Verse',text:songs[0].lyrics[0].text.split(/\n\n+/)[lyricIndex]}],bible:[],allSongs:songs,preview:{songs:[],bible:[]},allScheduleItems:[],scheduling:{totalItems:0},presentationModes:{live:true},verseRefs:[],verseMeta:{bookNames:[],verseCounts:{}}});
const send=(ws,msg)=>ws.send(JSON.stringify(msg));
function broadcast(){for(const ws of wss.clients)if(ws.readyState===WS.OPEN)send(ws,{type:'STATE_UPDATE',event:'state',data:state()});}
async function main(){
 server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost').pathname;
 if(url==='/discover'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({wsPort:server.address().port,browserAccess:'credentials'}));}
 if(url==='/desktop-template.html'){res.setHeader('Content-Type','text/html');return res.end(read('index.html').replace(/<script\s+src="renderer\.js"><\/script>/i,''));}
 if(url==='/searchBox.js'){res.setHeader('Content-Type','application/javascript');return res.end('const module={exports:{}};\n'+read('searchBox.js'));}
 const file=url==='/'?'remote-browser.html':url.slice(1);
 if(!['remote-browser.html','remote-desktop.css','style.css','remote-web-manifest.json'].includes(file)){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html; charset=utf-8':'application/json');res.end(read(file));
 });
 wss=new WS.Server({server});
 wss.on('connection',ws=>ws.on('message',raw=>{const m=JSON.parse(raw);
 if(m.type==='PAIR_REQUEST')send(ws,{type:'AUTHENTICATED',grants,permissions,sessionToken:'test'});
 if(m.type==='PING')send(ws,{type:'PONG'});
 if(m.type==='COMMAND'){if(m.command==='NAVIGATE_LIVE_SLIDE'){lyricIndex=Math.max(0,Math.min(2,lyricIndex+m.data.direction));broadcast();}
 else if(m.command==='REQUEST_STATE')send(ws,{type:'STATE_UPDATE',event:'state',data:state()});
 send(ws,{type:'COMMAND_ACK',commandId:m.commandId});}
 }));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 const phone=new BrowserWindow({width:390,height:844,show:false,webPreferences:{partition:'phone'}}),tablet=new BrowserWindow({width:1024,height:768,show:false,webPreferences:{partition:'tablet'}});
 await Promise.all([phone.loadURL(url),tablet.loadURL(url)]);
 const run=(win,js)=>win.webContents.executeJavaScript(js);
 const until=async(fn,label)=>{for(let i=0;i<100;i++){if(await fn())return;await delay(100);}throw Error(label);};
 await until(async()=>await run(phone,"authenticated&&state.songs?.length===1")&&await run(tablet,"authenticated&&state.songs?.length===1"),'pair both devices');
 await until(()=>run(tablet,"!!document.getElementById('desktop-shell').contentDocument.getElementById('remote-presenter-button')"),'desktop shell controls');
 assert(await run(phone,"getComputedStyle(document.getElementById('desktop-shell')).display==='none'"));
 assert(await run(tablet,"getComputedStyle(document.getElementById('desktop-shell')).display!=='none'"));
 tablet.setContentSize(768,1024);phone.setContentSize(927,401);
 await until(()=>run(tablet,"getComputedStyle(document.getElementById('desktop-shell')).display!=='none'&&innerWidth===768"),'portrait tablet workspace');
 await until(()=>run(phone,"getComputedStyle(document.getElementById('desktop-shell')).display==='none'&&innerWidth===927"),'landscape phone compact workspace');
 await run(phone,"document.getElementById('presenter-open').click()");
 await run(tablet,"document.getElementById('desktop-shell').contentDocument.getElementById('remote-presenter-button').click()");
 for(const win of [phone,tablet])assert(await run(win,"!document.getElementById('presenter-view').classList.contains('hidden')&&document.getElementById('presenter-lyrics').textContent==='First lyric'"));
 await run(phone,"document.querySelector('#presenter-view [data-live-direction=\x221\x22]').click()");
 await until(async()=>await run(tablet,"document.getElementById('presenter-lyrics').textContent==='Second lyric'"),'phone advances tablet');
 await run(tablet,"document.querySelector('#presenter-view [data-live-direction=\x22-1\x22]').click()");
 await until(async()=>await run(phone,"document.getElementById('presenter-lyrics').textContent==='First lyric'"),'tablet reverses phone');
 for(const ws of wss.clients)ws.terminate();
 await until(()=>run(phone,'!authenticated'),'phone detects disconnect');
 await until(async()=>await run(phone,"authenticated&&state.songs?.length===1"),'reconnect phone');
 console.log('PASS phone/tablet workspace, presenter navigation and shared state');
}
app.whenReady().then(main).then(()=>app.exit(0),e=>{console.error(e);app.exit(1);});
