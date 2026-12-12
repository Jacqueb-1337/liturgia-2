const {attach,portKey}=require('../lib/windowsDisplayIdentity');
const {identify,resolve}=require('../lib/liveDisplayIdentity');
const bounds=(x)=>({x,y:0,width:1920,height:1080});
const row=(x,connector,monitor)=>({...bounds(x),adapter:'GPU1',technology:5,connector,monitor});
const display=(id,x)=>({id,label:'Identical TV',internal:false,bounds:bounds(x)});
test('maps physical Windows rectangles, not display enumeration order',()=>{
 const a=row(0,0,'TV-A'),b=row(1920,1,'TV-B');
 const [second,first]=attach([display(22,1920),display(11,0)],[a,b],x=>x);
 expect(first.portKey).toBe(portKey(a));expect(second.portKey).toBe(portKey(b));
});
test('port binding survives replaced monitor and reassigned Electron ID',()=>{
 const [a,b]=attach([display(11,0),display(22,1920)],[row(0,0,'TV-A'),row(1920,1,'TV-B')],x=>x);
 const saved=identify(a,[a,b],'port');
 expect(resolve(11,saved,[b])).toBeNull();
 const [replacement]=attach([display(99,1920)],[row(1920,0,'TV-C')],x=>x);
 expect(resolve(11,saved,[b,replacement])).toBe(replacement);
 expect(resolve(11,identify(a,[a,b]),[replacement,b])).toBeNull();
});
test('ambiguous mirrored or missing native paths do not get port identity',()=>{
 const d=display(11,0),rows=[row(0,0,'TV-A'),row(0,1,'TV-B')];
 expect(attach([d],rows,x=>x)[0].portKey).toBeUndefined();
 expect(attach([d],[],x=>x)[0].portKey).toBeUndefined();
});
