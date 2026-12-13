const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','live.html'),'utf8');
function extract(a,b){return html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));}
function setup(type='PNG',clear=true,render=jest.fn(async()=>{})){
 const ctx={fillRect:jest.fn(),clearRect:jest.fn(),drawImage:jest.fn()};
 const textCtx={clearRect:jest.fn(),drawImage:jest.fn()},gifBg={style:{}};
 const content={text:'Words',backgroundMedia:{type,path:'a'},styles:{global:{bgBlur:20,overlayOpacity:0.4}}};
 const f=new Function('window','canvas','ctx','textCtx','gifBg','document','renderBackgroundToCanvas','drawLicenseWatermark','setGifBg','renderTextToCanvas','cancelAnimationFrame','clear',extract('function createLiveClearPresentation(','function setLiveMode(')+'\nlet isClearMode=clear,isBlackMode=false,liveRenderToken=0,currentAnimationFrameId=null;'+extract('async function refreshContentWithWatermark(','function drawLicenseWatermark(')+'\nreturn {refresh:refreshContentWithWatermark,change:()=>{isClearMode=!isClearMode;liveRenderToken++;}}');
 const api=f({currentContent:content},{width:1920,height:1080},ctx,textCtx,gifBg,{createElement:()=>({})},render,jest.fn(),jest.fn(),jest.fn(),jest.fn(),clear);
 return {api,ctx,textCtx,gifBg,content,render};
}
test('license refresh keeps static clear background raw',async()=>{
 const t=setup();await t.api.refresh();expect(t.render.mock.calls[0][0]).toMatchObject({text:'',styles:{},clearPresentation:true});expect(t.content.styles.global.bgBlur).toBe(20);expect(t.ctx.drawImage).toHaveBeenCalled();
});
test('GIF refresh strips blur and overlay while clear',async()=>{
 const t=setup('GIF');await t.api.refresh();expect(t.gifBg.style.filter).toBe('');expect(t.ctx.fillStyle).toBe('rgba(0,0,0,0)');
});
test('late styled redraw cannot overwrite a newly cleared screen',async()=>{
 let finish;const t=setup('PNG',false,jest.fn(()=>new Promise(r=>{finish=r;})));
 const pending=t.api.refresh();t.api.change();finish();await pending;expect(t.ctx.drawImage).not.toHaveBeenCalled();
});
test('normal mode retains its configured blur and overlay',async()=>{
 const t=setup('GIF',false);await t.api.refresh();expect(t.gifBg.style.filter).toBe('blur(20px)');expect(t.ctx.fillStyle).toBe('rgba(0,0,0,0.4)');
});
