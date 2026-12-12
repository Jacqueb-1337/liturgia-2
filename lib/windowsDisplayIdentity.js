'use strict';
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const connectorNames={5:'HDMI',4:'DVI',10:'DisplayPort',11:'Embedded DisplayPort',0:'VGA',[-2147483648]:'Internal display'};
const sameRect=(a,b)=>['x','y','width','height'].every(k=>Math.abs(a[k]-b[k])<=1);
const portKey=r=>r.adapter&&Number.isInteger(r.connector)&&Number.isInteger(r.technology)?JSON.stringify([r.adapter.toLowerCase(),r.technology,r.connector]):null;
function attach(displays,rows,toDip){
 return displays.map(d=>{
  const matches=rows.filter(r=>sameRect(toDip({x:r.x,y:r.y,width:r.width,height:r.height}),d.bounds));
  if(matches.length!==1)return d;
  const r=matches[0],key=portKey(r);
  return {...d,monitorKey:r.monitor?.toLowerCase()||null,portKey:key&&rows.filter(x=>portKey(x)===key).length===1?key:null,connectorLabel:connectorNames[r.technology]||'Output '+r.technology,connectorInstance:r.connector};
 });
}
function readPaths(){
 const source=fs.readFileSync(path.join(__dirname,'windows-display-paths.ps1'),'utf8');
 const command=Buffer.from(source,'utf16le').toString('base64');
 const r=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',command],{encoding:'utf8',windowsHide:true,timeout:6000,maxBuffer:1024*1024});
 if(r.error||r.status!==0)throw r.error||new Error('Windows display query failed: '+r.stderr);
 return JSON.parse(r.stdout.trim());
}
module.exports={attach,readPaths,portKey};
