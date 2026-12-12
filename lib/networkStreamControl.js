'use strict';
const crypto=require('crypto'),WS=require('ws');
const MAX=2*1024*1024,actions=new Set(['status','mixer-status','focus','preview-scene','take-scene','mute','gain','monitor','edit-fx','start','stop']);
const identity=crypto.generateKeyPairSync('x25519'),pub=identity.publicKey.export({format:'der',type:'spki'}).toString('base64'),trusted=new Set();
function secure(socket,role,onReady,onMessage,onClose){
 let keys=null,peer=null,seq=0,received=0,closed=false,ready=false,alive=true;const nonce=crypto.randomBytes(32).toString('hex');
 const timer=setTimeout(()=>socket.close(),10000);timer.unref?.();
 const heartbeat=setInterval(()=>{if(socket.readyState!==WS.OPEN)return;if(!alive){socket.terminate();return;}alive=false;socket.ping();},15000);heartbeat.unref?.();socket.on('pong',()=>{alive=true;});
 function close(){if(closed)return;closed=true;clearTimeout(timer);clearInterval(heartbeat);onClose?.();}
 socket.on('error',()=>socket.close());socket.on('close',close);
 const hello=()=>socket.send(JSON.stringify({type:'hello',pub,nonce}));if(socket.readyState===WS.OPEN)hello();else socket.once('open',hello);
 const channel={socket,get peer(){return peer;},get paired(){return !!peer&&trusted.has(peer);},trust(){if(peer)trusted.add(peer);},get code(){return keys?.code;},send(value){
  if(!keys||socket.readyState!==WS.OPEN)throw Error('Stream control disconnected');
  const n=++seq,iv=Buffer.alloc(12);iv.writeBigUInt64BE(BigInt(n),4);
  const cipher=crypto.createCipheriv('aes-256-gcm',keys.out,iv);const data=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
  socket.send(JSON.stringify({n,data:data.toString('base64'),tag:cipher.getAuthTag().toString('base64')}));
 }};
 socket.on('message',(raw,binary)=>{try{
  if(binary||raw.length>MAX)throw Error('Invalid control packet');const m=JSON.parse(raw.toString());
  if(!keys){
   if(m.type!=='hello'||typeof m.pub!=='string'||m.pub.length>128||!/^[0-9a-f]{64}$/.test(m.nonce))throw Error('Invalid hello');
   const other=crypto.createPublicKey({key:Buffer.from(m.pub,'base64'),type:'spki',format:'der'});if(other.asymmetricKeyType!=='x25519')throw Error('Invalid identity');
   peer=crypto.createHash('sha256').update(other.export({type:'spki',format:'der'})).digest('hex');
   const secret=crypto.diffieHellman({privateKey:identity.privateKey,publicKey:other});
   const transcript=role==='worship'?[pub,nonce,m.pub,m.nonce]:[m.pub,m.nonce,pub,nonce];
   const material=Buffer.from(crypto.hkdfSync('sha256',secret,crypto.createHash('sha256').update(JSON.stringify(transcript)).digest(),'liturgia-dock-v1',68));
   const code=String(material.readUInt32BE(64)%100000000).padStart(8,'0');
   keys={out:material.subarray(role==='worship'?0:32,role==='worship'?32:64),in:material.subarray(role==='worship'?32:0,role==='worship'?64:32),code};
   channel.send({type:'ready'});return;
  }
  if(!Number.isSafeInteger(m.n)||m.n!==received+1||typeof m.data!=='string'||typeof m.tag!=='string')throw Error('Invalid sequence');
  const iv=Buffer.alloc(12);iv.writeBigUInt64BE(BigInt(m.n),4);const decipher=crypto.createDecipheriv('aes-256-gcm',keys.in,iv);decipher.setAuthTag(Buffer.from(m.tag,'base64'));
  const value=JSON.parse(Buffer.concat([decipher.update(Buffer.from(m.data,'base64')),decipher.final()]).toString());received=m.n;if(!ready){if(value.type!=='ready')throw Error('Missing key proof');ready=true;clearTimeout(timer);onReady(channel);return;}onMessage(channel,value);
 }catch(_){socket.close(1008,'Invalid control message');}});
 return channel;
}
function server(){
 const ws=new WS.Server({noServer:true,maxPayload:MAX,perMessageDeflate:false}),peers=new Map(),pending=new Map();
 function fail(channel){for(const [id,p] of pending)if(p.channel===channel){clearTimeout(p.timer);pending.delete(id);p.reject(Error('Stream disconnected'));}}
 ws.on('connection',socket=>{
  let channel;channel=secure(socket,'worship',c=>{const old=peers.get(c.peer);if(old&&old!==c)old.socket.close();peers.set(c.peer,c);},(c,m)=>{
   if(m.type!=='result'||typeof m.id!=='string')return;const p=pending.get(m.id);if(!p||p.channel!==c)return;pending.delete(m.id);clearTimeout(p.timer);if(m.error)p.reject(Error(String(m.error)));else p.resolve(m.result);
  },()=>{if(peers.get(channel?.peer)===channel)peers.delete(channel.peer);fail(channel);});
 });
 function call(c,action,args={}){return new Promise((resolve,reject)=>{const id=crypto.randomUUID(),timer=setTimeout(()=>{pending.delete(id);reject(Error('Stream did not respond'));},['start','stop','pair'].includes(action)?65000:5000);pending.set(id,{channel:c,resolve,reject,timer});try{c.send({type:'request',id,action,args});}catch(e){clearTimeout(timer);pending.delete(id);reject(e);}});}
 return {upgrade(req,socket,head){if(ws.clients.size>=8){socket.destroy();return;}ws.handleUpgrade(req,socket,head,s=>ws.emit('connection',s,req));},async request(m){
  const active=[...peers.values()].filter(c=>c.socket.readyState===WS.OPEN);if(!active.length)return null;
  const paired=active.filter(c=>c.paired),c=m.peerId?peers.get(m.peerId):paired.length===1?paired[0]:active.length===1?active[0]:null;
  if(!c||!active.includes(c))return {available:true,connected:false,connectionReason:'Multiple Stream computers connected or the selected Stream disconnected. Disconnect unused Stream instances.'};
  const base={available:true,peerId:c.peer,network:true};
  if(m.action==='pair'){if(c.paired)return {...base,connected:true};const r=await call(c,'pair');if(r?.approved!==true)throw Error('Pairing was declined');c.trust();return {...base,connected:true};}
  if(!c.paired)return {...base,connected:false,pairingCode:c.code,connectionReason:'Pair with this Stream computer. Verify the code matches on both screens.'};
  if(!actions.has(m.action))throw Error('Unsupported Stream action');
  let status;try{status=await call(c,'status',{thumbnails:m.action==='status'&&m.thumbnails===true});}catch(e){if(m.action==='status')return {...base,connected:false,connectionReason:e.message};throw e;}
  if(!status?.programConnected)return {...base,connected:false,connectionReason:'Stream Program connection is not ready.'};
  if(m.action==='status')return {...status,...base,connected:true};
  const result=await call(c,m.action,{...m,programStreamUrl:status.programStreamUrl,active:m.action==='mixer-status'?true:m.active});return {...result,...base,connected:true};
 },close(){for(const c of ws.clients)c.terminate();ws.close();}};
}
function client({request,approve,connected}){
 let socket=null,target='',timer=null,generation=0,pairing=false;
 function stop(){generation++;clearTimeout(timer);timer=null;const old=socket;socket=null;target='';old?.close();}
 function select(url){
  if(url===target)return;stop();if(!url)return;const u=new URL(url);if(!['ws:','wss:'].includes(u.protocol)||u.pathname!=='/program-stream')throw Error('Invalid Worship Program address');
  target=url;u.pathname='/stream-control';u.search='';u.hash='';const g=generation;
  function connect(){if(g!==generation)return;socket=new WS(u,{maxPayload:MAX,perMessageDeflate:false,handshakeTimeout:5000});const ws=socket;
   secure(ws,'stream',()=>{},async(c,m)=>{
    if(m.type!=='request'||typeof m.id!=='string'||m.id.length>64)return;
    const answer=(result,error)=>{try{if(g===generation)c.send({type:'result',id:m.id,result,error});}catch(_){}};
    try{
     if(g!==generation||!await connected(url))throw Error('Worship Program connection changed');
     if(m.action==='pair'){if(c.paired){answer({approved:true});return;}if(pairing)throw Error('Pairing already in progress');pairing=true;let approved=false;try{approved=await approve(c.code,url);}finally{pairing=false;}
      if(g!==generation||ws.readyState!==WS.OPEN||!await connected(url))throw Error('Connection changed during pairing');if(approved)c.trust();answer({approved});return;}
     if(!c.paired||!actions.has(m.action))throw Error('Pairing required');
     answer(await request({...m.args,action:m.action,programStreamUrl:url}));
    }catch(e){answer(null,e.message);}
   },()=>{if(g===generation){timer=setTimeout(connect,2500);timer.unref?.();}});
  }connect();
 }
 return {select,stop};
}
module.exports={server,client};
