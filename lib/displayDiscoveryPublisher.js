const os=require('os'),net=require('net');
function addresses(n){return [...new Set(Object.values(n).flat().filter(x=>x&&!x.internal&&net.isIPv4(x.address)&&!x.address.startsWith('169.254.')&&x.netmask!=='255.255.255.255').map(x=>x.address))].sort();}
function createPublisher({Bonjour,networks=()=>os.networkInterfaces(),onError=()=>{}}){
 const services=new Map(),clients=new Map();let timer;
 function drop(ip,c){try{c.bonjour.destroy();}catch(e){onError(e);}clients.delete(ip);}
 function add(c,id,config){try{const s=c.bonjour.publish({...config,probe:false});s.on('error',onError);c.services.set(id,s);}catch(e){onError(e);}}
 function refresh(){
  const ips=services.size?addresses(networks()):[];
  for(const [ip,c] of clients)if(!ips.includes(ip))drop(ip,c);
  for(const ip of ips){if(!clients.has(ip)){try{clients.set(ip,{bonjour:new Bonjour({interface:ip,bind:'0.0.0.0'},onError),services:new Map()});}catch(e){onError(e);}}const c=clients.get(ip);if(c)for(const [id,config] of services)if(!c.services.has(id))add(c,id,config);}
 }
 function remove(id){services.delete(id);for(const c of clients.values()){try{c.services.get(id)?.stop();}catch(e){onError(e);}c.services.delete(id);}refresh();if(!services.size){clearInterval(timer);timer=null;}}
 return {publish(id,config){remove(id);services.set(id,config);refresh();if(!timer){timer=setInterval(refresh,5000);timer.unref?.();}},remove,refresh,stop(){for(const id of [...services.keys()])remove(id);}};
}
module.exports={addresses,createPublisher};
