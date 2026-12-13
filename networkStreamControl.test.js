/** @jest-environment node */
const http=require('http');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('network control requires pairing, uses matching codes and reconnects to the trusted session',async()=>{
 let serverModule,clientModule;
 jest.isolateModules(()=>{serverModule=require('./lib/networkStreamControl');});
 jest.isolateModules(()=>{clientModule=require('./lib/networkStreamControl');});
 const server=serverModule.server(),httpServer=http.createServer(),approve=jest.fn(),request=jest.fn(async m=>m.action==='status'?{programConnected:true,programStreamUrl:url,audio:[]}:{ok:true,action:m.action});
 let url,shownCode,connected=true;
 const client=clientModule.client({request,connected:async()=>connected,approve:async code=>{approve(code);return code===shownCode;}});
 httpServer.on('upgrade',(req,socket,head)=>server.upgrade(req,socket,head));
 await new Promise(resolve=>httpServer.listen(0,'127.0.0.1',resolve));
 url='ws://127.0.0.1:'+httpServer.address().port+'/program-stream';
 async function waitForPeer(){for(let i=0;i<100;i++){const r=await server.request({action:'status'});if(r?.peerId)return r;await sleep(20);}throw Error('Peer not discovered');}
 try{
  client.select(url);const initial=await waitForPeer();expect(initial.connected).toBe(false);expect(initial.pairingCode).toMatch(/^\d{8}$/);shownCode=initial.pairingCode;
  expect((await server.request({action:'start',peerId:initial.peerId})).connected).toBe(false);expect(request).not.toHaveBeenCalled();
  expect((await server.request({action:'pair',peerId:initial.peerId})).connected).toBe(true);expect(approve).toHaveBeenCalledWith(shownCode);
  expect(await server.request({action:'mute',channelId:'master',value:true,peerId:initial.peerId})).toMatchObject({connected:true,ok:true,action:'mute'});
  expect(request).toHaveBeenLastCalledWith(expect.objectContaining({action:'mute',channelId:'master',value:true,programStreamUrl:url}));
  expect((await server.request({action:'stop',peerId:'different'})).connected).toBe(false);
  client.stop();for(let i=0;i<100&&await server.request({action:'status'});i++)await sleep(20);
  client.select(url);const again=await waitForPeer();expect(again.connected).toBe(true);expect(again.peerId).toBe(initial.peerId);expect(approve).toHaveBeenCalledTimes(1);
  connected=false;expect((await server.request({action:'status'})).connected).toBe(false);
 }finally{client.stop();server.close();await new Promise(resolve=>httpServer.close(resolve));}
},20000);
