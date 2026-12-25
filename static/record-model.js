// AIM-31: application and approved-case records. Draft reference rules remain configurable data.
const APPLICATION_STAGES=['Pending Dept Consultation','Pending Local Consultation','Under Fee Assessment','Offer Issued','Pending Acceptance / Payment','Approved'];
const CASE_PHASES=['Active','Payment Due','Under Fee Review','Inspection Due','Document Outstanding','Pending Termination','Terminated','Expired'];
const field=(key,label,type='text',options=null,required=false)=>({key,label,type,options,required});
const APPLICATION_FIELDS=[
 {title:'Applicant and agent',fields:[field('applicant','Applicant name (English)','text',null,true),field('chineseName','Applicant name (Chinese)'),field('identity','HKID / BR / Passport number','password'),field('phone','Contact telephone / mobile'),field('email','Email','email'),field('address','Correspondence address'),field('agent','Agent name'),field('agentAuthorisation','Agent authorisation document reference')]},
 {title:'Property and proposed waiver',fields:[field('type','Application type','select',['STW','TW'],true),field('lot','Lot number / premises','text',null,true),field('dd','DD / lot / section details'),field('lease','Current use under lease'),field('use','Proposed use / activity'),field('periodFrom','Proposed period from','date'),field('periodTo','Proposed period to','date'),field('area','Area affected (m²)','number'),field('locationOnMap','Location on map'),field('floorUnit','Floor / unit'),field('declaration','Declaration confirmed','select',['Not confirmed','Confirmed']),field('signature','Signature method','select',['Pending','Wet signature','iAM Smart']),field('signatureReference','Signature / declaration document reference')]}
];
const CASE_FIELDS=[
 {title:'Core case identity',fields:[field('waiverNumber','Waiver number'),field('commencement','Commencement date','date'),field('expiry','Expiry date','date'),field('phase','Operational status','select',CASE_PHASES)]},
 {title:'Next payment and fee review',fields:[field('nextDemand','Next demand note due date','date'),field('nextAmount','Next payment amount (HKD)','number'),field('paymentRemark','Remark','textarea')]},
 {title:'Inspections',fields:[field('nextInspection','Next inspection due date','date'),field('inspectionType','Inspection type','select',['Routine','Ad-hoc','Pre-termination','Complaint-driven']),field('lastInspection','Last inspection date','date'),field('inspectionOutcome','Last inspection outcome','select',['Satisfactory','Issues found','Not inspected']),field('findings','Inspection findings / remarks','textarea'),field('inspectionOfficer','Inspection officer')]},
 {title:'Expiry and termination',fields:[field('renewal','Renewal / extension option','textarea'),field('noticeDate','Termination notice date','date'),field('terminationDate','Termination effective date','date'),field('terminationReason','Termination reason','select',['Expiry','Notice by Government','Notice by applicant','Breach','Other']),field('terminationStatus','Termination status','select',['Not applicable','Notice issued','Pending','Completed'])]},
 {title:'Monitoring and case diary',fields:[field('conditions','Conditions of waiver','textarea'),field('breaches','Breach / non-compliance records (date, details, action)','textarea'),field('relatedCases','Related case references'),field('spatial','Spatial / lot reference'),field('reminderDate','Bring-up / reminder date','date'),field('publicVisibility','Applicant-visible information','textarea'),field('notes','Internal remarks','textarea')]}
];
const PAYMENT_TYPES=[{key:'waiver',label:'Waiver fee'},{key:'administrative',label:'Administrative fee'},{key:'deposit',label:'Deposit'},{key:'registration',label:'Registration fee'},{key:'other',label:'Other fee'}];
const CASE_PAYMENT_NOTE_TYPES=PAYMENT_TYPES.filter(p=>p.key!=='administrative'&&p.key!=='registration');
const PAYMENT_STATUSES=['Not issued','Outstanding','Partially paid','Paid','Settled','Overdue','Appeal','Cancelled'];
function userRoles(u){return u?.roles|| (u?.role?[u.role]:[])}
function userDlos(u){return u?.dlos|| (u?.dlo?[u.dlo]:[])}
function normalizeUser(u){
 if(!Array.isArray(u.roles))u.roles=u.role?[u.role]:[];
 if(!Array.isArray(u.dlos))u.dlos=u.dlo?[u.dlo]:[];
 u.delegation ||= {enabled:false,target:'',from:'',to:''};u.availability ||= 'Available';if(!u.approvalStatus)u.approvalStatus='Approved'; // Existing demo accounts stay usable.
 return u;
}
function initializeRecord(c){
 c.remarks=c.remarks||[];c.application=c.application||{};c.active=c.active||{};c.requirements=c.requirements||[];c.customFields=c.customFields||[];c.active.paymentNotes=c.active.paymentNotes||{};PAYMENT_TYPES.forEach(p=>{c.active.paymentNotes[p.key]=c.active.paymentNotes[p.key]||{issueDate:'',dueDate:'',status:'Not issued'}});
 if(!c.caseId){if(c.ref)c.legacyReference=c.ref;c.ref='';c.kind='application'}else{c.kind='case';c.ref=c.caseId;c.caseStatus=['Processing','Completed','Rejected','Withdrawn','Cancelled'].includes(c.caseStatus)?c.caseStatus:'Active'}
 return c;
}
function migrateRecords(data){
 data.users=data.users||[];
 data.cases.forEach(initializeRecord);
 // Recover the original application view from older in-place conversion records.
 // Existing IDs and unknown historical timestamps are preserved, never invented.
 for(const c of [...data.cases])if(c.caseId&&!c.sourceApplicationId){
  const original=c.id;
  let application=data.cases.find(a=>!a.caseId&&a.id===original);
  if(!application){application=JSON.parse(JSON.stringify(c));application.caseId='';application.ref='';application.kind='application';application.status='Converted to Cases';application.convertedLegacy=true;delete application.caseStatus;delete application.sourceApplicationId;data.cases.push(application);}
  c.id='case:'+c.caseId;c.sourceApplicationId=application.id;
 }

 for(const [district, existing] of Object.entries(data.workflows)){
  if(existing.steps)data.workflows[district]={STW:JSON.parse(JSON.stringify(existing)),TW:JSON.parse(JSON.stringify(existing))};
 }
 for(const w of Object.values(data.workflows).flatMap(group=>[group.STW,group.TW])){
  if(w.matrixVersion!==1&&!w.steps.some(s=>s.name==='Approved')){
   const base=w.steps.find(s=>s.name==='Validated – Ready for Processing');
   if(base)base.next=[...new Set([...base.next,'Pending Dept Consultation','Under Fee Assessment','Approved'])];
   APPLICATION_STAGES.forEach((name,i)=>w.steps.push({name,days:5,handlers:[...(base?.handlers||[])],watchers:[...(base?.watchers||[])],next:name==='Approved'?[]:[...(i<4?[APPLICATION_STAGES[i+1]]:['Approved']),'Rejected','Withdrawn','Cancelled']}));
  }
 }
 window.WpsApplicationFlow.migrate(data);
 // Upgrade existing browser workspaces without resetting records or custom users.
 ['Islands','Kowloon East','Sha Tin'].forEach((d,i)=>{
  if(data.users.some(u=>userDlos(u).includes(d)&&WpsRevamp.userRoles(u).includes('Approving Officer')))return;
  let id='manager'+i,username=['is','ke','st'][i]+'.manager',suffix=1;
  while(data.users.some(u=>u.id===id))id='manager'+i+'-'+suffix++;
  suffix=1;const base=username;while(data.users.some(u=>u.username===username))username=base+'.'+suffix++;
  data.users.push({id,name:['Jordan Chan','Kelly Wong','Adrian Lee'][i],username,password:'Demo123!',role:'Case Manager',dlo:d,enabled:true,availability:'Available',lastLogin:'Not yet',delegation:{enabled:false,target:'',from:'',to:''}});
 });
 if(!Array.isArray(data.inbox)){
  data.inbox=[];
  // A one-time current-assignment notice; no invented historical message timestamp.
  data.cases.filter(c=>!c.caseId&&data.workflows[c.dlo]?.[c.type]?.steps.find(s=>s.name===c.status)?.next.length).forEach(c=>c.handlers.forEach(userId=>data.inbox.push({id:'initial-'+c.id+'-'+userId,caseId:c.id,userId,text:'Current application assigned to you.',at:new Date().toISOString(),readAt:null})));
 }
 data.users.forEach(normalizeUser);data.schemaVersion=2;data.featureVersion=47;
 // Preserve existing record assignments; only workflow configuration migrates to roles.
 for(const group of Object.values(data.workflows))for(const w of Object.values(group))for(const step of w.steps){
  for(const key of ['handlers','watchers'])if(!Array.isArray(step[key+'Roles'])){
   step[key+'LegacyUsers']=[...(step[key]||[])];
   step[key+'Roles']=[...new Set((step[key]||[]).flatMap(id=>userRoles(data.users.find(u=>u.id===id))))];
  }
 }

 if(!Array.isArray(data.customRoles))data.customRoles=[];
 const defaults=defaultPermissions();
 if(!data.permissions)data.permissions=defaults;
 for(const [role,matrix] of Object.entries(defaults))for(const [key,rule] of Object.entries(matrix)){
  const row=data.permissions[role]??={};
  row[key]={...rule,...row[key]};
 }
 const migrated=WpsRevamp.migrate(data);
 if(migrated.permissionMatrixVersion!==1){
  const fresh=defaultPermissions();
  for(const role of BUILTIN_ROLES)migrated.permissions[role]=fresh[role];
  migrated.roleLabels={...(migrated.roleLabels||{}),'Approving Officer':migrated.roleLabels?.['Approving Officer']||'Approver'};
  migrated.permissionMatrixVersion=1;
 }
 seedMyWork(migrated);
 return migrated;
}
function seedMyWork(data){
 if((data.myWorkSampleVersion||0)>=1){
  for(const item of data.inbox||[])if(String(item.id||'').startsWith('mywork-sample-')){
   const record=(data.cases||[]).find(c=>c.id===item.caseId);
   const label=record&&(record.caseId||record.filingApplicationId||record.id);
   if(label)item.text=String(item.text||'').replace(' '+label,'').replace(/\.$/,'').replace(' assigned to you',' '+label+' assigned to you')+'.';
  }
  return;
 }
 data.inbox=data.inbox||[];
 const aliases={'DLO Admin':'Local Admin','Case Handler':'Case Officer','Case Manager':'Approving Officer','System Admin':'Super Admin'};
 const rolesOf=u=>(u.roles||[u.role]||[]).map(role=>aliases[role]||role);
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Hong_Kong'});
 const closed=c=>c.caseId?!['Processing','Active'].includes(c.caseStatus):['Closed','Rejected','Withdrawn','Cancelled','Converted to Cases'].includes(c.status);
 const assign=(c,user,text)=>{
  if(!c||!user)return;
  c.handlers=Array.isArray(c.handlers)?c.handlers:[];
  if(!c.handlers.includes(user.id))c.handlers.push(user.id);
  const id='mywork-sample-'+user.id+'-'+c.id;
  const label=c.caseId||c.filingApplicationId||c.id;
  const message=text.replace(' assigned to you',' '+label+' assigned to you');
  const existing=data.inbox.find(item=>item.id===id);
  if(existing)existing.text=message;
  else data.inbox.unshift({id,caseId:c.id,userId:user.id,text:message,at:new Date().toISOString(),readAt:null});
 };
 for(const dlo of Object.keys(data.workflows||{})){
  const pick=role=>data.users.find(u=>u.enabled!==false&&u.approvalStatus!=='Pending approval'&&(u.dlos||[u.dlo]).includes(dlo)&&rolesOf(u).includes(role));
  const admin=pick('Local Admin'),reviewer=pick('Review Officer'),approver=pick('Approving Officer');
  const open=data.cases.filter(c=>c.dlo===dlo&&!closed(c));
  const apps=open.filter(c=>!c.caseId);
  const cases=open.filter(c=>c.caseId);
  const overdue=apps.find(c=>c.due&&c.due<today)||apps[0];
  const follow=apps.find(c=>c!==overdue)||apps[0];
  assign(overdue,admin,'Sample application assigned to you.');
  if(follow&&follow!==overdue)assign(follow,admin,'Sample application assigned to you for follow-up.');
  assign(cases.find(c=>c.caseStatus==='Active')||cases[0],admin,'Sample case assigned to you.');
  const review=apps.find(c=>/review/i.test(c.status||''))||cases.find(c=>c.caseStatus==='Processing')||apps[0];
  assign(review,reviewer,'Sample record assigned to you for review.');
  if(review&&reviewer){review.responsibility=review.responsibility||{assistants:[],reviewers:[],segments:[]};review.responsibility.reviewers=[...new Set([...(review.responsibility.reviewers||[]),reviewer.id])];}
  assign(cases.find(c=>c.caseStatus==='Processing')||cases[0],approver,'Sample case assigned to you for approval.');
 }
 data.myWorkSampleVersion=1;
}

