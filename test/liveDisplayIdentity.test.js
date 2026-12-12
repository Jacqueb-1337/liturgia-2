const {targets,identify,resolve,remember}=require('../lib/liveDisplayIdentity');
const laptop={id:1,label:'Built-in Display',internal:true};
const stage={id:42,label:'Stage TV',internal:false};
const second={id:56,label:'Confidence monitor',internal:false};
test('saved targets do not depend on enumeration order',()=>{
 const s={liveDisplays:[42,0]};expect(targets(s)).toEqual([42]);
 expect(resolve(42,identify(stage,[laptop,stage]),[stage,laptop])).toBe(stage);
});
test('disconnected target never falls back to laptop',()=>{
 const identity=identify(stage,[laptop,stage]);
 expect(resolve(42,identity,[laptop])).toBeNull();
 expect(resolve(42,null,[laptop])).toBeNull();
 expect(remember({liveDisplays:[42],liveDisplayIdentities:{42:identity}},[laptop])).toEqual({42:identity});
});
test('uniquely identified display reconnects even with a new OS id',()=>{
 const identity=identify(stage,[laptop,stage]),reconnected={...stage,id:99};
 expect(resolve(42,identity,[second,laptop,reconnected])).toBe(reconnected);
});
test('ambiguous or recycled ids cannot open on another screen',()=>{
 const identity=identify(stage,[laptop,stage]);
 expect(resolve(42,identity,[{...laptop,id:42}])).toBeNull();
 expect(resolve(42,identity,[{...stage,id:98},{...stage,id:99}])).toBeNull();
 expect(resolve(42,identify(stage,[stage,{...stage,id:99}]),[{...stage,id:98}])).toBeNull();
});
test('explicit empty or network-only assignments do not open any physical window',()=>{
 expect(targets({liveDisplays:[],defaultDisplay:1})).toEqual([]);
 expect(targets({liveDisplays:[0],defaultDisplay:1})).toEqual([]);
 expect(targets({})).toEqual([]);
});
