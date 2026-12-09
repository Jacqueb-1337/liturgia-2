const RemoteServer=require('../remote-server');
const WebSocket=require('ws');
function setup(){
 const server=Object.create(RemoteServer.prototype),contents={send:jest.fn()},messages=[[],[]];
 const sockets=messages.map(list=>({readyState:WebSocket.OPEN,send:v=>list.push(JSON.parse(v))}));
 server.mainWindow={webContents:contents};server.commandResults=new Map();server.clients=new Map(sockets.map((ws,i)=>[ws,{authed:true,deviceId:'tablet-'+i,grants:{'presentation.goLiveSongs':true,'songs.view':true}}]));server.refreshLiturgiaClientGrants=async()=>true;
 return {server,contents,messages,sockets};
}
test('two tablets receive only their own confirmed command result',async()=>{
 const {server,contents,messages,sockets}=setup(),msg={command:'NAVIGATE_LIVE_SLIDE',data:{contentType:'song',direction:1},commandId:1};
 await Promise.all(sockets.map(ws=>server.handleCommand(ws,msg)));
 expect(messages).toEqual([[],[]]);
 const ids=contents.send.mock.calls.map(x=>x[1].requestId);expect(new Set(ids).size).toBe(2);
 server.completeCommand({},ids[0]);expect(messages[0]).toEqual([]);
 server.completeCommand(contents,ids[1]);server.completeCommand(contents,ids[0],'Failed');
 expect(messages[1][0]).toMatchObject({type:'COMMAND_ACK',commandId:1});expect(messages[0][0]).toMatchObject({type:'COMMAND_ERROR',error:'Failed'});expect(server.commandResults.size).toBe(0);
});
test('rejects unsupported commands and role violations before forwarding',async()=>{
 const {server,contents,messages,sockets}=setup();
 await server.handleCommand(sockets[0],{command:'constructor',commandId:1});
 await server.handleCommand(sockets[0],{command:'NAVIGATE_LIVE_SLIDE',data:{contentType:'verse'},commandId:2});
 expect(contents.send).not.toHaveBeenCalled();
 expect(messages[0].map(x=>x.type)).toEqual(['COMMAND_ERROR','FORBIDDEN']);
});
test('state filtering does not erase other clients preview',()=>{
 const {server}=setup();const state={preview:{songs:[{title:'Song'}],bible:[{book:'John'}]},songs:[],bible:[]};
 const limited=server.filterStateForClient(state,{grants:{}});
 expect(limited.preview).toEqual({songs:[],bible:[]});
 const full=server.filterStateForClient(state,{grants:{'songs.view':true,'verses.view':true}});
 expect(full.preview).toEqual({songs:[{title:'Song'}],bible:[{book:'John'}]});
});
test('browser login persists across access modes and process instances',async()=>{
 const os=require('os'),fs=require('fs'),path=require('path');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'liturgia-session-')),app={getPath:()=>dir};
 try{
  const server=Object.create(RemoteServer.prototype);server.app=app;
  const first=server.createBrowserSession('phone','liturgia','owner@example.test',null,'owner',true,{'songs.view':true});
  server.createBrowserSession('phone','credentials',null,'local');
  const restarted=Object.create(RemoteServer.prototype);restarted.app=app;restarted.getBrowserAccessMode=()=> 'liturgia';restarted.listLiturgiaAccountUsers=async()=>({users:[{email:'owner@example.test',id:'owner',isOwner:true,grants:{'songs.view':true}}]});restarted.authorizeClient=jest.fn();
  expect(await restarted.authorizeStoredSession({},'phone','Phone',first)).toBe(true);
  expect(restarted.authorizeClient.mock.calls[0][8]).toBe(first);
  expect(await restarted.authorizeStoredSession({},'other','Other',first)).toBe(false);
  expect(RemoteServer.readAccessStore(app).sessions).toHaveLength(2);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('access policy disconnects only browser sessions',()=>{
 const server=Object.create(RemoteServer.prototype),browser={close:jest.fn()},native={close:jest.fn()};
 server.clients=new Map([[browser,{authed:true,access:'open'}],[native,{authed:true,access:'paired'}]]);
 server.disconnectBrowserSessions();expect(browser.close).toHaveBeenCalled();expect(server.clients.get(browser).authed).toBe(false);expect(native.close).not.toHaveBeenCalled();
});

test('active remote notification never accesses a destroyed BrowserWindow',()=>{
 const {server}=setup();
 server.mainWindow={isDestroyed:()=>true,get webContents(){throw Error('Object has been destroyed')}};
 expect(()=>server.notifyActiveRemotes()).not.toThrow();
 server.mainWindow={isDestroyed:()=>false,get webContents(){throw Error('Object has been destroyed')}};
 expect(()=>server.notifyActiveRemotes()).not.toThrow();
});
test('active remotes are deduplicated and exclude closed or unauthenticated clients',()=>{
 const {server,contents,sockets}=setup();server.clients.set({readyState:WebSocket.OPEN},{authed:true,deviceId:'tablet-0',deviceName:'Tablet'});
 server.clients.set({readyState:3},{authed:true,deviceId:'closed'});
 server.clients.set({readyState:WebSocket.OPEN},{authed:false,deviceId:'pending'});
 server.notifyActiveRemotes();expect(contents.send).toHaveBeenCalledWith('remote-active-clients',expect.arrayContaining([expect.objectContaining({id:'tablet-0',name:'Tablet'})]));
 expect(server.getActiveRemoteClients()).toHaveLength(2);
});
test('cached canvas is sent immediately only to authorized presentation viewers',()=>{const {server,messages,sockets}=setup();server.clients.get(sockets[0]).grants['presentation.view']=true;server.broadcastState('state',{remoteCanvases:{preview:'data:image/jpeg;base64,abc'},preview:{songs:[]}});server.handleSubscribe(sockets[0],{events:['state']});server.handleSubscribe(sockets[1],{events:['state']});expect(messages[0][1]).toMatchObject({type:'STATE_UPDATE',data:{remoteCanvases:{preview:'data:image/jpeg;base64,abc'}}});expect(messages[1]).toEqual([{type:'SUBSCRIBED',events:['state']}]);});
