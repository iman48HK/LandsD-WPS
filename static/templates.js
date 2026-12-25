/* DLO email templates, letter templates and the XML variable dictionary. */
(function(){
 const api=async(path,options)=>{
  const response=await fetch(path,options);
  const type=response.headers.get('Content-Type')||'';
  if(type.includes('application/json')){
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'Template request failed.');
   return data;
  }
  if(!response.ok)throw Error('Template request failed.');
  return response;
 };
 const today=()=>new Date().toLocaleDateString('en-GB',{timeZone:'Asia/Hong_Kong'});
 function mergedLetterFile(record,ext){
  const caseId=String(record?.caseId||record?.id||'case').replace(/[\\/:*?"<>|]+/g,'-').trim()||'case';
  const date=today().replaceAll('/','-');
  return caseId+' ('+date+').'+ext;
 }
 function officeOf(data,dlo){return data.revamp?.offices?.find(item=>item.id===dlo)||{};}
 function caseValues(record,data,language){
  const form=record?.application?.lao002||{},office=officeOf(data,record?.dlo),fee=record?.feeAssessments?.at(-1);
  const address=[form.correspondenceAddress1,form.correspondenceAddress2].filter(Boolean).join(', ')||record?.address||'';
  const amount=fee?.total!=null?('HKD '+(Number(fee.total)/100).toFixed(2)):(record?.active?.nextAmount!=null?('HKD '+Number(record.active.nextAmount).toFixed(2)):'');
  const values={
   case_id:record?.caseId||record?.id||'',
   waiver_no:record?.active?.waiverNumber||'',
   applicant_name:record?.applicant||'',
   applicant_addr:address,
   lot_description:form.lotNo||record?.lot||'',
   fee_amount:amount,
   letter_date:today(),
   language:language||'EN',
   dlo_name:office.nameEng||office.name||record?.dlo||'',
   dlo_addr:office.addrEng||'',
   dlo_phone:office.tel||''
  };
  Object.keys(values).forEach(key=>{if(!String(values[key]||'').trim())values[key]='—';});
  return values;
 }
 function fill(text,variables,values){
  const map={};
  (variables||[]).forEach(item=>{map[item.name]=values[item.mapsTo]??values[item.name]??'';});
  return String(text||'').replace(/\{([A-Za-z][A-Za-z0-9_]{0,40})\}/g,(token,name)=>Object.prototype.hasOwnProperty.call(map,name)?String(map[name]):token);
 }
 function activeVersion(template){return (template?.versions||[]).find(item=>item.status==='ACTIVE')||null;}
 function latestVersion(template){return [...(template?.versions||[])].sort((a,b)=>b.version-a.version)[0]||null;}
 function currentTemplate(template){return activeVersion(template)||latestVersion(template);}
 window.WpsTemplates={
  caseValues,fill,activeVersion,
  use(ctx){
   const {ref,computed,watch,data,selected,admin,sys,dlo,districtOptions,permit,hasRole,notify,audit,save,current,editable,adminArea,channelView}=ctx;
   const recordAudit=(text,record)=>{audit(text,record);try{save?.()}catch{}};
   const templateDistrict=ref(''),templateState=ref(null),tplError=ref(''),templateBusy=ref(false);
   const emailDraft=ref({id:'',code:'',title:'',language:'EN',subject:'',body:'',signature:'',note:''});
   const letterDraft=ref({code:'',title:'',language:'EN',note:'',file:null});
   const letterVersionFile=ref(null),letterVersionNote=ref(''),openTemplateId=ref(''),letterReplaceId=ref('');
   const variableDraft=ref({name:'',label:'',mapsTo:'applicant_name',description:''});
   const caseEmailId=ref(''),caseLetterId=ref(''),letterMerge=ref(null),letterMergeError=ref(''),letterMerging=ref(false);
   const emailFocus=ref('body');
   const districts=computed(()=>sys.value?Object.keys(data.value.workflows||{}):districtOptions.value.filter(item=>item&&item!=='All assigned DLOs'));
   const canViewTemplates=computed(()=>!!admin.value&&!!templateDistrict.value&&permit('systemParameters','view',templateDistrict.value));
   const canManageTemplates=computed(()=>canViewTemplates.value&&(sys.value||permit('systemParameters','modify',templateDistrict.value)||hasRole('Local Admin')));
   const emailTemplates=computed(()=>(templateState.value?.templates||[]).filter(item=>item.kind==='email'));
   const letterTemplates=computed(()=>(templateState.value?.templates||[]).filter(item=>item.kind==='letter'));
   const dictionary=computed(()=>templateState.value?.variables||[]);
   const sourceFields=computed(()=>templateState.value?.sourceFields||[]);
   const caseDistrict=computed(()=>selected.value?.dlo||'');
   const caseEmails=computed(()=>(templateState.value?.dlo===caseDistrict.value?emailTemplates.value:[]).filter(item=>activeVersion(item)));
   const caseLetters=computed(()=>(templateState.value?.dlo===caseDistrict.value?letterTemplates.value:[]).filter(item=>activeVersion(item)));
   const selectedEmail=computed(()=>caseEmails.value.find(item=>item.id===caseEmailId.value)||null);
   const selectedEmailVersion=computed(()=>activeVersion(selectedEmail.value));
   const caseMergeValues=computed(()=>selected.value?caseValues(selected.value,data.value,selectedEmail.value?.language||'EN'):null);
   const unmergedEmail=computed(()=>{
    const version=selectedEmailVersion.value;if(!version)return null;
    return {subject:version.subject,body:version.body,signature:version.signature,text:[version.body,version.signature].filter(Boolean).join('\n\n')};
   });
   const mergedEmail=computed(()=>{
    const raw=unmergedEmail.value,values=caseMergeValues.value;if(!raw||!values)return null;
    const subject=fill(raw.subject,dictionary.value,values),body=fill(raw.body,dictionary.value,values),signature=fill(raw.signature,dictionary.value,values);
    return {subject,body,signature,text:[body,signature].filter(Boolean).join('\n\n'),to:String(selected.value?.email||'').trim()};
   });
   function chooseDistrict(){
    const preferred=districts.value.includes(dlo.value)?dlo.value:districts.value[0]||'';
    if(!districts.value.includes(templateDistrict.value))templateDistrict.value=preferred;
   }
   async function loadTemplates(district=templateDistrict.value){
    if(!district)return;
    tplError.value='';
    try{
     templateState.value=await api('/api/templates/state?dlo='+encodeURIComponent(district));
     templateDistrict.value=district;
    }catch(error){tplError.value=error.message;templateState.value=null;}
   }
   async function openTemplates(){
    chooseDistrict();
    if(templateDistrict.value)await loadTemplates(templateDistrict.value);
   }
   async function changeTemplateDistrict(){
    openTemplateId.value='';letterMerge.value=null;
    await loadTemplates(templateDistrict.value);
   }
   function startEmail(template){
    const version=currentTemplate(template);
    emailDraft.value=template?{id:template.id,code:template.code,title:template.title,language:template.language,subject:version?.subject||'',body:version?.body||'',signature:version?.signature||'',note:version?.note||''}:{id:'',code:'',title:'',language:'EN',subject:'',body:'',signature:'',note:''};
    openTemplateId.value=template?.id||'new-email';
   }
   function startLetter(template){
    letterReplaceId.value=template?.id||'';
    letterVersionFile.value=null;
    letterVersionNote.value=currentTemplate(template)?.note||'';
   }
   function insertVariable(name){
    const field=emailFocus.value||'body',token='{'+name+'}',draft=emailDraft.value,el=document.getElementById('email-'+field);
    const value=String(draft[field]||''),start=el&&typeof el.selectionStart==='number'?el.selectionStart:value.length,end=el&&typeof el.selectionEnd==='number'?el.selectionEnd:value.length;
    draft[field]=value.slice(0,start)+token+value.slice(end);
    requestAnimationFrame(()=>{if(!el)return;el.focus();const caret=start+token.length;el.setSelectionRange(caret,caret);});
   }
   async function saveEmail(){
    if(!canManageTemplates.value)return;
    templateBusy.value=true;tplError.value='';
    try{
     await api('/api/templates/email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...emailDraft.value,dlo:templateDistrict.value,templateId:emailDraft.value.id})});
     recordAudit((emailDraft.value.id?'Email template saved: ':'Email template created: ')+(emailDraft.value.code||emailDraft.value.title),null);
     openTemplateId.value='';await loadTemplates();notify(emailDraft.value.id?'Email template saved.':'Email template saved as Draft.');
    }catch(error){tplError.value=error.message;}
    finally{templateBusy.value=false;}
   }
   async function setTemplateStatus(version,status){
    if(!canManageTemplates.value)return;
    tplError.value='';
    try{
     await api('/api/templates/status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({versionId:version.id,status})});
     recordAudit('Template '+version.id+' set to '+status,null);
     await loadTemplates();notify('Template status set to '+status+'.');
    }catch(error){tplError.value=error.message;}
   }
   function downloadLetter(version,code){
    const link=document.createElement('a');
    link.href='/api/templates/letter/'+encodeURIComponent(version.id)+'/docx';
    link.download=(code||'letter')+'.docx';
    link.click();
   }
   async function uploadLetter(template){
    if(!canManageTemplates.value)return;
    const file=template?letterVersionFile.value:letterDraft.value.file;
    if(!file){tplError.value='Choose a Word .docx template.';return;}
    const form=new FormData();
    form.append('file',file);
    if(template){form.append('templateId',template.id);form.append('note',letterVersionNote.value||'Template updated');}
    else{form.append('dlo',templateDistrict.value);form.append('code',letterDraft.value.code);form.append('title',letterDraft.value.title);form.append('language',letterDraft.value.language);form.append('note',letterDraft.value.note||'Uploaded as Draft');}
    templateBusy.value=true;tplError.value='';
    try{
     await api('/api/templates/letter',{method:'POST',body:form});
     recordAudit((template?'Letter template saved: ':'Letter template uploaded: ')+(template?.code||letterDraft.value.code),null);
     letterDraft.value={code:'',title:'',language:'EN',note:'',file:null};letterVersionFile.value=null;letterVersionNote.value='';letterReplaceId.value='';
     await loadTemplates();notify(template?'Letter template saved.':'Letter template uploaded as Draft.');
    }catch(error){tplError.value=error.message;}
    finally{templateBusy.value=false;}
   }
   function pickLetterFile(event,target){
    const file=event.target.files?.[0]||null;
    if(target==='version')letterVersionFile.value=file;else letterDraft.value.file=file;
   }
   async function saveDictionary(){
    if(!canManageTemplates.value)return;
    templateBusy.value=true;tplError.value='';
    try{
     const saved=await api('/api/templates/dictionary',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({dlo:templateDistrict.value,variables:dictionary.value})});
     templateState.value={...templateState.value,variables:saved.variables,dictionaryXml:saved.dictionaryXml};
     recordAudit('Variable dictionary saved for '+templateDistrict.value,null);
     notify('Variables dictionary saved as XML.');
    }catch(error){tplError.value=error.message;}
    finally{templateBusy.value=false;}
   }
   function addVariable(){
    if(!canManageTemplates.value)return;
    const name=String(variableDraft.value.name||'').trim().toLowerCase();
    if(!name){tplError.value='Enter a variable name.';return;}
    if(dictionary.value.some(item=>item.name===name)){tplError.value='That variable name is already in this DLO dictionary.';return;}
    templateState.value.variables=[...dictionary.value,{name,label:variableDraft.value.label||name,mapsTo:variableDraft.value.mapsTo,description:variableDraft.value.description||''}];
    variableDraft.value={name:'',label:'',mapsTo:'applicant_name',description:''};
    tplError.value='';
   }
   function removeVariable(name){
    if(!canManageTemplates.value)return;
    templateState.value.variables=dictionary.value.filter(item=>item.name!==name);
   }
   function downloadDictionary(){
    if(!templateDistrict.value)return;
    const link=document.createElement('a');
    link.href='/api/templates/dictionary.xml?dlo='+encodeURIComponent(templateDistrict.value);
    link.download=templateDistrict.value+'-variables.xml';
    link.click();
   }
   async function loadCaseTemplates(){
    const district=selected.value?.dlo;
    if(!district)return;
    if(templateState.value?.dlo!==district)await loadTemplates(district);
    if(!caseEmails.value.some(item=>item.id===caseEmailId.value))caseEmailId.value=caseEmails.value[0]?.id||'';
    if(!caseLetters.value.some(item=>item.id===caseLetterId.value))caseLetterId.value=caseLetters.value[0]?.id||'';
   }
   async function mergeLetter(){
    const template=caseLetters.value.find(item=>item.id===caseLetterId.value),version=activeVersion(template),record=selected.value;
    letterMergeError.value='';letterMerge.value=null;
    if(!record||!version){letterMergeError.value='Select an active letter template.';return;}
    letterMerging.value=true;
    try{
     if(templateState.value?.dlo!==record.dlo)await loadTemplates(record.dlo);
     const result=await api('/api/templates/merge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({versionId:version.id,values:caseValues(record,data.value,template.language)})});
     letterMerge.value=result;
     recordAudit('Letter template merged: '+template.code,record);
     notify('Merged letter is ready to preview and download.');
    }catch(error){letterMergeError.value=error.message;}
    finally{letterMerging.value=false;}
   }
   watch(adminArea,area=>{if(area==='Templates')openTemplates();});
   watch(()=>selected.value?.id,()=>{caseEmailId.value='';caseLetterId.value='';letterMerge.value=null;letterMergeError.value='';if(selected.value)loadCaseTemplates();});
   watch(channelView,view=>{if(view==='Email'||view==='Letter')loadCaseTemplates();});
   const mergedLetterPdf=computed(()=>mergedLetterFile(selected.value,'pdf'));
   const mergedLetterDocx=computed(()=>mergedLetterFile(selected.value,'docx'));
   return {templateDistrict,templateState,tplError,templateBusy,emailDraft,letterDraft,letterVersionFile,letterVersionNote,openTemplateId,letterReplaceId,variableDraft,caseEmailId,caseLetterId,letterMerge,letterMergeError,letterMerging,emailFocus,templateDistricts:districts,canViewTemplates,canManageTemplates,emailTemplates,letterTemplates,dictionary,sourceFields,caseEmails,caseLetters,unmergedEmail,mergedEmail,mergedLetterPdf,mergedLetterDocx,loadTemplates,openTemplates,changeTemplateDistrict,startEmail,startLetter,currentTemplate,insertVariable,saveEmail,setTemplateStatus,downloadLetter,uploadLetter,pickLetterFile,saveDictionary,addVariable,removeVariable,downloadDictionary,loadCaseTemplates,mergeLetter,editableCase:editable,currentUser:current};
  }
 };
})();
