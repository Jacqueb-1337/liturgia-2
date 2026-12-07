'use strict';
const QRCode=require('qrcode');
require('./sourceAddMenu');
function createRemoteControl({doc,ipc,clipboard}){
 const root=doc.createElement('div');root.id='remote-control-launcher';
 root.innerHTML='<button id="remote-control-phone" type="button" aria-label="Browser Remote" aria-expanded="false" title="Browser Remote"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="7" y="2.5" width="10" height="19" rx="2.4"/><path d="M11 18.5h2"/></svg><span class="rc-dot"></span></button>';
 doc.body.append(root);const anchor=root.firstElementChild,stack=doc.createElement('div'),view=doc.defaultView;
 stack.className='rc-stack';
 let menu,page='root',info={},config={},devices=[],address='',qr='',epoch=0,busy=false,error='',selectedId=null,signature='';
 const modes={liturgia:'Liturgia account',credentials:'Local password',open:'No sign-in'};
 const widths={root:242,auth:244,pair:240,sessions:270,device:270};
 function el(tag,text,cls){const e=doc.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
 function row(node,label,fn,{next,detail,checked,disabled}={}){
  const b=el('button',null,'rc-item');b.type='button';b.append(el('span',label,'rc-item-name'));
  if(detail)b.append(el('small',detail,'rc-detail'));
  if(checked!=null){b.setAttribute('role','menuitemradio');b.setAttribute('aria-checked',String(checked));if(checked)b.append(el('span','\u2713','rc-mark'));}
  if(next){b.dataset.next=next;b.append(el('span','\u203a','rc-arrow'));}
  b.disabled=!!disabled;b.onclick=fn;node.append(b);return b;
 }
 function heading(node,label,back){const h=el('header',null,'rc-heading');row(h,'\u2039',()=>go(back,-1)).setAttribute('aria-label','Back');h.append(el('strong',label));node.append(h);}
 function build(p){
  const n=el('section',null,'rc-page');n.dataset.page=p;const mode=config.browserAccess||'liturgia';
  if(p==='root'){
   const toggle=row(n,'Remote access',()=>action(()=>info.running?ipc.invoke('remote-stop'):ipc.invoke('remote-start',config.port||39847)));
   toggle.dataset.action='toggle';toggle.setAttribute('role','switch');toggle.setAttribute('aria-checked',String(!!info.running));toggle.append(el('span',null,'rc-switch'));
   row(n,'Authentication',()=>go('auth'),{next:'auth',detail:modes[mode]});
   row(n,'Connect device',()=>go('pair'),{next:'pair',disabled:!info.running});
   row(n,'Sessions',()=>go('sessions'),{next:'sessions',detail:String(devices.length)});
   row(n,'Users and permissions',()=>{menu.close();ipc.send('remote-open-settings');});
  }else if(p==='auth'){
   heading(n,'Authentication','root');
   for(const [id,label] of Object.entries(modes)){
    const b=row(n,label,()=>action(()=>ipc.invoke('remote-set-access-mode',id)),{checked:id===mode});b.dataset.mode=id;
   }
   if(mode==='open')n.append(el('small','Anyone who can reach this computer can control Worship.','rc-warning'));
  }else if(p==='pair'){
   heading(n,'Connect device','root');
   if(address){const image=el('img');image.alt='Scan to open Browser Remote';image.className='rc-qr';if(qr)image.src=qr;else image.hidden=true;n.append(image);
    row(n,'Copy connection link',()=>{clipboard.writeText(address);});n.append(el('small',address,'rc-address'));}
   else n.append(el('small','Remote access is unavailable.','rc-hint'));
  }else if(p==='sessions'){
   heading(n,'Sessions','root');
   for(const d of devices)row(n,d.name||'Browser',()=>{selectedId=d.id;go('device');},{next:'device',detail:d.access||''});
   if(!devices.length)n.append(el('small','No saved sessions','rc-hint'));
  }else if(p==='device'){
   heading(n,'Session','sessions');const d=devices.find(x=>x.id===selectedId);
   if(d){n.append(el('small',d.name||'Browser','rc-hint'));n.append(el('small',[d.email||d.username,d.access].filter(Boolean).join(' / '),'rc-hint'));
   row(n,'Revoke access',()=>action(async()=>{const result=await ipc.invoke('remote-revoke-device',d.id);if(result!==false&&result?.success!==false)go('sessions',-1);return result;}));}
   else n.append(el('small','Session no longer available','rc-hint'));
  }
  if(error)n.append(el('small',error,'rc-warning'));return n;
 }
 function go(p,dir=1){page=p;error='';const n=build(p);if(!menu?.navigate(n,dir,widths[p]))stack.replaceChildren(n);signature=key();}
 function key(){return JSON.stringify([page,config.browserAccess,info.running,devices,address,qr,error,selectedId]);}
 function render(){const k=key();if(k===signature||menu?.isNavigating())return;signature=k;stack.replaceChildren(build(page));if(menu?.isOpen())menu.refresh();}
 async function refresh(){
  const n=++epoch;const [settings,current,list]=await Promise.all([ipc.invoke('load-settings'),ipc.invoke('remote-get-info'),ipc.invoke('remote-get-paired-devices')]);if(n!==epoch)return;
  config=settings.remote||{};info=current||{};devices=(list||[]).filter(d=>!d.revoked);anchor.classList.toggle('running',!!info.running);
  const ips=info.addresses||[],ip=ips.find(x=>x.startsWith('192.168.'))||ips.find(x=>/^100\./.test(x))||ips[0];
  const next=info.running&&ip?'http://'+ip+':'+info.httpPort+'/':'';
  if(next!==address){address=next;qr='';}
  if(address&&!qr){const data=await QRCode.toDataURL(address,{width:180,margin:2});if(n!==epoch)return;qr=data;}render();
 }
 async function action(fn){if(busy)return;busy=true;error='';try{const r=await fn();if(r===false||r?.success===false)throw Error(r?.error||'Action failed');await refresh();}catch(e){error=e.message;render();}finally{busy=false;}}
 stack.append(build(page));menu=window.createSourceAddMenu(anchor,()=>{},{id:'remote-control-menu',label:'Browser Remote',content:stack,manual:true,nonmodal:true,matchAnchor:true,cloneGlyph:true,anchorBottom:true,menuClass:'worship-context-morph',corner:8,width:()=>widths[page],surfaceColor:()=>doc.body.classList.contains('dark-theme')?[42,42,42]:[255,255,255],borderColor:()=>doc.body.classList.contains('dark-theme')?'#444':'#ccc',onOpen:()=>refresh().catch(e=>{error=e.message;render();}),onState:open=>{if(!open){page='root';signature='';stack.replaceChildren(build(page));}}});
 let drag=null;const reduced=(typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):{matches:true,addEventListener(){},removeEventListener(){}});function open(){if(menu.isOpen())menu.close();else menu.open();}
 anchor.addEventListener('pointerdown',e=>{if(e.button!==0||false)return;const r=anchor.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};anchor.setPointerCapture(e.pointerId);});
 anchor.addEventListener('pointermove',e=>{const d=drag;if(!d||d.id!==e.pointerId)return;if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>6)d.moved=true;if(!d.moved)return;Object.assign(root.style,{left:Math.max(12,Math.min(innerWidth-48,d.left+e.clientX-d.x))+'px',top:Math.max(12,Math.min(innerHeight-48,d.top+e.clientY-d.y))+'px',right:'auto',bottom:'auto'});});
 function release(e){const d=drag;if(!d||d.id!==e.pointerId)return;drag=null;if(!d.moved){if(e.type==='pointerup')open();return;}const r=anchor.getBoundingClientRect(),mx=innerWidth-r.width-12,my=innerHeight-r.height-12,x=Math.max(12,Math.min(mx,r.left)),y=Math.max(12,Math.min(my,r.top));const edge=[['x',12,x-12],['x',mx,mx-x],['y',12,y-12],['y',my,my-y]].sort((a,b)=>a[2]-b[2])[0];const left=edge[0]==='x'?edge[1]:x,top=edge[0]==='y'?edge[1]:y;Object.assign(root.style,{left:left+'px',top:top+'px'});if(!reduced.matches)anchor.animate([{transform:'translate('+(x-left)+'px,'+(y-top)+'px)'},{transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.8,.2,1)'});}
 anchor.addEventListener('pointerup',release);anchor.addEventListener('pointercancel',release);anchor.onclick=e=>{if(e.detail===0)open();};

 const outside=e=>{if(menu.isOpen()&&!root.contains(e.target)&&!e.target.closest('#remote-control-menu'))menu.close();};
 doc.addEventListener('pointerdown',outside);
 const changed=()=>{if(menu.isOpen())refresh().catch(()=>{});};ipc.on('remote-devices-changed',changed);
 refresh().catch(()=>{});const timer=view.setInterval(()=>{if(!busy)refresh().catch(()=>{});},4000);
 function destroy(){view.clearInterval(timer);doc.removeEventListener('pointerdown',outside);ipc.removeListener?.('remote-devices-changed',changed);menu.destroy();root.remove();}
 view.addEventListener('pagehide',destroy,{once:true});
 return {destroy};
}
module.exports={createRemoteControl};
