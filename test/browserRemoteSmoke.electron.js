const {app,BrowserWindow}=require('electron');
const fs=require('fs'),path=require('path'),http=require('http'),WS=require('ws'),assert=require('assert');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let server,wss;const received=[];
const songs=[{index:0,title:'Test hymn',author:'',lyrics:[{section:'Verse',text:'First lyric\n\nSecond lyric\n\nThird lyric'}]}];
let lyricIndex=0;let schedule=[{index:0,label:"John 3:16",type:"verses",subItems:[{label:"John 3:16"},{label:"John 3:17"}]},{index:1,label:"Test hymn",type:"song",songIndex:0,subItems:[]}];
const grants=Object.fromEntries(['presentation.view','presentation.goLiveSongs','presentation.goLiveVerses','verses.view','verses.select','songs.view','schedule.view','schedule.goLive','schedule.edit','bible.view','settings.open','bible.changeTranslation'].map(k=>[k,true]));
const permissions=Object.fromEntries(['live','verses','songs','schedule','bible'].map(k=>[k,'change']));
const state=()=>({remoteMedia:[{index:0,name:'Test image',type:'IMAGE'}],transitions:{'fade-in':{type:'fade',duration:.4}},songs:[{title:'Test hymn',songIndex:0,lyricIndex,section:'Verse',text:songs[0].lyrics[0].text.split(/\n\n+/)[lyricIndex]}],bible:[],allSongs:songs,preview:{songs:[],bible:[]},allScheduleItems:schedule,scheduling:{totalItems:schedule.length},presentationModes:{live:true},verseRefs:[],verseMeta:{bookNames:['John','1 Chronicles'],verseCounts:{'John 3':36,'1 Chronicles 11':47}}});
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
 wss.on('connection',ws=>ws.on('message',async raw=>{const m=JSON.parse(raw);
 if(m.type==='PAIR_REQUEST')send(ws,{type:'AUTHENTICATED',grants,permissions,sessionToken:'test'});
 if(m.type==='PING')send(ws,{type:'PONG'});
 if(m.type==='COMMAND'){received.push(m);if(m.command==='NAVIGATE_LIVE_SLIDE'){lyricIndex=Math.max(0,Math.min(2,lyricIndex+m.data.direction));broadcast();}
 else if(m.command==='BROWSE_VERSES'){const total=240,center=m.data.key?95:null,start=m.data.key?65:Math.min(m.data.start||0,total-1);const rows=Array.from({length:Math.min(80,total-start)},(_,i)=>({index:start+i,key:'John '+(Math.floor((start+i)/40)+1)+':'+((start+i)%40+1),text:'Verse '+(start+i)}));send(ws,{type:'COMMAND_ACK',commandId:m.commandId,result:{start,total,rows,center}});return;}
 else if(m.command==='LOOKUP_VERSES')send(ws,{type:'STATE_UPDATE',event:'state',data:{verseResults:[{key:'John 3:15',text:'Nearby verse'},{key:'John 3:16',text:'Selected verse'},{key:'John 3:17',text:'Following verse'}]}});
 else if(m.command==='SELECT_SONG_VERSE'){await delay(180);send(ws,{type:'STATE_UPDATE',event:'state',data:{preview:{songs:[{title:'Test hymn',text:'Third lyric'}],bible:[]}}});}
 else if(m.command==='DISPLAY_SONG_VERSE'){await delay(180);lyricIndex=m.data.verseIndex;broadcast();}
 else if(m.command==='DELETE_SCHEDULE_ITEM'){schedule.splice(m.data.scheduleIndex,1);schedule=schedule.map((item,index)=>({...item,index}));broadcast();}
 else if(m.command==='REORDER_SCHEDULE'){await delay(180);schedule.splice(m.data.to,0,schedule.splice(m.data.from,1)[0]);schedule=schedule.map((item,index)=>({...item,index}));broadcast();}
 else if(m.command==='GO_LIVE_SCHEDULE_ITEM'){lyricIndex=0;broadcast();}
 else if(m.command==='ADD_TO_SCHEDULE'||m.command==='ADD_SONG_TO_SCHEDULE'){await delay(1800);if(m.data.verse===999){send(ws,{type:'COMMAND_ERROR',commandId:m.commandId,error:'Verse not found'});return;}}
 else if(m.command==='REQUEST_STATE')send(ws,{type:'STATE_UPDATE',event:'state',data:state()});
 send(ws,{type:'COMMAND_ACK',commandId:m.commandId});}
 }));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;
 const phone=new BrowserWindow({width:390,height:844,show:false,webPreferences:{partition:'phone',backgroundThrottling:false}}),tablet=new BrowserWindow({width:1024,height:768,show:false,webPreferences:{partition:'tablet',backgroundThrottling:false}});
 await Promise.all([phone.loadURL(url),tablet.loadURL(url)]);
 const run=(win,js)=>win.webContents.executeJavaScript(js);
 const until=async(fn,label)=>{for(let i=0;i<100;i++){if(await fn())return;await delay(100);}throw Error(label);};
 await until(async()=>await run(phone,"authenticated&&state.songs?.length===1")&&await run(tablet,"authenticated&&state.songs?.length===1"),'pair both devices');
 await until(()=>run(tablet,"!!document.getElementById('desktop-shell').contentDocument.getElementById('remote-presenter-button')"),'desktop shell controls');
 assert(await run(phone,"getComputedStyle(document.getElementById('desktop-shell')).display==='none'"));
 assert(await run(tablet,"getComputedStyle(document.getElementById('desktop-shell')).display!=='none'"));
 await run(tablet,"document.getElementById('desktop-shell').contentDocument.querySelector('[data-tab=media]').click()");
 await until(()=>run(tablet,"document.getElementById('desktop-shell').contentDocument.querySelector('#media-display button')?.textContent.includes('Test image')"),'media visible');
 await run(tablet,"document.getElementById('desktop-shell').contentDocument.querySelector('#media-display button').click()");
 await until(()=>received.some(m=>m.command==='SELECT_MEDIA'&&m.data.name==='Test image'),'media command');
 await run(tablet,"document.getElementById('desktop-shell').contentDocument.getElementById('transition-in-btn').click()");
 assert(await run(tablet,"document.getElementById('desktop-shell').contentDocument.getElementById('transition-editor-modal').style.display==='flex'"));
 await run(tablet,"document.getElementById('desktop-shell').contentDocument.getElementById('transition-editor-save').click()");
 await until(()=>received.some(m=>m.command==='UPDATE_TRANSITION'&&m.data.direction==='fade-in'),'transition command');
 await run(tablet,"document.getElementById('desktop-shell').contentDocument.querySelector('[data-tab=verses]').click()");
 await until(()=>run(tablet,"document.getElementById('desktop-shell').contentDocument.querySelectorAll('.remote-scripture-row').length===80"),'tablet scripture window');
 await run(tablet,"document.getElementById('desktop-shell').contentDocument.querySelectorAll('.remote-scripture-row')[5].click()");
 assert(await run(tablet,"document.getElementById('desktop-shell').contentDocument.querySelectorAll('.remote-scripture-row').length===80"));
 await run(tablet,"(()=>{const d=document.getElementById('desktop-shell').contentDocument,r=d.querySelector('.remote-swipe-wrapper>.schedule-item');const e=(type,x)=>new d.defaultView.PointerEvent(type,{bubbles:true,pointerId:44,pointerType:'touch',button:0,clientX:x,clientY:120});r.dispatchEvent(e('pointerdown',200));r.dispatchEvent(e('pointermove',100));r.dispatchEvent(e('pointerup',100));})()");
 assert(await run(tablet,"!document.getElementById('desktop-shell').contentDocument.querySelector('.remote-swipe-delete').disabled"));
 console.log('PASS tablet scripture window and swipe reveal');
 console.log('PASS tablet media and transition controls');
 const bounds=kind=>"JSON.stringify(document.querySelector('[data-mobile-canvas="+kind+"]' ).getBoundingClientRect().toJSON())";
 const before=await run(phone,bounds('live'));
 await run(phone,"document.querySelector('[data-mobile-canvas=preview]').click()");
 await delay(300);
 assert.equal(await run(phone,bounds('live')),before,'Live thumbnail must not move when preview expands');
 await run(phone,"document.querySelector('[data-mobile-canvas=preview]').click()");
 await delay(300);
 const beforePreview=await run(phone,bounds('preview'));
 await run(phone,"document.querySelector('[data-mobile-canvas=live]').click()");
 await delay(300);
 assert.equal(await run(phone,bounds('preview')),beforePreview,'Preview thumbnail must not move when live expands');
 await run(phone,"document.querySelector('[data-mobile-canvas=live]').click()");
 await delay(300);
 for(const tab of ['songs','verses','schedule','live']){
   await run(phone,"openPage('"+tab+"')");
   await delay(100);
   assert(await run(phone,"document.querySelector('#page-"+tab+"').classList.contains('active')"));
   assert(await run(phone,"document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1"),'No horizontal overflow: '+tab);
 }
 console.log('PASS stable thumbnail slots and mobile page overflow');
 await run(phone,"state.allSongs=[...state.allSongs,...Array.from({length:80},(_,i)=>({index:i+1,title:'Song '+i,lyrics:[]}))];openPage('songs');renderSongs()");
 assert(await run(phone,"document.querySelector('main').scrollHeight>document.querySelector('main').clientHeight"));
 await run(phone,"document.querySelector('main').scrollTop=500");
 assert(await run(phone,"document.querySelector('main').scrollTop>0&&Math.abs(document.querySelector('#page-songs .toolbar').getBoundingClientRect().top-document.querySelector('main').getBoundingClientRect().top)<20"));
 await run(phone,"document.querySelector('main').scrollTop=0");
 await run(phone,"openPage('songs');document.querySelector('#song-list button').click()");
 assert(await run(phone,"!document.querySelector('#song-detail').classList.contains('hidden')&&document.querySelectorAll('.song-slide').length===3"));
 await run(phone,"command('SELECT_SONG_VERSE',{songIndex:0,verseIndex:2})");
 assert(await run(phone,"previewPending.fields.songs[0].text==='Third lyric'&&state.songs[0].text==='First lyric'"));
 await until(()=>run(phone,"!previewPending&&state.preview.songs[0]?.text==='Third lyric'"),'preview reconciles');
 assert(await run(phone,"state.songs[0].text==='First lyric'"));
 await run(phone,"document.querySelectorAll('.song-slide .button.primary')[1].click()");
 assert(await run(phone,"liveIconState==='pending'&&state.songs[0].lyricIndex===0"));
 await until(()=>run(phone,"liveIconState==='done'"),'live confirmed');
 await until(()=>run(tablet,"state.songs[0].lyricIndex===1"),'individual lyric live');
 await run(phone,"document.getElementById('song-back').click();openPage('verses');document.getElementById('mobile-verse-reference').value='jo 3 16';lookupMobileVerse()");
 await until(()=>run(phone,"document.querySelectorAll('.scripture-row').length===80"),'nearby verses');
 assert(await run(phone,"parseMobileReference('1ch 11 4').book==='1 Chronicles'&&parseMobileReference('john3:16').verse===16"));
 await run(phone,"command('DISPLAY_SONG_VERSE',{songIndex:0,verseIndex:0})");await until(()=>run(tablet,"state.songs[0].lyricIndex===0"),'reset live lyric');
 console.log('PASS loose scripture search, nearby verses, immediate song detail and individual lyric live');
 await run(phone,"openPage('schedule');document.querySelector('.schedule-head').click()");
 assert(await run(phone,"document.querySelector('#page-schedule').classList.contains('active')"));
 await run(phone,"document.querySelector('.schedule-expand').click()");
 assert(await run(phone,"document.querySelectorAll('.schedule-subitem').length===2"));
 await run(phone,"submitScheduleOrder(0,1,state.allScheduleItems)");
 assert(await run(phone,"schedulePending&&document.querySelector('.schedule-head .item-title').textContent==='Test hymn'"));
 await until(()=>run(phone,"!schedulePending&&state.allScheduleItems[0].label==='Test hymn'"),'reorder acknowledged');
 await run(phone,"(()=>{const r=document.querySelector('.schedule-swipe-wrapper>.list-item');const e=(type,x)=>new PointerEvent(type,{bubbles:true,pointerId:33,button:0,clientX:x,clientY:120});r.dispatchEvent(e('pointerdown',200));r.dispatchEvent(e('pointermove',100));r.dispatchEvent(e('pointerup',100));})()");
 assert(await run(phone,"!document.querySelector('.schedule-swipe-delete').disabled"));
 await run(phone,"document.querySelector('.schedule-swipe-delete').click()");
 await until(()=>run(phone,"state.allScheduleItems.length===1"),'swipe deletion confirmed');
 console.log('PASS swipe reveal and delete');
 const labelOffset=()=>run(phone,"(()=>{const b=document.querySelector('[data-page=schedule]').getBoundingClientRect(),l=document.querySelector('.schedule-nav-label').getBoundingClientRect();return l.x+l.width/2-b.x-b.width/2})()");
 assert(Math.abs(await labelOffset())<1,'idle schedule label centered');
 await run(phone,"openPage('verses');for(let i=0;i<10;i++)command('ADD_TO_SCHEDULE',{book:'John',chapter:3,verse:16})");
 assert(await run(phone,"scheduleTransfers.size===10&&document.querySelector('.schedule-transfer-icon b').textContent==='9+'"));
 await until(async()=>await labelOffset() < -6,'label moves left for pending icon');
 await until(()=>run(phone,"!scheduleTransfers.size&&scheduleIconState==='done'"),'schedule additions confirmed');
 await until(()=>run(phone,"scheduleIconState===''"),'checkmark clears');
 await delay(500);assert(Math.abs(await labelOffset())<1,'label returns to center');
 await run(phone,"command('ADD_TO_SCHEDULE',{book:'John',chapter:3,verse:999})");
 await until(()=>run(phone,"scheduleIconState==='error'"),'schedule failure feedback');
 console.log('PASS immediate schedule transfer, 9+ pending counter, success and error states');
 tablet.setContentSize(768,1024);phone.setContentSize(927,401);
 await until(()=>run(tablet,"getComputedStyle(document.getElementById('desktop-shell')).display!=='none'&&innerWidth===768"),'portrait tablet workspace');
 await until(()=>run(phone,"getComputedStyle(document.getElementById('desktop-shell')).display==='none'&&innerWidth===927"),'landscape phone compact workspace');
 await run(phone,"document.getElementById('presenter-open').click()");
 await run(tablet,"document.getElementById('desktop-shell').contentDocument.getElementById('remote-presenter-button').click()");
 for(const win of [phone,tablet])assert(await run(win,"!document.getElementById('presenter-view').classList.contains('hidden')&&document.getElementById('presenter-lyrics').textContent==='First lyric'"));
 await run(phone,"document.querySelector('#presenter-view [data-live-direction=\x221\x22]').click()");
 assert(await run(phone,"presenterPending&&document.getElementById('presenter-lyrics').textContent==='Second lyric'"));
 await until(async()=>await run(tablet,"document.getElementById('presenter-lyrics').textContent==='Second lyric'"),'phone advances tablet');
 await run(tablet,"document.querySelector('#presenter-view [data-live-direction=\x22-1\x22]').click()");
 await until(async()=>await run(phone,"document.getElementById('presenter-lyrics').textContent==='First lyric'"),'tablet reverses phone');
 await run(phone,"document.getElementById('presenter-schedule').click()");
 assert(await run(phone,"document.getElementById('presenter-schedule-picker').open"));
 await run(phone,"document.querySelector('#presenter-schedule-list button').click()");
 assert(await run(phone,"!document.getElementById('presenter-schedule-picker').open"));
 console.log('PASS sticky controls, pending presenter slide and schedule picker');
 for(const ws of wss.clients)ws.terminate();
 await until(()=>run(phone,'!authenticated'),'phone detects disconnect');
 await until(async()=>await run(phone,"authenticated&&state.songs?.length===1"),'reconnect phone');
 console.log('PASS phone/tablet workspace, presenter navigation and shared state');
}
app.whenReady().then(main).then(()=>app.exit(0),e=>{console.error(e);app.exit(1);});
