const {createPublisher,addresses}=require('../lib/displayDiscoveryPublisher');
const ip=(address,netmask='255.255.255.0')=>({address,netmask,internal:false});
test('advertises on each usable LAN interface and recovers network changes',()=>{
 jest.useFakeTimers();let n={wifi:[ip('192.168.1.2')],vpn:[ip('10.93.1.2','255.255.255.255')],offline:[ip('169.254.1.1')]};const made=[];
 class Bonjour{constructor(opts,err){this.opts=opts;this.publish=jest.fn(()=>({on:jest.fn(),stop:jest.fn()}));this.destroy=jest.fn();made.push(this);}}
 const p=createPublisher({Bonjour,networks:()=>n});p.publish(0,{name:'test',type:'liturgia-display',port:7777});
 expect(addresses(n)).toEqual(['192.168.1.2']);expect(made[0].opts).toEqual({interface:'192.168.1.2',bind:'0.0.0.0'});expect(made[0].publish).toHaveBeenCalledWith(expect.objectContaining({port:7777,probe:false}));
 n={wifi:[ip('192.168.1.3')],ethernet:[ip('192.168.2.3')]};jest.advanceTimersByTime(5000);expect(made[0].destroy).toHaveBeenCalled();expect(made.slice(1).map(x=>x.opts.interface)).toEqual(['192.168.1.3','192.168.2.3']);p.stop();expect(made.slice(1).every(x=>x.destroy.mock.calls.length===1)).toBe(true);jest.useRealTimers();
});
