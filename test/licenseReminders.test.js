const {describe,createLicenseReminders}=require('../lib/licenseReminders');
const day=86400000, now=Date.UTC(2027,0,1);
const make=(days,extra={})=>({source:'server',email:'church@example.org',active:true,founder:true,stripe_customer_linked:false,expires_at:(now+days*day)/1000,...extra});
test.each([[31,0],[30,1],[15,1],[14,2],[8,2],[7,3],[2,3],[1,4],[0.25,4]])('threshold %s days -> %s',(d,r)=>expect(describe(make(d),now).rank).toBe(r));
test('classifies paid, trial and unknown without assuming Stripe linkage',()=>{
 expect(describe(make(10),now).severity).toBe('warning');
 expect(describe(make(10,{stripe_customer_linked:true}),now).severity).toBe('info');
 expect(describe(make(10,{stripe_customer_linked:undefined}),now).severity).toBe('info');
 expect(describe(make(10),now).actions[0].id).toBe('license-buy');
 expect(describe(make(10,{stripe_customer_linked:true}),now).actions[0].id).toBe('license-account');
});
test('only server-confirmed expired inactive licenses get red error',()=>{
 expect(describe(make(-1,{active:false}),now).severity).toBe('error');
 expect(describe(make(-1,{source:'offline-cache',active:false}),now)).toBeNull();
 expect(describe(make(3,{source:'jwt-fallback'}),now)).toBeNull();
 expect(describe(make(-1),now)).toBeNull();
});

test('missed windows coalesce and persist; renewal clears old warning',()=>{
 const store=new Map(),msgs=new Map(),added=[];
 const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 const notifications={getMessages:()=>[...msgs.values()],resolve:id=>msgs.delete(id),add:n=>{added.push(n);msgs.set(n.id,n);}};
 const s=make(30);
 let c=createLicenseReminders({storage,notifications});
 c.update(s,now);c.update(s,now+day);
 expect(added).toHaveLength(1);
 c=createLicenseReminders({storage,notifications});
 c.update(s,now+24*day);c.update(s,now+25*day);
 expect(added).toHaveLength(2);
 expect(added[1].revision.endsWith('|3')).toBe(true);
 expect(msgs.size).toBe(1);
 c.update(s,now+29*day);
 expect(added).toHaveLength(3);
 c.update({...s,active:false},now+30*day);
 expect(added[3].severity).toBe('error');
 c.update(make(60),now+30*day-1);
 expect(msgs.size).toBe(0);
 c.update(make(65),now+36*day);
 expect(added).toHaveLength(5);
});
test('transient connection failure does not become expiration',()=>{
 const notifications={getMessages:()=>[],resolve:jest.fn(),add:jest.fn()};
 const c=createLicenseReminders({notifications});
 c.update({active:false,reason:'error'},now);
 expect(notifications.add).not.toHaveBeenCalled();
});

test('unknown founders check billing once, reclassify same reminder without a new revision',()=>{
 jest.useFakeTimers().setSystemTime(now);
 try{
 const store=new Map(),msgs=new Map(),added=[];
 const storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 const notifications={getMessages:()=>[...msgs.values()],resolve:id=>msgs.delete(id),add:n=>{added.push(n);msgs.set(n.id,n);}};
 const s=make(14,{stripe_customer_linked:undefined});
 let c=createLicenseReminders({storage,notifications});
 c.update(s,now);
 const key=c.beginLinkCheck(s,now);
 expect(key).toBeTruthy();
 expect(c.beginLinkCheck(s,now+1000)).toBeNull();
 c.setLink(false,key);
 expect(added[0].severity).toBe('info');
 expect(added[1].severity).toBe('warning');
 expect(added[1].revision).toBe(added[0].revision);
 expect(msgs.size).toBe(1);
 c=createLicenseReminders({storage,notifications});c.update(s,now);
 expect(c.beginLinkCheck(s,now)).toBeNull();
 expect(added).toHaveLength(2);
 c.update({reason:'signed-out'},now);
 expect(msgs.size).toBe(0);
 c.setLink(true,key);
 expect(msgs.size).toBe(0);
 }finally{jest.useRealTimers();}
});

