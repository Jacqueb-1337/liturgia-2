require('./sourceAddMenu');
const Design=require('../obs/designer/design');
const Floating=require('./sourceInspector');const {pathToFileURL}=require('url');
function createWidgetDesigner(root,{importImage}={}){
 const doc=root.ownerDocument,win=doc.defaultView;
 const el=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(text,fn,cls='wd-button')=>{const b=el('button',text,cls);b.type='button';b.onclick=fn;return b;};
 const dummy=el('div');dummy.hidden=true;const inspector=Floating.mount(dummy);
 let kind='timer',design=null,enabled=false,params={},selected=-1,gesture=null;
 const shell=el('div',null,'wd-shell'),head=el('div',null,'wd-toolbar'),toggle=button('Customize design',()=>{enabled=!enabled;if(enabled&&!design)design=Design.defaults(kind);reflect();}),reset=button('Reset design',()=>{design=Design.defaults(kind);selected=-1;inspector.hide();reflect();});
 head.append(toggle,reset);const workspace=el('div',null,'wd-workspace'),list=el('div',null,'wd-layer-list'),stageWrap=el('div',null,'wd-stage-wrap'),stage=el('div',null,'wd-stage');stageWrap.append(stage);workspace.append(list,stageWrap);shell.append(head,workspace);root.append(shell);
 const paint=()=>{if(!enabled||!design)return;Design.render(stage,design,{...params,imageUrl:design.background.imagePath?pathToFileURL(design.background.imagePath).href:null},Math.max(0,Number(params.seconds)||0));if(selected>=0){const layer=stage.querySelector('[data-widget-layer="'+selected+'"]');if(layer){layer.classList.add('wd-selected');const handle=el('div',null,'wd-resize');handle.dataset.resize='1';layer.append(handle);}}};
 const label=(p,name)=>{const row=el('label',name,'wd-field');p.append(row);return row;};
 const field=(p,name,type,value,change,min,max,step)=>{const row=label(p,name),input=el(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.value=value;if(min!=null)input.min=min;if(max!=null)input.max=max;if(step!=null)input.step=step;input.addEventListener('input',()=>{change(type==='number'||type==='range'?Number(input.value):input.value);paint();});row.append(input);return input;};
 const choices=(p,name,value,options,change)=>{const row=label(p,name),group=el('div',null,'wd-choices');row.append(group);for(const [v,t] of options){const b=button(t,()=>{change(v);for(const c of group.children)c.setAttribute('aria-pressed',String(c===b));paint();});b.setAttribute('aria-pressed',String(v===value));group.append(b);}return group;};
 function inspect(index,animate=false){
  if(!enabled||!design)return;selected=index;paint();
  inspector.showAudio('widget',String(index),index<0?'Background':'Text layer '+(index+1),p=>{
   if(index<0){const b=design.background;
    choices(p,'Background type',b.mode,[['transparent','None'],['solid','Solid'],['gradient','Gradient'],['image','Image']],v=>{b.mode=v;inspect(-1);});
    if(b.mode!=='transparent'){
     if(b.mode==='image'){
      const file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/webp,image/bmp';file.hidden=true;p.append(file);
      const status=el('small',b.imagePath?b.imagePath.split(/[\\/]/).pop():'Choose a background image');p.append(status,button('Choose image',()=>file.click()));
      file.onchange=async()=>{if(!file.files?.[0]||!importImage)return;try{const saved=await importImage(file.files[0]);if(saved&&design?.background===b){b.imagePath=saved;paint();inspect(-1);}}catch(e){status.textContent=e.message||'Image import failed';}};
      choices(p,'Image fit',b.fit||'cover',[['cover','Fill'],['contain','Fit'],['fill','Stretch']],v=>b.fit=v);
     }else{
     const stops=el('div',null,'wd-stops');p.append(stops);
     for(let i=0;i<(b.mode==='solid'?1:b.stops.length);i++){const s=b.stops[i];field(stops,'Color '+(i+1),'color',s.color,v=>s.color=v);if(b.mode==='gradient'){field(stops,'Position %','range',s.position,v=>s.position=v,0,100,1);if(b.stops.length>2)stops.append(button('Remove stop',()=>{b.stops.splice(i,1);inspect(-1);}));}}
     if(b.mode==='gradient'){if(b.stops.length<8)p.append(button('Add gradient stop',()=>{b.stops.push({color:'#ffffff',position:50});inspect(-1);}));field(p,'Angle','range',b.angle,v=>b.angle=v,0,360,1);}
     }
     field(p,'Opacity','range',b.opacity,v=>b.opacity=v,0,1,.01);field(p,'Scale','range',b.zoom,v=>b.zoom=v,.25,4,.01);
     field(p,'Horizontal pan','range',b.x,v=>b.x=v,0,100,1);field(p,'Vertical pan','range',b.y,v=>b.y=v,0,100,1);
     for(const [key,title] of [['cropLeft','Crop left'],['cropRight','Crop right'],['cropTop','Crop top'],['cropBottom','Crop bottom']])field(p,title,'range',b[key],v=>b[key]=v,0,49,1);
    }return;
   }
   const t=design.layers[index];if(!t)return;
   const text=field(p,'Text','textarea',t.text,v=>{t.text=v.slice(0,160);});text.maxLength=160;text.rows=3;
   const vars=el('div',null,'wd-choices');p.append(vars);
   for(const [key,title] of [['timer','Timer'],['timer:hh:mm:ss','HH:MM:SS'],['time','Time'],['date','Date'],['title','Title'],['subtitle','Subtitle'],['name','Name']])vars.append(button(title,()=>{const token='{{'+key+'}}',start=text.selectionStart??text.value.length,end=text.selectionEnd??start;text.setRangeText(token,start,end,'end');t.text=text.value.slice(0,160);text.value=t.text;paint();}));
   choices(p,'Font',t.font,Design.fonts.map(v=>[v,v]),v=>t.font=v);choices(p,'Weight',t.weight,[[400,'Regular'],[700,'Bold']],v=>t.weight=v);choices(p,'Alignment',t.align,[['left','Left'],['center','Center'],['right','Right']],v=>t.align=v);
   field(p,'Font size (% of canvas height)','range',t.size,v=>t.size=v,1,60,.5);field(p,'Color','color',t.color,v=>t.color=v);field(p,'Opacity','range',t.opacity,v=>t.opacity=v,0,1,.01);
   for(const [key,title] of [['x','Left'],['y','Top'],['w','Width'],['h','Height']])field(p,title+' %','number',Math.round(t[key]*100),v=>{t[key]=Math.max(0,Math.min(100,v))/100;const n=Design.normalize(design,kind);Object.assign(t,n.layers[index]);},0,100,1);
  },animate?()=>[...list.querySelectorAll('[data-widget-info]')].find(b=>b.dataset.widgetInfo===String(index)):undefined);
 }
 function rows(){
  list.replaceChildren();const heading=el('strong','Layers','wd-heading');list.append(heading);
  function row(name,index){const r=el('div',null,'wd-row');const select=button(name,()=>{selected=index;paint();},'wd-layer-name');const info=button('',()=>inspect(index,true));info.dataset.widgetInfo=String(index);info.innerHTML='<i class="fa-solid fa-circle-info" aria-hidden="true"></i>';info.title='Properties: '+name;info.setAttribute('aria-label',info.title);r.append(select,info);if(index>=0){const remove=button('×',()=>{design.layers.splice(index,1);selected=-1;inspector.hide();rows();paint();});remove.setAttribute('aria-label','Remove '+name);r.append(remove);}list.append(r);}
  for(let i=design.layers.length-1;i>=0;i--)row('Text '+(i+1),i);row('Background',-1);
  const add=button('+ Add text',()=>{if(design.layers.length>=8)return;design.layers.push(Design.layer('Text',.1,.4,8));rows();inspect(design.layers.length-1,true);});add.disabled=design.layers.length>=8;list.append(add);
 }
 function reflect(){toggle.textContent=enabled?'Use original template':'Customize design';toggle.setAttribute('aria-pressed',String(enabled));workspace.hidden=!enabled;reset.hidden=!enabled;root.closest('.color-editor-content')?.classList.toggle('wd-expanded',enabled);if(enabled){rows();paint();}else inspector.hide();}
 stage.addEventListener('pointerdown',e=>{if(e.button!==0||!enabled)return;const node=e.target.closest('[data-widget-layer]');if(!node)return;selected=Number(node.dataset.widgetLayer);const t=design.layers[selected],r=stage.getBoundingClientRect();gesture={id:e.pointerId,index:selected,resize:!!e.target.closest('[data-resize]'),x:e.clientX,y:e.clientY,w:r.width,h:r.height,start:{...t}};stage.setPointerCapture(e.pointerId);e.preventDefault();paint();});
 stage.addEventListener('pointermove',e=>{if(!gesture||gesture.id!==e.pointerId)return;const g=gesture,t=design.layers[g.index],dx=(e.clientX-g.x)/g.w,dy=(e.clientY-g.y)/g.h;if(g.resize){t.w=Math.max(.05,Math.min(1-t.x,g.start.w+dx));t.h=Math.max(.05,Math.min(1-t.y,g.start.h+dy));}else{t.x=Math.max(0,Math.min(1-t.w,g.start.x+dx));t.y=Math.max(0,Math.min(1-t.h,g.start.y+dy));}paint();});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,()=>{gesture=null;});
 if(win.ResizeObserver)new win.ResizeObserver(paint).observe(stage);
 reflect();
 return {load(k,raw){kind=k;design=Design.normalize(raw,k);enabled=!!design;selected=-1;inspector.hide();reflect();},setParams(p){params={...p};paint();},serialize(){return enabled?JSON.stringify(Design.normalize(design,kind)):null;},close(){inspector.hide();gesture=null;}};
}
module.exports={createWidgetDesigner};