const BUILTIN_ROLES=[...WpsRevamp.roles,'B/D Recipient','System Admin','DLO Admin','Case Handler','Case Manager','Watcher'];
const TYPE_CLASSIFICATIONS=['TW','STW','Radio base station','Data centre','Other'];
const PERMISSION_RESOURCES=[
 {key:'applications',label:'Applications',actions:['view','add','modify','delete']},
 {key:'typeClassification',label:'Type classification',actions:['modify']},
 {key:'cases',label:'Waiver cases',actions:['view','modify','delete']},
 {key:'users',label:'User Management',group:'ADMINISTRATION',actions:['view','add','modify','delete']},
 {key:'workflow',label:'Workflow Configurator',group:'ADMINISTRATION',actions:['view','add','modify','delete']},
 {key:'systemParameters',label:'System Settings',group:'ADMINISTRATION',actions:['view','modify']}
];
const MATRIX_ACTIONS=['view','add','modify']; // Keep existing delete grants for established operations; do not expose a Delete column.
function customRole(data,id){return (data.customRoles||[]).find(role=>role.id===id)}
function roleValidAt(data,id,district){const role=customRole(data,id);return BUILTIN_ROLES.includes(id)||!!role&&(!role.dlo||role.dlo===district)}
function defaultPermissions(){
 const result={};for(const role of BUILTIN_ROLES){
  result[role]={};for(const resource of PERMISSION_RESOURCES){result[role][resource.key]={};for(const action of resource.actions){
   const intake=['Intake Officer','Case Handler'].includes(role),prepare=['Case Assistant','Case Officer','Case Handler','Case Manager','Review Officer','Approving Officer','Local Admin','DLO Admin'].includes(role);
   result[role][resource.key][action]=role==='System Admin'||role==='Super Admin'||(role==='DLO Admin'&&(resource.key!=='systemParameters'||action==='view'))||(resource.key==='applications'&&(action==='view'||(action==='add'&&intake)||(action==='modify'&&(intake||prepare))))||(resource.key==='cases'&&(action==='view'||(action==='modify'&&prepare)))||(resource.key==='typeClassification'&&action==='modify'&&intake)||(['users','workflow'].includes(resource.key)&&(role==='Local Admin'))||(resource.key==='systemParameters'&&role==='Local Admin'&&action==='view');
  }}
 }return result;
}
function hasPermission(data,user,resource,action,district){
 if(!PERMISSION_RESOURCES.some(r=>r.key===resource&&r.actions.includes(action)))return false;
 if(!user?.enabled||user.approvalStatus!=='Approved')return false;
 if(district&&!WpsRevamp.office(user,district))return false;
 return userRoles(user).some(id=>{
  if(['System Admin','Super Admin'].includes(id))return true;
  const role=customRole(data,id);
  if(role?.dlo&&!district)return false; // Never use a district role for unscoped access checks.
  return roleValidAt(data,id,district)&&data.permissions?.[id]?.[resource]?.[action]===true;
 });
}
function workflowMembers(data,step,key,district){
 const roles=step?.[key+'Roles']||[];
 return data.users.filter(u=>u.enabled&&u.approvalStatus==='Approved'&&(WpsRevamp.office(u,district))&&userRoles(u).some(r=>roles.includes(r)&&roleValidAt(data,r,district))&&(key!=='handlers'||hasPermission(data,u,'applications','modify',district)));
}
