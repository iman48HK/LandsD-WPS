function askAction(message){
 const dialog=document.createElement('dialog')
 dialog.className='confirm-action'
 dialog.innerHTML='<form method="dialog"><p></p><button value="cancel" autofocus>Cancel</button> <button value="ok" class="danger">Confirm</button></form>'
 dialog.querySelector('p').textContent=message
 document.body.append(dialog)
 return new Promise(resolve=>{
  dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='ok')}
  dialog.showModal()
 })
}
function useList({page,filtered,filters,taskMode,dlo,rev,current,data,operational,permit,inDistrict,audit,notify,terminal,nextDue,displayRecordStatus}){
 const picked=ref([]),index=ref(1),order=ref(''),direction=ref(1),officer=ref(''),auditText=ref(''),auditIndex=ref(1)
 const columns=computed(()=>({[page.value==='Case Processing'?'Case ID':page.value==='Waiver Applications'?'Application ID':'Application/Case ID']:c=>c.caseId||c.filingApplicationId||c.id,'Applicant / property':c=>c.applicant,'Type':c=>c.type,'Status':displayRecordStatus,'Handler':c=>c.handlers.join(), 'Due date':nextDue}))
 const sorted=computed(()=>{
  const value=columns.value[order.value]
  return value?[...filtered.value].sort((a,b)=>direction.value*String(value(a)||'').localeCompare(String(value(b)||''),'en',{numeric:true})):filtered.value
 })
 const rows=computed(()=>sorted.value.slice((index.value-1)*15,index.value*15))
 const chosen=computed(()=>filtered.value.filter(c=>picked.value.includes(c.id)))
 const chips=computed(()=>Object.entries(filters).filter(([,f])=>f.value).map(([key,f])=>[key,f.value]))
 function clear(key){for(const [k,f] of Object.entries(filters))if(!key||k===key)f.value=''}
 watch([page,dlo,taskMode,current,...Object.values(filters)],()=>{picked.value=[];index.value=1;officer.value='';auditText.value='';auditIndex.value=1;if(order.value&&!columns.value[order.value])order.value=''})
 watch(auditText,()=>auditIndex.value=1)
 const logs=computed(()=>rev.auditRows.filter(a=>[a.by,a.text,a.dlo,a.time].join(' ').toLowerCase().includes(auditText.value.toLowerCase())))
 const candidates=computed(()=>chosen.value.length?WpsRevamp.eligible(data.value,chosen.value[0].dlo,'Case Officer').filter(u=>chosen.value.every(c=>WpsRevamp.can(current.value,'assign',c)&&WpsRevamp.eligible(data.value,c.dlo,'Case Officer').some(x=>x.id===u.id))):[])
 async function bulk(assign){
  const batch=chosen.value
  if(!batch.length||!await askAction(assign?'Replace the case officer for '+batch.length+' records? Existing approvals may be invalidated.':'Claim '+batch.length+' unassigned records?'))return
  try{
   const staged=batch.map(c=>{
    if(!chosen.value.includes(c)||terminal(c)||!operational()||!inDistrict(current.value,c.dlo)||!permit(c.caseId?'cases':'applications','modify',c.dlo))throw Error('Choose open records within your authority.')
    if(!assign&&c.handlers.length)throw Error('Only unassigned records can be claimed.')
    const copy=JSON.parse(JSON.stringify(c))
    if(assign)WpsRevamp.assign({ ...data.value,revamp:JSON.parse(JSON.stringify(data.value.revamp))},current.value,copy,{...copy.responsibility,officer:officer.value})
    else copy.handlers=[current.value.id]
    copy.assignedBy=current.value.id
    return copy
   })
   staged.forEach((r,i)=>{Object.assign(batch[i],r);audit(assign?'Officer assigned':'Record claimed',batch[i])})
   picked.value=[];notify('Assignments updated')
  }catch(e){notify(e.message)}
 }
 return Vue.reactive({columns,rows,index,picked,chosen,officer,candidates,bulk,logs,auditIndex,auditText,chips,clear,order,direction,
  sort(key){direction.value=order.value===key?-direction.value:1;order.value=key;index.value=1},
  toggle(on){const ids=rows.value.map(c=>c.id);picked.value=on?[...new Set([...picked.value,...ids])]:picked.value.filter(id=>!ids.includes(id))}})
}
const {createApp,ref,computed,watch}=Vue;
const STATES=['Submitted','Supplement Requested','In Assessment','Closed'];
const DLOS=['Islands','Kowloon East','Sha Tin'];
const stamp=()=>new Date().toLocaleString('en-GB',{hour12:false,timeZone:'Asia/Hong_Kong'});
function seed(){DLOS.splice(3);
 const users=[]; DLOS.forEach((d,i)=>['DLO Admin','Case Handler','Case Handler','Watcher'].forEach((role,j)=>users.push({id:`u${i}${j}`,name:[['Alex Chan','Emily Wong','Chris Lee','Pat Ho'],['Sam Lau','Jamie Ng','Taylor Lam','Robin Yip'],['Morgan Cheung','Casey Tsang','Ashley Wu','Leslie Lo']][i][j],username:`${['is','ke','st'][i]}.${['admin','officer','reviewer','viewer'][j]}`,password:'Demo123!',role,dlo:d,enabled:true,availability:'Available',lastLogin:'Not yet',delegation:{enabled:false,target:'',from:'',to:''}})));
 users.unshift({id:'sys',name:'System Administrator',username:'system.admin',password:'Demo123!',role:'System Admin',dlo:'Islands',enabled:true,availability:'Available',lastLogin:'Not yet',delegation:{enabled:false,target:'',from:'',to:''}});
 const workflows={};DLOS.forEach((d,i)=>workflows[d]={version:1,active:true,lead:2,auto:'fixed',cursor:0,steps:STATES.map((name,n)=>({name,days:n===2?14:5,handlers:[`u${i}1`],watchers:[`u${i}3`],next:n>=6?[]:(n===0?[STATES[1],STATES[7]]:n===2?[STATES[1],STATES[8]]:[...STATES.filter((_,k)=>k>0&&k!==n)] )}))});
 const cases=Array.from({length:18},(_,i)=>{let d=Math.floor(i/6), s=i%6;let date=new Date();date.setDate(date.getDate()-s-1);let due=new Date();due.setDate(due.getDate()+[3,-1,2,1,6,4][s]);return {id:`WPS-2026-${String(145+i).padStart(6,'0')}`,ref:`DLO/${['IS','KE','ST'][d]} CX${2915+i}`,dlo:DLOS[d],type:i%2?'TW':'STW',applicant:['Harbour Sample Limited','Property Holdings Limited','Sample Estate Company'][i%3],email:`applicant${i+1}@example.test`,phone:'+852 2000 '+String(1000+i),lot:i%2?`Unit ${i+1}, 8/F, Sample Industrial Building`:`Lot ${120+i} in D.D. ${330+d}`,address:['Sample Road, Islands','Example Street, Kowloon','Estate Road, Sha Tin'][d],area:120+i*15,use:i%2?'Temporary office use':'Open storage of non-dangerous goods',lease:'Industrial / agricultural use subject to lease conditions',channel:i%3?'e-Form':'Paper form',received:date.toISOString().slice(0,10),receivedAt:date.toISOString(),status:STATES[s],priority:s===1?'High':'Normal',handlers:s===0?[]:[`u${d}1`],previous:[],assignedBy:`u${d}0`,due:due.toISOString().slice(0,10),checks:[false,false,false,false],docs:[{name:'Application-form.pdf',sample:true},{name:'Location-plan.svg',sample:true}],messages:s===2?[{by:'Emily Wong',side:'staff',text:'Please provide an updated location plan showing the proposed waiver area.',time:stamp(),files:[]}]:[],emails:s===4?[{to:'FSD',subject:'Request for comments',text:'Please review the proposed use and attached plan.',time:stamp()}]:[],history:[{by:'Intake',text:'Application received.',time:stamp()}]}});
 const result=migrateRecords({users,cases,workflows,cross:false,audit:[],notifications:[]});
 cases.forEach((c,i)=>{if(i%6>=4){c.caseId=`DLO/${['IS','KE','ST'][Math.floor(i/6)]} CX${2915+i}`;c.ref=c.caseId;c.kind='case';c.status='Approved';c.caseStatus=i%6===5?'Completed':'Active';c.checks=[true,true,true,true];c.active={waiverNumber:'CX'+(2915+i),phase:c.caseStatus==='Completed'?'Expired':'Active',paymentStatus:'Outstanding',frequency:'Quarterly',commencement:'2026-01-01',expiry:'2027-01-01',nextDemand:'2027-01-01',nextInspection:'2026-12-01'};c.history=[{by:'Registry',text:'Approved application transferred to Case Management.',time:stamp()}]}});

 return migrateRecords(result);
}
createApp({setup(){
 // A current workspace needs no migration snapshots. Preserve one copy for a legacy upgrade.
 let saved;
 try{
  const raw=localStorage.getItem('wps-aim30-v1');
  saved=JSON.parse(raw);
  if(saved&&(!saved.revamp||!(saved.schemaVersion>=3))){
   const key=!(saved.schemaVersion>=2)?'wps-aim30-pre-aim31':
    Object.values(saved.workflows||{}).some(w=>w.steps)?'wps-before-workflow-types':
    saved.featureVersion!==47?'wps-before-aim44-47':'wps-before-aim79';
   if(!localStorage.getItem(key))localStorage.setItem(key,raw);
  }
 }catch{}
 const data=ref(saved?migrateRecords(saved):seed());const current=ref(null),dlo=ref('Islands'),page=ref('Dashboard'),collapsed=ref(false),lang=ref('en'),loginName=ref('is.admin'),loginPass=ref('Demo123!'),error=ref(''),toast=ref(''),selected=ref(null),tab=ref('Overview'),search=ref(''),statusFilter=ref(''),typeFilter=ref(''),dueFilter=ref(''),priorityFilter=ref(''),dateFrom=ref(''),dateTo=ref(''),taskMode=ref('Assigned to me'),dialog=ref(''),comment=ref(''),target=ref([]),nextStatus=ref(''),message=ref(''),files=ref([]),department=ref('FSD'),userForm=ref({}),wfDraft=ref(null),storageWarning=ref(false),lastActive=ref(Date.now()),bdFlag=ref({required:'No',waived:false,reason:''});
 watch(selected,c=>{bdFlag.value={required:c?.bdConsultationRequired?'Yes':'No',waived:!!c?.bdConsultationWaived,reason:c?.bdConsultationWaiver||''};});
 for(const o of data.value.revamp.offices)if(!DLOS.includes(o.id))DLOS.push(o.id);
 let dialogOrigin=null;watch(dialog,(value,old)=>{if(value&&!old)dialogOrigin=document.activeElement;if(!value&&old)Vue.nextTick(()=>{if(dialogOrigin?.isConnected)dialogOrigin.focus();else document.querySelector('main')?.focus();});if(old==='Supplement reply'&&value!=='Supplement reply')cancelSupplementReply();if(value)Vue.nextTick(()=>{const modal=document.querySelector('.modal');modal?.querySelector('button,input,select,textarea')?.focus()})});
 window.addEventListener('keydown',e=>{if(e.key!=='Tab'||!dialog.value)return;const nodes=[...document.querySelectorAll('.modal button:not(:disabled),.modal input:not(:disabled),.modal select:not(:disabled),.modal textarea:not(:disabled)')];if(!nodes.length)return;if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus()}});
 const profileDraft=ref({availability:'Available',delegation:{enabled:false,target:'',from:'',to:''}});watch(current,u=>{if(u)profileDraft.value={availability:u.availability,delegation:JSON.parse(JSON.stringify(u.delegation||{enabled:false,target:'',from:'',to:''}))};});
 const filingDistrict=ref(''),filingDraft=ref({application:'',case:''}),filingError=ref('');
 function canAccessFilingSettings(action='view'){
  return admin.value&&!!current.value&&activeUser(current.value)
   &&(!PERMISSION_RESOURCES.some(resource=>resource.key==='systemParameters')||permit('systemParameters',action,filingDistrict.value||undefined));
 }
 function canEditFilingSettings(){return canAccessFilingSettings()&&canAccessFilingSettings('modify')&&districtOptions.value.includes(filingDistrict.value)}
 function getFilingSource(){
  try{
   const stored=JSON.parse(localStorage.getItem('wps-aim30-v1'));
   return WpsFilingNumbers.source(data.value,stored,window.WpsPublicDemo?.read()||[]);
  }catch{throw Error('Unable to check issued filing numbers. Browser storage is unavailable.')}
 }
 const filingPreview=computed(()=>{
  if(!filingDistrict.value||!canAccessFilingSettings())return {};
  try{
   const source=getFilingSource();
   return {application:WpsFilingNumbers.candidate(source,'application',filingDistrict.value),case:WpsFilingNumbers.candidate(source,'case',filingDistrict.value)};
  }catch(e){return {failure:e.message}}
 });
 function loadFilingDraft(){
  filingError.value='';
  let saved={};
  try{saved=getFilingSource().overrides?.[filingDistrict.value]||{}}catch{}
  filingDraft.value={application:saved.application||'',case:saved.case||''};
 }
 function openFilingSettings(){
  const next=districtOptions.value.includes(dlo.value)?dlo.value:districtOptions.value.length===1?districtOptions.value[0]:'';
  filingDistrict.value=next;loadFilingDraft();
 }
 watch(filingDistrict,loadFilingDraft);
 function saveFilingSettings(){
  if(!canEditFilingSettings())return;
  filingError.value='';
  try{
   data.value.filingNumbers=WpsFilingNumbers.setNext(getFilingSource(),filingDistrict.value,filingDraft.value);
   data.value.audit.unshift({by:current.value.name,text:'Next filing numbers updated',time:stamp(),kind:sys.value?'system':'user',dlo:filingDistrict.value});
   loadFilingDraft();notify('Filing numbers saved.');
  }catch(e){filingError.value=e.message}
 }
 function assignFilingNumber(kind,district){
  const allocation=WpsFilingNumbers.allocate(getFilingSource(),kind,district);
  data.value.filingNumbers=allocation.state;
  return allocation.id;
 }
 document.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||e.target.getAttribute('role')!=='tab')return;const list=e.target.closest('[role=tablist]'),nodes=[...list.querySelectorAll('[role=tab]')],i=nodes.indexOf(e.target);const n=e.key==='Home'?0:e.key==='End'?nodes.length-1:(i+(e.key==='ArrowRight'?1:-1)+nodes.length)%nodes.length;e.preventDefault();nodes[n].focus();nodes[n].click();});
 const mobile=ref(window.innerWidth<=720);collapsed.value=mobile.value;window.addEventListener('resize',()=>{const next=window.innerWidth<=720;if(next!==mobile.value){mobile.value=next;collapsed.value=next}});
 const fontLarge=ref(false);watch(fontLarge,value=>document.documentElement.classList.toggle('large-text',value));
 function t(value){
  const office=data.value.revamp.offices.find(o=>o.id===value)
  return (lang.value==='zh'&&(office?.zh||Object.hasOwn(window.WPS_ZH,value)&&window.WPS_ZH[value]))||office?.name||value
 } document.documentElement.lang='en'; document.title='Lands Department - Waiver Processing System (WPS)';
 const workflowType=ref('STW'),intakeType=ref('STW'),workflowDrafts={};
 const workflowCategory=ref('Applications'), workflowCategories=['Applications','Cases','Execution'];
 const catalogForm=ref(null);
 function changeWorkflowCategory(category){
  if(!workflowCategories.includes(category))return;
  workflowCategory.value=category;catalogForm.value=null;loadWorkflow();
 }
 function catalogValues(category,district){
  const key=category==='Cases'?'cases':category==='Execution'?'execution':null;
  if(!key)return [];
  return data.value.workflowStatusCatalogs?.[district]?.[key]||[];
 }
 const configuredCatalog=computed(()=>catalogValues(workflowCategory.value,dlo.value));
 function catalogProtected(name){
  return workflowCategory.value==='Cases'&&CASE_PHASES.includes(name);
 }
 function catalogInUse(name){
  return workflowCategory.value==='Cases'&&data.value.cases.some(c=>c.caseId&&c.dlo===dlo.value&&c.active?.phase===name);
 }
 function canManageCatalog(action){
  return admin.value&&permit('workflow','view')&&permit('workflow',action)&&districtOptions.value.includes(dlo.value)&&['Cases','Execution'].includes(workflowCategory.value);
 }
 function openCatalogForm(original=''){
  if(!canManageCatalog(original?'modify':'add')||(original&&(!configuredCatalog.value.includes(original)||catalogProtected(original)||catalogInUse(original))))return;
  catalogForm.value={original,name:original,category:workflowCategory.value,district:dlo.value};
 }
 function writeCatalog(values){
  const district=dlo.value,key=workflowCategory.value==='Cases'?'cases':'execution';
  data.value.workflowStatusCatalogs ||= {};
  data.value.workflowStatusCatalogs[district] ||= {};
  data.value.workflowStatusCatalogs[district][key]=values;
 }
 function saveCatalogStatus(){
  const form=catalogForm.value;
  if(!form||form.district!==dlo.value||form.category!==workflowCategory.value||!canManageCatalog(form.original?'modify':'add'))return;
  const current=configuredCatalog.value;
  if(form.original&&(!current.includes(form.original)||catalogProtected(form.original)||catalogInUse(form.original)))return;
  const name=form.name.trim();
  if(!name||name.length>80){notify('Enter a status name of 1 to 80 characters.');return}
  if([...current,...(workflowCategory.value==='Cases'?CASE_PHASES:[])].some(n=>n!==form.original&&n.toLowerCase()===name.toLowerCase())){notify('A status with this name already exists.');return}
  writeCatalog(form.original?current.map(n=>n===form.original?name:n):[...current,name]);
  catalogForm.value=null;audit(workflowCategory.value+' status '+(form.original?'updated: ':'added: ')+name,null);notify('Status saved.');
 }
 async function deleteCatalogStatus(name){
  if(!canManageCatalog('delete')||!configuredCatalog.value.includes(name)||catalogProtected(name)||catalogInUse(name))return;
  if(!await askAction('Delete status '+name+'?'))return;
  writeCatalog(configuredCatalog.value.filter(n=>n!==name));catalogForm.value=null;
  audit(workflowCategory.value+' status removed: '+name,null);notify('Status deleted.');
 }
 const catalogRows=computed(()=>workflowCategory.value==='Cases'?[...CASE_PHASES,...configuredCatalog.value]:configuredCatalog.value);
 function caseFieldOptions(f){
  if(f.key!=='phase')return f.options;
  return [...new Set([...f.options,...catalogValues('Cases',selected.value?.dlo),selected.value?.active?.phase].filter(Boolean))];
 }
 function validWorkflowDays(value){return Number.isSafeInteger(value)&&value>=0&&value<=36500;}
 function workflowTargetDays(w){
  const legacy=Number(w.steps.find(s=>s.name==='Submitted')?.days??5);
  return validWorkflowDays(w.targetDays)?w.targetDays:validWorkflowDays(legacy)?legacy:5;
 }
 const configuredWorkflow=computed(()=>(workflowCategory.value==='Execution'?data.value.revamp.executionWorkflows:workflowCategory.value==='Cases'?data.value.revamp.caseWorkflows:data.value.workflows)[dlo.value==='All assigned DLOs'?districtOptions.value[0]:dlo.value][workflowType.value]);
 function loadWorkflow(){
  const key=dlo.value+':'+workflowType.value+':'+workflowCategory.value;
  if(!workflowDrafts[key]){const active=configuredWorkflow.value;workflowDrafts[key]={...JSON.parse(JSON.stringify(active)),targetDays:workflowTargetDays(active)}}
  wfDraft.value=workflowDrafts[key];catalogForm.value=null;
 }
 function changeWorkflowType(type){deletedWorkflowStep.value=null;workflowType.value=type;loadWorkflow()}
 const referenceStage=name=>window.WpsApplicationFlow.names.includes(name);
 const categoryWorkflowSteps=computed(()=>{if(workflowCategory.value==='Execution')return wfDraft.value?.steps||[];const steps=wfDraft.value?.steps||[],flow=window.WpsApplicationFlow;if(workflowCategory.value==='Applications')return steps.filter(s=>flow.applicationStatuses.includes(s.name)||!flow.caseStatuses.includes(s.name));return steps.filter(s=>flow.caseStatuses.includes(s.name)||!flow.applicationStatuses.includes(s.name));});
 const recordDraft=ref(null),documentType=ref('Application form');
 const VALIDATED_STATUS='Submitted';
 const CLARIFICATION_STATUS='Supplement Requested';
 const supplementTopicId=ref('');
 const activeSupplementTopic=computed(()=>selected.value?.supplementTopics?.find(t=>t.id===supplementTopicId.value));
 function openSupplementTopic(topic){cancelSupplementReply();supplementTopicId.value=topic.id;dialog.value='Supplement subject';}
 const supplementReceived=ref(''),supplementChannel=ref('Paper'),supplementDue=ref('');const supplementSubject=ref(''),supplementReplyTopic=ref(''),supplementUploadKey=ref(0),supplementUploading=ref(false),supplementFiles=ref([]),supplementBody=ref('');
 const consultationOffices=['OFCA','OGCIO','PlanD','FSD','FEHD','EPD','BD','TD','DSD','Other B/D'];
 const consultationDraft=ref({subject:'',office:'FSD'}),consultationReply=ref(null),consultationUploadKey=ref(0),consultationUploading=ref(false);
 const districtMove=ref('');
 let supplementUploadToken=0,consultationUploadToken=0;
 function resetApplicationActions(){
  supplementUploadToken++;consultationUploadToken++;
  supplementSubject.value='';supplementReplyTopic.value='';supplementUploading.value=false;supplementUploadKey.value++;supplementBody.value='';supplementFiles.value=[];
  consultationDraft.value={subject:'',office:'FSD'};consultationReply.value=null;consultationUploading.value=false;consultationUploadKey.value++;
  districtMove.value='';
 }
 watch(tab,(value,old)=>{if(value===old)return;supplementUploadToken++;consultationUploadToken++;supplementFiles.value=[];supplementBody.value='';supplementUploading.value=false;consultationUploading.value=false;consultationReply.value=null;supplementReplyTopic.value='';supplementUploadKey.value++;consultationUploadKey.value++;});
 function newConversationId(prefix){return prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);}
 function addSupplementTopic(c,subject,publicRequest=false){
  const item={id:newConversationId('topic'),subject,publicRequest,accepted:false,createdAt:new Date().toISOString(),due:supplementDue.value||''};
  (c.supplementTopics ||= []).push(item);return item;
 }
 function normalizeSupplementTopics(c){
  if(!Array.isArray(c.supplementTopics))c.supplementTopics=[];
  let topic=null;
  for(const [index,m] of c.messages.entries()){
   if(m.topicId){topic=c.supplementTopics.find(x=>x.id===m.topicId)||null;if(topic)continue;}
   if(!topic||m.side==='staff'){
    topic={id:'legacy-'+index,subject:m.side==='staff'&&m.publicDemoId?'Updated location plan (demo)':'Earlier supplementary information '+(index+1),publicRequest:!!m.publicDemoId,accepted:false};
    c.supplementTopics.push(topic);
   }
   m.topicId=topic.id;
  }
 }
 function adminFeeReceipts(c){
  if(c?.adminFee?.receipts?.length)return c.adminFee.receipts;
  return (c?.paymentEvidence||[]).flatMap(entry=>entry.files||[]);
 }
 function adminFeeStatus(c){
  if(c?.adminFee?.status)return c.adminFee.status;
  if(c?.feeException?.state==='Approved'&&c.applicationFeeReceived!==true)return 'Waived';
  if(c?.applicationFeeReceived===true&&(c.paymentEvidence||[]).length)return 'Paid';
  return 'Outstanding';
 }
 function adminFeeRecorded(c){
  const fee=c?.adminFee;
  if(!fee||!fee.recordedBy||!fee.recordedAt||fee.amount===''||fee.amount==null||!Number.isFinite(Number(fee.amount))||Number(fee.amount)<0)return false;
  if(fee.status==='Paid')return !!String(fee.demandReference||'').trim()&&(fee.receipts||[]).length>0;
  if(fee.status==='Waived')return !!String(fee.waiverReason||'').trim();
  return false;
 }
 function isApplicationComplete(c){
  const topics=c?.supplementTopics||[];
  const feeReady=adminFeeRecorded(c);
  return !!c&&!c.caseId&&feeReady&&c.checks?.length===4&&c.checks.every(v=>v===true)&&topics.every(topic=>topic.accepted===true)&&(c.messages||[]).every(m=>topics.some(topic=>topic.id===m.topicId));
 }
 function invalidateCompleteness(c){if(!c.caseId&&c.completenessStatus==='Accepted'&&!isApplicationComplete(c))c.completenessStatus='Incomplete';}
 function displayRecordStatus(c){
  if(c.applicantWithdrawn||c.caseStatus==='Withdrawn'||c.status==='Withdrawn')return 'Withdrawn';
  if(c.caseId)return c.status==='Closed'||c.caseStatus==='Completed'?'Closed':(c.caseStatus==='Processing'||['Active','Renewal / Termination','Approved - Offer Issued'].includes(c.status)?c.status:c.caseStatus);
  if(c.status===VALIDATED_STATUS&&c.completenessStatus==='Accepted'&&isApplicationComplete(c))return 'Accepted';
  if(c.status===VALIDATED_STATUS&&c.completenessStatus&& !isApplicationComplete(c))return 'Validation incomplete';
  return c.status;
 }
 function adminFeePaymentStatus(c){
  const own=!!c&&(!!c.adminFee||c.applicationFeeReceived===true||(c.paymentEvidence||[]).length||!!c.feeException);
  const record=(!own&&c?.caseId&&sourceApplication(c))||c;
  const status=adminFeeStatus(record);
  if(status==='Paid')return 'Settled';
  if(status==='Waived')return record?.adminFee?.status==='Waived'?'Waived':'Outstanding — approved fee exception';
  return 'Outstanding';
 }
 const portalLinked=computed(()=>!!selected.value&&(selected.value.publicDemo||sourceApplication(selected.value)?.publicDemo));
 const canSupplement=computed(()=>editable.value&&!terminal(selected.value));
 const canRequestSupplement=computed(()=>canSupplement.value&&(!!selected.value?.caseId||(allowed.value.includes(CLARIFICATION_STATUS)||selected.value?.status===CLARIFICATION_STATUS)));
 const canRecordSupplementReply=computed(()=>canSupplement.value&&!selected.value?.publicDemo&&(!!selected.value?.caseId||[CLARIFICATION_STATUS,'Submitted'].includes(selected.value?.status)));
 function canMarkAccepted(c){
  return !!c&&editable.value&&!c.caseId&&c.status===VALIDATED_STATUS&&displayRecordStatus(c)!=='Accepted'&&isApplicationComplete(c);
 }
 function markAccepted(){
  const c=selected.value;if(!canMarkAccepted(c))return;
  c.completenessStatus='Accepted';audit('Completeness accepted after revalidation',c);publishPublicState(c);notify('Application accepted for processing.');
 }
 function conversationMessages(topic){return selected.value?.messages.filter(m=>m.topicId===topic.id)||[];}
 function setSupplementAccepted(topic,value){
  const c=selected.value;
  if(!canSupplement.value||!c.supplementTopics?.includes(topic))return;
  if(value&&topic.accepted!==true){
   fileThread(c,topic)
  }
  topic.accepted=value;
  if(value){topic.acceptedBy=current.value.name;topic.acceptedAt=stamp();}
  else {delete topic.acceptedBy;delete topic.acceptedAt;}
  invalidateCompleteness(c);publishPublicState(c);audit((value?'Accepted supplement: ':'Reopened supplement: ')+topic.subject,c);
 }
 async function readConversationFiles(list){
  if(list.length>8||Array.from(list).reduce((sum,f)=>sum+f.size,0)>3000000)throw Error('Choose up to eight attachments, at most 3 MB combined.');
  const loaded=[];
  for(const f of list){
   if(f.size>2000000||!/\.(pdf|png|jpe?g|txt)$/i.test(f.name))throw Error('Attachments must be PDF, PNG, JPG or TXT and at most 2 MB each.');
   const content=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Unable to read '+f.name));reader.onabort=()=>reject(Error('File reading cancelled.'));reader.readAsDataURL(f);});
   loaded.push({name:f.name,content,size:f.size,receivedAt:new Date().toISOString()});
  }
  return loaded;
 }
 async function uploadSupplement(e){
  const mine=++supplementUploadToken;supplementFiles.value=[];supplementUploading.value=true;
  try{const loaded=await readConversationFiles(e.target.files);if(mine===supplementUploadToken)supplementFiles.value=loaded;}
  catch(e){if(mine===supplementUploadToken)notify(e.message);}
  finally{if(mine===supplementUploadToken)supplementUploading.value=false;}
 }
 const canConsult=computed(()=>editable.value&&!terminal(selected.value));
 function consultationTemplate(subject,office,c=selected.value){
  const classification=c?.application?.typeClassification||'General waiver';
  const template={
   'Radio base station':'Please comment on the proposed radio base station layout, equipment and any requirements relevant to your remit.',
   'Data centre':'Please comment on the proposed data centre use, access and any requirements relevant to your remit.',
   'Other':'Please comment on the proposed use, site circumstances and any requirements relevant to your remit.'
  }[classification]||'Please review this waiver consultation topic and provide comments for the record.';
  return 'Reference: '+(c?.caseId||c?.filingApplicationId||c?.id)+'\nRecommended circulation: '+(classification==='Radio base station'?'OFCA':classification==='Data centre'?'OGCIO':'Relevant B/Ds and local consultation; record any exemption basis')+'\nTo: '+office+'\nSubject: '+subject+'\nApplication classification: '+classification+'\n\n'+template+'\n\nPrototype template · not sent.';
 }
 function issueConsultation(){
  const c=selected.value,f=consultationDraft.value,subject=f.subject.trim();
  if(!canConsult.value||!consultationOffices.includes(f.office)||!subject||subject.length>120)return;
  (c.consultations ||= []).push({id:newConversationId('consult'),subject,office:f.office,template:consultationTemplate(subject,f.office),by:current.value.name,issuedAt:stamp(),replies:[]});
  consultationDraft.value={subject:'',office:'FSD'};
  audit('Simulated B/D consultation issued: '+subject+' → '+f.office,c);notify('Consultation template recorded. Nothing was sent.');
 }
 function openConsultationReply(topic){
  if(!canConsult.value||!selected.value.consultations?.includes(topic))return;
  consultationUploadToken++;consultationUploading.value=false;consultationUploadKey.value++;
  consultationReply.value={id:topic.id,text:'',files:[]};
 }
 async function uploadConsultationReply(e){
  const mine=++consultationUploadToken,reply=consultationReply.value;if(!reply)return;
  reply.files=[];consultationUploading.value=true;
  try{const loaded=await readConversationFiles(e.target.files);if(mine===consultationUploadToken&&consultationReply.value===reply)reply.files=loaded;}
  catch(e){if(mine===consultationUploadToken)notify(e.message);}
  finally{if(mine===consultationUploadToken)consultationUploading.value=false;}
 }
 function saveConsultationReply(){
  const c=selected.value,reply=consultationReply.value,topic=c?.consultations?.find(x=>x.id===reply?.id);
  if(!canConsult.value||!topic||consultationUploading.value||(!reply.text.trim()&&!reply.files.length))return;
  topic.replies.push({id:newConversationId('reply'),text:reply.text.trim(),files:[...reply.files],by:current.value.name,at:stamp()});
  for(const f of reply.files)c.docs.push({...f,id:WpsRevamp.id(),sourceType:'B/D reply',consultationId:topic.id,receivedAt:new Date().toISOString(),acknowledgedAt:null});consultationReply.value=null;audit('Internal B/D reply recorded: '+topic.subject,c);notify('Internal reply recorded.');
 }
 const reassignmentDistricts=computed(()=>{
  const c=selected.value,u=current.value,assigned=userDlos(u).filter(d=>DLOS.includes(d));
  if(!c||c.caseId||terminal(c)||!editable.value||(!hasRole('DLO Admin')&&!hasRole('System Admin'))||!assigned.includes(c.dlo))return [];
  return assigned.filter(d=>d!==c.dlo&&permit('applications','view',d)&&permit('applications','modify',d));
 });
 async function reassignApplication(){
  const c=selected.value,newDlo=districtMove.value;
  if(!reassignmentDistricts.value.includes(newDlo))return;
  if(recordDraft.value.type!==c.type||recordDraft.value.application.typeClassification!==c.application.typeClassification){notify('Save application classification before reassigning.');return;}
  const workflow=data.value.workflows[newDlo]?.[c.type],step=workflow?.steps.find(s=>s.name===c.status);
  const classification=c.application.typeClassification;
  if(!step||(classification&&!TYPE_CLASSIFICATIONS.includes(classification))){notify('The destination does not support this application type, classification or current workflow status.');return;}
  const eligible=workflowMembers(data.value,step,'handlers',newDlo).filter(u=>operational(u,newDlo));
  if(!eligible.length){notify('No eligible handler is configured at the destination for this workflow status.');return;}
  if(!await askAction('Reassign this application from '+c.dlo+' to '+newDlo+'? Its filing number and submitted form are unchanged.'))return;
  const old=c.dlo;c.dlo=newDlo;c.previous=[];c.handlers=workflow.auto==='round-robin'?[eligible[workflow.cursor++%eligible.length].id]:eligible.map(u=>u.id);c.assignedBy=current.value.id;
  data.value.inbox=data.value.inbox.filter(n=>n.caseId!==c.id||c.handlers.includes(n.userId));
  data.value.notifications=data.value.notifications.filter(n=>n.id!==c.id);
  dlo.value=newDlo;districtMove.value='';recordDraft.value=JSON.parse(JSON.stringify(c));
  audit('Application reassigned: '+old+' → '+newDlo,c);notify('Application reassigned to '+newDlo+'.');
 }
 const remarkText=ref(''),remarkFiles=ref([]),remarkUploading=ref(false),remarkFileKey=ref(0);let remarkUploadToken=0;
 function receivedLabel(c){return c.receivedAt&&!Number.isNaN(Date.parse(c.receivedAt))?new Date(c.receivedAt).toLocaleString('en-GB',{timeZone:'Asia/Hong_Kong',hour12:false})+' HKT':(c.received||'Date not recorded')+' · Time not recorded'}
 const myInbox=computed(()=>data.value.inbox.filter(n=>n.userId===current.value?.id&&visible.value.some(c=>c.id===n.caseId)));
 const unreadCount=computed(()=>myInbox.value.filter(n=>!n.readAt).length);
 const assignedCount=computed(()=>visible.value.filter(c=>!terminal(c)&&c.handlers.includes(current.value?.id)).length);
 function navLabel(p){return p==='My Tasks'?'My Work':p}
 function isOverdue(c){return !terminal(c)&&!c.pledge?.paused&&nextDue(c)&&days({due:nextDue(c)})<0}
 const adminArea=ref(''), adminOpen=ref(false), adminLinks=computed(()=>[
 ['Users & Roles','User Management'],['Workflow','Workflow Configurator'],['Templates','System Settings'],
 ['Numbering','System Settings'],['Offices','Office Directory'],['Public Content','Public Content'],
 ['Audit','Audit Log'],['System','System Settings']
 ].filter(([label,p])=>canNavigate(p)&&(label!=='Numbering'||sys.value||canAccessFilingSettings())))
 function toggleAdminNav(){
  if(collapsed.value){collapsed.value=false;adminOpen.value=true}
  else adminOpen.value=!adminOpen.value
  if(adminOpen.value&&!adminArea.value&&adminLinks.value[0])adminNav(adminLinks.value[0])
 }
 function adminNav(link){
  if(!link)return
  const [label,p]=link
  adminOpen.value=true
  if(collapsed.value)collapsed.value=false
  nav(p);adminArea.value=label
  if(label==='Templates')openTemplates()
  if(label==='System'){loadPublicLog();loadPublicMaintenance();}
 }
 const statusGroups={
  idle:['Ready','Not started','Draft'], waiting:['Pending Clarification (Applicant)','Pending External Comment','Pending Internal Review','Waiting'],
  blocked:['Rejected','Overdue','Blocked','Cancelled','Returned to Previous Handler','Validation incomplete'],
  complete:['Approved','Completed','Closed','Issued','Accepted','Executed','Paid']
 }
 const states=new Map(Object.entries(statusGroups).flatMap(([tone,items])=>items.map(label=>[label,tone])))
 const tone=s=>states.get(s)||'progress'
 const validStatus=s=>!/^New status [0-9]+$/i.test(s)
 const updates=computed(()=>[...myInbox.value,...notices.value.map(n=>({...n,caseId:n.id,reminder:true}))])
 const updateIndex=ref(1)
 const updateRows=computed(()=>updates.value.slice((updateIndex.value-1)*15,updateIndex.value*15))
 watch([taskMode,dlo,current],()=>{updateIndex.value=1})
 watch(()=>updates.value.length,len=>{const pages=Math.max(1,Math.ceil(len/15));if(updateIndex.value>pages)updateIndex.value=pages})

 function recordLabel(id){const c=data.value.cases.find(item=>item.id===id);return c?(c.caseId||c.filingApplicationId||c.id):id}
 function openInbox(n){if(!myInbox.value.includes(n))return;n.readAt=n.readAt||new Date().toISOString();open(visible.value.find(c=>c.id===n.caseId))}
 function deliverInbox(c,text){for(const userId of new Set(c.handlers)){if(userId===current.value?.id)continue;data.value.inbox.unshift({id:'msg-'+Date.now()+'-'+Math.random().toString(36).slice(2),caseId:c.id,userId,text,at:new Date().toISOString(),readAt:null})}}
 // AIM-59: internal supporting evidence and templated simulation. No email or payment transport.
 const paymentText=ref(''),paymentFiles=ref([]),paymentUploading=ref(false),paymentFileKey=ref(0),paymentError=ref(''),paymentUploadError=ref('');
 const adminFeeDraft=ref({amount:'',demandReference:'',status:'Outstanding',waiverReason:''}),adminFeeFiles=ref([]),adminFeeUploading=ref(false),adminFeeFileKey=ref(0),adminFeeError=ref('');
 const emailTemplate=ref(''),emailError=ref('');
 const paymentMime=Object.freeze({pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',txt:'text/plain'});
 const EMAIL_TEMPLATES=Object.freeze([
  {id:'application-fee-demand',label:'Application Fee demand note',subject:'Application Fee demand note',body:'This demonstration records an example demand note for the Application Fee. No payment is requested. This is not an official demand note.'},
  {id:'payment-evidence-acknowledgement',label:'Payment evidence acknowledgement',subject:'Payment evidence acknowledgement',body:'This demonstration records an example acknowledgement of supporting evidence. No receipt or payment confirmation is issued.'}
 ]);
 const templatePanel=ref(false),templateScope=ref(''),templateId=ref(EMAIL_TEMPLATES[0].id);
 const templateDraft=ref({subject:'',body:''}),templateError=ref('');
 function templateContent(item){
  if(typeof item?.subject!=='string'||typeof item?.body!=='string')return null;
  const subject=item.subject.trim(),body=item.body.trim();
  if(!subject||!body||subject.length>150||body.length>4000||/[\r\n]/.test(subject))return null;
  return {subject,body};
 }
 function resolveEmailTemplate(id,district=''){
  const builtin=EMAIL_TEMPLATES.find(item=>item.id===id);
  if(!builtin)return null;
  const settings=data.value.emailTemplateSettings;
  return {...builtin,...templateContent(settings?.workspace?.[id]),...(DLOS.includes(district)?templateContent(settings?.districts?.[district]?.[id]):null)};
 }
 const templateScopes=computed(()=>[...(sys.value?['workspace']:[]),...districtOptions.value.filter(d=>DLOS.includes(d)&&permit('systemParameters','view',d))]);
 function canUseTemplateScope(action='view'){
  const scope=templateScope.value;
  if(page.value!=='System Settings'||!current.value||!activeUser(current.value)||!admin.value||!templateScopes.value.includes(scope))return false;
  return scope==='workspace'?sys.value:permit('systemParameters',action,scope);
 }
 function loadTemplateDraft(){
  templateError.value='';
  const item=canUseTemplateScope()?resolveEmailTemplate(templateId.value,templateScope.value):null;
  templateDraft.value={subject:item?.subject||'',body:item?.body||''};
 }
 function openTemplateManager(){
  if(!canNavigate('System Settings'))return;
  templateScope.value=sys.value?'workspace':templateScopes.value.includes(dlo.value)?dlo.value:templateScopes.value[0]||'';
  if(!canUseTemplateScope())return;
  templateId.value=EMAIL_TEMPLATES[0].id;templatePanel.value=true;loadTemplateDraft();
 }
 function resetTemplateManager(){
  templatePanel.value=false;templateScope.value='';templateId.value=EMAIL_TEMPLATES[0].id;templateDraft.value={subject:'',body:''};templateError.value='';
 }
 watch([templateScope,templateId],loadTemplateDraft);
 function saveTemplateSettings(restore=false){
  if(!templatePanel.value||!canUseTemplateScope('modify')||!EMAIL_TEMPLATES.some(item=>item.id===templateId.value))return;
  const scope=templateScope.value,id=templateId.value,content=restore?null:templateContent(templateDraft.value);
  if(!restore&&!content){templateError.value='Enter a subject of up to 150 characters on one line and a message of up to 4,000 characters.';return;}
  const prev=data.value.emailTemplateSettings,activity=data.value.audit;
  const workspace={...prev?.workspace},districts={...prev?.districts};
  const entries=scope==='workspace'?workspace:{...districts[scope]};
  if(restore)delete entries[id];else entries[id]=content;
  if(scope!=='workspace')districts[scope]=entries;
  data.value.emailTemplateSettings={workspace,districts};
  data.value.audit=[{by:current.value.name,text:restore?'Demo email template default restored':'Demo email template updated',time:stamp(),kind:sys.value?'system':'user',dlo:scope==='workspace'?'Workspace':scope},...activity];
  try{saveWorkspace();}
  catch{
   if(prev===undefined)delete data.value.emailTemplateSettings;else data.value.emailTemplateSettings=prev;
   data.value.audit=activity;templateError.value='Unable to save. Browser storage is unavailable or full.';return;
  }
  loadTemplateDraft();notify(restore?'Default restored.':'Demo email template saved.');
 }
 let paymentUploadToken=0;
 function clearPaymentAttachments(){
  paymentUploadToken++;paymentFiles.value=[];paymentUploading.value=false;paymentUploadError.value='';paymentFileKey.value++;
 }
 function resetPaymentEmailDrafts(){
  clearPaymentAttachments();paymentText.value='';paymentError.value='';emailTemplate.value='';emailError.value='';
 }
 function loadAdminFeeDraft(){
  const c=selected.value;
  adminFeeFiles.value=[];adminFeeUploading.value=false;adminFeeError.value='';adminFeeFileKey.value++;
  adminFeeDraft.value={amount:c?.adminFee?.amount??'',demandReference:c?.adminFee?.demandReference||'',status:c?.adminFee?.status||adminFeeStatus(c),waiverReason:c?.adminFee?.waiverReason||''};
 }
 watch(()=>selected.value?.id,()=>{resetPaymentEmailDrafts();loadAdminFeeDraft();});
 async function uploadPaymentEvidence(event){
  const token=++paymentUploadToken,record=selected.value?.id;
  paymentFiles.value=[];paymentUploadError.value='';paymentError.value='';
  const picked=[...event.target.files];
  if(!editable.value||!record||!picked.length){paymentUploading.value=false;return}
  if(picked.length>4||picked.reduce((total,f)=>total+f.size,0)>2000000){
   paymentUploading.value=false;paymentUploadError.value='Choose up to four attachments, no more than 2 MB in total.';return;
  }
  paymentUploading.value=true;
  try{
   const loaded=[];
   for(const f of picked){
    const ext=f.name.toLowerCase().match(/\.([a-z]+)$/)?.[1];
    if(!Object.hasOwn(paymentMime,ext)||!f.size)throw Error('Choose non-empty PDF, PNG, JPG or TXT files.');
    const payload=await new Promise((resolve,reject)=>{
     const reader=new FileReader();
     reader.onload=()=>resolve(String(reader.result).split(';base64,')[1]);
     reader.onerror=()=>reject(Error('Unable to read '+f.name+'.'));
     reader.readAsDataURL(f);
    });
    if(!payload||!/^[A-Za-z0-9+/]+=*$/.test(payload))throw Error('Unable to read '+f.name+'.');
    loaded.push({name:f.name,size:f.size,content:'data:'+paymentMime[ext]+';base64,'+payload});
   }
   if(token===paymentUploadToken&&record===selected.value?.id)paymentFiles.value=loaded;
  }catch(e){if(token===paymentUploadToken)paymentUploadError.value=e.message}
  finally{if(token===paymentUploadToken)paymentUploading.value=false}
 }
 function commitDemoRecordUpdate(c,key,value,auditText){
  const previous=c[key],history=c.history,activity=data.value.audit,inbox=data.value.inbox;
  c[key]=value;c.history=[...(history||[])];data.value.audit=[...activity];data.value.inbox=[...inbox];
  try{audit(auditText,c);saveWorkspace();}
  catch{
   if(previous===undefined)delete c[key];else c[key]=previous;
   c.history=history;data.value.audit=activity;data.value.inbox=inbox;
   throw Error('Unable to save. Browser storage is unavailable or full.');
  }
 }
 function canSettleAdminFee(c=selected.value){
  return !!c&&editable.value&&!terminal(c)&&!(c.caseId&&c.caseStatus!=='Processing');
 }
 function paymentEvidenceReady(){
  const c=selected.value;
  if(!c||!editable.value||paymentUploading.value||paymentUploadError.value)return false;
  paymentError.value='';
  const text=paymentText.value.trim();
  if(!text&&!paymentFiles.value.length){paymentError.value='Enter a note or attach a supporting file.';return false}
  if(text.length>4000){paymentError.value='Keep the payment note to 4,000 characters.';return false}
  return true;
 }
 function openPaymentEvidenceDialog(){
  if(!paymentEvidenceReady())return;
  dialog.value='Payment evidence';
 }
 function savePaymentEvidence(settled){
  if(!paymentEvidenceReady()){dialog.value='';return}
  const c=selected.value;
  const confirmPaid=settled===true;
  if(confirmPaid&&c.applicationFeeReceived!==true&&!canSettleAdminFee(c)){
   paymentError.value='Administrative fee settlement cannot be confirmed on this record.';
   dialog.value='';
   return;
  }
  const text=paymentText.value.trim();
  const entry={id:'payment-'+Date.now()+'-'+Math.random().toString(36).slice(2),text,files:paymentFiles.value.map(f=>({...f})),by:current.value.name,time:stamp(),status:confirmPaid?'Settled':'Draft'};
  const previousEvidence=c.paymentEvidence,previousFee=c.applicationFeeReceived,history=c.history,activity=data.value.audit,inbox=data.value.inbox;
  c.paymentEvidence=[entry,...(c.paymentEvidence||[])];
  if(confirmPaid)c.applicationFeeReceived=true;
  c.history=[...(history||[])];data.value.audit=[...activity];data.value.inbox=[...inbox];
  try{
   audit(confirmPaid?'Payment evidence saved and administrative fee flagged paid':'Payment evidence saved as a draft',c);
   if(confirmPaid){invalidateCompleteness(c);publishPublicState(c)}
   saveWorkspace();
   paymentText.value='';clearPaymentAttachments();dialog.value='';
   notify(confirmPaid?'Payment evidence saved. Administrative fee flagged as paid.':c.applicationFeeReceived===true?'Payment evidence saved as a draft. Administrative fee remains flagged paid.':'Payment evidence saved as a draft. Administrative fee is not flagged paid.');
  }catch{
   if(previousEvidence===undefined)delete c.paymentEvidence;else c.paymentEvidence=previousEvidence;
   if(previousFee===undefined)delete c.applicationFeeReceived;else c.applicationFeeReceived=previousFee;
   c.history=history;data.value.audit=activity;data.value.inbox=inbox;
   paymentError.value='Unable to save. Browser storage is unavailable or full.';
  }
 }
 let adminFeeUploadToken=0;
 async function uploadAdminFeeReceipt(event){
  const token=++adminFeeUploadToken,record=selected.value?.id;
  adminFeeFiles.value=[];adminFeeError.value='';
  const picked=[...event.target.files];
  if(!editable.value||!record||!picked.length){adminFeeUploading.value=false;return}
  if(picked.length>4||picked.reduce((total,f)=>total+f.size,0)>2000000){
   adminFeeUploading.value=false;adminFeeError.value='Choose up to four receipt files, no more than 2 MB in total.';return;
  }
  adminFeeUploading.value=true;
  try{
   const loaded=[];
   for(const f of picked){
    const ext=f.name.toLowerCase().match(/\.([a-z]+)$/)?.[1];
    if(!Object.hasOwn(paymentMime,ext)||!f.size)throw Error('Choose non-empty PDF, PNG, JPG or TXT files.');
    const payload=await new Promise((resolve,reject)=>{
     const reader=new FileReader();
     reader.onload=()=>resolve(String(reader.result).split(';base64,')[1]);
     reader.onerror=()=>reject(Error('Unable to read '+f.name+'.'));
     reader.readAsDataURL(f);
    });
    if(!payload||!/^[A-Za-z0-9+/]+=*$/.test(payload))throw Error('Unable to read '+f.name+'.');
    loaded.push({name:f.name,size:f.size,content:'data:'+paymentMime[ext]+';base64,'+payload});
   }
   if(token===adminFeeUploadToken&&record===selected.value?.id)adminFeeFiles.value=loaded;
  }catch(e){if(token===adminFeeUploadToken)adminFeeError.value=e.message}
  finally{if(token===adminFeeUploadToken)adminFeeUploading.value=false}
 }
 function saveAdminFeeRecord(){
  const c=selected.value;
  if(!c||c.caseId||!editable.value||terminal(c)||adminFeeUploading.value)return;
  adminFeeError.value='';
  const amount=Number(adminFeeDraft.value.amount);
  if(adminFeeDraft.value.amount===''||!Number.isFinite(amount)||amount<0){adminFeeError.value='Enter the admin fee amount in HKD.';return}
  const status=['Outstanding','Paid','Waived'].includes(adminFeeDraft.value.status)?adminFeeDraft.value.status:'Outstanding';
  const demandReference=String(adminFeeDraft.value.demandReference||'').trim();
  const waiverReason=String(adminFeeDraft.value.waiverReason||'').trim();
  const receipts=[...(c.adminFee?.receipts||[]),...adminFeeFiles.value.map(f=>({...f}))];
  if(status==='Paid'&&!demandReference){adminFeeError.value='Enter the demand note or payment reference.';return}
  if(status==='Paid'&&!receipts.length){adminFeeError.value='Attach receipt evidence before recording the fee as Paid.';return}
  if(status==='Waived'&&!waiverReason){adminFeeError.value='Enter the waiver reason.';return}
  const previous={adminFee:c.adminFee,paymentEvidence:c.paymentEvidence,applicationFeeReceived:c.applicationFeeReceived,history:c.history,audit:data.value.audit,inbox:data.value.inbox};
  c.adminFee={amount,demandReference,status,waiverReason:status==='Waived'?waiverReason:'',receipts,recordedBy:current.value.name,recordedAt:stamp(),recordedById:current.value.id};
  c.applicationFeeReceived=status==='Paid';
  if(adminFeeFiles.value.length||status!=='Outstanding'){
   c.paymentEvidence=[{id:'payment-'+Date.now()+'-'+Math.random().toString(36).slice(2),text:'Administration fee '+status+(demandReference?' · '+demandReference:''),files:adminFeeFiles.value.map(f=>({...f})),by:current.value.name,time:c.adminFee.recordedAt,status:status==='Paid'?'Settled':status},...(c.paymentEvidence||[])];
  }
  c.history=[...(c.history||[])];data.value.audit=[...data.value.audit];data.value.inbox=[...data.value.inbox];
  try{
   audit('Administration fee recorded as '+status,c);
   invalidateCompleteness(c);publishPublicState(c);saveWorkspace();
   adminFeeFiles.value=[];adminFeeFileKey.value++;
   notify(status==='Outstanding'?'Administration fee saved as Outstanding. Case opening stays blocked until it is Paid or Waived.':'Administration fee recorded as '+status+'.');
  }catch{
   if(previous.adminFee===undefined)delete c.adminFee;else c.adminFee=previous.adminFee;
   if(previous.paymentEvidence===undefined)delete c.paymentEvidence;else c.paymentEvidence=previous.paymentEvidence;
   if(previous.applicationFeeReceived===undefined)delete c.applicationFeeReceived;else c.applicationFeeReceived=previous.applicationFeeReceived;
   c.history=previous.history;data.value.audit=previous.audit;data.value.inbox=previous.inbox;
   adminFeeError.value='Unable to save. Browser storage is unavailable or full.';
  }
 }
 function checkApplicationFee(value){
  const c=selected.value;
  if(!c||(c.caseId&&c.caseStatus!=='Processing')||!editable.value||terminal(c)||(c.applicationFeeReceived===true)===(value===true))return;
  if(value===true&&!(c.adminFee?.status==='Paid'&&adminFeeRecorded(c))){notify('Record the administration fee as Paid on Documents, with the amount, demand reference and receipt, before confirming receipt.');return}
  try{commitDemoRecordUpdate(c,'applicationFeeReceived',value===true,value===true?'Application Fee receipt confirmed by staff':'Application Fee receipt confirmation reopened');invalidateCompleteness(c);publishPublicState(c);}
  catch(e){notify(e.message)}
 }
 let demoEmailPreview=computed(()=>null);
 function recordDemoEmail(){
  const c=selected.value,preview=demoEmailPreview.value;
  if(!c||!editable.value||!preview)return;
  emailError.value='';
  if(preview.to.length>254||!/^\S+@[^@\s]+\.[^@\s]+$/.test(preview.to)||preview.to.split('@').length!==2){
   emailError.value='No valid applicant email is recorded. This demo cannot record the email.';return;
  }
  const entry={...preview,delivery:'simulated',by:current.value.name,time:stamp(),at:new Date().toISOString()};
  try{
   commitDemoRecordUpdate(c,'emails',[entry,...(c.emails||[])],'Email simulation recorded: '+entry.subject);
   emailTemplate.value='';notify('Demo email recorded in History. No email was sent.');
  }catch(e){emailError.value=e.message}
 }
 function historyTime(entry){
  const iso=entry.at||(typeof entry.time==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(entry.time)?entry.time:null);
  if(iso){const ms=Date.parse(iso);if(Number.isFinite(ms))return ms}
  const parts=/^(\d{1,2})\/(\d{1,2})\/(\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(entry.time||'');
  return parts?new Date(+parts[3],+parts[2]-1,+parts[1],+parts[4],+parts[5],+(parts[6]||0)).getTime():-Infinity;
 }
 const combinedHistory=computed(()=>{
  const c=selected.value;
  if(!c)return [];
  return [...(c.emails||[]).map((entry,i)=>({kind:'email',entry,key:'mail-'+i})),
   ...(c.history||[]).map((entry,i)=>({kind:'activity',entry,key:'activity-'+i}))]
   .sort((a,b)=>historyTime(b.entry)-historyTime(a.entry));
 });
 function resetRemarkDraft(){remarkUploadToken++;remarkText.value='';remarkFiles.value=[];remarkUploading.value=false;remarkFileKey.value++}
 async function uploadRemarks(e){
  const token=++remarkUploadToken;remarkFiles.value=[];remarkUploading.value=true;
  try{const loaded=[];for(const f of e.target.files){
   if(f.size>2000000){notify('Each attachment must be under 2 MB.');continue}
   if(!/\.(pdf|png|jpg|jpeg|txt)$/i.test(f.name)){notify('PDF, PNG, JPG or TXT files only.');continue}
   const content=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Unable to read '+f.name));reader.readAsDataURL(f)});
   loaded.push({name:f.name,size:f.size,content});
  }if(token===remarkUploadToken)remarkFiles.value=loaded;
  }catch(e){notify(e.message)}finally{if(token===remarkUploadToken)remarkUploading.value=false}
 }
 function saveRemark(){
  if(!editable.value){notify('Read-only access.');return}
  if(remarkUploading.value){notify('Wait for attachments to finish loading.');return}
  if(!remarkText.value.trim()&&!remarkFiles.value.length){notify('Enter a remark or attach at least one file.');return}
  selected.value.remarks.unshift({id:'remark-'+Date.now()+'-'+Math.random().toString(36).slice(2),by:current.value.name,userId:current.value.id,time:stamp(),text:remarkText.value.trim(),files:remarkFiles.value.map(f=>({...f}))});
  audit('Remark added'+(remarkFiles.value.length?' · '+remarkFiles.value.length+' attachment(s)':''));resetRemarkDraft();notify('Remark saved.');
 }


 const permit=(resource,action,district)=>hasPermission(data.value,current.value,resource,action,district===undefined?(districtOptions.value.includes(dlo.value)?dlo.value:undefined):district);
 const ROLES=computed(()=>WpsRevamp.roles.concat('Watcher').concat(data.value.customRoles.filter(r=>!r.dlo||r.dlo===dlo.value).map(r=>r.id)));
 const availableRoles=computed(()=>WpsRevamp.roles.concat('Watcher').concat(data.value.customRoles.filter(r=>!r.dlo||userDlos(current.value).includes(r.dlo)).map(r=>r.id)));
 const matrixRoles=computed(()=>WpsRevamp.roles.concat('B/D Recipient','Watcher').concat(data.value.customRoles.filter(r=>sys.value||!r.dlo||userDlos(current.value).includes(r.dlo)).map(r=>r.id)));
 const roleForm=ref(null);
 const roleLabel=id=>id==='System Admin'?id:(data.value.roleLabels?.[id]||customRole(data.value,id)?.name||id);
 const roleNames=u=>userRoles(u).map(roleLabel).join(', ');
 const roleScope=id=>customRole(data.value,id)?.dlo||'All DLOs';
 const canClassify=computed(()=>!!selected.value&&!terminal(selected.value)&&WpsRevamp.can(current.value,'classify',selected.value)&&(!selected.value.caseId||hasRole('Case Officer')));
 const rolePreview=ref('');
 function roleMembers(role){return data.value.users.filter(u=>activeUser(u)&&inDistrict(u,dlo.value)&&userRoles(u).includes(role)&&roleValidAt(data.value,role,dlo.value))}
 function showRole(role){rolePreview.value=role;dialog.value='Role members'}
 function canNavigate(p){if(p==='Public Content')return WpsRevamp.can(current.value,'policy',null);if(p==='Audit Log')return WpsRevamp.can(current.value,'audit',null);if(p==='Office Directory')return admin.value;if(p==='System Settings')return !!current.value&&activeUser(current.value)&&admin.value&&templateScopes.value.length>0;const resource={'User Management':'users','Workflow Configurator':'workflow','Waiver Applications':'applications','Case Processing':'cases','Case Execution':'cases'}[p];return (!resource||permit(resource,'view'))&&(!['User Management','Workflow Configurator'].includes(p)||admin.value)}
 function canManageRoles(){return activeUser(current.value||{})&&(sys.value||hasRole('DLO Admin')&&districtOptions.value.includes(dlo.value)&&permit('users','modify',dlo.value))}
 function canEditRole(id){return canManageRoles()&&!['System Admin','Super Admin'].includes(id)&&(sys.value||BUILTIN_ROLES.includes(id)||customRole(data.value,id)?.dlo===dlo.value)}
 function mayEditPermission(resource,action){
  return MATRIX_ACTIONS.includes(action)&&resource.actions.includes(action)&&(sys.value||permit(resource.key,action,dlo.value));
 }
 function editRole(id=''){
  if(!canManageRoles()||id&&!canEditRole(id))return;
  roleForm.value={id,name:id?roleLabel(id):'',dlo:id?(customRole(data.value,id)?.dlo||''):(sys.value?'':dlo.value),permissions:JSON.parse(JSON.stringify(data.value.permissions[id]||{}))};
  error.value='';dialog.value=id?'Edit role':'Add role';
 }
 function setRolePermission(resource,action,checked){
  if(!roleForm.value||!mayEditPermission(resource,action))return;
  (roleForm.value.permissions[resource.key]??={})[action]=checked;
 }
 function saveRole(){
  const f=roleForm.value;
  if(!f||!canManageRoles()||f.id&&!canEditRole(f.id))return;
  const existing=customRole(data.value,f.id),builtin=BUILTIN_ROLES.includes(f.id);
  if(f.id&&!existing&&!builtin)return;
  const district=f.id?(existing?.dlo||''):(sys.value?f.dlo:dlo.value),label=f.name.trim();
  if((district&&!DLOS.includes(district))||(!sys.value&&!builtin&&district!==dlo.value)){error.value='Select an assigned DLO.';return}
  if(!label||label.length>70){error.value='Enter a role name (1–70 characters).';return}
  const normalized=label.toLowerCase();
  if(BUILTIN_ROLES.some(r=>r!==f.id&&(r.toLowerCase()===normalized||roleLabel(r).toLowerCase()===normalized))||data.value.customRoles.some(r=>r.id!==f.id&&r.name.toLowerCase()===normalized&&(!district||!r.dlo||r.dlo===district))){error.value='This role name is already in use in this scope.';return}
  const id=f.id||'role-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  const previous=data.value.permissions[id]||{},rule={};
  for(const resource of PERMISSION_RESOURCES){
   rule[resource.key]={};
   for(const action of resource.actions)rule[resource.key][action]=mayEditPermission(resource,action)?f.permissions[resource.key]?.[action]===true:previous[resource.key]?.[action]===true;
  }
  if(builtin){(data.value.roleLabels ||= {})[id]=label;}
  else {
   if(existing)existing.name=label;
   else data.value.customRoles.push({id,name:label,dlo:district});
  }
  data.value.permissions[id]=rule;
  data.value.users.forEach(u=>WpsRevamp.refreshUser(data.value,u));audit((f.id?'Role updated: ':'Role added: ')+label+' · '+(district||'All DLOs'),null);error.value='';dialog.value='';notify('Role saved.');
 }
 function roleDeleteReason(id){
  if(BUILTIN_ROLES.includes(id))return 'Built-in roles cannot be deleted.';
  if(data.value.users.some(u=>userRoles(u).includes(id)))return 'This role is assigned to a user. Reassign the user before deleting it.';
  const uses=w=>[...(w.steps||[]),...Object.values(w.statusGroups||{}).flat()].some(step=>step.handlersRoles?.includes(id)||step.watchersRoles?.includes(id));
  if(Object.values(data.value.workflows).some(group=>Object.values(group).some(uses))||Object.values(workflowDrafts).some(uses))return 'This role is used by a workflow. Remove the workflow reference before deleting it.';
  return '';
 }
 async function removeRole(id){
  if(!canEditRole(id)||!customRole(data.value,id))return;
  const reason=roleDeleteReason(id);if(reason){notify(reason);return}
  const label=roleLabel(id);if(!await askAction('Delete role '+label+'?'))return;
  data.value.customRoles=data.value.customRoles.filter(r=>r.id!==id);delete data.value.permissions[id];
  audit('Role deleted: '+label,null);notify('Role deleted.');
 }
 function addWorkflowStatus(){if(!admin.value||!permit('workflow','add'))return;wfDraft.value.steps.push({category:workflowCategory.value,name:'',handlers:[],watchers:[],handlersRoles:[],watchersRoles:[],next:[]})}
 async function deleteRecord(){const c=selected.value;if(c?.legalHold){notify('This record is on legal hold and cannot be disposed of.');return;}if(c&&(linkedCases(c).length||c.sourceApplicationId)){notify('Linked applications and cases must be retained for reference.');return}if(!c||!visible.value.includes(c)||!permit(c.caseId?'cases':'applications','delete',c.dlo)||!operational()||(!admin.value&&!hasRole('Case Manager')&&!c.handlers.includes(current.value.id)))return;if(!await askAction('Delete '+(c.caseId||c.id)+' and its attachments? This cannot be undone.'))return;audit('Record deleted: '+(c.caseId||c.id),null);data.value.cases=data.value.cases.filter(x=>x.id!==c.id);data.value.inbox=data.value.inbox.filter(n=>n.caseId!==c.id);data.value.notifications=data.value.notifications.filter(n=>n.id!==c.id);selected.value=null;notify('Record deleted.');}
 async function deleteUser(u){if(!permit('users','delete')||!canManageUser(u)||u.id==='sys'||u.id===current.value.id)return;if(data.value.cases.some(c=>[...c.handlers,...c.previous,c.assignedBy].includes(u.id))||data.value.users.some(x=>x.delegation?.target===u.id)){notify('This user is referenced by records or delegation. Disable the account instead.');return}if(!await askAction('Delete user '+u.name+'?'))return;data.value.users=data.value.users.filter(x=>x.id!==u.id);audit('User deleted: '+u.username,null);notify('User deleted.');}
 function openFeedback(){sessionStorage.setItem('wps-feedback-reporter',current.value.name);window.open('feedback.html','_blank','noopener,width=1100,height=800');}

 const hasRole=(role,u=current.value)=>WpsRevamp.userRoles(u).includes(WpsRevamp.aliases[role]||role);
 const sys=computed(()=>hasRole('System Admin'));
 const admin=computed(()=>sys.value||hasRole('DLO Admin'));
 const districtOptions=computed(()=>WpsRevamp.global(current.value)?DLOS:userDlos(current.value));
 const operational=(u=current.value,district=selected.value?.dlo||(districtOptions.value.includes(dlo.value)?dlo.value:undefined))=>WpsRevamp.enabled(u)&&(!district||WpsRevamp.office(u,district))&&(WpsRevamp.userRoles(u).some(r=>['Intake Officer','Case Assistant','Case Officer','Review Officer','Approving Officer','Local Admin','Super Admin'].includes(r))||u.compatibilityGrants?.some(g=>g.actions.length&&(!district||!g.dlo||g.dlo===district)));
 const inDistrict=(u,d)=>WpsRevamp.office(u,d);
 const activeUser=u=>u.enabled&&u.approvalStatus==='Approved'&&userRoles(u).length>0;
 const scope=computed(()=>data.value.cases.filter(c=>inDistrict(current.value,c.dlo)&&(dlo.value==='All assigned DLOs'||c.dlo===dlo.value||(sys.value&&data.value.cross))));
 const users=computed(()=>data.value.users.filter(u=>sys.value||(u.approvalStatus==='Pending approval'&&!userDlos(u).length)||userDlos(u).some(d=>userDlos(current.value).includes(d))));
 const localUsers=computed(()=>data.value.users.filter(u=>inDistrict(u,selected.value?.dlo||dlo.value)&&activeUser(u)&&operational(u)));
 const workflow=computed(()=>selected.value?workflowFor(selected.value):data.value.workflows[selected.value?.dlo||(dlo.value==='All assigned DLOs'?districtOptions.value[0]:dlo.value)][selected.value?.type||workflowType.value]);
 const visible=computed(()=>scope.value.filter(c=>WpsRevamp.read(data.value,current.value,c)&&permit(c.caseId?'cases':'applications','view',c.dlo)));
 const applicationTotals=computed(()=>{const records=visible.value.filter(c=>!c.caseId);return {All:records.length,TW:records.filter(c=>c.type==='TW').length,STW:records.filter(c=>c.type==='STW').length}});
 function scopedWorkflowStatuses(){const ds=dlo.value==='All assigned DLOs'||(sys.value&&data.value.cross)?districtOptions.value:[dlo.value];return ds.flatMap(d=>Object.values(data.value.workflows[d]).flatMap(w=>w.steps.map(s=>s.name)))}
 const dashboardStatuses=computed(()=>[...new Set([...scopedWorkflowStatuses(),...visible.value.filter(c=>!c.caseId).map(displayRecordStatus)])].filter(s=>s!=='Approved'));
 const filtered=computed(()=>visible.value.filter(c=>(page.value!=='Waiver Applications'||!c.caseId)&&(page.value!=='Case Processing'||!!c.caseId)&&(!search.value||[c.id,c.caseId,c.filingApplicationId,c.ref,c.applicant,c.lot,c.dlo,...(c.previousApplicationIds||[]),...(c.previousCaseIds||[]),...(c.referenceAliases||[]).map(alias=>alias?.reference||alias),t(c.applicant),t(c.lot),t(c.dlo)].join(' ').toLowerCase().includes(search.value.toLowerCase()))&&(!statusFilter.value||displayRecordStatus(c)===statusFilter.value)&&(!typeFilter.value||c.type===typeFilter.value)&&(!priorityFilter.value||c.priority===priorityFilter.value)&&(!dateFrom.value||c.received>=dateFrom.value)&&(!dateTo.value||c.received<=dateTo.value)&&(!dueFilter.value||(dueFilter.value==='unassigned'?!c.handlers.length:nextDue(c)?(dueFilter.value==='overdue'?days({due:nextDue(c)})<0:days({due:nextDue(c)})<=2&&days({due:nextDue(c)})>=0):false))&&(page.value!=='My Tasks'||(taskMode.value==='Overdue'?isOverdue(c):taskMode.value==='I assigned'?c.assignedBy===current.value.id:c.handlers.includes(current.value.id)&&!terminal(c)))));
 const editable=computed(()=>!!selected.value&&visible.value.includes(selected.value)&&WpsRevamp.can(current.value,'prepare',selected.value)&&permit(selected.value.caseId?'cases':'applications','modify',selected.value.dlo));
 const canApprove=computed(()=>!!selected.value&&WpsRevamp.can(current.value,'approve',selected.value)&&selected.value.responsibility.approver===current.value?.id);
 const stageConfirmed=ref(false);const flowRequirement=computed(()=>window.WpsApplicationFlow.requirement(selected.value,nextStatus.value));
 const allowed=computed(()=>{const c=selected.value;if(!c)return [];if(c.caseId&&c.status==='Closed')return [];const next=workflowFor(c)?.steps.find(s=>s.name===c.status)?.next||[];return next.filter(s=>(!['Approved','Approved - Offer Issued'].includes(s)||WpsRevamp.approved(c))&&(!(!c.caseId&&c.status===VALIDATED_STATUS)||s==='Closed'||s==='Supplement Requested'||s==='In Assessment'));});
 // Announce role changes without altering the existing routing or assignment rules.
 function changedHandlerRoles(from,to){
  const old=new Set(from);
  const next=[...new Set(to)];
  return next.length&&(old.size!==next.length||next.some(role=>!old.has(role)))?next:[];
 }
 function userHandlerRoles(ids){
  return [...new Set(localUsers.value.filter(u=>ids.includes(u.id)).flatMap(userRoles))];
 }
 function configuredHandlerChange(toStatus){
  const c=selected.value;
  if(!c||(c.caseId&&c.caseStatus!=='Processing')||!editable.value||!allowed.value.includes(toStatus))return [];
  const steps=workflowFor(c).steps;
  const roles=status=>steps.find(step=>step.name===status)?.handlersRoles||[];
  return changedHandlerRoles(roles(c.status),roles(toStatus));
 }
 const nextHandlerRoles=computed(()=>{
  const c=selected.value;
  if(!c||(c.caseId&&c.caseStatus!=='Processing')||!editable.value)return [];
  if(dialog.value==='Change status')return configuredHandlerChange(nextStatus.value);
  if(dialog.value==='External consultation')return configuredHandlerChange('Pending External Comment');
  if(dialog.value==='External reply')return configuredHandlerChange('Under Validation');
  const isRoute=dialog.value==='Route case';
  const isReturn=dialog.value==='Return case';
  if(!isRoute&&!isReturn)return [];
  if(!allowed.value.includes(isRoute?'Pending Internal Review':'Returned to Previous Handler'))return [];
  const from=userHandlerRoles(c.handlers);
  if(!from.length)return [];
  return changedHandlerRoles(from,userHandlerRoles(isRoute?target.value:c.previous));
 });
 const supplementHandlerRoles=computed(()=>{
  const c=selected.value;
  const destination=c?.status==='Pending Clarification (Applicant)'?(c.publicDemo?'':'Under Validation'):'Pending Clarification (Applicant)';
  return configuredHandlerChange(destination);
 });
 function bringUps(c){if(!c.caseId||c.caseStatus==='Completed')return [];return [['Next demand note',c.active.nextDemand],...(c.execution?.demands||[]).filter(n=>!n.cancelledAt&&n.amount>n.payments.reduce((sum,p)=>sum+p.amount,0)).map(n=>['Demand '+n.reference,n.dueDate]),...CASE_PAYMENT_NOTE_TYPES.map(p=>[p.label, ['Paid','Settled','Cancelled'].includes(c.active.paymentNotes?.[p.key]?.status)?'':c.active.paymentNotes?.[p.key]?.dueDate]),['Legacy payment (unclassified)',['Paid','Settled'].includes(c.active.paymentStatus)?'':c.active.paymentDue],['Inspection',c.active.nextInspection],['Fee review',c.active.feeReviewStatus==='Completed'?'':c.active.feeReviewDue],['Expiry',c.active.expiry],['Bring-up',c.active.reminderDate],...c.requirements.filter(d=>!['Received','Waived'].includes(d.status)).map(d=>['Document: '+d.type,d.due])].filter(x=>x[1]).map(([label,due])=>({label,due,days:days({due})}))}
 function nextDue(c){return c.caseId?(bringUps(c).sort((a,b)=>a.due.localeCompare(b.due))[0]?.due||''):c.pledge?.paused?'':c.due}
 const notices=computed(()=>[...visible.value.filter(c=>!c.caseId&&!c.pledge?.paused&&!terminal(c)&&days(c)<=workflowFor(c).lead).map(c=>({id:c.id,text:`${c.filingApplicationId||c.id} · ${days(c)<0?'Pledge overdue':'Pledge approaching'} · ${c.due}`,dlo:c.dlo})),...visible.value.flatMap(c=>bringUps(c).filter(x=>x.days<=(c.execution?.reminderDays??30)).map(x=>({id:c.id,dlo:c.dlo,text:`${c.caseId} · ${x.label} · ${x.due}${x.days<0?' · Overdue':''}`}))),...data.value.notifications.filter(n=>visible.value.some(c=>c.id===n.id))]);
 function days(c){return c.pledge?.paused?c.pledge.remaining:WpsRevamp.calendarDiff(c.due)}function terminal(c){if(c.caseId&&c.caseStatus!=='Processing')return c.caseStatus!=='Active';return workflowFor(c).steps.find(s=>s.name===c.status)?.next.length===0}function workflowFor(c){return c.workflowSnapshot||data.value.workflows[c.dlo][c.type]}function name(id){return data.value.users.find(u=>u.id===id)?.name||id}let toastTimer
 function notify(s){undo.value=null;toast.value=s;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toast.value='';undo.value=null},5000)}
 // Older builds copied the same snapshot under several migration keys. On quota
 // pressure only, retain the first intact copy of each byte-identical backup.
 function saveWorkspace(){
  const raw=JSON.stringify(data.value);
  try{localStorage.setItem('wps-aim30-v1',raw)}
  catch(err){
   if(err.name!=='QuotaExceededError')throw err;
   const seen=new Set();
   for(const key of ['wps-aim30-pre-aim31','wps-before-workflow-types','wps-before-aim44-47','wps-before-aim50-62','wps-before-aim79']){
    const backup=localStorage.getItem(key);
    if(!backup)continue;
    if(seen.has(backup))localStorage.removeItem(key);
    else seen.add(backup);
   }
   localStorage.setItem('wps-aim30-v1',raw);
  }
 }
 watch(data,()=>{try{saveWorkspace();storageWarning.value=false}catch{storageWarning.value=true}},{deep:true});
 function audit(text,c=selected.value){const a={actorId:current.value?.id,roles:WpsRevamp.userRoles(current.value),recordVersion:c?.recordVersion,by:current.value?.name||'System',text,time:stamp(),kind:sys.value&&!c?'system':'user'};data.value.audit.unshift({...a,dlo:c?.dlo||dlo.value});if(c){c.history.unshift(a);deliverInbox(c,text)}}
 const loginMode=ref('ad'),adAccount=ref('is.admin'),itAccount=ref('system.admin'),showForgot=ref(false),forgotAccount=ref(''),resetNotice=ref(''),itLogDistrict=ref('All assigned DLOs'),itUserDistrict=ref('All assigned DLOs'),itProfile=ref({current:'',next:'',email:''});
 const builtin=data.value.users.find(u=>u.id==='sys');
 if(builtin){builtin.enabled=true;builtin.role='System Admin';builtin.roles=['Super Admin'];builtin.approvalStatus='Approved';}
 else data.value.users.unshift(normalizeUser({id:'sys',name:'System Administrator',username:'system.admin',password:'Demo123!',role:'System Admin',dlo:'Islands',enabled:true,availability:'Available',lastLogin:'Not yet',delegation:{enabled:false,target:'',from:'',to:''}}));
 const isItUser=u=>u?.id==='sys';
 const adUsers=computed(()=>data.value.users.filter(u=>!isItUser(u)));
 const itAccounts=computed(()=>data.value.users.filter(isItUser));
 const itStats=computed(()=>DLOS.map(d=>({d,count:data.value.users.filter(u=>activeUser(u)&&userDlos(u).includes(d)).length,admins:data.value.users.filter(u=>WpsRevamp.userRoles(u).includes('Super Admin')).filter(u=>activeUser(u)&&userDlos(u).includes(d)).map(u=>u.name).join(', ')})));
 const itDistrictUsers=computed(()=>data.value.users.filter(u=>activeUser(u)&&(itUserDistrict.value==='All assigned DLOs'||userDlos(u).includes(itUserDistrict.value))));
 const itLogs=computed(()=>data.value.audit.filter(a=>itLogDistrict.value==='All assigned DLOs'||a.dlo===itLogDistrict.value));
 function switchLogin(mode){loginMode.value=mode;error.value='';showForgot.value=false;resetNotice.value='';loginPass.value=mode==='it'?'Demo123!':'';}
 function requestItReset(){if(loginMode.value!=='it'||!forgotAccount.value.trim())return;resetNotice.value='Demo only: if the account has a demo address, this would request a reset email. No email was sent.';forgotAccount.value='';}
 function saveItProfile(){if(!sys.value)return;const u=data.value.users.find(x=>x.id===current.value.id),f=itProfile.value;if(!u||u.password!==f.current){notify('Current demo password is incorrect.');return}if(f.email&&!/^[A-Za-z0-9._%+-]+@example\.test$/i.test(f.email.trim())){notify('Use a fictional example.test email address.');return}if(f.next&&(!/^Demo.{4,36}$/.test(f.next)||f.next===f.current)){notify('Use a different fictional demo password beginning with Demo.');return}u.recoveryEmail=f.email.trim();if(f.next)u.password=f.next;itProfile.value={current:'',next:'',email:u.recoveryEmail};audit('System Admin (IT) demo profile updated',null);notify('Demo profile saved.');}
 const firstLoginForm=ref({username:'',password:''}),showFirstLogin=ref(false);
 function registerFirstLogin(){
  const f=firstLoginForm.value,username=f.username.trim();
  if(!/^[A-Za-z][A-Za-z0-9._-]{2,60}$/.test(username)||!/^Demo.{4,36}$/.test(f.password)){error.value='Use a fictional user name and demo password beginning with Demo (8–40 characters).';return}
  if(data.value.users.some(u=>u.username===username)){error.value='Account already exists. Select it from the sign-in list.';return}
  const district={'is':'Islands','ke':'Kowloon East','st':'Sha Tin'}[username.split('.')[0]];
  const u=normalizeUser({id:newConversationId('user'),name:username,username,password:f.password,roles:[],dlos:district?[district]:[],role:'',enabled:true,approvalStatus:'Pending approval',firstLoginAt:stamp(),lastLogin:stamp(),availability:'Available',delegation:{enabled:false,target:'',from:'',to:''}});
  data.value.users.push(u);data.value.audit.unshift({by:username,dlo:district||'',text:'First sign-in submitted; awaiting administrator approval and district assignment',time:stamp()});adAccount.value=username;firstLoginForm.value={username:'',password:''};showFirstLogin.value=false;error.value='Account pending approval. An administrator must assign a district and role before workspace access.';
 }
 function login(){
  current.value=null;selected.value=null;page.value='Dashboard';
  const it=loginMode.value==='it',username=it?itAccount.value.trim():adAccount.value;
  const u=data.value.users.find(u=>u.username===username&&u.enabled&&isItUser(u)===it&&(!it||u.password===loginPass.value));
  if(!u){error.value='Invalid username / password or disabled account.';return}
  normalizeUser(u);WpsRevamp.refreshUser(data.value,u);
  if(u.approvalStatus!=='Approved'){
   if(!u.firstLoginAt){u.firstLoginAt=stamp();u.approvalStatus='Pending approval';data.value.audit.unshift({by:u.name,dlo:u.dlo,text:'First sign-in submitted; awaiting DLO administrator approval',time:stamp()})}
   u.lastLogin=stamp();error.value='Account pending approval. A DLO Admin must approve and assign at least one role before workspace access.';return;
  }
  if(!userRoles(u).length||!userDlos(u).length){error.value='An approved account needs at least one role and district.';return}
  current.value=JSON.parse(JSON.stringify(u));dlo.value=districtOptions.value.length>1?'All assigned DLOs':districtOptions.value[0];u.lastLogin=stamp();lastActive.value=Date.now();error.value='';if(!it)syncPublicApplications();itProfile.value={current:'',next:'',email:u.recoveryEmail||''};audit(it?'System Admin (IT) signed in':'Mock LandsD account signed in',null);remember();restore();
 }
 function logout(){history.replaceState(null,'',location.pathname+location.search);sessionStorage.removeItem(sessionKey);adminArea.value='';adminOpen.value=false;exe.record=null;statusRecord.value=null;resetTemplateManager();error.value='';loginMode.value='ad';loginPass.value='';showForgot.value=false;resetNotice.value='';resetRemarkDraft();resetApplicationActions();current.value=null;selected.value=null;dialog.value='';page.value='Dashboard'}
 ['click','keydown'].forEach(e=>window.addEventListener(e,()=>lastActive.value=Date.now()));setInterval(()=>{if(current.value&&Date.now()-lastActive.value>1800000){logout();error.value='Session expired after 30 minutes of inactivity.'}},30000);
 function nav(p){if(p==='Case Execution')exe.record=null;
  if(p==='Administration')return toggleAdminNav()
  if(p==='My Tasks')taskMode.value='Assigned to me'
  adminArea.value=adminLinks.value.find(link=>link[1]===p&&link[0]!=='Templates'&&link[0]!=='Numbering')?.[0]||''
  dateFrom.value=dateTo.value=typeFilter.value=priorityFilter.value=''
 if(p==='Waiver Applications'||p==='Dashboard')syncPublicApplications();if(!canNavigate(p)){notify('You do not have access to this function.');return}resetRemarkDraft();resetApplicationActions();resetTemplateManager();if(window.innerWidth<=720)collapsed.value=true;page.value=p;selected.value=null;statusRecord.value=null;search.value='';statusFilter.value='';dueFilter.value='';if(p==='System Settings')openFilingSettings();if(p==='Workflow Configurator'){if(!admin.value)return;if(dlo.value==='All assigned DLOs')dlo.value=districtOptions.value[0];changeWorkflowCategory('Applications');loadWorkflow()}}
 function open(c){if(!c||!visible.value.includes(c))return;resetRemarkDraft();resetApplicationActions();normalizeSupplementTopics(c);adminArea.value='';statusRecord.value=null;page.value=c.caseId?'Case Processing':'Waiver Applications';selected.value=c;recordDraft.value=JSON.parse(JSON.stringify(c));recordIdDraft.value=c.caseId||c.filingApplicationId||c.id;recordIdError.value='';tab.value='Overview';message.value='';files.value=[];Vue.nextTick(()=>{const body=document.querySelector('.workspace-body');if(body)body.scrollTop=0})}
 function status(c,s,remark){
 if(c.caseId&&c.caseStatus!=='Processing'&&!['Renewal / Termination','Active','Closed'].includes(s))throw Error('Use the execution request and approval process to close this case.');
 if(s===VALIDATED_STATUS&&!c.caseId&&!isApplicationComplete(c))throw Error('Complete the application checklist, record the administration fee on Documents, and accept every supplement before proceeding.');
 if(['Approved','Approved - Offer Issued','Active'].includes(s)&&!c.caseId)throw Error('Convert the accepted application to a case first.');
 if((c.status==='Pending Approval'&&!['Closed','In Assessment','Supplement Requested'].includes(s)||['Approved','Approved - Offer Issued'].includes(s))&&!WpsRevamp.approved(c))throw Error('Complete the versioned Approval tab before progressing.');
 if(s==='Active'&&(!c.initialSettlement?.accepted||!c.initialSettlement?.evidence))throw Error('Record offer acceptance and initial settlement before the case becomes Active.');
 if(c.caseId&&c.status==='Offer Issued'&&s==='Pending Acceptance / Payment'&&!c.execution?.letters.some(l=>l.kind==='Basic terms offer'&&l.issuedAt))throw Error('Archive and issue the approved basic terms offer first.');if(c.caseId&&c.status==='Pending Acceptance / Payment'&&s==='Instrument Issued'&&(!c.initialSettlement.accepted||!c.initialSettlement.waiver||!c.initialSettlement.registration||!c.initialSettlement.deposit||!c.initialSettlement.evidence))throw Error('Record offer acceptance and all required initial settlement evidence first.');if(c.caseId&&c.status==='Instrument Issued'&&s==='Pending Registration'&&!c.execution?.letters.some(l=>l.kind==='Waiver instrument'&&l.issuedAt))throw Error('Archive and issue the signed waiver instrument first.');
 if(c.caseId&&window.WpsApplicationFlow.requirement(c,s)&&c.supplementTopics?.some(t=>!t.accepted))throw Error('Accept every case supplement before progressing.');
 if(c.status==='Pending Dept Consultation'&&s==='Pending Local Consultation'){const mandatory=c.type==='TW'?{'Radio base station':'OFCA','Data centre':'OGCIO'}[c.application?.typeClassification]:'';if(mandatory&&!c.consultations?.some(t=>t.office===mandatory&&t.replies?.length))throw Error('Record the '+mandatory+' consultation and reply before progressing.');if(c.consultations?.some(t=>!t.replies?.length&&!t.closedReason))throw Error('Record every outstanding departmental reply before progressing.');}
 const flowError=window.WpsApplicationFlow.guard(c,s,stageConfirmed.value,remark,WpsRevamp.approved(c));if(flowError)throw Error(flowError);
 if(!workflowFor(c).steps.find(x=>x.name===c.status)?.next.includes(s)){throw Error('This transition is not allowed by the active workflow.')}const before=displayRecordStatus(c);WpsRevamp.touch(c,'Status: '+s,current.value);if(window.WpsApplicationFlow.requirement(c,s)){c.workflowEvidence||={};c.workflowEvidence[c.status]={by:current.value.id,time:stamp(),note:remark};}c.status=s;if(s===VALIDATED_STATUS&&!c.caseId)c.completenessStatus='Accepted';if(s==='Approved - Offer Issued'||s==='Approved'){if(!c.caseId)throw Error('Convert the accepted application to a case first.');c.approvedAt=c.approvedAt||new Date().toISOString();c.status='Approved - Offer Issued';}if(s==='Active'){c.caseStatus='Active';c.active={...c.active,phase:'Active'};page.value='Case Processing';recordDraft.value=JSON.parse(JSON.stringify(c));}if(s==='Renewal / Termination')c.caseStatus='Active';if(s==='Closed')c.caseStatus=WpsRevamp.live(c)||c.approvedAt?'Completed':'Rejected';// Only untouched legacy workflows continue their original per-status timing.
 if(!validWorkflowDays(workflowFor(c).targetDays)){c.due=WpsRevamp.calendar(WpsRevamp.today(),Number(workflowFor(c).steps.find(x=>x.name===s)?.days??5))}if(c.caseId&&['Rejected','Withdrawn','Cancelled'].includes(s))c.caseStatus=s;if(dialog.value==='Change status'){const step=workflowFor(c).steps.find(x=>x.name===s),members=workflowMembers(data.value,step,'handlers',c.dlo).map(u=>u.id);if(members.length){c.previous=[...c.handlers];c.handlers=members;c.assignedBy=current.value.id;}}const label=s===VALIDATED_STATUS?'Accepted':s;audit(`${before} → ${label}${remark?' · '+remark:''}`,c);data.value.notifications.unshift({id:c.id,dlo:c.dlo,text:`${c.id} · ${label}`});publishPublicState(c)}
 function action(kind){stageConfirmed.value=false;error.value='';comment.value='';target.value=[];nextStatus.value=allowed.value[0]||'';dialog.value=kind}
 function submitAction(){try{if(!editable.value)throw Error('You do not have permission to modify this case.');let c=selected.value;if(dialog.value==='Change status'){status(c,nextStatus.value,comment.value)}else if(dialog.value==='Route case'){if(!WpsRevamp.can(current.value,'assign',c))throw Error('Assignment permission is required.');if(!target.value.length)throw Error('Select at least one handler.');if(target.value.some(id=>!localUsers.value.some(u=>u.id===id)))throw Error('Select approved handlers assigned to this DLO.');status(c,'Pending Internal Review',comment.value);c.previous=[...c.handlers];c.handlers=[...target.value];c.assignedBy=current.value.id;audit('Assigned to '+c.handlers.map(name).join(', '),c)}else if(dialog.value==='Return case'){if(!c.previous.length)throw Error('No previous handler is recorded.');status(c,'Returned to Previous Handler',comment.value);[c.handlers,c.previous]=[c.previous,c.handlers];audit('Returned to '+c.handlers.map(name).join(', '),c)}else if(dialog.value==='External consultation'){if(!comment.value.trim())throw Error('Enter the consultation request.');status(c,'Pending External Comment',comment.value);email(c,department.value,'External consultation',comment.value)}else if(dialog.value==='External reply'){if(!comment.value.trim())throw Error('Enter the response.');status(c,'Under Validation','External comment received: '+comment.value);audit(department.value+' reply: '+comment.value,c)}dialog.value='';notify('Case updated and recorded in history.')}catch(e){error.value=e.message}}
 const publicDemo=window.WpsPublicDemo;
 const publicLog=ref([]),publicLogChannel=ref(''),publicLogQuery=ref(''),publicLogOpen=ref('');
 function canViewPublicLog(){return !!current.value&&admin.value;}
 function loadPublicLog(){try{publicLog.value=publicDemo?.readLog?.()||[]}catch{publicLog.value=[]}}
 const publicLogRows=computed(()=>{
  if(!canViewPublicLog())return [];
  const allowed=sys.value?null:new Set(userDlos(current.value));
  const query=publicLogQuery.value.trim().toLowerCase();
  return publicLog.value.filter(item=>(!allowed||allowed.has(item.dlo))&&(!publicLogChannel.value||item.channel===publicLogChannel.value)&&(!query||JSON.stringify(item).toLowerCase().includes(query)));
 });
 function publicLogRaw(item){return JSON.stringify(item?.raw??{},null,2);}
 function canManagePublicMaintenance(){return canViewPublicLog();}
 const recoveryRows=ref([]),recoveryNotes=ref({});
 function loadRecoveries(){try{recoveryRows.value=publicDemo?.readRecoveries?.()||[]}catch{recoveryRows.value=[]}}
 function canDecideRecovery(item){
  if(!item||item.status!=='Pending'||!current.value||sys.value)return false;
  if(item.dlo)return inDistrict(current.value,item.dlo)&&operational(current.value,item.dlo)&&permit('applications','modify',item.dlo);
  return admin.value;
 }
 const visibleRecoveries=computed(()=>recoveryRows.value.filter(item=>canDecideRecovery(item)&&(dlo.value==='All assigned DLOs'||!item.dlo||item.dlo===dlo.value)));
 function recoveryOnFile(item){
  const row=item?.applicationId?publicDemo?.find?.(item.applicationId):null;
  return row?publicDemo.details(row):null;
 }
 function decideInquiryRecovery(item,approve){
  if(!canDecideRecovery(item))return;
  const note=String(recoveryNotes.value[item.id]||'').trim();
  if(note.length<4){notify('Enter a verification note of at least 4 characters.');return}
  if(approve&&!item.applicationId){notify('This request does not match an application. Reject it or ask the applicant to resubmit.');return}
  try{
   publicDemo.decideRecovery(item.id,approve,current.value.name,note);
   const record=data.value.cases.find(c=>c.id===item.applicationId&&!c.caseId);
   if(approve&&record){record.email=item.email;audit('Forgotten password restored after identity verification · '+note,record)}
   else audit((approve?'Forgotten password approved':'Forgotten password rejected')+' · '+(item.applicationId||item.reference)+' · '+note,record||null);
   recoveryNotes.value={...recoveryNotes.value,[item.id]:''};
   loadRecoveries();loadPublicLog();
   notify(approve?'Inquiry access restored to the new email.':'Recovery request rejected.');
  }catch(e){notify(e.message==='invalid'?'The recovery request could not be decided.':e.message)}
 }
 const publicMaintenance=ref(publicDemo?.readMaintenance?.()||{application:false,inquiry:false});
 const maintenanceDraft=ref({...(publicDemo?.readMaintenance?.()||{})});
 function loadPublicMaintenance(){
  try{
   const state=publicDemo?.readMaintenance?.()||{application:false,inquiry:false};
   publicMaintenance.value=state;
   maintenanceDraft.value={...state};
  }catch{
   publicMaintenance.value={application:false,inquiry:false};
   maintenanceDraft.value={application:false,inquiry:false};
  }
 }
 const maintenanceConfirm=ref('');
 const maintenancePublishLabel=computed(()=>{
  const selected=maintenanceDraft.value||{};
  const live=publicMaintenance.value||{};
  const pages=['application','inquiry'].filter(key=>selected[key]);
  if(!pages.length)return live.application||live.inquiry?'Unpublish':'Publish';
  return pages.every(key=>live[key])?'Unpublish':'Publish';
 });
 function savePublicMaintenance(){
  if(!canManagePublicMaintenance()){notify('Only System Admin or DLO Admin can put up public maintenance.');return;}
  try{
   const saved=publicDemo.saveMaintenance({...maintenanceDraft.value,application:publicMaintenance.value.application===true,inquiry:publicMaintenance.value.inquiry===true,updatedBy:current.value?.name||''});
   publicMaintenance.value=saved;
   maintenanceDraft.value={...saved};
   audit('Public maintenance notices saved',null);
   loadPublicLog();
   notify('Public maintenance notices saved. Use Publish or Unpublish to change the public pages.');
  }catch{notify('Unable to save public maintenance settings.');}
 }
 function openMaintenanceConfirm(){
  if(!canManagePublicMaintenance()){notify('Only System Admin or DLO Admin can put up public maintenance.');return;}
  if(!maintenanceDraft.value.application&&!maintenanceDraft.value.inquiry){notify('Select Public Waiver Application, Application Inquiry, or both.');return;}
  maintenanceConfirm.value=maintenancePublishLabel.value==='Publish'?'publish':'unpublish';
  dialog.value='Publish maintenance';
 }
 function confirmMaintenancePublish(){
  if(!canManagePublicMaintenance()||!maintenanceConfirm.value){dialog.value='';return;}
  const publish=maintenanceConfirm.value==='publish';
  const next={...maintenanceDraft.value,application:publicMaintenance.value.application===true,inquiry:publicMaintenance.value.inquiry===true,updatedBy:current.value?.name||''};
  if(maintenanceDraft.value.application)next.application=publish;
  if(maintenanceDraft.value.inquiry)next.inquiry=publish;
  try{
   const saved=publicDemo.saveMaintenance(next);
   publicMaintenance.value=saved;
   maintenanceDraft.value={...saved};
   audit((publish?'Published maintenance':'Unpublished maintenance')+': Application '+(saved.application?'under maintenance':'available')+'; Inquiry '+(saved.inquiry?'under maintenance':'available'),null);
   loadPublicLog();
   dialog.value='';
   maintenanceConfirm.value='';
   notify(publish?'Maintenance is published. Visitors to the selected public pages will see the maintenance notice.':'Maintenance is unpublished. The selected public pages are available again.');
  }catch{notify('Unable to save public maintenance settings.');}
 }
 loadPublicMaintenance();
 function currentAssessment(c){return c?.feeAssessments?.at(-1)||null}
 function currentValuationNote(c){const fee=currentAssessment(c);if(!fee)return null;return (c.valuationNotes||[]).filter(n=>n.assessmentId===fee.id||(!n.assessmentId&&n.assessmentVersion===fee.version)).at(-1)||null}
 function earlierAssessments(c){return (c?.feeAssessments||[]).slice(0,-1).reverse()}
 function feeText(cents){return cents==null?'Not recorded':'HKD '+(Number(cents)/100).toFixed(2)}
 function valuationState(f){if(!f)return 'Not recorded';if(window.WpsRevamp.finalAmount(f)==null)return 'Suggested';return ['endorsed','approved'].includes(f.status)?f.status:'Final recorded'}
 function caseLetterKinds(c){if(!c?.caseId)return [];return (WpsRevamp.live(c)||WpsRevamp.approved(c))?exe.letterKinds:exe.letterKinds.filter(kind=>['Acknowledgement of application receipt','Supplement request letter'].includes(kind))}
 function ledgerBalance(c){return (c?.execution?.demands||[]).filter(n=>!n.cancelledAt&&n.gdnsCopy).reduce((sum,n)=>sum+exe.balance(n),0)}
 function ledgerNextDue(c){const due=(c?.execution?.demands||[]).filter(n=>!n.cancelledAt&&n.gdnsCopy&&exe.balance(n)>0).map(n=>n.dueDate).filter(Boolean).sort();return due[0]||'Not recorded'}
 function openPaymentLedger(c){if(!c?.caseId)return;exe.show(c);exe.panel='Demand notes';selected.value=null;page.value='Case Execution'}
 function openLetterMerge(c){if(!c?.caseId)return;exe.record=null;open(c);tab.value='Correspondence';Vue.nextTick(()=>{channelView.value='Letter';const kinds=caseLetterKinds(c);if(!kinds.includes(issueLetterKind.value))issueLetterKind.value=kinds[0]||issueLetterKind.value})}
 function letterPdf(l){return (l?.files||[]).filter(f=>f.type==='Finalized letter'&&/\.pdf$/i.test(f.name||'')).at(-1)||null}
 function letterDocx(l){return (l?.files||[]).filter(f=>f.type==='Merged draft'||/\.docx$/i.test(f.name||'')&&f.type!=='Signed hardcopy').at(-1)||null}
 function letterFileStamp(l){return letterPdf(l)?.receivedAt||letterDocx(l)?.receivedAt||l?.createdAt||''}
 function letterEvidence(l){return (l?.files||[]).filter(f=>f!==letterPdf(l)&&f!==letterDocx(l))}
 function downloadLetterDocx(l){const file=letterDocx(l);if(file)download(file);else exe.docx(l)}
 async function saveCaseLetterDraft(){const record=selected.value,merge=letterMerge.value,template=caseLetters.value.find(item=>item.id===caseLetterId.value);if(!record?.caseId||!merge){notify('Merge the letter template before saving the draft.');return;}if(!caseLetterKinds(record).includes(issueLetterKind.value)){notify('Select a letter type allowed at this stage.');return;}const saved=await exe.saveMergedLetter(record,{kind:issueLetterKind.value,language:template?.language==='TC'?'Traditional Chinese':'English',subject:(template?.title||issueLetterKind.value)+' · '+record.caseId,templateCode:template?.code||'',pdf:merge.pdf,docx:merge.docx});if(saved){exe.show(record);exe.panel='Letters';selected.value=null;page.value='Case Execution';}}
 function publishPublicState(c){
  const origin=c?.caseId?sourceApplication(c):c;if(!origin?.publicDemo||!publicDemo?.validId(origin.id))return;
  if(origin.filingApplicationId)try{publicDemo.rememberFiling(origin.id,origin.filingApplicationId)}catch{}
  try{if(c.caseId){
   const processingKinds=new Set(['Acknowledgement of application receipt','Supplement request letter','Basic terms offer','Waiver instrument']);
   const pdf=file=>typeof file?.content==='string'&&file.content.startsWith('data:application/pdf');
   const letters=(c.execution?.letters||[]).filter(l=>l.issuedAt).flatMap(l=>{const file=l.files.filter(f=>f.type==='Finalized letter'&&pdf(f)).at(-1);return file?[{id:file.id,caseId:c.caseId,name:file.name,content:file.content,version:l.version,issuedAt:l.issuedAt,kind:l.kind,stage:processingKinds.has(l.kind)?'processing':'execution'}]:[]});
   const demands=(c.execution?.demands||[]).flatMap(n=>(n.gdnsCopies|| (n.gdnsCopy?[n.gdnsCopy]:[])).filter(pdf).map((copy,index)=>({id:n.id+'-v'+(copy.version||index+1),caseId:c.caseId,name:copy.name,content:copy.content,version:copy.version||index+1,issuedAt:copy.receivedAt||n.createdAt,kind:'Demand note',stage:c.caseStatus==='Active'||c.status==='Approved - Offer Issued'?'execution':'processing'})));
   const receipts=(c.execution?.demands||[]).flatMap(n=>(n.payments||[]).flatMap((payment,index)=>pdf(payment.evidence)?[{id:n.id+'-pay-'+(index+1),caseId:c.caseId,name:payment.evidence.name,content:payment.evidence.content,version:index+1,issuedAt:payment.evidence.receivedAt||payment.date,kind:'Payment receipt',stage:'execution'}]:[]));
   publicDemo.publishDocuments(origin.id,c.caseId,[...letters,...demands,...receipts]);
  }const label=displayRecordStatus(c);publicDemo.status(origin.id,c.caseId?(c.caseStatus==='Completed'?'Completed':c.status):label==='Validation incomplete'?'Under Validation':label,c.caseId);}catch{notify('Demo inquiry storage is unavailable.')}
 }
 function pullPublicMessages(record,entry){
  normalizeSupplementTopics(record);
  const seen=new Set(record.messages.map(m=>m.publicDemoId).filter(Boolean));
  let changed=false;
  for(const m of entry.messages.filter(m=>(m.contextCaseId||'')===(record.caseId||'')))if(!seen.has(m.id)){
   seen.add(m.id);
   if(m.side==='staff')continue; // Staff requests are saved internally before applicant replies are imported.
   const items=record.supplementTopics.filter(t=>t.publicRequest);
   const staff=record.messages.find(item=>item.side==='staff'&&item.publicDemoId===m.requestId);
   const topic=items.find(item=>item.id===staff?.topicId)||items.at(-1)||addSupplementTopic(record,'Portal supplement (demo)',true);
   topic.accepted=false;delete topic.acceptedBy;delete topic.acceptedAt;
   const files=m.files?.length?m.files:m.doc?[publicDemo.toDoc(m.doc)]:[];
   record.messages.push({publicDemoId:m.id,topicId:topic.id,by:'Applicant (demo)',side:'applicant',text:m.text||publicDemo.copy[m.code],time:new Date(m.created).toLocaleString('en-GB',{hour12:false,timeZone:'Asia/Hong_Kong'}),files});
   fileThread(record,topic)
   changed=true;
  }
  if(changed){const previous=record.completenessStatus;invalidateCompleteness(record);if(previous!==record.completenessStatus)publishPublicState(record);}
 }
 function applyPublicApplicantChanges(record,entry){
  if(!record||!entry)return;
  if(record.filingApplicationId)try{publicDemo.rememberFiling(entry.id,record.filingApplicationId)}catch{}
  const email=publicDemo.details(entry).email;
  if(email&&record.email!==email){record.email=email;audit('Inquiry email updated after staff-verified recovery',record);}
  const blocked=new Set(['Withdrawn','Cancelled','Rejected','Completed','Closed','Approved','Active','Approved - Offer Issued','Instrument Issued','Pending Registration']);
  if(entry.status!=='Withdrawn'||record.applicantWithdrawn||blocked.has(record.caseId?record.caseStatus:record.status))return;
  const before=record.caseId?(record.caseStatus||record.status):record.status;
  record.applicantWithdrawn=true;record.status='Closed';record.withdrawnReason=entry.withdrawnReason||'';
  if(record.caseId)record.caseStatus='Withdrawn';
  audit((before||'Submitted')+' → Withdrawn · Applicant withdrawal'+(entry.withdrawnReason?': '+entry.withdrawnReason:''),record);
  for(const child of data.value.cases.filter(item=>item.caseId&&item.sourceApplicationId===entry.id&&!item.applicantWithdrawn&&item.caseStatus==='Processing')){
   child.applicantWithdrawn=true;child.status='Closed';child.caseStatus='Withdrawn';child.withdrawnReason=entry.withdrawnReason||'';
   audit('Processing → Withdrawn · Applicant withdrawal'+(entry.withdrawnReason?': '+entry.withdrawnReason:''),child);
  }
 }
 function syncPublicApplications(){
  if(!publicDemo||!current.value||sys.value)return;
  let publicRows;try{publicRows=publicDemo.read()}catch{return}
  loadRecoveries();
  for(const entry of publicRows){
   let record=data.value.cases.find(x=>x.id===entry.id);
   const scopedDistrict=record?.dlo||entry.form.dlo;
   if(!inDistrict(current.value,scopedDistrict)||!operational(current.value,scopedDistrict))continue;
   if(record&&!record.publicDemo)continue;for(const child of data.value.cases.filter(c=>c.sourceApplicationId===entry.id&&inDistrict(current.value,c.dlo)))pullPublicMessages(child,entry);
   if(!record){
    if(data.value.publicDemoImported?.includes(entry.id)||!permit('applications','add',entry.form.dlo))continue;
    const f=entry.form,d=publicDemo.details(entry),w=data.value.workflows[f.dlo]?.[f.type],start=w?.steps.find(x=>x.name==='Submitted');
    if(!start)continue;
    let filingApplicationId;
    try{filingApplicationId=assignFilingNumber('application',f.dlo);}
    catch(e){notify('Demo intake not imported: '+e.message);continue}
    const pool=workflowMembers(data.value,start,'handlers',f.dlo).map(u=>u.id);
    const handlers=w.auto==='round-robin'&&pool.length?[pool[w.cursor++%pool.length]]:pool;
    const due=new Date(entry.created);due.setDate(due.getDate()+workflowTargetDays(w));
    record=initializeRecord({id:entry.id,filingApplicationId,publicDemo:true,ref:'',caseId:'',kind:'application',dlo:f.dlo,type:f.type,applicant:d.name,email:d.email,phone:d.phone,lot:d.lot,address:d.address,area:f.area,use:d.use,lease:d.lease,channel:'Public demo e-Form',status:entry.status==='Withdrawn'?'Closed':'Submitted',applicantWithdrawn:entry.status==='Withdrawn',withdrawnReason:entry.withdrawnReason||'',priority:'Normal',received:entry.created.slice(0,10),receivedAt:entry.created,due:due.toISOString().slice(0,10),handlers,previous:[],assignedBy:current.value.id,checks:[false,false,false,false],docs:publicDemo.intakeDocs(f).map(doc=>({...doc,sourceType:"Applicant upload",receivedAt:entry.created})),messages:[],emails:[],history:[{by:'Public demo intake',text:entry.status==='Withdrawn'?'Fictional public demo application withdrawn by the applicant.':'Fictional public demo application received in this browser.',time:stamp()}],bdConsultationRequired:f.lao002?.bdConsultationRequired==='Yes',application:{lao002:f.lao002,demoLocationOnMap:f.lao002?.mapPin?'Demo map pin '+f.lao002.mapPin.x.toFixed(1)+'%, '+f.lao002.mapPin.y.toFixed(1)+'% (ISLANDS)':'',planningZone:d.zone,declaration:'Confirmed',signature:'Pending',signatureReference:'Fictional verification; no real signature'},publicDemoIntake:{scenario:f.scenario,planningZone:d.zone,businessAffected:f.business==='yes',originalDocs:f.lao002?[]:[...f.docs]}});
    WpsRevamp.initialize(data.value,record);data.value.cases.unshift(record);
    data.value.publicDemoImported=[...new Set([...(data.value.publicDemoImported||[]),entry.id])];
   }
   if(record)applyPublicApplicantChanges(record,entry);
   if(permit(record.caseId?'cases':'applications','modify',record.dlo)&&(admin.value||hasRole('Case Manager')||record.handlers.includes(current.value.id)))pullPublicMessages(record,entry);
  }
 }
 function requestPublicClarification(){
  const c=selected.value,subject=supplementSubject.value.trim();
  const origin=c?.caseId?sourceApplication(c):c;if(!canRequestSupplement.value||!origin?.publicDemo||!subject||subject.length>120)return;
  normalizeSupplementTopics(c);

  try{
   const m=publicDemo.message(origin.id,'staff','updatedPlan',supplementFiles.value.length?'':'location',{files:supplementFiles.value,subject,text:supplementBody.value.trim()||'Please provide the requested supplementary evidence (demo).',contextCaseId:c.caseId||''});
   const topic=addSupplementTopic(c,subject,true);
   c.messages.push({publicDemoId:m.id,topicId:topic.id,by:'WPS staff (demo)',side:'staff',text:m.text||publicDemo.copy[m.code],time:stamp(),files:m.files?.length?m.files:m.doc?[publicDemo.toDoc(m.doc)]:[]});
   fileThread(c,topic)
   if((!c.caseId||c.caseStatus==='Processing')&&c.status!==CLARIFICATION_STATUS)status(c,CLARIFICATION_STATUS,'Fictional public request');
   invalidateCompleteness(c);supplementSubject.value='';supplementBody.value='';supplementFiles.value=[];notify('Demo clarification recorded. No email was sent.');
  }catch{notify('Unable to save demo clarification.');}
 }
 window.addEventListener('storage',e=>{if(e.key===publicDemo?.key||e.key===publicDemo?.recoveryKey)syncPublicApplications();if(e.key===publicDemo?.logKey)loadPublicLog();if(e.key===publicDemo?.maintenanceKey)loadPublicMaintenance();});
 window.addEventListener('focus',syncPublicApplications);
 function email(c,to,subject,text){c.emails.unshift({to,subject,text,time:stamp()});audit('Email: '+subject+' → '+to,c)}
 async function upload(e){files.value=[];for(const f of e.target.files){if(f.size>2000000){notify('Each attachment must be under 2 MB.');continue}if(!/\.(pdf|png|jpg|jpeg|txt)$/i.test(f.name)){notify('PDF, PNG, JPG or TXT files only.');continue}const content=await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(f)});files.value.push({name:f.name,content,size:f.size})}}
 function cancelSupplementReply(){
  supplementUploadToken++;supplementUploading.value=false;supplementReplyTopic.value='';supplementBody.value='';supplementFiles.value=[];supplementUploadKey.value++;
 }
 function startSupplementReply(topicId=''){
  if(!canRecordSupplementReply.value||!selected.value.supplementTopics?.length)return;
  const topic=selected.value.supplementTopics.find(t=>t.id===topicId)||selected.value.supplementTopics[0];
  cancelSupplementReply();supplementReplyTopic.value=topic.id;supplementTopicId.value=topic.id;dialog.value='Supplement reply';
 }
 function send(reply=false){
  const c=selected.value,subject=supplementSubject.value.trim(),text=supplementBody.value.trim();
  if(supplementUploading.value||c?.publicDemo||(reply?!canRecordSupplementReply.value:!canRequestSupplement.value))return;
  if(!text&&!supplementFiles.value.length){notify('Enter a message or attach a file.');return;}
  if(!reply&&(!subject||subject.length>120)){notify('Enter a subject up to 120 characters.');return;}
  try{
   normalizeSupplementTopics(c);
   let topic=reply?c.supplementTopics.find(t=>t.id===supplementReplyTopic.value):null;
   if(reply&&!topic){notify('Select a supplement subject.');return;}if(reply&&supplementReceived.value&&supplementReceived.value>WpsRevamp.today()){notify('A reply receipt date cannot be in the future.');return;}
   const next=reply?'Under Validation':CLARIFICATION_STATUS;
   if(!c.caseId&&c.status!==next)status(c,next,reply?'Applicant response':'Supplement requested');
   if(!topic)topic=addSupplementTopic(c,subject);
   else {topic.accepted=false;delete topic.acceptedBy;delete topic.acceptedAt;}
   c.messages.push({topicId:topic.id,by:reply?c.applicant:current.value.name,side:reply?'applicant':'staff',channel:reply?supplementChannel.value:'Staff request',receivedAt:reply?supplementReceived.value||null:new Date().toISOString(),enteredAt:new Date().toISOString(),enteredBy:current.value.id,text,time:stamp(),files:[...supplementFiles.value]});
   fileThread(c,topic)
   invalidateCompleteness(c);audit((reply?'Applicant reply: ':'Supplement requested: ')+topic.subject,c);
   email(c,reply?c.handlers.map(name).join(', '):c.email,(reply?'Supplement received: ':'Supplement requested: ')+topic.subject,text);
   supplementSubject.value='';cancelSupplementReply();
   if(reply)dialog.value='Supplement subject';
   notify('Supplement recorded. Email log only; nothing was sent.');
  }catch(e){notify(e.message);}
 }
 function claim(release=false){const c=selected.value;if(!c||!permit(c.caseId?'cases':'applications','modify',c.dlo)||!operational()||!inDistrict(current.value,c.dlo))return;if(release&&!c.handlers.includes(current.value.id))return;if(!release&&c.handlers.length&&!admin.value&&!hasRole('Case Manager'))return;const previous=[...c.handlers],by=c.assignedBy;c.handlers=release?c.handlers.filter(id=>id!==current.value.id):[current.value.id];c.assignedBy=current.value.id;audit(release?'Assignment released':'Case claimed');notify('Assignment updated');undo.value=()=>{c.handlers=previous;c.assignedBy=by;audit('Assignment undone',c);notify('Assignment restored')}}
 function canManageUser(u){return admin.value&&u.id!=='sys'&&(sys.value?true:(!userRoles(u).some(r=>['System Admin','DLO Admin','Super Admin','Local Admin'].includes(r))&&(userDlos(u).length>0||u.approvalStatus==='Pending approval')&&userDlos(u).every(d=>userDlos(current.value).includes(d))))}
 function editUser(u){
  if(!permit('users',u?'modify':'add')||!admin.value||(u&&!canManageUser(u))){notify('You cannot manage this user.');return}
  userForm.value=u?JSON.parse(JSON.stringify(u)):{name:'',username:'',roles:sys.value?['Super Admin']:[],dlos:[dlo.value==='All assigned DLOs'?districtOptions.value[0]:dlo.value],enabled:true,password:'Demo123!',approvalStatus:sys.value?'Approved':'Awaiting first login',availability:'Available',lastLogin:'Not yet',delegation:{enabled:false,target:'',from:'',to:''}};error.value='';dialog.value='User';
 }
 function canAssignRole(role){return availableRoles.value.includes(role)&&(sys.value||hasRole('DLO Admin')&&!['System Admin','Super Admin','DLO Admin','Local Admin','Policy Officer'].includes(role)&&userForm.value.dlos?.length>0&&userForm.value.dlos.every(d=>roleValidAt(data.value,role,d)));}
 function saveUser(approve=false){
  const u=userForm.value,existing=data.value.users.find(x=>x.id===u.id);
  if(!permit('users',existing?'modify':'add')||!admin.value||(existing&&!canManageUser(existing))){error.value='You cannot manage this user.';return}
  if(!u.name.trim()||!u.username.trim()){error.value='Name and username are required.';return}
  if(data.value.users.some(x=>x.username===u.username.trim()&&x.id!==u.id)){error.value='Username already exists.';return}
  if(!Array.isArray(u.roles)||u.roles.some(r=>!canAssignRole(r))){error.value='You cannot assign this role.';return}
  if(!Array.isArray(u.dlos)||!u.dlos.length||u.dlos.some(d=>!DLOS.includes(d))){error.value='Select at least one valid DLO.';return}
  if(!sys.value&&!u.dlos.every(d=>userDlos(current.value).includes(d))){error.value='Only assign DLOs managed by you.';return}
  if(approve&&(!existing?.firstLoginAt||existing.approvalStatus==='Approved')){error.value='Approval is available after the new user first signs in.';return}
  if((approve||existing?.approvalStatus==='Approved')&&!u.roles.length){error.value='Assign at least one role before approval or activation.';return}
  if(approve&&!u.enabled){error.value='Enable the account before approval.';return}
  if(u.id===current.value.id&&(!u.enabled||JSON.stringify(u.roles)!==JSON.stringify(userRoles(current.value))||JSON.stringify(u.dlos)!==JSON.stringify(userDlos(current.value)))){error.value='You cannot disable or change your own access.';return}
  const cover=u.delegation;if(cover?.enabled){const delegate=data.value.users.find(v=>v.id===cover.target);if(!cover.from||!cover.to||cover.from>cover.to||!delegate||!activeUser(delegate)||!u.roles.some(r=>userRoles(delegate).includes(r))||!u.dlos.some(d=>userDlos(delegate).includes(d))){error.value='Coverage needs valid dates and an active same-role, same-office delegate.';return;}cover.adminApproved=true;cover.approvedBy=current.value.id;}const value={...u,name:u.name.trim(),username:u.username.trim(),roles:[...new Set(u.roles)],dlos:[...new Set(u.dlos)],role:u.roles[0]||'',dlo:u.dlos[0],approvalStatus:approve||sys.value&&!existing?'Approved':existing?.approvalStatus||'Awaiting first login'};
  if(approve){value.approvedBy=current.value.id;value.approvedAt=stamp()}
  WpsRevamp.refreshUser(data.value,value);if(existing)data.value.users.splice(data.value.users.indexOf(existing),1,value);else data.value.users.push({...value,id:'u'+Date.now()+'-'+Math.random().toString(36).slice(2)});
  audit((approve?'User approved: ':'User saved: ')+value.username+' · roles '+value.roles.join(', ')+' · DLOs '+value.dlos.join(', '),null);error.value='';dialog.value='';notify(approve?'User approved. They may now sign in.':'User saved');
 }
 const deletedWorkflowStep=ref(null),workflowStepKeys=new WeakMap();let nextWorkflowStepKey=0;
 function workflowStepKey(step){if(!workflowStepKeys.has(step))workflowStepKeys.set(step,++nextWorkflowStepKey);return workflowStepKeys.get(step)}
 function statusDeleteReason(s){
  if(['Submitted','Supplement Requested',...window.WpsApplicationFlow.names].includes(s.name))return 'Required for application intake or case approval.';
  const count=data.value.cases.filter(c=>c.dlo===dlo.value&&c.type===workflowType.value&&c.status===s.name).length;
  return count?count+' record(s) currently use this status. Move them to another status first.':'';
 }
 function deleteWorkflowStatus(s){
  if(!admin.value||!permit('workflow','delete')){notify('You cannot delete workflow statuses.');return}
  const reason=statusDeleteReason(s);if(reason){notify(reason);return}
  const index=wfDraft.value.steps.indexOf(s);if(index<0)return;
  deletedWorkflowStep.value={key:dlo.value+':'+workflowType.value,step:JSON.parse(JSON.stringify(s)),index,incoming:wfDraft.value.steps.filter(step=>step.next.includes(s.name)).map(step=>step.name),name:s.name};
  wfDraft.value.steps.splice(index,1);wfDraft.value.steps.forEach(step=>step.next=step.next.filter(n=>n!==s.name));
  notify('Status removed from draft. Review transitions and activate to apply.');
 }
 function undoWorkflowDelete(){if(!permit('workflow','delete'))return;const item=deletedWorkflowStep.value;if(!item||item.key!==dlo.value+':'+workflowType.value)return;if(wfDraft.value.steps.some(s=>s.name===item.name)){notify('A status with this name already exists.');return}wfDraft.value.steps.splice(item.index,0,item.step);wfDraft.value.steps.forEach(s=>{if(item.incoming.includes(s.name)&&!s.next.includes(item.name))s.next.push(item.name)});deletedWorkflowStep.value=null;notify('Status deletion undone.');}
 function saveWorkflow(){let w=wfDraft.value;try{if(workflowCategory.value==='Execution'){if(!admin.value||!permit('workflow','modify')||!districtOptions.value.includes(dlo.value))throw Error('Workflow administration permission is required.');WpsRevamp.validateExecutionFlow(data.value,w,dlo.value);w.version=configuredWorkflow.value.version+1;data.value.revamp.executionWorkflows[dlo.value][workflowType.value]=JSON.parse(JSON.stringify(w));audit('Execution workflow version '+w.version+' activated',null);notify('Execution route activated; existing executions retain their pinned version.');return;}if(!districtOptions.value.includes(dlo.value))throw Error('Select an assigned DLO.');if(!Number.isFinite(+w.lead)||w.lead<0)throw Error('Warning lead time must be non-negative.');if(!validWorkflowDays(w.targetDays))throw Error('Target days must be a whole number from 0 to 36,500.');if(w.steps.some(s=>!s.name.trim()||!validStatus(s.name)))throw Error('Every status requires a name.');if(new Set(w.steps.map(s=>s.name)).size!==w.steps.length)throw Error('Status names must be unique.');if(!admin.value||!permit('workflow','modify'))throw Error('You cannot activate workflow changes.');if(w.steps.some(s=>!configuredWorkflow.value.steps.some(t=>t.name===s.name))&&!permit('workflow','add'))throw Error('You cannot add workflow statuses.');if(configuredWorkflow.value.steps.some(s=>!w.steps.some(t=>t.name===s.name))&&!permit('workflow','delete'))throw Error('You cannot delete workflow statuses.');if(!w.steps.some(s=>['Active','Approved - Offer Issued','Closed'].includes(s.name)))throw Error('Active or Closed status is required.');if(data.value.cases.some(c=>!c.convertedLegacy&&c.dlo===dlo.value&&c.type===workflowType.value&&!w.steps.some(s=>s.name===c.status)))throw Error('A record still uses a removed status. Restore it before activation.');if(!w.steps.some(s=>s.name==='Submitted')&&workflowCategory.value!=='Cases')throw Error('Submitted status is required.');if(w.steps.some(s=>s.next.some(n=>!w.steps.some(t=>t.name===n))))throw Error('A transition references an unknown status.');if(w.steps.some(s=>s.handlersRoles.some(r=>!ROLES.value.includes(r)||r==='Watcher')||s.watchersRoles.some(r=>!ROLES.value.includes(r))))throw Error('Select valid handler and watcher roles.');const reachable=new Set();const visit=name=>{if(reachable.has(name))return;reachable.add(name);w.steps.find(s=>s.name===name)?.next.forEach(visit)};visit(workflowCategory.value==='Cases'?'In Assessment':'Submitted');if(!reachable.has(workflowCategory.value==='Cases'?'Closed':'In Assessment')&&!reachable.has('Closed'))throw Error('Connect the start status to Closed before activation.');if(!workflowMembers(data.value,w.steps.find(s=>s.name===(workflowCategory.value==='Cases'?'In Assessment':'Submitted')),'handlers',dlo.value).length)throw Error('Select an intake handler role with an enabled, approved user in this DLO.');if(w.steps.some(s=>s.next.length&&!data.value.users.some(u=>activeUser(u)&&inDistrict(u,dlo.value)&&userRoles(u).some(r=>s.handlersRoles.includes(r))&&(s.name==='Pending Approval'?(WpsRevamp.can(u,'endorse',{dlo:dlo.value})||WpsRevamp.can(u,'approve',{dlo:dlo.value})):s.name==='Submitted'?WpsRevamp.can(u,'intake',{dlo:dlo.value}):WpsRevamp.can(u,'prepare',{dlo:dlo.value})))))throw Error('Every active step requires an eligible same-office action role.');w.version=configuredWorkflow.value.version+1;w.active=true;deletedWorkflowStep.value=null;(workflowCategory.value==='Cases'?data.value.revamp.caseWorkflows:data.value.workflows)[dlo.value][workflowType.value]=JSON.parse(JSON.stringify(w));audit(workflowType.value+' workflow version '+w.version+' activated',null);notify(workflowType.value+' workflow activated for '+dlo.value)}catch(e){notify(e.message)}}
 function intake(){if(!permit('applications','add')||!operational()||!districtOptions.value.includes(dlo.value)){notify('Select a single DLO before receiving an application.');return}let w=data.value.workflows[dlo.value][intakeType.value],pool=workflowMembers(data.value,w.steps.find(s=>s.name==='Submitted'),'handlers',dlo.value).map(u=>u.id);let c=JSON.parse(JSON.stringify(data.value.cases.find(c=>!c.caseId)||{application:{},active:{},messages:[],emails:[],history:[],remarks:[],docs:[],checks:[false,false,false,false]}));c.dlo=dlo.value;if(!data.value.revamp.offices.some(o=>o.id===dlo.value&&o.active)){notify('This office is inactive for intake.');return;}if(!pool.length){notify('Configure at least one intake handler first.');return}try{c.id=assignFilingNumber('application',dlo.value)}catch(e){notify(e.message);return}delete c.filingApplicationId;delete c.publicDemo;delete c.publicDemoIntake;c.caseId='';c.ref='';c.kind='application';c.type=intakeType.value;delete c.caseStatus;delete c.legacyReference;c.active={};c.application={};c.applicant='';c.email='';c.phone='';c.address='';c.lot='';c.lease='';c.use='';c.area='';c.channel='Paper form';c.entryAt=new Date().toISOString();delete c.originalSubmission;c.docs=[];c.requirements=[];c.customFields=[];c.status='Submitted';c.handlers=w.auto==='round-robin'?[pool[w.cursor++%pool.length]]:[...pool];c.previous=[];c.receivedAt=new Date().toISOString();c.received=c.receivedAt.slice(0,10);c.remarks=[];c.assignedBy=current.value.id;c.due=WpsRevamp.calendar(WpsRevamp.today(),workflowTargetDays(w));c.messages=[];c.emails=[];c.history=[];c.checks=[false,false,false,false];for(const k of ['responsibility','recordVersion','packages','feeAssessments','transfers','majorSteps','reviewEvents','initialSettlement','workflowSnapshot'])delete c[k];initializeRecord(c);WpsRevamp.initialize(data.value,c);c.workflowSnapshot=JSON.parse(JSON.stringify(w));data.value.cases.unshift(c);page.value='Waiver Applications';audit('Application received; assigned to '+c.handlers.map(name).join(', '),c);open(data.value.cases[0]);notify('New application received')}
 const signatureUploadKey=ref(0);
 const signatureRecord=computed(()=>{
  const signature=data.value.users.find(u=>u.id===current.value?.id)?.signature;
  return signature?.content&&signature?.name?signature:null;
 });
 const signaturePreview=computed(()=>{
  const content=signatureRecord.value?.content||'';
  return /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(content)?content:'';
 });
 function signatureImageOk(content){
  return new Promise(resolve=>{
   if(!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(content)){resolve(false);return}
   const image=new Image();
   image.onload=()=>resolve(image.naturalWidth>0&&image.naturalHeight>0);
   image.onerror=()=>resolve(false);
   image.src=content;
  });
 }
 async function uploadSignature(event){
  const file=event.target.files?.[0];
  signatureUploadKey.value+=1;
  if(!file||!current.value)return;
  if(file.size>1000000){notify('Signature image must be under 1 MB.');return}
  if(!/\.(png|jpe?g)$/i.test(file.name)||!/^image\/(png|jpeg)$/.test(file.type||'')){notify('PNG or JPG signature images only.');return}
  const content=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>resolve('');reader.readAsDataURL(file)});
  if(!await signatureImageOk(content)){notify('This signature image could not be read.');return}
  const user=data.value.users.find(u=>u.id===current.value.id);
  if(!user)return;
  user.signature={name:file.name,content,size:file.size,uploadedAt:new Date().toISOString()};
  current.value.signature=JSON.parse(JSON.stringify(user.signature));
  audit('Signature image saved',null);notify('Signature image saved.');
 }
 function saveProfile(){const d=profileDraft.value.delegation;if(d.enabled&&hasRole('Case Assistant')&&!WpsRevamp.userRoles(current.value).some(r=>r!=='Case Assistant')){notify('Case Assistants require administrator-managed coverage.');return;}if(d.enabled&&d.from&&d.to&&(Date.parse(d.to)-Date.parse(d.from))/86400000>data.value.revamp.policy.longCoverageDays&&!admin.value){notify('Long-term coverage requires Local Admin configuration.');return;}if(d.enabled&&(!d.target||!d.from||!d.to||d.from>d.to)){notify('Choose a delegate and valid date range.');return}let u=data.value.users.find(u=>u.id===current.value.id);const delegate=data.value.users.find(v=>v.id===d.target);if(d.enabled&&(!delegate||!activeUser(delegate)||!userRoles(current.value).some(r=>userRoles(delegate).includes(r))||!userDlos(current.value).some(district=>userDlos(delegate).includes(district)))){notify('Select an active same-role, same-office delegate.');return;}u.availability=profileDraft.value.availability;u.delegation={...JSON.parse(JSON.stringify(d)),adminApproved:admin.value,approvedBy:admin.value?current.value.id:null};if(d.enabled&&d.from<=new Date().toISOString().slice(0,10)&&d.to>=new Date().toISOString().slice(0,10)){scope.value.filter(c=>c.handlers.includes(u.id)&&!terminal(c)&&data.value.users.some(delegate=>delegate.id===d.target&&activeUser(delegate)&&operational(delegate,c.dlo)&&inDistrict(delegate,c.dlo))).forEach(c=>{c.previous=[...c.handlers];c.handlers=c.handlers.map(id=>id===u.id?d.target:id);audit('Delegated to '+name(d.target),c)})}audit('Availability and delegation saved',null);notify('Profile saved. Active delegation applied to open tasks.')}
 function download(doc){const record=selected.value||exe.record;const governed=record?.docs.find(d=>d===doc||(doc.id&&d.id===doc.id));if(governed?.scanState&&governed.scanState!=='Demo clean'&&!['Fee assessment','GDNS demand note'].includes(governed.sourceType)){notify('This document is pending or failed its labelled demo scan and cannot be retrieved.');return;}if(record&&!visible.value.includes(record)){notify('This record is outside your access.');return;}let a=document.createElement('a');a.href=doc.content||('data:text/plain;charset=utf-8,'+encodeURIComponent('WPS SAMPLE DOCUMENT\n'+doc.name+'\nSynthetic placeholder for prototype demonstration. No official record.'));a.download=doc.sample?doc.name+'.txt':doc.name;a.click()}
 function exportData(){if(!sys.value){notify('Only System Admin can export the whole workspace.');return}download({name:'wps-backup.json',content:'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(data.value,null,2))})}function reset(){if(current.value&&!sys.value){notify('Only System Admin can reset the workspace.');return}data.value=seed();logout();dialog.value='';notify('Workspace data reset')}

 const statusChoices=computed(()=>page.value==='Case Processing'?['Processing','Active','Completed','Rejected','Withdrawn','Cancelled']:[...new Set([...scopedWorkflowStatuses(),...visible.value.filter(c=>!c.caseId).map(displayRecordStatus)])].filter(s=>s!=='Approved'));
 const coreFields=['type','applicant','phone','email','address','lot','lease','use','area'];
 const lao002Sections=computed(()=>{
  const record=selected.value;
  if(!record||tab.value!=='Overview'||!originalOpen.value)return [];
  if(record.publicDemo&&!Array.isArray(record.publicDemoIntake?.originalDocs)){
   // Existing imported records retain their original submission slots when the public draft still exists.
   try{
    const original=publicDemo?.find(record.id)?.form?.docs;
    if(Array.isArray(original))return window.WpsLao002.sections({...record,publicDemoIntake:{...record.publicDemoIntake,originalDocs:original}});
   }catch{/* Show no unverified document slots when browser storage is unavailable. */}
  }
  return window.WpsLao002.sections(record);
 });
 function fieldValue(f,active=false){const r=recordDraft.value;return (active?r.active:coreFields.includes(f.key)?r:r.application)[f.key]??''}
 function fieldUpdate(f,value,active=false){const r=recordDraft.value;(active?r.active:coreFields.includes(f.key)?r:r.application)[f.key]=value}
 function addRequirement(){recordDraft.value.requirements.push({type:'',due:'',received:'',status:'Outstanding'})}
 function overdueDays(c){const dues=CASE_PAYMENT_NOTE_TYPES.filter(p=>!['Paid','Settled','Cancelled'].includes(c.active.paymentNotes?.[p.key]?.status)).map(p=>c.active.paymentNotes?.[p.key]?.dueDate);if(!['Paid','Settled'].includes(c.active.paymentStatus))dues.push(c.active.paymentDue);return Math.max(0,...dues.filter(Boolean).map(due=>-days({due})))}
 function addCustomField(){if(!editable.value||recordDraft.value.customFields.length>=5)return;recordDraft.value.customFields.push({name:'',value:''})}
 function removeCustomField(i){if(editable.value)recordDraft.value.customFields.splice(i,1)}
 function legacyPaymentEntries(c){return [['frequency','Payment frequency'],['lastDemand','Last demand note reference'],['lastPayment','Last payment received date'],['lastAmount','Last payment amount (HKD)'],['paymentStatus','Payment status'],['paymentDue','Payment due date'],['feeReviewDue','Fee review due date'],['feeReviewStatus','Fee review status'],['revisedFee','Revised fee (HKD)']].filter(([k])=>c.active[k]!==undefined&&c.active[k]!=='').map(([k,label])=>({label,value:c.active[k]}))}
 const recordIdDraft=ref(''),recordIdError=ref('');
 function replaceLinkedId(oldId,newId){
  if(!oldId||oldId===newId)return;
  for(const item of data.value.cases){
   if(item.sourceApplicationId===oldId)item.sourceApplicationId=newId;
   for(const doc of item.docs||[])if(doc.copiedFrom===oldId)doc.copiedFrom=newId;
  }
  for(const item of data.value.inbox||[])if(item.caseId===oldId)item.caseId=newId;
  for(const item of data.value.notifications||[])if(item.id===oldId)item.id=newId;
 }
 function idRecord(){return selected.value||(page.value==='Case Execution'?exe.record:null)}
 function canEditId(c){return !!c&&visible.value.includes(c)&&WpsRevamp.can(current.value,'prepare',c)&&permit(c.caseId?'cases':'applications','modify',c.dlo)}
 const idEditable=computed(()=>canEditId(idRecord()));
 function saveRecordId(){
  const c=idRecord();recordIdError.value='';
  if(!c||!idEditable.value){recordIdError.value='This record is read-only.';return}
  const next=WpsFilingNumbers.accept(recordIdDraft.value);
  if(!next){recordIdError.value='Enter an ID of up to 80 characters.';return}
  const currentId=c.caseId||c.filingApplicationId||c.id;
  if(next===currentId){notify('ID unchanged.');return}
  const own=new Set([currentId,c.id,c.filingApplicationId,c.caseId].filter(Boolean).map(WpsFilingNumbers.key));
  const ownPrevious=new Set([...(c.previousApplicationIds||[]),...(c.previousCaseIds||[]),...(c.referenceAliases||[]).map(alias=>alias?.reference||alias)].filter(Boolean).map(WpsFilingNumbers.key));
  try{
   const source=getFilingSource(),want=WpsFilingNumbers.key(next);
   if((source.taken.application.has(want)||source.taken.case.has(want))&&!own.has(want)&&!ownPrevious.has(want))throw Error(next+' is already used.');
   if(c.caseId){
    const old=c.caseId,oldInternal=c.id;
    c.previousCaseIds=[...new Set([...(c.previousCaseIds||[]),old])].filter(id=>WpsFilingNumbers.key(id)!==want);
    c.referenceAliases=[...(c.referenceAliases||[]).filter(alias=>WpsFilingNumbers.key(alias?.reference||alias)!==want),{reference:old,dlo:c.dlo,closedAt:new Date().toISOString()}];
    c.caseId=next;c.ref=next;
    if(oldInternal==='case:'+old)c.id='case:'+next;
    syncLinkedCaseId(c,old,next,oldInternal);
    audit('Case ID changed from '+old+' to '+next,c);
    publishPublicState(c);
   }else if(c.publicDemo||c.filingApplicationId){
    const old=c.filingApplicationId||c.id;
    c.previousApplicationIds=[...new Set([...(c.previousApplicationIds||[]),old])].filter(id=>WpsFilingNumbers.key(id)!==want);
    c.filingApplicationId=next;
    syncLinkedApplicationId(c,old,next);
    audit('Application ID changed from '+old+' to '+next,c);
   }else{
    const old=c.id;
    c.previousApplicationIds=[...new Set([...(c.previousApplicationIds||[]),old])].filter(id=>WpsFilingNumbers.key(id)!==want);
    c.id=next;
    replaceLinkedId(old,next);
    syncLinkedApplicationId(c,old,next);
    audit('Application ID changed from '+old+' to '+next,c);
   }
   recordDraft.value=JSON.parse(JSON.stringify(c));
   recordIdDraft.value=next;
   saveWorkspace();
   notify('ID saved.');
  }catch(e){recordIdError.value=e.message}
 }
 function saveRecord(){validation.value='';
  if(!editable.value){notify(validation.value='Read-only access.');return}
  const r=recordDraft.value;
  if(WpsRevamp.live(selected.value)&&(['commencement','expiry','executionDate','terminationDate','conditions'].some(k=>(r.active[k]||'')!==(selected.value.active[k]||''))||(['Terminated','Expired','Pending Termination'].includes(r.active.phase)&&r.active.phase!==selected.value.active.phase))){notify(validation.value='Use the execution evidence, fee review or lifecycle approval process for these approved-case changes.');return;}
  const proposed=r.application.typeClassification||'',existingClass=selected.value.application.typeClassification||'';
  if(proposed!==existingClass&&(!canClassify.value||(proposed&&!TYPE_CLASSIFICATIONS.includes(proposed)))){notify(validation.value='You cannot save this type classification.');return}
  if(!['STW','TW'].includes(r.type)){notify(validation.value='Select a valid application type: STW or TW.');return}
  if(selected.value.caseId&&r.active.phase!==selected.value.active.phase&&r.active.phase&&!caseFieldOptions({key:'phase',options:CASE_PHASES}).includes(r.active.phase)){notify(validation.value='Select a valid operational status.');return}
  if(selected.value.caseId&&r.type!==selected.value.type&&!canClassify.value){notify(validation.value='Only a Case Officer may change case type.');return}
  if(r.type!==selected.value.type&&!canClassify.value){notify(validation.value='You cannot change the application type.');return;}
  if(r.type!==selected.value.type&&!data.value.workflows[r.dlo][r.type].steps.some(s=>s.name===r.status)){notify(validation.value='The selected type workflow does not contain the current status.');return}
  for(const [from,to,label] of [[r.application.periodFrom,r.application.periodTo,'Proposed period'],[r.active.commencement,r.active.expiry,'Waiver period'],[r.active.noticeDate,r.active.terminationDate,'Termination period']])if(from&&to&&from>to){notify(validation.value=label+' end date must not be before its start date.');return}
  for(const group of [...APPLICATION_FIELDS,...(selected.value.caseId?CASE_FIELDS:[])])for(const f of group.fields){const v=fieldValue(f,CASE_FIELDS.includes(group));if(f.required&&!String(v).trim()){notify(validation.value=f.label+' is required.');return}if(f.type==='number'&&v!==''&&(!Number.isFinite(Number(v))||(!['mapX','mapY'].includes(f.key)&&Number(v)<0))){notify(validation.value=f.label+(['mapX','mapY'].includes(f.key)?' must be a finite number.':' must be a non-negative number.'));return}}
  const location=(r.application.locationOnMap||'').trim();
  if(location){const parts=location.split(',').map(x=>x.trim());if(parts.length!==2||parts.some(x=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(x))||Math.abs(Number(parts[0]))>90||Math.abs(Number(parts[1]))>180){notify(validation.value='Location on map must be latitude, longitude (latitude -90 to 90; longitude -180 to 180).');return}}
  if(r.customFields.length>5||r.customFields.some(f=>!f.name.trim())){notify(validation.value='Add at most 5 custom fields, each with a field name.');return}
  if(new Set(r.customFields.map(f=>f.name.trim().toLowerCase())).size!==r.customFields.length){notify(validation.value='Custom field names must be unique.');return}
  if(selected.value.caseId)for(const p of CASE_PAYMENT_NOTE_TYPES){const note=r.active.paymentNotes[p.key];if(!PAYMENT_STATUSES.includes(note.status)){notify(validation.value='Select a valid '+p.label+' status.');return}if(note.issueDate&&note.dueDate&&note.issueDate>note.dueDate){notify(validation.value=p.label+' due date must not precede its issue date.');return}}
  if(r.requirements.some(x=>!x.type.trim())){notify(validation.value='Enter a type for every supporting document.');return}
  if(r.type!==selected.value.type){const reason=prompt('Reason for changing TW / STW type and reassessing the route');if(!reason?.trim()){notify(validation.value='A type change reason is required.');return;}audit('TW/STW route reassessment required: '+selected.value.type+' → '+r.type+' · '+reason);delete selected.value.workflowSnapshot;r.workflowSnapshot=JSON.parse(JSON.stringify(data.value.workflows[r.dlo][r.type]));selected.value.workflowSnapshot=JSON.parse(JSON.stringify((selected.value.caseId?data.value.revamp.caseWorkflows:data.value.workflows)[r.dlo][r.type]));}WpsRevamp.invalidate(selected.value,'Record details revised');WpsRevamp.touch(selected.value,'Record details',current.value);if(selected.value.channel==='Paper form'&&r.received!==selected.value.received){try{WpsRevamp.calendar(r.received,0);if(r.received>WpsRevamp.today())throw Error('Future receipt date');}catch{notify(validation.value='Enter a valid paper receipt date, no later than today.');return;}selected.value.received=r.received;selected.value.receivedAt='';}coreFields.forEach(k=>selected.value[k]=r[k]);selected.value.application=JSON.parse(JSON.stringify(r.application));selected.value.customFields=r.customFields.map(f=>({name:f.name.trim(),value:f.value}));
  if(selected.value.caseId){selected.value.active=JSON.parse(JSON.stringify(r.active));selected.value.requirements=JSON.parse(JSON.stringify(r.requirements));}
  if(!selected.value.caseId&&selected.value.channel==='Paper form'&&!selected.value.originalSubmission)selected.value.originalSubmission={channel:'Paper form',received:selected.value.received,enteredAt:selected.value.entryAt||null,savedBy:current.value.id,fields:Object.fromEntries(coreFields.map(k=>[k,selected.value[k]])),application:JSON.parse(JSON.stringify(selected.value.application))};audit('Record information updated');validation.value='';notify('Changes saved.');
 }
 function attachDocuments(){if(!editable.value){notify('Read-only access.');return}if(!files.value.length){notify('Choose at least one document.');return}for(const f of files.value){WpsRevamp.registerDocument(selected.value,{...f,type:documentType.value,sourceType:'DLO upload',receivedAt:new Date().toISOString()});audit('Document uploaded: '+f.name)}files.value=[];notify('Documents saved.');}
 function check(i,value){if(!editable.value||selected.value.caseId||terminal(selected.value)||!Number.isInteger(i)||i<0||i>=4)return;selected.value.checks[i]=value;invalidateCompleteness(selected.value);publishPublicState(selected.value);audit('Validation check '+(i+1)+(selected.value.checks[i]?' completed':' reopened'))}

 function applicationIds(a){return [a?.id,a?.filingApplicationId,...(a?.previousApplicationIds||[])].filter(Boolean);}
 function sameApplicationId(left,right){return !!left&&!!right&&WpsFilingNumbers.key(left)===WpsFilingNumbers.key(right);}
 function matchesApplication(a,id){return !!a&&!a.caseId&&applicationIds(a).some(value=>sameApplicationId(value,id));}
 function linkedCases(c){return data.value.cases.filter(item=>item.caseId&&(sameApplicationId(item.sourceApplicationId,c.id)||matchesApplication(c,item.sourceApplicationId)||matchesApplication(c,item.filingApplicationId)));}
 function sourceApplication(c){return data.value.cases.find(a=>matchesApplication(a,c?.sourceApplicationId)||matchesApplication(a,c?.filingApplicationId));}
 function applicationLabel(c){const app=c?.caseId?sourceApplication(c):c;return app?(app.filingApplicationId||app.id):(c?.sourceApplicationId||c?.filingApplicationId||c?.id||'');}
 function syncLinkedApplicationId(application,oldId,newId){
  const link=application.publicDemo||application.filingApplicationId?application.id:newId;
  for(const item of data.value.cases){
   if(!item.caseId)continue;
   if(![item.sourceApplicationId,item.filingApplicationId].some(id=>sameApplicationId(id,oldId)||sameApplicationId(id,application.id)||sameApplicationId(id,newId)||(application.previousApplicationIds||[]).some(prev=>sameApplicationId(id,prev))))continue;
   item.sourceApplicationId=link;
   if(item.filingApplicationId)item.filingApplicationId=application.filingApplicationId||newId;
  }
 }
 function caseKeys(c){return [c?.caseId,c?.id,c?.ref,...(c?.previousCaseIds||[]),...(c?.referenceAliases||[]).map(alias=>alias?.reference||alias)].filter(Boolean);}
 function sameCaseId(left,right){return !!left&&!!right&&WpsFilingNumbers.key(left)===WpsFilingNumbers.key(right);}
 function matchesCase(c,id){if(!c?.caseId||!id)return false;return caseKeys(c).some(value=>sameCaseId(value,id)||sameCaseId('case:'+value,id)||sameCaseId(value,String(id).replace(/^case:/i,'')));}
 function findCase(id){return data.value.cases.find(c=>matchesCase(c,id));}
 function caseLabel(ref){const found=typeof ref==='object'&&ref?findCase(ref.id)||findCase(ref.caseId):findCase(ref);return found?.caseId||(typeof ref==='string'?ref:ref?.caseId)||'';}
 function previousCaseLabels(c){const current=WpsFilingNumbers.key(c?.caseId);return [...new Set([...(c?.previousCaseIds||[]),...(c?.referenceAliases||[]).map(alias=>alias?.reference||alias)].filter(id=>id&&WpsFilingNumbers.key(id)!==current))].sort((a,b)=>b.length-a.length);}
 function caseText(record,text){if(!record?.caseId||text==null||text==='')return text||'';let out=String(text);for(const old of previousCaseLabels(record))out=out.split(old).join(record.caseId);return out;}
 function syncFeeCaseId(fee,record,oldIds,next){
  if(!fee)return;
  if(!fee.caseId||oldIds.some(id=>sameCaseId(fee.caseId,id)))fee.caseId=next;
  for(const ref of fee.referenceCases||[]){
   const live=findCase(ref.id)||findCase(ref.caseId);
   if(live)ref.caseId=live.caseId;
   else if(oldIds.some(id=>sameCaseId(ref.caseId,id)||sameCaseId(ref.id,id)))ref.caseId=next;
  }
  if(fee.comparables)fee.comparables=caseText(record,fee.comparables);
  for(const over of fee.overwrites||[])syncFeeCaseId(over,record,oldIds,next);
 }
 function syncLinkedCaseId(record,oldId,next,oldInternal){
  const oldIds=[oldId,oldInternal,'case:'+oldId,...previousCaseLabels(record)].filter(Boolean);
  for(const item of data.value.cases){
   for(const fee of item.feeAssessments||[])syncFeeCaseId(fee,record,oldIds,next);
   if(item!==record)continue;
   for(const note of item.valuationNotes||[]){
    if(note.note)note.note=caseText(record,note.note);
    if(Array.isArray(note.body))note.body=note.body.map(line=>caseText(record,line));
    if(Array.isArray(note.appendixLines))note.appendixLines=note.appendixLines.map(line=>caseText(record,line));
   }
   for(const letter of item.execution?.letters||[])if(letter.subject)letter.subject=caseText(record,letter.subject);
   for(const email of item.emails||[])if(email.subject)email.subject=caseText(record,email.subject);
  }
  const previousInternals=[...new Set([oldInternal,'case:'+oldId,...previousCaseLabels(record).map(id=>'case:'+id)].filter(Boolean))];
  for(const job of data.value.revamp?.jobs||[]){
   if(!previousInternals.includes(job.caseId)&&!oldIds.some(id=>sameCaseId(job.caseId,id)))continue;
   if(typeof job.key==='string')for(const previous of previousInternals)if(previous!==record.id)job.key=job.key.split(previous).join(record.id);
   job.caseId=record.id;
  }
  for(const previous of previousInternals)replaceLinkedId(previous,record.id);
  const origin=sourceApplication(record);
  if(origin?.publicDemo&&publicDemo?.renameCase)try{publicDemo.renameCase(origin.id,oldId,next,previousCaseLabels(record));}catch{}
 }
 function openRelated(c){if(!c||!visible.value.includes(c)){notify('This related record is outside your access.');return}open(c);}
 const canConvert=computed(()=>{const c=selected.value;return !!c&&!c.caseId&&editable.value&&WpsRevamp.can(current.value,'convert',c)&&isApplicationComplete(c)&&c.status===VALIDATED_STATUS&&permit('cases','modify',c.dlo)&&permit('cases','view',c.dlo);});
 function convertToCase(){
  const a=selected.value;if(!canConvert.value)return;const before=JSON.stringify(data.value);
  try{
   const existing=linkedCases(a);let splitReason='';if(existing.length&&data.value.revamp.policy.multiCaseRule==='block')throw Error('The selected prototype policy blocks multiple cases.');if(existing.length&&data.value.revamp.policy.multiCaseRule==='reasoned'){splitReason=prompt('Reason and authorisation reference for creating another independent case');if(!splitReason?.trim())throw Error('Record a multi-case handoff reason.');}const caseId=assignFilingNumber('case',a.dlo),c=JSON.parse(JSON.stringify(a));
   c.id='case:'+caseId;c.caseId=caseId;c.ref=caseId;c.sourceApplicationId=a.id;c.kind='case';c.caseStatus='Processing';c.status='In Assessment';c.convertedAt=new Date().toISOString();c.splitReason=splitReason;c.sourcePublicDemo=!!a.publicDemo;c.publicDemo=false;
   c.workflowEvidence={[VALIDATED_STATUS]:{by:current.value.id,time:stamp(),note:'Completeness accepted; case file registered and distributed from '+a.id}};
   c.messages=[];c.supplementTopics=[];c.consultations=[];c.paymentEvidence=(a.paymentEvidence||[]).map(entry=>({...entry,files:(entry.files||[]).map(f=>({...f}))}));c.emails=[];c.remarks=[];c.history=[];
   c.workflowSnapshot=JSON.parse(JSON.stringify(data.value.revamp.caseWorkflows[c.dlo][c.type]));c.docs=(a.docs||[]).map(doc=>({...doc,copiedFrom:a.id}));c.packages=[];c.feeAssessments=[];c.responsibility=JSON.parse(JSON.stringify(a.responsibility));WpsRevamp.initialize(data.value,c);
   const step=workflowFor(c).steps.find(s=>s.name===c.status),members=workflowMembers(data.value,step,'handlers',c.dlo).map(u=>u.id);if(members.length)c.handlers=members;
   data.value.cases.unshift(c);audit('Case created from '+a.id,c);audit('Converted to case '+caseId,a);saveWorkspace();publishPublicState(c);open(data.value.cases[0]);notify('Case created. The application and its references are retained.');
  }catch(e){data.value=JSON.parse(before);selected.value=data.value.cases.find(c=>c.id===a.id);recordDraft.value=JSON.parse(JSON.stringify(selected.value));notify('Unable to create case. '+e.message)}
 }
 function documentSource(doc){return doc.sourceType||(doc.supplementArchiveId?'Supplement':doc.sample?'Reference file':'Unrecorded');}
 function documentReceived(doc){return doc.receivedAt?new Date(doc.receivedAt).toLocaleString('en-GB',{hour12:false}):'Not recorded';}

 const exe=Vue.reactive(WpsExecution.bind({data,current,dlo,visible,editable,selected,open,permit,audit,notify,download,sys,admin,operational,hasRole,days,publishPublicState}));
 const statusRecord=ref(null),statusFrom=ref('Waiver Applications'),statusHistoryOpen=ref(false);
 function statusBandState(steps,stopped){
  if(stopped)return 'stopped';
  if(steps.length&&steps.every(step=>step.state==='done'))return 'done';
  if(steps.some(step=>step.state==='current'))return 'current';
  return 'upcoming';
 }
 function markStatusSteps(names,currentName,finished,started=true){
  const currentIndex=finished?names.length:started?Math.max(0,names.indexOf(currentName)):-1;
  return names.map((name,index)=>({name,state:!started?'upcoming':finished||index<currentIndex?'done':index===currentIndex?'current':'upcoming'}));
 }
 function applicationStatusStep(record){
  const label=displayRecordStatus(record);
  if(record.applicantWithdrawn||label==='Withdrawn')return {current:'Validating',finished:false,stopped:true,label:'Withdrawn'};
  if(label==='Closed'||record.status==='Closed')return {current:'Validating',finished:false,stopped:true,label:'Closed'};
  if(linkedCases(record).length||label==='Accepted'||record.caseId)return {current:'Accepted',finished:true,stopped:false,label:label==='Accepted'?'Accepted':'Accepted'};
  return {current:'Validating',finished:false,stopped:false,label};
 }
 function processingStatusStep(record){
  if(!record?.caseId)return {current:'In Assessment',finished:false,started:false,label:'Not started'};
  if(['Active','Renewal / Termination','Closed'].includes(record.status)||['Active','Completed'].includes(record.caseStatus))return {current:'Approved - Offer Issued',finished:true,started:true,label:record.status};
  const current=['In Assessment','In Review','Pending Approval','Approved - Offer Issued'].includes(record.status)?record.status:'In Assessment';
  return {current,finished:false,started:true,label:record.status};
 }
 function executionStatusStep(record){
  if(!record?.caseId||(!['Approved - Offer Issued','Active','Renewal / Termination','Closed'].includes(record.status)&&!['Active','Completed'].includes(record.caseStatus)))return {current:'Ready',finished:false,started:false,label:'Not started'};
  const raw=exe.state(record);
  const issued=['Issued','Executed','Monitoring'].includes(raw)||(exe.execution(record).letters||[]).some(letter=>letter.kind==='Waiver instrument'&&letter.issuedAt);
  const current=record.caseStatus==='Completed'||raw==='Closed'||record.status==='Closed'?'Closed':record.status==='Renewal / Termination'?'Renewal / Termination':raw==='Monitoring'||(record.caseStatus==='Active'&&issued)?'Active':issued?'Issued':['In preparation','Awaiting signed instrument'].includes(raw)?'In preparation':'Ready';
  return {current,finished:current==='Closed',started:true,label:raw||current};
 }
 function statusWaiting(record){
  const label=displayRecordStatus(record);
  if(record.applicantWithdrawn||['Closed','Withdrawn'].includes(label)||record.caseStatus==='Completed')return 'No further action';
  if(!record.caseId&&label==='Supplement Requested')return 'Applicant';
  if(record.caseId&&record.bdConsultationRequired&&!window.WpsApplicationFlow.consultationSettled(record)&&['In Assessment','Submitted'].includes(record.status))return 'B/D';
  if(record.caseId&&record.status==='Approved - Offer Issued'&&!record.initialSettlement?.accepted)return 'Applicant';
  if(record.caseId&&(exe.execution(record).demands||[]).some(note=>!note.cancelledAt&&exe.balance(note)>0))return 'Applicant';
  return 'LandsD';
 }
 function statusOutstanding(record){
  const items=[];
  if(statusWaiting(record)==='No further action')return items;
  const application=record.caseId?sourceApplication(record):record;
  if(application){
   const openTopics=(application.supplementTopics||[]).filter(topic=>topic.accepted!==true);
   if(openTopics.length)items.push(openTopics.length===1?'1 supplement request is still open':openTopics.length+' supplement requests are still open');
   const fee=adminFeeStatus(application);
   if(fee!=='Paid'&&fee!=='Waived')items.push('Administration fee is '+fee.toLowerCase());
   if(!application.caseId&&!linkedCases(application).length&&displayRecordStatus(application)!=='Accepted'&&displayRecordStatus(application)!=='Closed')items.push('Application is not yet accepted');
  }
  if(record.caseId){
   if(record.bdConsultationRequired&&!window.WpsApplicationFlow.consultationSettled(record))items.push('B/D consultation reply is outstanding');
   const fee=currentAssessment(record);
   if(['In Assessment','In Review','Pending Approval'].includes(record.status)&&(!fee||['Not recorded','Suggested'].includes(valuationState(fee))))items.push('Final fee valuation is not recorded');
   if(record.status==='Pending Approval')items.push('Approval decision is outstanding');
   if(['Approved - Offer Issued','Active','Renewal / Termination'].includes(record.status)||['Active','Completed'].includes(record.caseStatus)){
    if(record.caseStatus!=='Completed'&&!(exe.execution(record).letters||[]).some(letter=>letter.kind==='Waiver instrument'&&letter.issuedAt))items.push('Waiver instrument is not yet issued');
    const demands=(exe.execution(record).demands||[]).filter(note=>!note.cancelledAt&&exe.balance(note)>0);
    if(demands.length)items.push(demands.length===1?'1 demand note balance is outstanding':demands.length+' demand note balances are outstanding');
    if(record.active?.nextInspection&&days({due:record.active.nextInspection})<=0)items.push('Inspection is due '+record.active.nextInspection);
   }
  }
  return items;
 }
 function buildStatusView(record){
  const application=record.caseId?(sourceApplication(record)||record):record;
  const focus=record.caseId?(statusFrom.value==='Case Execution'?'Case Execution':'Case Processing'):'Waiver Applications';
  const appStep=applicationStatusStep(application.caseId?record:application);
  const caseRecord=record.caseId?record:(linkedCases(record)[0]||null);
  const processStep=processingStatusStep(caseRecord);
  const executeStep=executionStatusStep(caseRecord);
  const phase=focus==='Case Execution'?'Case Execution':focus==='Case Processing'||record.caseId?'Case Processing':'Waiver Applications';
  const status=record.caseId&&statusFrom.value==='Case Execution'?exe.state(record):displayRecordStatus(record);
  const waiting=statusWaiting(record);
  const chipsApp=[application.type, 'Admin fee '+adminFeeStatus(application), displayRecordStatus(application)];
  const chipsProcess=caseRecord?[caseRecord.bdConsultationRequired?(window.WpsApplicationFlow.consultationSettled(caseRecord)?'B/D consultation settled':'B/D consultation outstanding'):'B/D consultation not required','Valuation '+valuationState(currentAssessment(caseRecord)),caseRecord.status]:['Processing not started'];
  const chipsExecute=caseRecord&&executeStep.started?[exe.state(caseRecord), caseRecord.active?.expiry?('Expiry '+caseRecord.active.expiry):'Expiry not recorded']:['Execution not started'];
  return {
   record,
   type:record.type,
   dlo:record.dlo,
   reference:record.caseId||record.filingApplicationId||record.id,
   applicant:record.applicant,
   lot:record.lot,
   applicationId:application.filingApplicationId||application.id,
   caseId:record.caseId||'',
   status,
   phase,
   waiting,
   handler:(record.handlers||[]).map(name).join(', ')||'Unassigned',
   due:nextDue(record)||'',
   summary:waiting==='No further action'?'This record is closed. The progress below shows the completed path.':'Waiting on '+waiting+'. Current status: '+status+'.',
   bands:[
    {name:'Waiver Applications',focus:phase==='Waiver Applications',note:appStep.stopped?appStep.label:'Receipt, validation and acceptance',steps:appStep.stopped?[{name:'Received',state:'done'},{name:'Validating',state:'upcoming'},{name:'Accepted',state:'upcoming'}]:markStatusSteps(['Received','Validating','Accepted'],appStep.current,appStep.finished),chips:chipsApp},
    {name:'Case Processing',focus:phase==='Case Processing',note:processStep.started?'Assessment, consultation, review and approval':'Starts after the application is converted to a case',steps:markStatusSteps(['In Assessment','In Review','Pending Approval','Approved - Offer Issued'],processStep.current,processStep.finished,processStep.started),chips:chipsProcess},
    {name:'Case Execution',focus:phase==='Case Execution',note:executeStep.started?'Instrument, payment, monitoring and closure':'Starts after the offer is issued',steps:markStatusSteps(['Ready','In preparation','Issued','Active','Renewal / Termination','Closed'],executeStep.current,executeStep.finished,executeStep.started),chips:chipsExecute}
   ].map(band=>({...band,state:statusBandState(band.steps,band.name==='Waiver Applications'&&appStep.stopped)})),
   cases:(record.caseId?[]:linkedCases(record)).filter(item=>visible.value.includes(item)).map(item=>({id:item.id,record:item,caseId:item.caseId,processing:item.status,execution:exe.state(item)})),
   outstanding:statusOutstanding(record),
   history:[...(record.history||[])]
  };
 }
 const statusView=computed(()=>statusRecord.value&&visible.value.includes(statusRecord.value)?buildStatusView(statusRecord.value):null);
 function openStatus(record,from){
  if(!record||!visible.value.includes(record)){notify('This record is outside your access.');return}
  statusFrom.value=from||(statusRecord.value?statusFrom.value:(record.caseId?(page.value==='Case Execution'?'Case Execution':'Case Processing'):'Waiver Applications'));
  statusRecord.value=record;statusHistoryOpen.value=false;selected.value=null;exe.record=null;adminArea.value='';
  page.value=statusFrom.value;
  Vue.nextTick(()=>{const body=document.querySelector('.workspace-body');if(body)body.scrollTop=0});
 }
 function closeStatus(){const from=statusFrom.value||'Waiver Applications';statusRecord.value=null;statusHistoryOpen.value=false;page.value=from;if(from==='Case Execution')exe.record=null}
 function openStatusRecord(){const record=statusRecord.value;if(!record)return;if(statusFrom.value==='Case Execution'){statusRecord.value=null;exe.show(record);page.value='Case Execution';return}open(record)}
 watch(()=>exe.record,c=>{if(!c||selected.value)return;recordIdDraft.value=c.caseId||c.id;recordIdError.value='';Vue.nextTick(()=>{const body=document.querySelector('.workspace-body');if(body)body.scrollTop=0})});
 const rev=Vue.reactive(WpsRevamp.bind({data,current,selected,recordDraft,dlo,page,tab,audit,notify,visible,filtered,open,search,statusFilter,typeFilter,dateFrom,dateTo,DLOS,assignFilingNumber,bringUps,terminal}));
 const libraryRows=Vue.computed(()=>{const q=search.value.trim().toLowerCase();return rev.library.filter(c=>!q||[c.caseId,...(c.previousCaseIds||[]),c.lotLine,c.dlo,c.tel,c.post,c.type,c.use,c.user,c.status,c.approved,c.officer,t(c.dlo),t(c.use),t(c.status),t(c.post),t(c.user)].join(' ').toLowerCase().includes(q));});
 const navigation=computed(()=>{
  const icons=['M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','M3 5l2 2 3-4 M11 5h10 M3 12l2 2 3-4 M11 12h10 M3 19l2 2 3-4 M11 19h10','M5 2h10l4 4v16H5z M14 2v5h5 M8 11h8 M8 15h8 M8 19h5','M3 6h7l2 3h9v12H3z M3 6V3h7l2 3h8v3','M5 3h14v18H5z M8 12l3 3 6-7','M3 4h18v5H3z M5 9v12h14V9 M10 13h4'];
  return ['Dashboard','My Tasks','Waiver Applications','Case Processing','Case Execution','Case Library','Me','Administration']
   .map((p,i)=>({p,icon:icons[i]||(p==='Me'?'M8 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0 M4 22a8 8 0 0 1 16 0':'M3 5h18M3 12h18M3 19h18')})).filter(({p})=>p==='Administration'?adminLinks.value.length:canNavigate(p))
 })
 const detailsOpen=ref(false),originalOpen=ref(false),channelView=ref('All'),issueLetterKind=ref('Basic terms offer')
 watch(selected,c=>{detailsOpen.value=originalOpen.value=false;channelView.value='All';if(c?.caseId){const kinds=caseLetterKinds(c);if(!kinds.includes(issueLetterKind.value))issueLetterKind.value=kinds[0]||issueLetterKind.value}})
 const correspondence=computed(()=>{
  const r=selected.value
  return [['Supplement',r.messages],['Email',r.emails],['Remark',r.remarks]]
   .flatMap(([kind,list])=>(list||[]).map(entry=>({kind,entry})))
   .filter(row=>channelView.value==='All'||row.kind===channelView.value)
   .sort((x,y)=>historyTime(y.entry)-historyTime(x.entry))
 })
 function editGroup(id){
  detailsOpen.value=true
  Vue.nextTick(()=>document.getElementById(id)?.scrollIntoView({block:'center'}))
 }
 function fileThread(c,topic){
  c.messages.filter(m=>m.topicId===topic.id).forEach((m,i)=>(m.files||[]).forEach((file,j)=>{
   const key=topic.id+':'+i+':'+j
   const existing=c.docs.find(d=>d.supplementArchiveId===key||d.name===file.name&&d.content&&d.content===file.content)
   if(existing){existing.topicId??=topic.id;return}
   c.docs.push({...file,topicId:topic.id,type:'Supplement · '+topic.subject,sourceType:m.side==='applicant'?'Applicant':'Staff',receivedAt:file.receivedAt||m.receivedAt||null,supplementArchiveId:key})
  }))
 }
 const list=useList({page,filtered,filters:{Search:search,Status:statusFilter,Type:typeFilter,Priority:priorityFilter,Due:dueFilter,From:dateFrom,To:dateTo},taskMode,dlo,rev,current,data,operational,permit,inDistrict,audit,notify,terminal,nextDue,displayRecordStatus})
 const more=ref(false),undo=ref(null),validation=ref('')
 watch([current,page,selected,tab],()=>{more.value=false;undo.value=null;validation.value=''})
 const nextAction=computed(()=>{
  const c=selected.value
  if(!c)return null
  if(canConvert.value)return ['Convert to case',convertToCase]
  if(canMarkAccepted(c))return ['Mark application Accepted',markAccepted]
  if(c.caseId&&rev.canDecide)return ['Review package',()=>tab.value='Approval']
  if(c.caseId&&WpsRevamp.live(c))return ['Open case execution',()=>{exe.show(c);selected.value=null;page.value='Case Execution'}]
  if(c.caseId&&c.consultations?.some(q=>!q.closedReason&&!q.replies.length))return ['Record B/D reply',()=>tab.value='Processing']
  if(c.caseId&&rev.can('submit')&&c.feeAssessments?.length)return ['Submit for review',()=>tab.value='Approval']
  if(editable.value&&allowed.value.length)return ['Update status',()=>action('Change status')]
  return ['View history',()=>tab.value='History']
 })
 watch(lang,v=>document.documentElement.lang=v==='zh'?'zh-Hant':'en')
 const roleGroups=computed(()=>[...new Set(adUsers.value.map(roleNames))].map(role=>({role,users:adUsers.value.filter(u=>roleNames(u)===role)})))
 const invitation=ref('')
 function replyLink(){
  const id=invitation.value.split('#').pop().trim()
  if(id.length<20||!localStorage.getItem('wps-bd-'+id))return notify('Use the invitation issued in this browser.')
  window.location.href='consultation-reply.html#'+encodeURIComponent(id)
 }
 const sessionKey='wps-demo-directory-session'
 function remember(){
  try{
   if(!current.value||isItUser(current.value))sessionStorage.removeItem(sessionKey)
   else sessionStorage.setItem(sessionKey,JSON.stringify({id:current.value.id,at:Date.now()}))
  }catch{}
 }
 function route(){
  const r=selected.value||(page.value==='Case Execution'&&exe.record)
  const section=selected.value?tab.value:r?exe.panel:adminArea.value||(page.value==='My Tasks'?taskMode.value:'')
  return '#/'+[page.value,r?.id||'',section,dlo.value,section==='Correspondence'?channelView.value:''].map(encodeURIComponent).join('/')
 }
 let restoring=false
 function restore(){
  if(!current.value||!location.hash.startsWith('#/'))return
  restoring=true
  try{
   const [p,id,section,office,kind]=location.hash.slice(2).split('/').map(decodeURIComponent)
   const link=adminLinks.value.find(([label,target])=>label===section&&target===p)
   if(!link&&!navigation.value.some(item=>item.p===p))return nav('Dashboard')
   if(districtOptions.value.includes(office)||office==='All assigned DLOs'&&districtOptions.value.length>1)dlo.value=office
   if(link)return adminNav(link)
   nav(p)
   if(p==='My Tasks'&&['Assigned to me','I assigned','Notifications','Mentions & updates','Overdue'].includes(section))taskMode.value=section==='Mentions & updates'?'Notifications':section
   if(p==='Case Execution')exe.record=null
   if(!id)return
   const c=visible.value.find(item=>item.id===id)||visible.value.find(item=>matchesCase(item,id))
   if(!c)return notify('Record unavailable in this office or role.')
   if(p==='Case Execution'){
    exe.show(c)
    if(exe.record&&(exe.tabs.includes(section)||section==='Payment'))exe.panel=section==='Payment'?'Demand notes':section
   }else{
    open(c)
    const recordTab=section==='Fees & Payment'||section==='Valuation & Payment'||(!c.caseId&&section==='Payment')?(c.caseId?'Valuation':'Documents'):section
    if(rev.tabs.includes(recordTab))tab.value=recordTab
    if(['All','Supplement','Email','Letter','Remark'].includes(kind))Vue.nextTick(()=>channelView.value=kind)
   }
  }catch{nav('Dashboard')}
  finally{Vue.nextTick(()=>{restoring=false;if(current.value)history.replaceState(null,'',route())})}
 }
 watch(()=>current.value&&route(),hash=>{
  if(!hash||restoring||location.hash===hash)return
  history[location.hash.startsWith('#/')?'pushState':'replaceState'](null,'',hash)
 },{flush:'post'})
 window.addEventListener('popstate',restore)
 window.addEventListener('pagehide',remember)
 Vue.onMounted(()=>{
  try{
   const session=JSON.parse(sessionStorage.getItem(sessionKey)||'null')
   if(!session||Date.now()-session.at>=1800000||performance.getEntriesByType('navigation')[0]?.type!=='reload')return
   const u=adUsers.value.find(u=>u.id===session.id&&activeUser(u))
   if(u){adAccount.value=u.username;login()}
  }catch{}
 })
 function goTransfer(){
  tab.value='Overview'
  Vue.nextTick(()=>{more.value=true;Vue.nextTick(()=>document.getElementById('transfer')?.scrollIntoView({block:'center'}))})
 }
 const tpl=window.WpsTemplates.use({ref,computed,watch,data,selected,admin,sys,dlo,districtOptions,permit,hasRole,notify,audit,save:saveWorkspace,current,editable,adminArea,channelView});
 const {templateDistrict,templateState,tplError,templateBusy,emailDraft,letterDraft,letterVersionFile,letterVersionNote,openTemplateId,letterReplaceId,variableDraft,caseEmailId,caseLetterId,letterMerge,letterMergeError,letterMerging,emailFocus,templateDistricts,canViewTemplates,canManageTemplates,emailTemplates,letterTemplates,dictionary,sourceFields,caseEmails,caseLetters,unmergedEmail,mergedEmail,mergedLetterPdf,mergedLetterDocx,loadTemplates,openTemplates,changeTemplateDistrict,startEmail,startLetter,currentTemplate,insertVariable,saveEmail,setTemplateStatus,downloadLetter,uploadLetter,pickLetterFile,saveDictionary,addVariable,removeVariable,downloadDictionary,loadCaseTemplates,mergeLetter}=tpl;
 demoEmailPreview=computed(()=>{
  const merged=mergedEmail.value;
  if(!selected.value||!merged)return null;
  return {template:caseEmailId.value,to:merged.to,subject:merged.subject,text:merged.text+'\n\nDemo only · not sent'};
 });
 return{issueLetterKind,currentAssessment,currentValuationNote,earlierAssessments,feeText,valuationState,caseLetterKinds,ledgerBalance,ledgerNextDue,openPaymentLedger,openLetterMerge,letterPdf,letterDocx,letterFileStamp,letterEvidence,downloadLetterDocx,saveCaseLetterDraft,publicLog,publicLogChannel,publicLogQuery,publicLogOpen,publicLogRows,canViewPublicLog,loadPublicLog,publicLogRaw,publicMaintenance,maintenanceDraft,canManagePublicMaintenance,loadPublicMaintenance,savePublicMaintenance,recoveryNotes,visibleRecoveries,recoveryOnFile,decideInquiryRecovery,maintenanceConfirm,maintenancePublishLabel,openMaintenanceConfirm,confirmMaintenancePublish,templateDistrict,templateState,tplError,templateBusy,emailDraft,letterDraft,letterVersionFile,letterVersionNote,openTemplateId,letterReplaceId,variableDraft,caseEmailId,caseLetterId,letterMerge,letterMergeError,letterMerging,emailFocus,templateDistricts,canViewTemplates,canManageTemplates,emailTemplates,letterTemplates,dictionary,sourceFields,caseEmails,caseLetters,unmergedEmail,mergedEmail,mergedLetterPdf,mergedLetterDocx,loadTemplates,openTemplates,changeTemplateDistrict,startEmail,startLetter,currentTemplate,insertVariable,saveEmail,setTemplateStatus,downloadLetter,uploadLetter,pickLetterFile,saveDictionary,addVariable,removeVariable,downloadDictionary,loadCaseTemplates,mergeLetter,bdFlag,goTransfer,invitation,replyLink,roleGroups,validation,undo,more,list,nextAction,updates,isOverdue,validStatus,tone,adminNav,toggleAdminNav,adminLinks,adminArea,adminOpen,detailsOpen,originalOpen,editGroup,channelView,correspondence,navigation,profileDraft,supplementReceived,supplementChannel,supplementDue,portalLinked,rev,exe,libraryRows,activeSupplementTopic,openSupplementTopic,referenceStage,categoryWorkflowSteps,linkedCases,sourceApplication,applicationLabel,caseLabel,caseText,openRelated,canConvert,convertToCase,documentSource,documentReceived,stageConfirmed,flowRequirement,templatePanel,templateScope,templateScopes,templateId,templateDraft,canUseTemplateScope,openTemplateManager,resetTemplateManager,saveTemplateSettings,supplementFiles,supplementBody,supplementSubject,supplementReplyTopic,supplementUploadKey,supplementUploading,canSupplement,canRequestSupplement,canRecordSupplementReply,canMarkAccepted,markAccepted,displayRecordStatus,adminFeePaymentStatus,conversationMessages,setSupplementAccepted,uploadSupplement,startSupplementReply,cancelSupplementReply,canConsult,consultationOffices,consultationDraft,consultationReply,consultationUploadKey,consultationUploading,consultationTemplate,issueConsultation,openConsultationReply,uploadConsultationReply,saveConsultationReply,districtMove,reassignmentDistricts,reassignApplication,paymentText,paymentFiles,paymentUploading,paymentFileKey,paymentError,paymentUploadError,uploadPaymentEvidence,clearPaymentAttachments,openPaymentEvidenceDialog,savePaymentEvidence,canSettleAdminFee,checkApplicationFee,adminFeeDraft,adminFeeFiles,adminFeeUploading,adminFeeFileKey,adminFeeError,uploadAdminFeeReceipt,saveAdminFeeRecord,adminFeeStatus,adminFeeReceipts,adminFeeRecorded,EMAIL_TEMPLATES,emailTemplate,demoEmailPreview,emailError,recordDemoEmail,combinedHistory,filingDistrict,filingDraft,filingError,filingPreview,canAccessFilingSettings,canEditFilingSettings,saveFilingSettings,recordIdDraft,recordIdError,idEditable,saveRecordId,workflowCategory,workflowCategories,changeWorkflowCategory,catalogForm,catalogRows,catalogProtected,catalogInUse,openCatalogForm,saveCatalogStatus,deleteCatalogStatus,caseFieldOptions,lao002Sections,nextHandlerRoles,supplementHandlerRoles,requestPublicClarification,loginMode,adAccount,itAccount,showForgot,forgotAccount,resetNotice,itLogDistrict,itUserDistrict,itProfile,adUsers,itAccounts,itStats,itDistrictUsers,itLogs,switchLogin,requestItReset,saveItProfile,signatureUploadKey,signatureRecord,signaturePreview,uploadSignature,permit,PERMISSION_RESOURCES,MATRIX_ACTIONS,TYPE_CLASSIFICATIONS,canClassify,roleForm,roleLabel,roleNames,roleScope,matrixRoles,availableRoles,canManageRoles,canEditRole,mayEditPermission,editRole,setRolePermission,saveRole,roleDeleteReason,removeRole,rolePreview,roleMembers,showRole,canNavigate,addWorkflowStatus,deleteRecord,deleteUser,openFeedback,hasRole,sys,userRoles,userDlos,districtOptions,operational,activeUser,inDistrict,canManageUser,firstLoginForm,showFirstLogin,registerFirstLogin,applicationTotals,PAYMENT_TYPES,PAYMENT_STATUSES,addCustomField,removeCustomField,legacyPaymentEntries,receivedLabel,myInbox,unreadCount,assignedCount,navLabel,openInbox,recordLabel,remarkText,remarkFiles,remarkUploading,remarkFileKey,uploadRemarks,saveRemark,workflowStepKey,statusDeleteReason,deleteWorkflowStatus,undoWorkflowDelete,deletedWorkflowStep,workflowType,intakeType,configuredWorkflow,changeWorkflowType,workflowFor,dashboardStatuses,canAssignRole,APPLICATION_STAGES,nextDue,bringUps,attachDocuments,documentType,mobile,recordDraft,APPLICATION_FIELDS,CASE_FIELDS,CASE_PHASES,CASE_PAYMENT_NOTE_TYPES,canApprove,saveRecord,addRequirement,overdueDays,fieldValue,fieldUpdate,statusChoices,fontLarge,STATES,DLOS,ROLES,data,current,dlo,page,collapsed,lang,loginName,loginPass,error,toast,selected,tab,search,statusFilter,typeFilter,dueFilter,priorityFilter,dateFrom,dateTo,taskMode,dialog,comment,target,nextStatus,message,files,department,userForm,wfDraft,storageWarning,t,admin,scope,users,localUsers,workflow,visible,filtered,editable,allowed,notices,days,terminal,name,notify,login,logout,nav,open,action,submitAction,upload,send,claim,editUser,saveUser,saveWorkflow,intake,saveProfile,download,exportData,reset,check,audit,statusRecord,statusView,statusFrom,statusHistoryOpen,openStatus,closeStatus,openStatusRecord,updateIndex,updateRows};
}}).mount('#app');
