(() => {
 'use strict';
 const key='wps-public-demo-v1';
 const districts=['Islands','Kowloon East','Sha Tin'];
 const fileTypes=['location','plan','authority'];
 const uses=['office','storage','community'];
 const statuses=['Accepted','Validation incomplete','Submitted','Supplement Requested','In Assessment','In Review','Pending Approval','Approved - Offer Issued','Active','Renewal / Termination','Closed','Preliminary Lease Check','Category Check','Under Site Inspection','Draft Conditions','Instrument Issued','Pending Registration','Received / New','Under Validation','Pending Clarification (Applicant)','Pending Internal Review','Pending External Comment','Returned to Previous Handler','Validated – Ready for Processing','Pending Dept Consultation','Pending Local Consultation','Under Fee Assessment','Offer Issued','Pending Acceptance / Payment','Approved','Completed','Rejected','Withdrawn','Cancelled','Processing (demo)'];
 const messageCodes={staff:['updatedPlan','confirmUse'],applicant:['planProvided','useConfirmed','received']};
 const password='WaiverDemo2026!';
 const date=()=>new Date().toISOString();
 const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
 const validId=id=>typeof id==='string'&&/^DEMO-APP-[0-9A-F]{12}$/.test(id);
 const validCase=id=>{if(typeof id!=='string')return false;const v=id.trim().replace(/\s+/g,' ');return !!v&&v.length<=80&&!/[\u0000-\u001f\u007f]/.test(v);};
 const laoKeys=['nameOfApplicants','companyName','hkid','identityOfTheApplicant','identityOfTheApplicantFileType','correspondenceAddress1','correspondenceAddress2','phone','email','lotNo','propertyAddress1','propertyAddress2','district','zoning','planningPermissionFromTownPlanningBoard','leaseRestriction','otherRestrictions','containedIn','specialConditionNo','conditionsOf','newGrantNo','waiverApplicationArea','sqM','waiverApplicationAreaType','proposedUse','proposedUseOther','othersForBusinessOperatorAffectedByLandResumptionAndClearanceExercise','projectTitle','nameRecordedInThePreclearanceSurvey','documentDType','documentDOther','ownerSignatureStatus'];
 const slots={documentA:'A',documentB:'B',documentC:'C',documentD:'D',documentE:'E',identityOfTheApplicantFile:'capacity',planningPermissionFromTownPlanningBoardObtained:'planning'};
 function cleanLao(v){if(!v||typeof v!=='object')return undefined;const o={};for(const k of laoKeys)if(typeof v[k]==='string')o[k]=v[k].trim().slice(0,300);o.attachments=(Array.isArray(v.attachments)?v.attachments:[]).filter(f=>slots[f.slot]&&typeof f.name==='string'&&/\.pdf$/i.test(f.name)&&typeof f.content==='string'&&/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(f.content)&&f.content.length<1400000).slice(0,7).map(f=>({slot:f.slot,name:f.name.slice(0,150),content:f.content}));if(o.attachments.reduce((n,f)=>n+f.content.length,0)>4200000)throw Error('invalid');o.declare_notice=v.declare_notice===true;o.documentSlots=[...new Set((v.documentSlots||[]).filter(x=>slots[x]))];o.documentEType=(v.documentEType||[]).filter(x=>typeof x==='string').map(x=>x.slice(0,150)).slice(0,2);o.coOwners=(v.coOwners||[]).slice(0,3).map(c=>Object.fromEntries(['name','hkid','phone','email','signatureStatus'].map(k=>[k,String(c[k]||'').slice(0,150)])));if(v.mapPin&&Number.isFinite(v.mapPin.x)&&Number.isFinite(v.mapPin.y))o.mapPin={x:Math.max(0,Math.min(100,v.mapPin.x)),y:Math.max(0,Math.min(100,v.mapPin.y))};return o;}
 function intakeDocs(f){return f.lao002?.attachments?.length?f.lao002.attachments.map(f=>({name:f.name,sample:false,lao002Slot:slots[f.slot],type:'LAO-002 supporting document',content:f.content})):f.lao002?f.lao002.documentSlots.map(key=>({name:'DEMO-'+key+'.txt',sample:true,lao002Slot:slots[key],type:'Synthetic demo attachment',content:'data:text/plain;charset=utf-8,'+encodeURIComponent('FICTIONAL DEMO DOCUMENT: '+key)})):f.docs.map(toDoc);}
 function cleanForm(v){
  if(!v||!districts.includes(v.dlo)||!['STW','TW'].includes(v.type)||!['individual','company'].includes(v.scenario)||!uses.includes(v.use)||!['industrial','residential','mixed'].includes(v.zone)||!['industrial','agricultural','residential'].includes(v.lease)||!['yes','no'].includes(v.business))throw Error('invalid');
  const area=v.lao002&&!v.lao002.sqM?null:Number(v.area);if(area!==null&&(!Number.isFinite(area)||area<=0||area>10000))throw Error('invalid');
  const docs=[...new Set(Array.isArray(v.docs)?v.docs.filter(f=>fileTypes.includes(f)):[])];if(!docs.length)throw Error('invalid');
  return {dlo:v.dlo,type:v.type,scenario:v.scenario,use:v.use,zone:v.zone,lease:v.lease,business:v.business,area,docs,...(v.lao002?{lao002:cleanLao(v.lao002)}:{})};
 }
 function read(){
  const raw=localStorage.getItem(key);if(!raw)return [];
  const a=JSON.parse(raw);if(!Array.isArray(a))throw Error('storage');
  return a.slice(0,30).flatMap(r=>{
   try{
    if(!validId(r.id)||!Number.isFinite(Date.parse(r.created)))return [];
    const messages=Array.isArray(r.messages)?r.messages.filter(m=>validId(m.id)&&messageCodes[m.side]?.includes(m.code)&&Number.isFinite(Date.parse(m.created))).slice(0,40).map(m=>({id:m.id,side:m.side,code:m.code,created:m.created,doc:fileTypes.includes(m.doc)?m.doc:'',requestId:validId(m.requestId)?m.requestId:'',subject:String(m.subject||'').slice(0,120),text:String(m.text||'').slice(0,4000),contextCaseId:validCase(m.contextCaseId)?m.contextCaseId:'',files:cleanMessageFiles(m.files)})):[];
    const inquiryEmail=/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(r.inquiryEmail||'').trim())?String(r.inquiryEmail).trim().slice(0,120):'';
    const filingApplicationId=validCase(r.filingApplicationId)?String(r.filingApplicationId).trim().replace(/\s+/g,' '):'';
    return [{id:r.id,caseId:validCase(r.caseId)?r.caseId:'',filingApplicationId,caseRefs:(r.caseRefs||[]).filter(x=>validCase(x.id)).map(x=>({id:x.id,status:statuses.includes(x.status)?x.status:'Processing (demo)',previous:(x.previous||[]).filter(validCase)})),form:cleanForm(r.form),created:r.created,status:statuses.includes(r.status)?r.status:'Received / New',messages,issuedDocuments:cleanIssued(r.issuedDocuments),inquiryEmail,withdrawnReason:String(r.withdrawnReason||'').trim().slice(0,500),withdrawnAt:Number.isFinite(Date.parse(r.withdrawnAt))?r.withdrawnAt:''}];
   }catch{return []}
  });
 }
 function save(a){localStorage.setItem(key,JSON.stringify(a))}
 const logKey='wps-public-portal-log-v1',logLimit=300;
 function redact(value){
  if(Array.isArray(value))return value.map(redact);
  if(!value||typeof value!=='object')return value;
  const out={};
  for(const [name,item] of Object.entries(value)){
   if(name==='content'&&typeof item==='string')out[name]='[file content omitted, '+item.length+' chars]';
   else if((name==='code'||name==='password')&&typeof item==='string'&&/^\d{6}$/.test(item))out[name]='[redacted]';
   else out[name]=redact(item);
  }
  return out;
 }
 function readStoredLog(){
  try{const rows=JSON.parse(localStorage.getItem(logKey)||'[]');return Array.isArray(rows)?rows.filter(item=>item&&item.id&&item.at).slice(0,logLimit):[];}catch{return []}
 }
 function writeLog(rows){localStorage.setItem(logKey,JSON.stringify(rows.slice(0,logLimit)));}
 function logEvent(channel,event,dlo,applicationId,result,raw){
  const rows=readStoredLog();
  rows.unshift({id:'plog-'+Date.now().toString(36)+'-'+random(),at:date(),channel,event,dlo:dlo||'',applicationId:applicationId||'',result:result||'',raw:redact(raw||{})});
  writeLog(rows);
 }
 function dloOf(reference){const row=find(reference);return row?.form?.dlo||'';}
 function messageKey(item){return item?.raw?.id?item.event+'|'+item.raw.id:'';}
 function dedupeLog(rows){
  const seen=new Set(),kept=[];
  for(const item of rows){
   const key=messageKey(item);
   if(key&&seen.has(key))continue;
   if(key)seen.add(key);
   kept.push(item);
  }
  return kept;
 }
 function readLog(){
  let rows=dedupeLog(readStoredLog()),changed=rows.length!==readStoredLog().length;
  const seen=new Set(rows.filter(item=>item.applicationId&&['Application submitted','Demo account loaded','Stored application record'].includes(item.event)).map(item=>item.applicationId));
  const seenMessages=new Set(rows.map(messageKey).filter(Boolean));
  for(const record of read()){
   if(seen.has(record.id))continue;
   rows.push({id:'plog-backfill-'+record.id,at:record.created,channel:'Public Waiver Application',event:'Stored application record',dlo:record.form.dlo,applicationId:record.id,result:record.status,raw:redact(record)});
   for(const item of record.messages||[]){
    const event=item.side==='applicant'?'Applicant inquiry message':'Staff inquiry message',key=event+'|'+item.id;
    if(seenMessages.has(key))continue;
    rows.push({id:'plog-backfill-'+item.id,at:item.created,channel:'Application Inquiry',event,dlo:record.form.dlo,applicationId:record.id,result:item.code,raw:redact(item)});
    seenMessages.add(key);
   }
   changed=true;
  }
  if(changed){rows=dedupeLog(rows);rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));writeLog(rows);}
  return rows;
 }
 const maintenanceKey='wps-public-maintenance-v1';
 const defaultMaintenance={
  application:false,
  inquiry:false,
  message:'The Public Waiver Application service is temporarily unavailable for system maintenance. Please try again later.',
  messageTc:'公眾豁免書申請服務現正進行系統維修，暫時未能使用。請稍後再試。',
  messageSc:'公众豁免书申请服务现正进行系统维修，暂时未能使用。请稍后再试。',
  inquiryMessage:'The Application Inquiry service is temporarily unavailable for system maintenance. Please try again later.',
  inquiryMessageTc:'申請查詢服務現正進行系統維修，暫時未能使用。請稍後再試。',
  inquiryMessageSc:'申请查询服务现正进行系统维修，暂时未能使用。请稍后再试。',
  updatedAt:'',
  updatedBy:''
 };
 function cleanNotice(value,fallback){const text=String(value||'').trim().slice(0,500);return text||fallback;}
 function readMaintenance(){
  try{
   const raw=JSON.parse(localStorage.getItem(maintenanceKey)||'null');
   if(!raw||typeof raw!=='object')return {...defaultMaintenance};
   return {
    application:raw.application===true,
    inquiry:raw.inquiry===true,
    message:cleanNotice(raw.message,defaultMaintenance.message),
    messageTc:cleanNotice(raw.messageTc,defaultMaintenance.messageTc),
    messageSc:cleanNotice(raw.messageSc,defaultMaintenance.messageSc),
    inquiryMessage:cleanNotice(raw.inquiryMessage,defaultMaintenance.inquiryMessage),
    inquiryMessageTc:cleanNotice(raw.inquiryMessageTc,defaultMaintenance.inquiryMessageTc),
    inquiryMessageSc:cleanNotice(raw.inquiryMessageSc,defaultMaintenance.inquiryMessageSc),
    updatedAt:Number.isFinite(Date.parse(raw.updatedAt))?raw.updatedAt:'',
    updatedBy:String(raw.updatedBy||'').slice(0,80)
   };
  }catch{return {...defaultMaintenance};}
 }
 function saveMaintenance(value){
  const next={
   application:value?.application===true,
   inquiry:value?.inquiry===true,
   message:cleanNotice(value?.message,defaultMaintenance.message),
   messageTc:cleanNotice(value?.messageTc,defaultMaintenance.messageTc),
   messageSc:cleanNotice(value?.messageSc,defaultMaintenance.messageSc),
   inquiryMessage:cleanNotice(value?.inquiryMessage,defaultMaintenance.inquiryMessage),
   inquiryMessageTc:cleanNotice(value?.inquiryMessageTc,defaultMaintenance.inquiryMessageTc),
   inquiryMessageSc:cleanNotice(value?.inquiryMessageSc,defaultMaintenance.inquiryMessageSc),
   updatedAt:date(),
   updatedBy:String(value?.updatedBy||'').slice(0,80)
  };
  localStorage.setItem(maintenanceKey,JSON.stringify(next));
  logEvent('Public portal maintenance','Maintenance settings saved','','',(next.application?'Application under maintenance':'Application available')+' · '+(next.inquiry?'Inquiry under maintenance':'Inquiry available'),next);
  return next;
 }
 function maintenanceNotice(service,lang){
  const state=readMaintenance(),inquiry=service==='inquiry';
  if(lang==='tc'||lang==='zh-Hant')return inquiry?state.inquiryMessageTc:state.messageTc;
  if(lang==='sc'||lang==='zh-Hans')return inquiry?state.inquiryMessageSc:state.messageSc;
  return inquiry?state.inquiryMessage:state.message;
 }
 function serviceDown(service){const state=readMaintenance();return service==='inquiry'?state.inquiry:state.application;}
 function requireOpen(service){if(serviceDown(service))throw Error('maintenance');}
 function submit(v){
  requireOpen('application');
  try{
   if(!v?.consent||!v?.verify)throw Error('invalid');
   const form=cleanForm(v),rows=read();if(rows.length>=30)throw Error('limit');
   let id='DEMO-APP-'+random();while(rows.some(r=>r.id===id))id='DEMO-APP-'+random();
   const row={id,caseId:'',form,created:date(),status:'Received / New',messages:[]};rows.unshift(row);save(rows);
   logEvent('Public Waiver Application','Application submitted',form.dlo,id,'Received / New',row);
   return row;
  }catch(error){
   logEvent('Public Waiver Application','Application submission failed',v?.dlo||'','',error.message||'storage',{dlo:v?.dlo||'',type:v?.type||'',scenario:v?.scenario||'',reason:error.message||'storage'});
   throw error;
  }
 }
 // Created only by the explicit demo-account action; existing submissions are preserved.
 function demoAccount(){
  requireOpen('inquiry');
  const id='DEMO-APP-000000000072',rows=read();
  if(!rows.some(r=>r.id===id)){
   if(rows.length>=30)throw Error('limit');
   rows.push({id,caseId:'',form:cleanForm({dlo:'Islands',type:'STW',scenario:'individual',zone:'industrial',lease:'industrial',area:100,use:'office',business:'no',docs:['location','plan']}),created:date(),status:'Pending Clarification (Applicant)',messages:[{id:'DEMO-APP-000000000073',side:'staff',code:'updatedPlan',created:date(),doc:'',requestId:''}]});
   save(rows);
   logEvent('Public Waiver Application','Demo account loaded','Islands',id,'Pending Clarification (Applicant)',find(id));
  }
  return find(id);
 }
 function find(id){const v=String(id||'').trim().replace(/\s+/g,' ').toUpperCase();const same=value=>String(value||'').trim().replace(/\s+/g,' ').toUpperCase()===v;const r=read().find(r=>same(r.id)||same(r.filingApplicationId)||same(r.caseId)||r.caseRefs?.some(x=>same(x.id)||(x.previous||[]).some(same)));if(!r)return null;const ref=r.caseRefs?.find(x=>same(x.id)||(x.previous||[]).some(same));return ref?{...r,caseId:ref.id,status:ref.status}:r}
 function rememberFiling(id,filingId){const rows=read(),row=rows.find(x=>x.id===id);if(!row||!validCase(filingId))return;const next=String(filingId).trim().replace(/\s+/g,' ');if(row.filingApplicationId===next)return;row.filingApplicationId=next;save(rows);}
 function renameCase(applicationId,oldId,newId,previousIds){
  const rows=read(),row=rows.find(x=>x.id===applicationId);if(!row||!validCase(newId))return;
  const same=value=>String(value||'').trim().replace(/\s+/g,' ').toUpperCase();
  const olds=new Set([oldId,...(previousIds||[])].filter(validCase).map(same));
  const hit=value=>olds.has(same(value));
  if(hit(row.caseId)||same(row.caseId)===same(oldId))row.caseId=newId;
  row.caseRefs=(row.caseRefs||[]).map(ref=>hit(ref.id)||(ref.previous||[]).some(hit)?{id:newId,status:ref.status,previous:[...new Set([...(ref.previous||[]),ref.id,oldId,...(previousIds||[])].filter(id=>validCase(id)&&same(id)!==same(newId)))]}:ref);
  const seen=new Set();
  row.caseRefs=row.caseRefs.filter(ref=>{const key=same(ref.id);if(!key||seen.has(key))return false;seen.add(key);return true;});
  row.issuedDocuments=(row.issuedDocuments||[]).map(doc=>hit(doc.caseId)?{...doc,caseId:newId}:doc);
  for(const message of row.messages||[])if(hit(message.contextCaseId))message.contextCaseId=newId;
  save(rows);
 }
 const closedInquiry=new Set(['Withdrawn','Cancelled','Rejected','Completed','Closed','Approved','Active','Approved - Offer Issued','Instrument Issued','Pending Registration','Renewal / Termination']);
 function canWithdraw(row){return !!row&&!closedInquiry.has(row.status)&&!(row.caseRefs||[]).some(ref=>closedInquiry.has(ref.status));}
 function withdraw(id,reason){
  requireOpen('inquiry');
  const text=String(reason||'').trim();
  if(text.length<4||text.length>500)throw Error('invalid');
  const rows=read(),row=rows.find(x=>x.id===id);if(!row)throw Error('invalid');
  if(!canWithdraw(row))throw Error('closed');
  row.status='Withdrawn';row.withdrawnReason=text;row.withdrawnAt=date();
  for(const ref of row.caseRefs||[])if(!closedInquiry.has(ref.status))ref.status='Withdrawn';
  save(rows);
  logEvent('Application Inquiry','Application withdrawn by applicant',row.form.dlo,row.id,'Withdrawn',{reason:text,caseId:row.caseId||''});
  return find(row.id);
 }
 const recoveryKey='wps-public-recovery-v1';
 function readRecoveries(){
  try{
   const rows=JSON.parse(localStorage.getItem(recoveryKey)||'[]');
   if(!Array.isArray(rows))return [];
   return rows.filter(item=>item&&item.id&&item.created).slice(0,80).map(item=>({
    id:String(item.id).slice(0,40),reference:String(item.reference||'').slice(0,80),applicationId:validId(item.applicationId)?item.applicationId:'',dlo:districts.includes(item.dlo)?item.dlo:'',
    name:String(item.name||'').slice(0,160),phone:String(item.phone||'').slice(0,40),lot:String(item.lot||'').slice(0,200),email:String(item.email||'').slice(0,120),note:String(item.note||'').slice(0,500),
    status:['Pending','Approved','Rejected'].includes(item.status)?item.status:'Pending',created:item.created,decidedAt:item.decidedAt||'',decidedBy:String(item.decidedBy||'').slice(0,80),decisionNote:String(item.decisionNote||'').slice(0,500)
   }));
  }catch{return []}
 }
 function saveRecoveries(rows){localStorage.setItem(recoveryKey,JSON.stringify(rows.slice(0,80)));}
 function requestRecovery(payload){
  requireOpen('inquiry');
  const reference=String(payload?.reference||'').trim().replace(/\s+/g,' ').slice(0,80);
  const name=String(payload?.name||'').trim().slice(0,160);
  const phone=String(payload?.phone||'').trim().slice(0,40);
  const lot=String(payload?.lot||'').trim().slice(0,200);
  const email=String(payload?.email||'').trim().toLowerCase().slice(0,120);
  const note=String(payload?.note||'').trim().slice(0,500);
  if(!reference||!name||!phone||!lot||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)||note.length<4)throw Error('invalid');
  const row=find(reference),rows=readRecoveries();
  if(rows.filter(item=>item.status==='Pending').length>=20)throw Error('limit');
  const request={id:'recovery-'+random(),reference:reference.toUpperCase(),applicationId:row?.id||'',dlo:row?.form?.dlo||'',name,phone,lot,email,note,status:'Pending',created:date(),decidedAt:'',decidedBy:'',decisionNote:''};
  rows.unshift(request);saveRecoveries(rows);
  logEvent('Application Inquiry','Forgotten password requested',request.dlo,request.applicationId||reference,'Pending staff verification',{reference,name,phone,lot,email,note,matched:!!row});
  return request;
 }
 function decideRecovery(id,approve,staff,note){
  const text=String(note||'').trim();
  if(text.length<4||text.length>500)throw Error('invalid');
  const rows=readRecoveries(),request=rows.find(item=>item.id===id);if(!request||request.status!=='Pending')throw Error('invalid');
  const applications=read(),row=applications.find(item=>item.id===request.applicationId);
  request.status=approve?'Approved':'Rejected';request.decidedAt=date();request.decidedBy=String(staff||'Staff').slice(0,80);request.decisionNote=text;
  if(approve){
   if(!row)throw Error('invalid');
   row.inquiryEmail=request.email;
   if(row.form?.lao002)row.form.lao002.email=request.email;
   save(applications);
  }
  saveRecoveries(rows);
  logEvent('Application Inquiry',approve?'Forgotten password identity verified':'Forgotten password request rejected',request.dlo,request.applicationId||request.reference,request.status,{reference:request.reference,email:approve?request.email:'',by:request.decidedBy,note:text,identityVerified:!!approve});
  return request;
 }
 function status(id,value,caseId){
  const rows=read(),r=rows.find(x=>x.id===id);if(!r)return;
  if(!statuses.includes(value))value='Processing (demo)';
  if(r.status==='Withdrawn'&&value!=='Withdrawn')return;
  const nextCase=validCase(caseId)?caseId:'';
  if(r.status===value&&r.caseId===nextCase)return;
  if(nextCase){r.caseRefs||=[];const old=r.caseRefs.find(x=>x.id===nextCase);if(old)old.status=value;else r.caseRefs.push({id:nextCase,status:value});}r.status=value;if(nextCase)r.caseId=nextCase;save(rows);
  logEvent('Application Inquiry','Inquiry status updated',r.form.dlo,id,value,{status:value,caseId:nextCase||r.caseId||''});
 }
 function cleanMessageFiles(files){return (Array.isArray(files)?files:[]).slice(0,8).filter(f=>typeof f.name==='string'&&/\.(pdf|png|jpe?g|txt)$/i.test(f.name)&&typeof f.content==='string'&&/^data:(application\/pdf|image\/(png|jpeg)|text\/plain);base64,[A-Za-z0-9+/=]+$/.test(f.content)&&f.content.length<2800000).map(f=>({id:String(f.id||''),name:f.name.slice(0,160),content:f.content,receivedAt:f.receivedAt||date()}));}
 const otpKey='wps-demo-otp',otpWaitMs=60000;
 function issueOtp(reference,email){
  requireOpen('inquiry');
  const old=JSON.parse(sessionStorage.getItem(otpKey)||'null'),at=Date.now();
  if(old&&at-old.requestedAt<otpWaitMs){logEvent('Application Inquiry','Inquiry code request throttled',dloOf(reference),String(reference||'').trim().toUpperCase(),'Throttled',{reference:String(reference||'').trim(),email:String(email||'').trim().toLowerCase()});throw Error('throttled');}
  const row=find(reference),matches=!!row&&details(row).email.toLowerCase()===String(email).trim().toLowerCase();const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1000000).padStart(6,'0');sessionStorage.setItem(otpKey,JSON.stringify({reference:String(reference).trim().toUpperCase().replace(/\s+/g,' '),email:String(email).trim().toLowerCase(),code,valid:matches,requestedAt:at,expiresAt:at+300000,attempts:0,used:false}));
  logEvent('Application Inquiry','Inquiry code requested',row?.form.dlo||'',row?.id||String(reference||'').trim().toUpperCase(),matches?'Code issued':'No matching application',{reference:String(reference||'').trim(),email:String(email||'').trim().toLowerCase(),matched:matches});
  return code;
 }
 function otpRemaining(){const old=JSON.parse(sessionStorage.getItem(otpKey)||'null');return old&&Number.isFinite(old.requestedAt)?Math.max(0,otpWaitMs-(Date.now()-old.requestedAt)):0;}
 function verifyOtp(reference,email,code){requireOpen('inquiry');const key='wps-demo-otp',v=JSON.parse(sessionStorage.getItem(key)||'null');if(!v){logEvent('Application Inquiry','Inquiry sign-in failed',dloOf(reference),String(reference||'').trim().toUpperCase(),'No code requested',{reference:String(reference||'').trim(),email:String(email||'').trim().toLowerCase()});return null;}v.attempts++;sessionStorage.setItem(key,JSON.stringify(v));if(v.used||v.attempts>5||v.expiresAt<=Date.now()||!v.valid||v.reference!==String(reference).trim().toUpperCase().replace(/\s+/g,' ')||v.email!==String(email).trim().toLowerCase()||v.code!==code){logEvent('Application Inquiry','Inquiry sign-in failed',dloOf(reference),String(reference||'').trim().toUpperCase(),'Rejected',{reference:String(reference||'').trim(),email:String(email||'').trim().toLowerCase(),attempts:v.attempts});return null;}v.used=true;sessionStorage.setItem(key,JSON.stringify(v));const row=find(reference);logEvent('Application Inquiry','Inquiry signed in',row?.form.dlo||'',row?.id||String(reference||'').trim().toUpperCase(),'Signed in',{reference:String(reference||'').trim(),email:String(email||'').trim().toLowerCase(),status:row?.status||''});return row;}
 function cleanIssued(rows){return (Array.isArray(rows)?rows:[]).filter(d=>validCase(d.caseId)&&typeof d.name==='string'&&typeof d.content==='string'&&/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(d.content)&&Number.isFinite(Date.parse(d.issuedAt))).slice(0,80).map(d=>({id:String(d.id||''),caseId:d.caseId,name:d.name.slice(0,160),content:d.content,version:Number(d.version)||1,issuedAt:d.issuedAt,kind:String(d.kind||'Issued document').slice(0,80),stage:d.stage==='execution'?'execution':'processing'}));}
 function recordDownload(applicationId,doc){const row=find(applicationId);if(!row||!doc)return;logEvent('Application Inquiry','Inquiry document downloaded',row.form.dlo,applicationId,'Downloaded',{caseId:doc.caseId||'',name:doc.name||'',version:doc.version||1,kind:doc.kind||'',stage:doc.stage||'',who:details(row).email,when:new Date().toISOString()});}
 function publishDocuments(applicationId,caseId,documents){const rows=read(),row=rows.find(x=>x.id===applicationId);if(!row||!validCase(caseId))return;row.issuedDocuments=[...(row.issuedDocuments||[]).filter(d=>d.caseId!==caseId),...cleanIssued(documents)];save(rows);logEvent('Application Inquiry','Inquiry documents published',row.form.dlo,applicationId,'Published',{caseId,documents:(documents||[]).map(item=>({name:item.name,version:item.version,issuedAt:item.issuedAt}))});}
 function message(id,side,code,doc='',options={}){
  if(side==='applicant')requireOpen('inquiry');
  if(!messageCodes[side]?.includes(code)||(doc&&!fileTypes.includes(doc)))throw Error('invalid');
  const rows=read(),r=rows.find(x=>x.id===id);if(!r)throw Error('invalid');
  if(side==='applicant'&&r.status==='Withdrawn')throw Error('closed');
  if(r.messages.length>=40)throw Error('limit');
  const attached=cleanMessageFiles(options.files);if(attached.length!==(options.files||[]).length||attached.reduce((n,f)=>n+f.content.length,0)>4200000)throw Error('invalid');const request=side==='applicant'?r.messages.find(item=>item.side==='staff'&&item.id===options.requestId)||r.messages.filter(item=>item.side==='staff').at(-1):null;if(side==='applicant'&&!request)throw Error('invalid');const m={id:'DEMO-APP-'+random(),side,code,doc,created:date(),requestId:request?.id||'',files:attached,subject:String(options.subject||'').trim().slice(0,120),text:String(options.text||'').trim().slice(0,4000),contextCaseId:side==='applicant'?request.contextCaseId||'':validCase(options.contextCaseId)?options.contextCaseId:''};r.messages.push(m);save(rows);
  logEvent('Application Inquiry',side==='applicant'?'Applicant inquiry message':'Staff inquiry message',r.form.dlo,id,code,m);
  return m;
 }
 const details=r=>{
  const s=r.form.lao002;if(s)return {name:s.nameOfApplicants,company:s.companyName,email:r.inquiryEmail||s.email,phone:s.phone,lot:s.lotNo,address:[s.propertyAddress1,s.propertyAddress2].filter(Boolean).join(', '),zone:s.zoning,lease:s.leaseRestriction,use:s.proposedUseOther||s.proposedUse};
  const zone={industrial:'Industrial',residential:'Residential',mixed:'Mixed use'},lease={industrial:'Industrial use only',agricultural:'Agricultural use only',residential:'Residential use only'};
  return {name:r.form.scenario==='company'?'Demo Applicant Company':'Demo Applicant A',company:r.form.scenario==='company'?'Demo Applicant Company':'',email:r.inquiryEmail||'applicant@example.test',phone:'DEMO ONLY',lot:'DEMO LOT '+(districts.indexOf(r.form.dlo)+1),address:'Fictional demonstration site · '+r.form.dlo,zone:zone[r.form.zone],lease:lease[r.form.lease],use:{office:'Temporary office',storage:'Non-hazardous storage',community:'Community activity'}[r.form.use]};
 };
 const filenames={location:'DEMO-location-plan.txt',plan:'DEMO-site-plan.txt',authority:'DEMO-authority.txt'};
 const copy={updatedPlan:'Please provide the updated demo location plan.',confirmUse:'Please confirm the proposed demo use.',planProvided:'I have attached the demo plan.',useConfirmed:'I confirm the demo use shown on the application.',received:'I received the demo request.'};
 function toDoc(type){return {name:filenames[type],type:'Synthetic demo attachment',sample:true,content:'data:text/plain;charset=utf-8,'+encodeURIComponent('FICTIONAL WPS DEMO FILE\n'+filenames[type]+'\nGenerated for demonstration. No actual applicant/site data.')}}
 window.WpsPublicDemo=Object.freeze({issueOtp,otpRemaining,verifyOtp,publishDocuments,renameCase,rememberFiling,recordDownload,demoAccount,key,logKey,recoveryKey,maintenanceKey,districts,fileTypes,uses,intakeDocs,password,validId,read,readLog,readRecoveries,readMaintenance,saveMaintenance,maintenanceNotice,serviceDown,submit,find,status,withdraw,canWithdraw,requestRecovery,decideRecovery,message,details,toDoc,filenames,copy});
})();
