'use strict';
const {animate,spring,engine}=require('animejs');
require('./sourceAddMenu');const {expandTile}=require('./quickTileMotion');
function createRemoteStreamDock({doc=document,ipc}){
 const anchor=doc.createElement('button');anchor.id='remote-stream-dock';anchor.type='button';anchor.hidden=true;anchor.title='Liturgia Stream controls';anchor.setAttribute('aria-label',anchor.title);anchor.setAttribute('aria-expanded','false');anchor.innerHTML='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M10 8l5 2.5-5 2.5z"/></svg>';doc.body.append(anchor);
 const stack=doc.createElement('div');stack.className='remote-dock-stack';
 let moduleMotion=null,status=null,page='root',job=null,epoch=0,requestSeq=0,refreshTimer=null,menu,notice='',busy=false;
 const reduced=(typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):{matches:true,addEventListener(){},removeEventListener(){}});
 let animatedWidth=342;
 function element(tag,text,cls){const e=doc.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
 function tileIcon(id){
 const paths={broadcast:'<circle cx="12" cy="12" r="2"/><path d="M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',mixer:'<path d="M5 3v8m0 4v6M12 3v3m0 4v11M19 3v12m0 4v2"/><rect x="3" y="11" width="4" height="4" rx="1"/><rect x="10" y="6" width="4" height="4" rx="1"/><rect x="17" y="15" width="4" height="4" rx="1"/>',scenes:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M12 9v11"/>',destinations:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',settings:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="#252c30"/><circle cx="16" cy="12" r="2" fill="#252c30"/><circle cx="10" cy="18" r="2" fill="#252c30"/>',focus:'<path d="M13 4h7v7M20 4l-9 9M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>'};
 const span=element('span',null,'quick-icon');span.innerHTML='<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[id]+'</svg>';return span;
 }
 function button(parent,label,action,arrow=false){const b=element('button');b.type='button';b.append(element('span',label));if(arrow){b.append(element('span','\u203a'));b.dataset.next=({'Scenes':'scenes','Audio mixer':'mixer','Destinations':'destinations'})[label];}b.onclick=action;parent.append(b);return b;}
 const parent=()=> 'root';
 async function refresh(){const seq=++requestSeq;try{const result=await ipc.invoke('remote-stream-dock',{action:'status',thumbnails:page==='scenes'&&menu?.isOpen()});if(seq===requestSeq)status=result;}catch(_){if(seq===requestSeq)status={available:false};}if(seq===requestSeq){setVisible(!!status?.available);anchor.title=status?.connected?'Liturgia Stream controls':(status?.connectionReason||'Liturgia Stream is not connected to this Worship instance');anchor.setAttribute('aria-label',anchor.title);anchor.classList.toggle('stream-dock-disconnected',!status?.connected);updateStatus();}}
 function navigate(p){
  if(p==='root'){moduleMotion?.close();return;}
  if(moduleMotion)return;
  const grid=stack.querySelector('.quick-grid'),tile=grid?.querySelector('[data-module="'+p+'"]');if(!tile)return;
  page=p;notice='';moduleMotion=expandTile(tile,grid,build(p),{reduced:reduced.matches,onFrame:q=>{animatedWidth=342+(p==="mixer"?Math.max(0,Math.min(760,116*(status?.audio?.length||1)+28)-342):0)*q;if(menu?.isOpen())menu.refresh();},onClose:()=>{animatedWidth=342;moduleMotion=null;page='root';signature='';updateStatus();}});void refresh();
 }
 async function action(action,args={}){
  if(busy)return;busy=true;
  try{const r=await ipc.invoke('remote-stream-dock',{action,...args,peerId:status?.peerId});if(!r.available)throw Error(r.error||'Stream unavailable');notice=r.confirmation?'Confirm in Stream.':'Updated';}
  catch(e){notice=e.message;}finally{busy=false;await refresh();}
 }
 function build(p){
  const node=element('section',null,'remote-dock-page');node.dataset.page=p;
  const title=element('header');if(p!=='root')button(title,'\u2039',()=>navigate(parent(p),-1)).setAttribute('aria-label','Back');
  title.append(element('strong',({root:'Liturgia Stream',broadcast:'Broadcast',settings:'Quick settings',scenes:'Scenes',mixer:'Audio mixer',destinations:'Destinations'})[p]));
  if(p!=='root')node.append(title);
  if(p==='root'){
   node.classList.add('quick-grid');
   if(!status?.connected){const note=element('small',status?.connectionReason||'Stream not connected','stream-dock-connection-note');note.style.gridColumn='1 / -1';node.append(note);if(status?.pairingCode){const pair=element('button','Pair · '+status.pairingCode,'button secondary');pair.type='button';pair.style.gridColumn='1 / -1';pair.onclick=()=>action('pair');node.append(pair);}}
   const tiles=[['broadcast',status?.live?'Stop stream':'Go Live','radio'],['mixer','Mixer','sliders'],['scenes','Scenes','film'],['destinations','Destinations','globe'],['settings','Quick settings','gear'],['focus','Open Stream','arrow-up-right-from-square']];
   for(const [id,label,icon] of tiles){
    const tile=element('article',null,'quick-tile');tile.dataset.module=id;
    const b=element('button',null,'quick-tile-button');const i=element('i',null,'fa-solid fa-'+icon);i.setAttribute('aria-hidden','true');b.append(tileIcon(id),element('span',label));b.disabled=!status?.connected;
    b.onclick=()=>{if(id==='focus'){void action('focus');return;}if(id==='broadcast'){broadcastStop=!!status.live;broadcastIds=(status.destinations||[]).map(d=>d.id);broadcastWarning=status.broadcastWarning||'';}navigate(id);};
    tile.append(b);node.append(tile);
   }
   return node;
  }
  else if(!status?.connected)node.append(element('small','Stream disconnected'));
  else if(p==='broadcast'){node.append(element('small',broadcastStop?'Disconnect all streaming destinations?':'Start streaming to '+broadcastIds.length+' destination(s)?'));if(!broadcastStop&&broadcastWarning)node.append(element('small',broadcastWarning));button(node,broadcastStop?'Confirm stop':'Confirm start',()=>action(broadcastStop?'stop':'start',{confirmed:true,destinationIds:broadcastIds,warning:broadcastWarning}));}
  else if(p==='settings'){node.append(element('small','Output settings are managed in Stream.'));button(node,'Open Stream',()=>action('focus'));}
  else if(p==='scenes'){
   const cards=element('div',null,'quick-scene-grid');for(const scene of status.scenes||[]){const b=button(cards,scene.name,()=>action('preview-scene',{sceneId:scene.id}));const img=element('img');img.alt='';if(scene.thumbnail)img.src=scene.thumbnail;b.prepend(img);b.setAttribute('aria-pressed',String(scene.id===status.preview));if(scene.id===status.program)b.append(element('small','Live'));else if(scene.id===status.preview)b.append(element('small','Preview'));}node.append(cards);
   if(status.preview&&status.preview!==status.program)button(node,'Take preview live',()=>action('take-scene',{sceneId:status.preview}));
  }else if(p==='destinations'){
   for(const d of status.destinations||[])node.append(element('small',d.name+' | '+d.state));
  }else if(p==='mixer'){
   const channels=element('div',null,'remote-mixer-channels');node.append(channels);
   for(const d of status.audio||[]){
    const row=element('div',null,'mixer-channel');row.dataset.meterId=d.id;
    const label=element('label',d.label),mute=element('button',d.muted?'Unmute':'Mute','button secondary');mute.setAttribute('aria-pressed',String(!!d.muted));mute.onclick=()=>action('mute',{channelId:d.id,value:!d.muted});
    const fader=element('div',null,'mixer-fader'),ticks=element('div',null,'mixer-ticks'),track=element('div',null,'mixer-meter-track');
    const slider=element('input');slider.type='range';slider.min=-60;slider.max=0;slider.step=.5;slider.value=Math.max(-60,20*Math.log10(Math.max(.001,d.gain??1)));slider.setAttribute('aria-label',d.label+' volume');
    const value=element('span',Number(slider.value)<=-60?'-inf dB':Number(slider.value).toFixed(1)+' dB','mixer-gain-value');
    slider.oninput=()=>{value.textContent=Number(slider.value)<=-60?'-inf dB':Number(slider.value).toFixed(1)+' dB';};slider.onchange=()=>action('gain',{channelId:d.id,value:Number(slider.value)<=-60?0:10**(Number(slider.value)/20)});
    for(const db of [0,-6,-12,-18,-24,-36,-48,-60]){const tick=element('span',db);tick.style.top=(-db/60*100)+'%';ticks.append(tick);}
    const meter=element('meter',null,'mixer-level');meter.min=-60;meter.max=0;meter.low=-36;meter.high=-6;meter.optimum=-18;meter.value=-60;meter.setAttribute('aria-label',d.label+' peak audio level');track.append(meter);
    const level=element('small','Inactive','mixer-db');fader.append(slider,ticks,track);
    const monitor=element('button',null,'restream-switch mixer-monitor-switch');monitor.type='button';monitor.setAttribute('role','switch');monitor.setAttribute('aria-label','Monitor '+d.label);monitor.setAttribute('aria-checked',String(!!d.monitor));monitor.onclick=()=>action('monitor',{channelId:d.id,value:!d.monitor});
    const monRow=element('div',null,'mixer-monitor-row');monRow.append(element('small','Monitor'),monitor);
    const fx=element('button','FX','button secondary mixer-fx-link');fx.type='button';fx.setAttribute('aria-label','Edit effects for '+d.label);fx.onclick=()=>action('edit-fx',{channelId:d.id});
    row.append(label,mute,fader,value,level,monRow,fx);channels.append(row);
   }
  }
  if(notice)node.append(element('small',notice));return node;
 }
 let signature='',broadcastStop=false,broadcastIds=[],broadcastWarning='';
 function paintMeters(){for(const row of stack.querySelectorAll('.mixer-channel')){const d=status?.audio?.find(x=>x.id===row.dataset.meterId),db=d?.peakDb;row.querySelector('.mixer-level').value=Number.isFinite(db)?Math.min(0,db):-60;row.style.setProperty('--meter-level',Number.isFinite(db)?Math.max(0,Math.min(100,(db+60)/60*100))+'%':'0%');row.querySelector('.mixer-db').textContent=!Number.isFinite(db)?'Inactive':db<=-60?'No signal':db.toFixed(1)+' dBFS';row.classList.toggle('mixer-overload',Number.isFinite(db)&&db>=0);}}
 function updateStatus(){paintMeters();
  const next=JSON.stringify([page,status,notice],(k,v)=>k==='peakDb'?undefined:v);
  if(next===signature||menu?.isNavigating()||stack.querySelector('input:active'))return;
  signature=next;const node=build(page);if(moduleMotion){const scroll=moduleMotion.content.scrollTop;moduleMotion.content.replaceChildren(...node.children);moduleMotion.content.scrollTop=scroll;paintMeters();return;}
  if(menu?.isOpen()){stack.replaceChildren(node);menu.refresh();}else stack.replaceChildren(node);
 }
 stack.append(build('root'));
 menu=window.createSourceAddMenu(anchor,()=>{},{id:'remote-stream-menu',label:'Liturgia Stream controls',icon:'display',content:stack,manual:true,nonmodal:true,matchAnchor:true,cloneGlyph:true,anchorBottom:true,menuClass:'worship-context-morph',corner:8,surfaceColor:()=>doc.body.classList.contains('dark-theme')?[42,42,42]:[255,255,255],borderColor:()=>doc.body.classList.contains('dark-theme')?'#444':'#ccc',width:()=>Math.min(animatedWidth,innerWidth-32),onOpen:()=>{void refresh();},onState:open=>{if(!open){moduleMotion?.destroy();animatedWidth=342;moduleMotion=null;page='root';signature='';stack.replaceChildren(build(page));}}});
 let visibility=0,visible=false,drag=null,visibilityTimer=0;
 function setVisible(on){
  if(on===visible)return;visible=on;const rev=++epoch;job?.cancel();clearTimeout(visibilityTimer);
  if(on)anchor.hidden=false;anchor.inert=!on;
  if(!on)menu.close(true);
  const val={n:visibility};
  const paint=()=>{visibility=val.n;anchor.style.opacity=String(Math.max(0,Math.min(1,val.n)));anchor.style.translate=16*(1-val.n)+'px '+35*(1-val.n)+'px';anchor.style.scale=String(.78+.22*val.n);anchor.style.rotate=-2.6*(1-val.n)+'deg';};
  const done=()=>{if(rev!==epoch)return;clearTimeout(visibilityTimer);visibility=on?1:0;anchor.hidden=!on;anchor.style.opacity='';anchor.style.translate='';anchor.style.scale='';anchor.style.rotate='';job=null;};
  if(reduced.matches||doc.hidden){done();return;}
  if(engine?.paused)engine.resume();job=animate(val,{n:on?1:0,duration:Math.max(80,(on?550:250)*Math.abs((on?1:0)-visibility)),ease:on?spring({duration:550,bounce:.16}):'in(3)',onUpdate:paint,onComplete:done});visibilityTimer=setTimeout(()=>{if(rev===epoch){job?.cancel();done();}},on?650:350);
 }
 function finishEntrance(){clearTimeout(visibilityTimer);if(!job)return;job.cancel();job=null;++epoch;visibility=1;anchor.style.opacity='';anchor.style.translate='';anchor.style.scale='';anchor.style.rotate='';}
 function open(){if(!visible)return;finishEntrance();menu.open();}
 anchor.addEventListener('pointerdown',e=>{if(e.button!==0||!visible)return;finishEntrance();const r=anchor.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};anchor.setPointerCapture(e.pointerId);});
 anchor.addEventListener('pointermove',e=>{const d=drag;if(!d||d.id!==e.pointerId)return;if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>6)d.moved=true;if(!d.moved)return;Object.assign(anchor.style,{left:Math.max(12,Math.min(innerWidth-48,d.left+e.clientX-d.x))+'px',top:Math.max(12,Math.min(innerHeight-48,d.top+e.clientY-d.y))+'px',right:'auto',bottom:'auto'});});
 function release(e){const d=drag;if(!d||d.id!==e.pointerId)return;drag=null;if(!d.moved){if(e.type==='pointerup')open();return;}const r=anchor.getBoundingClientRect(),mx=innerWidth-r.width-12,my=innerHeight-r.height-12,x=Math.max(12,Math.min(mx,r.left)),y=Math.max(12,Math.min(my,r.top));const edge=[['x',12,x-12],['x',mx,mx-x],['y',12,y-12],['y',my,my-y]].sort((a,b)=>a[2]-b[2])[0];const left=edge[0]==='x'?edge[1]:x,top=edge[0]==='y'?edge[1]:y;Object.assign(anchor.style,{left:left+'px',top:top+'px'});if(!reduced.matches)anchor.animate([{transform:'translate('+(x-left)+'px,'+(y-top)+'px)'},{transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.8,.2,1)'});}
 anchor.addEventListener('pointerup',release);anchor.addEventListener('pointercancel',release);anchor.onclick=e=>{if(e.detail===0)open();};
 let meterPending=false;const meterTimer=setInterval(async()=>{if(meterPending||busy||page!=='mixer'||!menu?.isOpen())return;meterPending=true;try{const r=await ipc.invoke('remote-stream-dock',{action:'mixer-status',peerId:status?.peerId});if(page==='mixer'&&menu?.isOpen()&&r.connected&&r.audio){status={...status,audio:r.audio};updateStatus();}}catch{}finally{meterPending=false;}},150);void refresh();refreshTimer=setInterval(()=>{if(!busy)void refresh();},2500);
 const outside=e=>{if(menu.isOpen()&&!e.target.closest('#remote-stream-menu,#remote-stream-dock'))menu.close();};
 doc.addEventListener('pointerdown',outside);
 window.addEventListener('resize',()=>{if(anchor.style.left){const r=anchor.getBoundingClientRect();anchor.style.left=Math.max(12,Math.min(innerWidth-r.width-12,r.left))+'px';anchor.style.top=Math.max(12,Math.min(innerHeight-r.height-12,r.top))+'px';}});
 function destroy(){clearInterval(refreshTimer);clearInterval(meterTimer);clearTimeout(visibilityTimer);doc.removeEventListener('pointerdown',outside);job?.cancel();menu.destroy();anchor.remove();}
 window.addEventListener('pagehide',destroy,{once:true});
 return {destroy};
}
module.exports={createRemoteStreamDock};
