'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const MAX=100*1024*1024,CHUNK=512*1024,TTL=120000;
const uploads=new Map();
function discard(id){const u=uploads.get(id);if(!u)return;clearTimeout(u.timer);uploads.delete(id);try{fs.unlinkSync(u.temp)}catch(_){}}
function renew(id,u){clearTimeout(u.timer);u.timer=setTimeout(()=>discard(id),TTL);u.timer.unref?.();}
function begin(owner,dir,{name,size}){
 if(typeof name!=='string'||name.length>180||name!==path.basename(name)||/[<>:"/\\|?*\x00-\x1f]/.test(name)||! /\.(jpe?g|png|gif|webp|bmp|mp4|webm|ogg|mov|avi)$/i.test(name)||!Number.isSafeInteger(size)||size<1||size>MAX)throw Error('Unsupported file or size (100 MiB maximum)');
 if(uploads.size>=4||[...uploads.values()].some(u=>u.owner===owner))throw Error('Upload already in progress');
 fs.mkdirSync(dir,{recursive:true});const id=crypto.randomUUID(),temp=path.join(dir,'.upload-'+id+'.part');fs.writeFileSync(temp,Buffer.alloc(0),{flag:'wx'});
 const u={owner,name,size,dir,temp,received:0};uploads.set(id,u);renew(id,u);return {id};
}
function get(owner,id){const u=uploads.get(id);if(!u||u.owner!==owner)throw Error('Upload not found');return u;}
function chunk(owner,{id,offset,base64}){
 const u=get(owner,id);
 if(offset!==u.received||typeof base64!=='string'||base64.length>Math.ceil(CHUNK/3)*4||! /^[A-Za-z0-9+/]+={0,2}$/.test(base64))throw Error('Invalid upload chunk');
 const b=Buffer.from(base64,'base64');if(!b.length||b.length>CHUNK||u.received+b.length>u.size)throw Error('Invalid upload length');
 fs.appendFileSync(u.temp,b);u.received+=b.length;renew(id,u);return {received:u.received};
}
function commit(owner,{id}){
 const u=get(owner,id);if(u.received!==u.size)throw Error('Upload incomplete');
 const ext=path.extname(u.name),base=path.basename(u.name,ext);let dest=path.join(u.dir,u.name),n=1;
 while(fs.existsSync(dest))dest=path.join(u.dir,base+'_'+n+++ext);
 fs.linkSync(u.temp,dest);discard(id);
 return {name:path.basename(dest),path:dest,type:ext.slice(1).toUpperCase(),bytes:u.size,addedDate:new Date().toISOString()};
}
function abort(owner,{id}){get(owner,id);discard(id);}
module.exports={begin,chunk,commit,abort,MAX,CHUNK};
