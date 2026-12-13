const {createWidgetDesigner}=require('../lib/widgetDesigner');
const Design=require('../obs/designer/design');
beforeEach(()=>{document.body.innerHTML='<div class="color-editor-content"><div id="designer"></div></div>';window.matchMedia=()=>({matches:true});});
const find=(root,text)=>[...root.querySelectorAll('button')].find(b=>b.textContent===text);
test('custom design opens floating properties, inserts variables and roundtrips',()=>{
 const root=document.getElementById('designer'),editor=createWidgetDesigner(root);
 editor.load('timer');editor.setParams({seconds:65,title:'Welcome'});expect(editor.serialize()).toBeNull();
 find(root,'Customize design').click();expect(root.querySelector('.wd-stage').textContent).toContain('01:05');
 find(root,'+ Add text').click();const floating=document.getElementById('source-inspector');expect(floating.hidden).toBe(false);
 const text=floating.querySelector('textarea');text.value='Starts in ';text.dispatchEvent(new Event('input'));text.setSelectionRange(text.value.length,text.value.length);find(floating,'Timer').click();
 const saved=editor.serialize();expect(Design.normalize(saved).layers.at(-1).text).toBe('Starts in {{timer}}');
 editor.close();expect(floating.hidden).toBe(true);editor.load('timer',saved);expect(editor.serialize()).toBe(saved);
 find(root,'Use original template').click();expect(editor.serialize()).toBeNull();
});