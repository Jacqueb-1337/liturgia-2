'use strict';
const label=d=>String(d?.label||'').trim().toLowerCase();
const valid=id=>Number.isSafeInteger(Number(id))&&Number(id)>0;
function targets(settings){
 if(Array.isArray(settings.liveDisplays))return [...new Set(settings.liveDisplays.map(Number).filter(valid))];
 return valid(settings.defaultDisplay)?[Number(settings.defaultDisplay)]:[];
}
function identify(d,displays,mode='monitor'){
 return {id:Number(d.id),label:String(d.label||''),internal:d.internal===true,mode,monitorKey:d.monitorKey||null,portKey:d.portKey||null,connectorLabel:d.connectorLabel||null,uniqueLabel:!!label(d)&&displays.filter(x=>label(x)===label(d)&&!!x.internal===!!d.internal).length===1};
}
function resolve(id,identity,displays){
 if(!valid(id))return null;
 if(identity?.mode==='port'||identity?.monitorKey){
  const field=identity.mode==='port'?'portKey':'monitorKey',key=identity[field];
  if(!key)return null;
  const found=displays.filter(d=>d[field]===key);
  return found.length===1?found[0]:null;
 }
 const exact=displays.find(d=>Number(d.id)===Number(identity?.id??id));
 if(exact&&(!identity||!!exact.internal===!!identity.internal&&(!label(identity)||label(exact)===label(identity))))return exact;
 if(!identity?.uniqueLabel||!label(identity))return null;
 const matches=displays.filter(d=>label(d)===label(identity)&&!!d.internal===!!identity.internal);
 return matches.length===1?matches[0]:null;
}
function remember(settings,displays){
 const ids=targets(settings),old=settings.liveDisplayIdentities||{},next={};
 for(const id of ids){
  const d=resolve(id,old[id],displays);
  if(old[id])next[id]=old[id].monitorKey||old[id].mode==='port'||!d?.monitorKey?old[id]:identify(d,displays,old[id].mode||'monitor');
  else if(d)next[id]=identify(d,displays);
 }
 return next;
}
module.exports={targets,identify,resolve,remember};
