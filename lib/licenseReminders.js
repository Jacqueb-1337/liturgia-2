'use strict';
const {toExpiryMs}=require('./offlineLicenseCache');
const ID='license-expiry', KEY='liturgia.licenseReminder.v1', DAY=86400000;
const own=(o,k)=>!!o&&Object.prototype.hasOwnProperty.call(o,k);
function billingLink(s){
 if(own(s,'stripe_customer_linked'))return s.stripe_customer_linked===true?true:s.stripe_customer_linked===false?false:null;
 if(own(s,'stripe_customer_id'))return !!s.stripe_customer_id;
 if(own(s.user_row,'stripe_customer_id'))return !!s.user_row.stripe_customer_id;
 return null;
}
function describe(s,now=Date.now(),known=null){
 if(!s||!['server','offline-cache'].includes(s.source))return null;
 const expiry=toExpiryMs(s.expires_at);
 const email=String(s.email||s.user_row?.email||'').trim().toLowerCase();
 if(!expiry||!email)return null;
 const left=expiry-now, link=billingLink(s)??known;
 const trial=!!s.founder&&link===false;
 const account={id:'license-account',label:'Manage subscription'};
 const buy={id:'license-buy',label:'Set up subscription'};
 if(left<=0){
  if(s.source!=='server'||s.active!==false)return null;
  return {email,expiry,rank:5,severity:'error',title:trial?'Free trial ended':'Subscription needs attention',body:'Your license has expired and has not been renewed. Resume or purchase a subscription to restore access.',actions:link===false?[buy]:[account,{...buy,label:'View plans'}]};
 }
 if(!s.active||left>30*DAY)return {email,expiry,rank:0};

 const rank=left<=DAY?4:left<=7*DAY?3:left<=14*DAY?2:1;
 const remaining=left<=DAY?'within 24 hours':'in '+Math.ceil(left/DAY)+' days';
 return {email,expiry,rank,severity:trial?'warning':'info',title:trial?'Free trial ending soon':'Subscription reminder',body:trial?'Your free trial ends '+remaining+'. Choose a subscription to continue without interruption.':'Your current license period ends '+remaining+'. Review your subscription and payment details to help ensure uninterrupted access.',actions:trial?[buy]:[account]};
}
function createLicenseReminders({storage,notifications}){
 let saved={};try{saved=JSON.parse(storage?.getItem(KEY)||'{}')||{};}catch(_){}
 let current=null;
 const persist=()=>{try{storage?.setItem(KEY,JSON.stringify(saved));}catch(_){}};
 function update(s,now=Date.now()){
  if(s?.reason==='signed-out'||s?.reason==='no-token'){current=null;notifications.resolve(ID);return;}
  const email=String(s?.email||s?.user_row?.email||'').trim().toLowerCase();
  const exp=toExpiryMs(s?.expires_at);
  if(!email||!['server','offline-cache'].includes(s.source))return;
  if(!exp){if(s.source==='server'&&s.active){current=null;notifications.resolve(ID);}return;}
  const key=email+'|'+exp, known=saved[key]?.link??null;
  const d=describe(s,now,known);
  if(!d)return;
  if(current&&current.key!==key)notifications.resolve(ID);
  const prior=saved[key]||{};
  const link=billingLink(s)??known;
  current={key,status:s,link};
  if(!d.rank){notifications.resolve(ID);return;}

  const revision=key+'|'+d.rank;
  const present=notifications.getMessages().find(n=>n.id===ID);
  if((prior.rank||0)>d.rank)return;
  if(prior.rank===d.rank&&!present)return;
  if(prior.rank===d.rank&&present?.revision===revision&&present.severity===d.severity&&present.title===d.title)return;
  notifications.add({id:ID,revision,title:d.title,body:d.body,severity:d.severity,actions:d.actions});
  saved[key]={...prior,rank:d.rank,link};
  const keys=Object.keys(saved);if(keys.length>100)delete saved[keys[0]];
  persist();
 }
 function setLink(link,keyExpected){
  if(!current||current.key!==keyExpected)return;
  const {key,status}=current;
  saved[key]={...saved[key],link};
  persist();update(status);
 }
 function beginLinkCheck(status,now=Date.now()){
  if(!current||current.status!==status||status.source!=='server'||!status.founder||current.link!==null)return null;
  const d=describe(status,now);
  if(!d?.rank||d.rank===5)return null;
  const key=current.key,prior=saved[key]||{};
  if(prior.probeAt&&now-prior.probeAt<6*60*60*1000)return null;
  saved[key]={...prior,probeAt:now};persist();return key;
 }
 return {update,setLink,beginLinkCheck,getKey:()=>current?.key};
}
module.exports={describe,createLicenseReminders,billingLink};

