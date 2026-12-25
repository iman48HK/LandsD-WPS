/* Local LAO-002 demo adapter. No government APIs, real authentication or outbound submission. */
(() => {
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)], labels=window.Lao002Labels;
Object.assign(labels,{
 browse:{en:'Browse',tc:'瀏覽',sc:'浏览'},
 clearSignature:{en:'Clear signature',tc:'清除簽署',sc:'清除签署'},
 signatureHelp:{en:'Draw a sample signature or press Enter to simulate signing.',tc:'請繪畫示例簽名或按 Enter 模擬簽署。',sc:'请绘制示例签名或按 Enter 模拟签署。'},
 demoFileLimit:{en:'Use no more than 3 MB of demonstration PDFs in total.',tc:'示範 PDF 文件合計不可超過 3 MB。',sc:'演示 PDF 文件合计不可超过 3 MB。'},inquiry:{en:'Application Inquiry',tc:'申請查詢',sc:'申请查询'},waiverApplication:{en:'Waiver Application',tc:'豁免書申請',sc:'豁免书申请'},demoWarning:{en:'WPS prototype — use fictional details and files only. Data stays in this browser, with no submission to LandsD. Sign-in and signatures are simulated.',tc:'WPS 原型 — 只使用虛構資料及文件，資料僅存於本瀏覽器，不會向地政總署提交。登入及簽署均為模擬。',sc:'WPS 原型 — 只使用虚构资料及文件，资料仅存于本浏览器，不会向地政总署提交。登录及签署均为模拟。'},demoFile:{en:'Use generated sample document',tc:'使用示例文件',sc:'使用示例文件'},demoMap:{en:'Click to place a pin. Demo routing always returns ISLANDS.',tc:'點擊地圖標示位置；示範一律轉交離島地政處。',sc:'点击地图标示位置；演示一律转交离岛地政处。'},demoRequired:{en:'Complete the required fields and select a map location.',tc:'請填妥必填欄位並在地圖選取位置。',sc:'请填写必填项目并在地图选取位置。'},labelBdConsultation:{en:'B/D consultation required',tc:'是否需要徵詢部門意見',sc:'是否需要征询部门意见'},yes:{en:'Yes',tc:'是',sc:'是'},no:{en:'No',tc:'否',sc:'否'},emailOtpNote:{en:'This email address will be used to receive a one-time password for accessing Application Inquiry.',tc:'此電郵地址將用於接收一次性密碼，以查閱申請查詢。',sc:'此电邮地址将用于接收一次性密码，以查阅申请查询。'},labelEmailConfirm:{en:'(6) Confirm Email Address',tc:'(6) 確認電郵地址',sc:'(6) 确认电邮地址'},placeHolderEmailConfirm:{en:'Please re-enter Email Address [e.g. abc@domain.com]',tc:'請再次輸入電郵地址 [例如 abc@domain.com]',sc:'请再次输入电邮地址 [例如 abc@domain.com]'},emailMismatch:{en:'The two email addresses do not match.',tc:'兩個電郵地址不相符。',sc:'两个电邮地址不相符。'},demoReceived:{en:'Demo submission received. Application ID:',tc:'已接收示範申請。申請編號：',sc:'已接收演示申请。申请编号：'},demoReset:{en:'Reset all form entries?',tc:'重置所有表格內容？',sc:'重置所有表格内容？'},maintenanceTitle:{en:'Under maintenance',tc:'系統維修中',sc:'系统维修中'}});
