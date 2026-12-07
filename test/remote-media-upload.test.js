const fs=require('fs'),os=require('os'),path=require('path');
const upload=require('../lib/remoteMediaUpload');
let dir;
beforeEach(()=>{dir=fs.mkdtempSync(path.join(os.tmpdir(),'liturgia-upload-'));});
afterEach(()=>fs.rmSync(dir,{recursive:true,force:true}));
test('ordered chunks commit and duplicate names do not overwrite',()=>{
 for(let n=0;n<2;n++){
  const {id}=upload.begin('tablet',dir,{name:'picture.png',size:4});
  expect(upload.chunk('tablet',{id,offset:0,base64:'AQI='}).received).toBe(2);
  upload.chunk('tablet',{id,offset:2,base64:'AwQ='});
  const m=upload.commit('tablet',{id});
  expect(m.name).toBe(n?'picture_1.png':'picture.png');
  expect([...fs.readFileSync(m.path)]).toEqual([1,2,3,4]);
 }
});
test('rejects traversal, executables, excessive size, other owners and wrong offsets',()=>{
 for(const name of ['../a.png','a.exe','a\\b.png','x:stream.png'])expect(()=>upload.begin('a',dir,{name,size:4})).toThrow();
 expect(()=>upload.begin('a',dir,{name:'a.png',size:upload.MAX+1})).toThrow();
 const {id}=upload.begin('a',dir,{name:'a.png',size:4});
 expect(()=>upload.chunk('b',{id,offset:0,base64:'AQI='})).toThrow();
 expect(()=>upload.chunk('a',{id,offset:1,base64:'AQI='})).toThrow();
 expect(()=>upload.commit('a',{id})).toThrow();
 upload.abort('a',{id});expect(fs.readdirSync(dir)).toEqual([]);
});
