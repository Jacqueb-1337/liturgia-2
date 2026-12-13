const {app,BrowserWindow,nativeImage}=require('electron'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const root=path.join(__dirname,'..'),Design=require('../obs/designer/design');
app.whenReady().then(async()=>{
 const png=nativeImage.createFromBitmap(Buffer.from([0,0,255,255]),{width:1,height:1}).toPNG();
 const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/media'){res.setHeader('Content-Type','image/png');return res.end(png);}
 const name=path.basename(u.pathname);if(!['index.html','design.js','runtime.js'].includes(name)){res.statusCode=404;return res.end();}
 res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':'text/html');res.end(fs.readFileSync(path.join(root,'obs','designer',name)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const d=Design.defaults();d.layers=[];Object.assign(d.background,{mode:'image',imagePath:'C:/test/fixture.png',cropLeft:25,fit:'fill'});
 const w=new BrowserWindow({show:false,width:400,height:300,webPreferences:{backgroundThrottling:false}});
 await w.loadURL('http://127.0.0.1:'+server.address().port+'/obs/designer/index.html?'+new URLSearchParams({design:JSON.stringify(d)}));
 const run=s=>w.webContents.executeJavaScript(s);
 await run("document.querySelector('img').decode()");
 await run(fs.readFileSync(path.join(root,'vendor/html2canvas.min.js'),'utf8'));
 const result=await run("(async()=>{const c=await html2canvas(document.documentElement,{backgroundColor:null});const p=c.getContext('2d');return [Array.from(p.getImageData(10,100,1,1).data),Array.from(p.getImageData(200,100,1,1).data)]})()");
 console.log(JSON.stringify(result));assert.equal(result[0][3],0);assert.equal(result[1][0],255);server.close();app.exit(0);
}).catch(e=>{console.error(e);app.exit(1)});