let lang='en',part=1,pin=null,pending=null;const form=$('#formv');
const tr=k=>labels[k]?.[lang]||k;
function translate(root=document){root.querySelectorAll('[i18ntext]').forEach(n=>{const value=tr(n.getAttribute('i18ntext'));if(n.matches('input,textarea'))n.placeholder=value;else n.textContent=value;});root.querySelectorAll('[i18nvalue]').forEach(n=>{n.value=labels[n.getAttribute('i18nvalue')]?.en||'';});}
function language(next){lang=next;document.documentElement.lang={en:'en',tc:'zh-Hant',sc:'zh-Hans'}[lang];translate();emailsMatch();$('.consentToDisclosureOfPersonalData_text').innerHTML=window.Lao002Consent[lang];$$('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===lang)));document.title='WPS demo · '+tr('title');dispatchEvent(new CustomEvent('wps-language',{detail:lang}));if(pending)renderReview();mode();}
function show(n){part=Math.max(1,Math.min(5,n));$$('.tabContent').forEach((e,i)=>e.classList.toggle('tabActive',i+1===part));$$('.tabNext>div').forEach((e,i)=>{e.classList.toggle('selected',i+1===part);e.querySelector('input').checked=i+1===part;});$$('[name=previousButton]').forEach(b=>b.disabled=part===1);$('#portal-error').textContent='';}
function input(name,label,type='text',required=true){return `<label class="w-100"><span i18ntext="${label}"></span><input class="form-control" id="${name}" name="${name}" type="${type}" maxlength="150" ${required?'required':''}></label>`;}
function choice(name,label,keys){return `<label class="w-100"><span i18ntext="${label}"></span><select class="form-control" name="${name}" id="${name}" required><option value="" i18ntext="pleaseChoose"></option>${keys.map(k=>`<option i18nvalue="${k}" i18ntext="${k}"></option>`).join('')}</select></label>`;}
function doc(name,required=true){
 return `<div class="upload-slot">
  <div class="upload-picker">
   <span class="upload-name" i18ntext="chooseFile"></span>
   <span class="upload-browse" i18ntext="browse"></span>
   <input type="file" accept=".pdf,application/pdf" class="sample-document" name="${name}" id="${name}" data-slot="${name}" ${required?'required':''}>
   ${required?'<span class="text-danger requireDot">*</span>':''}
  </div>
  <small class="remark" i18ntext="fileFormatRemark"></small>
  <button type="button" class="sample-file-button" data-sample="${name}" i18ntext="demoFile"></button>
 </div>`;
}
for(const slot of $$('[data-document]'))slot.innerHTML=doc(slot.dataset.document,slot.hasAttribute('data-required'));
function updateFileName(input){
 const display=input.parentElement.querySelector('.upload-name');
 if(input.files.length){
  display.removeAttribute('i18ntext');
  display.textContent=input.files[0].name;
 }else{
  display.setAttribute('i18ntext','chooseFile');
  display.textContent=tr('chooseFile');
 }
}
// The canvas is local to the form. Only the checked status reaches collect().
function addSignature(index){
 const co=index!==undefined;
 const name=co?'coSignature'+index:'ownerSignatureStatus';
 const title=co?'<span i18ntext="signatureOfCoOwner"></span> '+(index+1):'<span i18ntext="signatureOfOwner"></span>';
 const row=document.createElement('div');
 row.className='signature-row'+(co?' co-signature':'');
 row.innerHTML=`<label for="${name}">${title}</label>
  <div class="signature-pad">
   <span id="${name}-prompt">${title} (<span i18ntext="signatureRemark"></span>)</span>
   <canvas tabindex="0" role="button" aria-pressed="false" aria-labelledby="${name}-prompt" aria-describedby="${name}-help" width="760" height="500"></canvas>
   <span hidden id="${name}-help" i18ntext="signatureHelp"></span>
   <input hidden type="checkbox" required name="${name}" id="${name}">
   <button type="button" class="clear-signature" aria-labelledby="${name}-clear"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M3 11a9 9 0 0 1 16-5l2 2m0-6v6h-6M21 13a9 9 0 0 1-16 5l-2-2m0 6v-6h6"/></svg><span hidden id="${name}-clear" i18ntext="clearSignature"></span></button>
  </div>`;
 $('.signature_wrapper').append(row);
 translate(row);
 const canvas=row.querySelector('canvas'),status=row.querySelector('input'),ctx=canvas.getContext('2d');
 ctx.lineCap=ctx.lineJoin='round';
 ctx.lineWidth=5;
 let pointer=null;
 function mark(signed){
  status.checked=signed;
  canvas.setAttribute('aria-pressed',String(signed));
  if(signed&&canvas.hasAttribute('aria-invalid'))$('#portal-error').textContent='';
  canvas.removeAttribute('aria-invalid');
 }
 function clear(){
  pointer=null;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  mark(false);
 }
 row.querySelector('.clear-signature').onclick=clear;
 row.querySelector('label').onclick=e=>{e.preventDefault();canvas.focus()};
 function point(e){
  const box=canvas.getBoundingClientRect();
  return [(e.clientX-box.left)*canvas.width/box.width,(e.clientY-box.top)*canvas.height/box.height];
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0||pointer!==null)return;
  pointer=e.pointerId;
  canvas.setPointerCapture(pointer);
  ctx.beginPath();
  ctx.moveTo(...point(e));
 };
 canvas.onpointermove=e=>{
  if(pointer!==e.pointerId)return;
  ctx.lineTo(...point(e));
  ctx.stroke();
  mark(true);
 };
 canvas.onlostpointercapture=e=>{if(pointer===e.pointerId)pointer=null};
 canvas.onkeydown=e=>{
  if(!['Enter',' '].includes(e.key))return;
  e.preventDefault();
  if(status.checked)return;
  ctx.beginPath();
  ctx.moveTo(150,290);
  ctx.bezierCurveTo(310,300,340,10,245,155);
  ctx.bezierCurveTo(150,365,430,130,425,245);
  ctx.lineTo(590,197);
  ctx.stroke();
  mark(true);
 };
}
addSignature();
function clearSignatures(){
 for(const button of $$('.clear-signature'))button.click();
}
function extra(select){let key=select.selectedOptions[0]?.dataset.extra,wrap=$('.'+select.name+'.extraInputWrapper');if(!wrap)return;const templates={
 planningPermissionFromTownPlanningBoardObtained:doc('planningPermissionFromTownPlanningBoardObtained'),otherRestrictions:input('otherRestrictions','pleaseSpecify'),specialConditionOfNewGrant:input('specialConditionNo','labelSpecialConditionNo')+input('conditionsOf','labelOfNewGrantNo'),specialConditionOfOtherLandDocument:input('specialConditionNo','labelSpecialConditionNo')+input('conditionsOf','labelOfConditionsOf'),waiverApplicationAreaDetail:input('sqM','labelSQM','number')+choice('waiverApplicationAreaType','labelWaiverApplicationArea',['siteArea','builtOverArea','internalFloorArea']),proposedUseOther:input('proposedUseOther','pleaseSpecify'),othersForBusinessOperatorAffectedByLandResumptionAndClearanceExerciseYes:input('projectTitle','labelProjectTitle')+input('nameRecordedInThePreclearanceSurvey','labelNameRecordedInThePreclearanceSurvey'),documentDType:doc('documentD'),documentDTypeOther:input('documentDOther','pleaseSpecify')+doc('documentD')};
 wrap.innerHTML=templates[key]||'';wrap.classList.toggle('hidden',!key);translate(wrap);if($('#sqM')){$('#sqM').min='0.01';$('#sqM').step='0.01';}}
let owners=0;
function owner(){if(owners>=3)return;const i=owners++;const div=document.createElement('fieldset');div.className='co-owner';div.dataset.index=i;div.innerHTML=`<legend><span i18ntext="CoOwner"></span> ${i+1}</legend>`+input('coName'+i,'name')+input('coHkid'+i,'HKId')+input('coPhone'+i,'labelTelephoneNumber')+input('coEmail'+i,'labelEmailAddress','email');$('.form_field_applicant_wrapper').insertBefore(div,$('#add-owner'));translate(div);addSignature(i);div.querySelector('[name=coHkid'+i+']').maxLength=4;div.querySelector('[name=coHkid'+i+']').pattern='[A-Za-z][0-9]{3}|[A-Za-z]{2}[0-9]{2}';}
function identity(){clearSignatures();$$('.co-signature').forEach(e=>e.remove());owners=0;let wrap=$('.form_field_applicant_wrapper'),v=$('#identityOfTheApplicant').value;wrap.innerHTML='';if(v==='Co-Owners'){wrap.innerHTML='<button type="button" id="add-owner" i18ntext="addLine"></button><button type="button" id="remove-owner" i18ntext="removeLine"></button>';owner();$('#add-owner').onclick=owner;$('#remove-owner').onclick=()=>{if(owners>1){wrap.querySelector('.co-owner:last-of-type').remove();$('.co-signature:last-of-type').remove();owners--;}};}else if(v&&!['Sole Owner',labels.labelIntendingPurchaser.en].includes(v)){wrap.innerHTML=choice('identityOfTheApplicantFileType','labelDocumentB',['theDeedOfTrust','powerOfAttorney','Probate','lettersOfAdministration'])+doc('identityOfTheApplicantFile');}translate(wrap);}
form.addEventListener('change',e=>{if(e.target.id==='identityOfTheApplicant')identity();else if(e.target.matches('select'))extra(e.target);if(e.target.name==='documentEType[]'){const wrap=$('.documentEType.extraInputWrapper'),checked=$$('input[name="documentEType[]"]:checked').length;wrap.innerHTML=checked?doc('documentE'):'';wrap.classList.toggle('hidden',!checked);translate(wrap);}});
function emailsMatch(){const a=$('#email'),b=$('#emailConfirm');if(!a||!b)return true;const left=a.value.trim(),right=b.value.trim(),mismatch=left!==''&&right!==''&&left.toLowerCase()!==right.toLowerCase();b.setCustomValidity(mismatch?tr('emailMismatch'):'');return !mismatch;}
function valid(n){if(n===1)emailsMatch();const section=$('.tabContent.tab'+n);const bad=[...section.querySelectorAll('input,select')].find(e=>!e.disabled&&e.type!=='hidden'&&!e.closest('.hidden')&&!e.checkValidity());if(bad||n===2&&!pin){show(n);
 if(bad?.closest('.signature-pad')){
  const canvas=bad.parentElement.querySelector('canvas');
  canvas.setAttribute('aria-invalid','true');
  canvas.focus();
  $('#portal-error').textContent=tr('signatureHelp');
  return false;
 }
 $('#portal-error').textContent=tr('demoRequired');bad?.reportValidity();return false;}return true;}
$$('[name=nextButton]').forEach(b=>b.onclick=()=>{if(valid(part))show(part+1)});$$('[name=previousButton]').forEach(b=>b.onclick=()=>show(part-1));$$('.tabNext input').forEach((e,i)=>e.onchange=()=>{if(i+1<=part)show(i+1);else{for(let n=1;n<=i;n++)if(!valid(n))return;show(i+1);}});
$('#map-pick').onclick=e=>{const rect=e.currentTarget.getBoundingClientRect();pin={x:Math.max(0,Math.min(100,(e.clientX-rect.left)/rect.width*100)),y:Math.max(0,Math.min(100,(e.clientY-rect.top)/rect.height*100))};if(e.detail===0)pin={x:50,y:50};const marker=$('#map-pin');marker.hidden=false;marker.style.left=pin.x+'%';marker.style.top=pin.y+'%';$('#district').value='ISLANDS';};
function collect(){const data={};for(const e of form.elements){if(!e.name||e.disabled||e.type==='button'||e.type==='reset'||e.name==='tabs'||e.id==='captchaInput'||e.closest('.hidden'))continue;if(e.matches('.sample-document')){if(e.files.length)(data.documentSlots??=[]).push(e.dataset.slot);continue;}if(e.type==='checkbox'){if(e.name==='documentEType[]'){if(e.checked)(data.documentEType??=[]).push(e.value);}else if(e.name==='declare_notice')data.declare_notice=e.checked;continue;}data[e.name]=e.value;}data.district='ISLANDS';data.ownerSignatureStatus=$('#ownerSignatureStatus').checked?'Recorded':'Not provided';data.mapPin=pin;data.coOwners=Array.from({length:owners},(_,i)=>({name:data['coName'+i],hkid:data['coHkid'+i],phone:data['coPhone'+i],email:data['coEmail'+i],signatureStatus:form.elements['coSignature'+i]?.checked?'Recorded':'Not provided'}));Object.keys(data).filter(k=>/^co(Name|Hkid|Phone|Email)/.test(k)||k==='emailConfirm').forEach(k=>delete data[k]);return data;}
form.addEventListener('click',e=>{const name=e.target.dataset.sample;if(!name)return;const input=form.elements[name];const stream='BT /F1 18 Tf 30 100 Td (FICTIONAL WPS DEMO DOCUMENT) Tj ET';const objects=['<</Type/Catalog/Pages 2 0 R>>','<</Type/Pages/Kids[3 0 R]/Count 1>>','<</Type/Page/Parent 2 0 R/MediaBox[0 0 500 200]/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R>>','<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>','<</Length '+stream.length+'>>\nstream\n'+stream+'\nendstream'];let pdf='%PDF-1.4\n',offsets=[0];objects.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});const start=pdf.length;pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n'+start+'\n%%EOF';const transfer=new DataTransfer();transfer.items.add(new File([pdf],'DEMO-'+name+'.pdf',{type:'application/pdf'}));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));});
form.addEventListener('change',e=>{
 const el=e.target;
 if(!el.matches('.sample-document'))return;
 const f=el.files[0];
 if(f&&(!/\.pdf$/i.test(f.name)||f.size>1048576)){
  el.value='';
  $('#portal-error').textContent=tr('fileFormatRemark');
 }else if(f)$('#portal-error').textContent='';
 updateFileName(el);
});
async function readFiles(data){const docs=[];let total=0;for(const el of $$('.sample-document')){const f=el.files[0];if(!f||el.closest('.hidden'))continue;total+=f.size;if(total>3*1048576)throw Error(tr('demoFileLimit'));const content=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).replace(/^data:[^;]*;base64,/, 'data:application/pdf;base64,'));reader.onerror=()=>reject(Error('Unable to read file'));reader.readAsDataURL(f)});docs.push({slot:el.dataset.slot,name:f.name,content});}data.attachments=docs;}
function renderReview(){const area=$('#previewArea');area.replaceChildren();for(let n=1;n<=5;n++){const h=document.createElement('h3');h.textContent=tr('part'+n)+' — '+tr('part'+n+'Title');area.append(h);const dl=document.createElement('dl');for(const e of $$('.tab'+n+' input,.tab'+n+' select')){if(!e.name||e.type==='hidden'||e.closest('.hidden')||e.id==='emailConfirm')continue;const dt=document.createElement('dt'),dd=document.createElement('dd');const label=$('label[for="'+e.id+'"]')||e.closest('label');dt.textContent=label?.querySelector('[i18ntext]')?.textContent.trim()||label?.textContent.trim()||e.placeholder||e.name;dd.textContent=e.type==='file'?(e.files[0]?.name||'—'):e.type==='checkbox'?(e.checked?'✓':'—'):(e.value?(e.selectedOptions?.[0]?.textContent||e.value):'—');dl.append(dt,dd);}area.append(dl);}}
$('[name=submitForm]').onclick=async()=>{for(let n=1;n<=5;n++)if(!valid(n))return;const button=$('[name=submitForm]');button.disabled=true;try{const data=collect();await readFiles(data);pending=data;renderReview();$('#basic-form').hidden=true;$('#information').hidden=false;}catch(e){pending=null;$('#portal-error').textContent=e.message;}finally{button.disabled=false;}};
$('[name=back]').onclick=()=>{pending=null;$('#information').hidden=true;$('#basic-form').hidden=false;show(5)};
$('[name=confirmSubmit]').onclick=()=>{if(!pending)return;try{const data={scenario:'individual',dlo:'Islands',type:'STW',zone:'industrial',lease:'industrial',area:pending.sqM?Number(pending.sqM):null,use:'office',business:pending.othersForBusinessOperatorAffectedByLandResumptionAndClearanceExercise==='Yes'?'yes':'no',docs:['plan'],consent:true,verify:true,lao002:pending};const r=window.WpsPublicDemo.submit(data);clearSignatures();pending=null;form.hidden=true;const receipt=$('#receipt');receipt.replaceChildren();receipt.hidden=false;const p=document.createElement('p');p.textContent=tr('demoReceived')+' '+r.id;const a=document.createElement('a');a.href='#inquiry';a.textContent=tr('inquiry');const fresh=document.createElement('button');fresh.type='button';fresh.setAttribute('i18ntext','submitNewForm');fresh.textContent=tr('submitNewForm');fresh.onclick=()=>location.reload();a.setAttribute('i18ntext','inquiry');receipt.append(p,a,document.createElement('br'),fresh);sessionStorage.setItem('wps-inquiry-id',r.id);}catch(e){if(e.message==='maintenance'){mode();return;}$('#portal-error').textContent=e.message;}};
form.addEventListener('submit',e=>e.preventDefault());form.addEventListener('reset',e=>{if(!confirm(tr('demoReset'))){e.preventDefault();return;}setTimeout(()=>{pin=null;pending=null;clearSignatures();$$('.sample-document').forEach(updateFileName);$('#map-pin').hidden=true;$$('.extraInputWrapper').forEach(w=>w.replaceChildren());owners=0;$$('.co-signature').forEach(e=>e.remove());$('#information').hidden=true;$('#basic-form').hidden=false;show(1);},0)});
$('#prefillBtn').onclick=()=>{const vals={nameOfApplicants:'DEMO APPLICANT',companyName:'DEMO COMPANY',hkid:'X000',correspondenceAddress1:'FICTIONAL DEMONSTRATION ADDRESS',phone:'20000000',email:'applicant@example.test',emailConfirm:'applicant@example.test',identityOfTheApplicant:'Sole Owner',bdConsultationRequired:'No'};Object.entries(vals).forEach(([k,v])=>{form.elements[k].value=v});identity();};
$('#hkid').pattern='[A-Za-z][0-9]{3}|[A-Za-z]{2}[0-9]{2}';$('#phone').pattern='[0-9]{8}';$('#information').hidden=true;const captcha=document.createElement('span');captcha.className='demo-captcha';captcha.textContent='DEMO';$('#captchaInput').closest('.form-group').before(captcha);
$$('[data-lang]').forEach(b=>b.onclick=()=>language(b.dataset.lang));function headerLink(){const inquiry=location.hash==='#inquiry',link=$('header.public-header nav a');if(!link)return;const key=inquiry?'waiverApplication':'inquiry';link.setAttribute('i18ntext',key);link.href=inquiry?'waiver-application.html':'#inquiry';link.textContent=tr(key);}
function renderMaintenance(){const inquiry=location.hash==='#inquiry',panel=$('#maintenance');if(!panel)return;panel.hidden=false;$('#maintenance-title').textContent=(inquiry?tr('inquiry'):tr('waiverApplication'))+' — '+tr('maintenanceTitle');$('#maintenance-copy').textContent=window.WpsPublicDemo?.maintenanceNotice?.(inquiry?'inquiry':'application',lang)||'';}
function mode(){const inquiry=location.hash==='#inquiry',down=!!window.WpsPublicDemo?.serviceDown?.(inquiry?'inquiry':'application'),panel=$('#maintenance');if(panel){panel.hidden=!down;if(down)renderMaintenance();} $('#portal').hidden=!inquiry||down;$('#main').hidden=inquiry||down;$('#receipt').hidden=inquiry||down||!$('#receipt').childNodes.length;headerLink();}addEventListener('hashchange',mode);addEventListener('pageshow',mode);addEventListener('storage',e=>{if(e.key===window.WpsPublicDemo?.maintenanceKey)mode();});language('en');show(1);mode();
})();
