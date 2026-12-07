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
