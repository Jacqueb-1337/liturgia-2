/* Data-only widget design and canonical preview/output renderer. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.WidgetDesign=api;})(globalThis,()=>{
 const clamp=(v,min,max,f)=>v!=null&&v!==''&&Number.isFinite(Number(v))?Math.min(max,Math.max(min,Number(v))):f;
 const color=(v,f)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:f;
 const choice=(v,list,f)=>list.includes(v)?v:f;
 const imagePath=v=>typeof v==='string'&&v.length<=2048&&/^(?:[a-z]:[\\/]|\/)/i.test(v)&&/\.(?:png|jpe?g|webp|bmp)$/i.test(v)?v:'';
 const fonts=['sans-serif','serif','monospace'];
 const layer=(text,x,y,size)=>({text,x,y,w:.8,h:.18,size,color:'#ffffff',font:'sans-serif',weight:700,align:'center',opacity:1});
 function defaults(kind='timer'){
  const timer=kind==='timer';
  return {version:1,background:{mode:timer?'gradient':'transparent',imagePath:'',fit:'cover',stops:[{color:'#0b8793',position:0},{color:'#360033',position:100}],angle:90,opacity:1,zoom:1,x:50,y:50,cropLeft:0,cropRight:0,cropTop:0,cropBottom:0},layers:timer?[layer('{{title}}',.1,.16,6),layer('{{timer}}',.1,.38,16),layer('{{subtitle}}',.1,.7,4)]:kind==='lowerthird'?[layer('{{name}}',.1,.2,12),layer('{{title}}',.1,.48,8)]:[layer('{{title}}',.1,.32,12)]};
 }
 function normalize(raw,kind='timer'){
  if(typeof raw==='string'){if(raw.length>12000)return null;try{raw=JSON.parse(raw);}catch{return null;}}
  if(!raw||raw.version!==1||!Array.isArray(raw.layers))return null;
  const d=defaults(kind),b=raw.background||{};
  const stops=Array.isArray(b.stops)&&b.stops.length>=2?b.stops.slice(0,8).map((s,i)=>({color:color(s?.color,'#ffffff'),position:clamp(s?.position,0,100,i*100/Math.max(1,b.stops.length-1))})).sort((a,b)=>a.position-b.position):d.background.stops;
  const background={mode:choice(b.mode,['transparent','solid','gradient','image'],d.background.mode),imagePath:imagePath(b.imagePath),fit:choice(b.fit,['cover','contain','fill'],'cover'),stops,angle:clamp(b.angle,0,360,90),opacity:clamp(b.opacity,0,1,1),zoom:clamp(b.zoom,.25,4,1),x:clamp(b.x,0,100,50),y:clamp(b.y,0,100,50)};
  for(const key of ['cropLeft','cropRight','cropTop','cropBottom'])background[key]=clamp(b[key],0,49,0);
  const layers=raw.layers.slice(0,8).map(t=>{const x=clamp(t?.x,0,.95,.1),y=clamp(t?.y,0,.95,.1);return {text:typeof t?.text==='string'?t.text.slice(0,160):'',x,y,w:clamp(t?.w,.05,1-x,Math.min(.8,1-x)),h:clamp(t?.h,.05,1-y,Math.min(.18,1-y)),size:clamp(t?.size,1,60,8),color:color(t?.color,'#ffffff'),font:choice(t?.font,fonts,'sans-serif'),weight:choice(Number(t?.weight),[400,700],700),align:choice(t?.align,['left','center','right'],'center'),opacity:clamp(t?.opacity,0,1,1)};});
  return {version:1,background,layers};
 }
 function formatTimer(seconds,format){const s=Math.max(0,Math.ceil(Number(seconds)||0)),pad=n=>String(n).padStart(2,'0');if(format==='seconds')return String(s);if(format==='hh:mm:ss'||(format!=='mm:ss'&&s>=3600))return [pad(Math.floor(s/3600)),pad(Math.floor(s%3600/60)),pad(s%60)].join(':');return pad(Math.floor(s/60))+':'+pad(s%60);}
 function resolve(text,params={},remaining=0,now=new Date()){
  return text.replace(/\{\{\s*(timer|time|date|title|subtitle|name)(?::(seconds|mm:ss|hh:mm:ss))?\s*\}\}/gi,(_,key,fmt)=>{
   key=key.toLowerCase();if(key==='timer')return formatTimer(remaining,fmt?.toLowerCase());if(key==='time')return now.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});if(key==='date')return now.toLocaleDateString();return String(params[key]??'');
  });
 }
 function render(stage,design,params={},remaining=0,now=new Date()){
  stage.replaceChildren();Object.assign(stage.style,{position:'relative',overflow:'hidden',isolation:'isolate'});
  const doc=stage.ownerDocument,b=design.background,clip=doc.createElement('div'),bg=doc.createElement('div'),width=b.zoom*100,height=b.zoom*100;
  const l=b.cropLeft/100,r=b.cropRight/100,t=b.cropTop/100,bot=b.cropBottom/100;
  const cw=Math.max(.02,1-l-r),ch=Math.max(.02,1-t-bot);
  Object.assign(clip.style,{position:'absolute',overflow:'hidden',left:((100-width)*b.x/100+width*l)+'%',top:((100-height)*b.y/100+height*t)+'%',width:width*cw+'%',height:height*ch+'%',opacity:String(b.opacity)});
  Object.assign(bg.style,{position:'absolute',width:100/cw+'%',height:100/ch+'%',left:-100*l/cw+'%',top:-100*t/ch+'%',background:b.mode==='gradient'?'linear-gradient('+b.angle+'deg,'+b.stops.map(s=>s.color+' '+s.position+'%').join(',')+')':b.mode==='solid'?b.stops[0].color:'transparent'});
  if(b.mode==='image'&&b.imagePath&&params.imageUrl){const img=doc.createElement('img');img.alt='';img.src=params.imageUrl;Object.assign(img.style,{width:'100%',height:'100%',display:'block',objectFit:b.fit||'cover',objectPosition:b.x+'% '+b.y+'%'});bg.append(img);}
  clip.append(bg);stage.append(clip);

  const size=stage.clientHeight||1080;
  design.layers.forEach((t,index)=>{const el=doc.createElement('div');el.dataset.widgetLayer=String(index);
   Object.assign(el.style,{position:'absolute',left:t.x*100+'%',top:t.y*100+'%',width:t.w*100+'%',height:t.h*100+'%',display:'flex',alignItems:'center',justifyContent:{left:'flex-start',center:'center',right:'flex-end'}[t.align],textAlign:t.align,whiteSpace:'pre-wrap',overflowWrap:'anywhere',overflow:'hidden',fontFamily:t.font,fontWeight:String(t.weight),fontSize:size*t.size/100+'px',lineHeight:'1.05',color:t.color,opacity:String(t.opacity),boxSizing:'border-box'});
   el.textContent=resolve(t.text,params,remaining,now);stage.append(el);
  });
 }
 return {defaults,normalize,formatTimer,resolve,render,fonts,layer,imagePath};
});
