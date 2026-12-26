/* AIM-79: browser-local domain rules. External services remain unconfigured. */
(function(root){
'use strict';
const roles=['Intake Officer','Case Assistant','Case Officer','Review Officer','Approving Officer','Policy Officer','Local Admin','Super Admin'];
const aliases={'System Admin':'Super Admin','DLO Admin':'Local Admin','Case Handler':'Case Officer','Case Manager':'Approving Officer'};
const grants={
 intake:['Intake Officer','Case Assistant','Case Officer'],assign:['Intake Officer','Case Officer','Local Admin','Super Admin'],
 reassignCase:['Intake Officer','Case Officer','Review Officer','Local Admin','Super Admin'],prepare:['Case Assistant','Case Officer','Local Admin','Super Admin'],classify:['Case Assistant','Case Officer'],convert:['Case Assistant','Case Officer'],
 assess:['Case Assistant','Case Officer','Review Officer','Approving Officer','Local Admin','Super Admin'],submit:['Case Officer'],endorse:['Review Officer'],approve:['Approving Officer'],
 draft:['Case Assistant','Case Officer'],issue:['Case Officer'],execute:['Case Officer'],terminate:['Case Officer','Review Officer'],audit:['Policy Officer','Local Admin','Super Admin'],
 policy:['Policy Officer','Super Admin'],admin:['Local Admin','Super Admin']
};
const copy=x=>JSON.parse(JSON.stringify(x));
const id=()=>globalThis.crypto?.randomUUID?.()||'rv-'+Date.now()+'-'+Math.random().toString(36).slice(2);
const now=()=>new Date().toISOString();
const userRoles=u=>(u?.roles||[u?.role]).map(r=>aliases[r]||r);
const enabled=u=>u?.enabled&&u.approvalStatus==='Approved';
const global=u=>userRoles(u).some(r=>['Policy Officer','Super Admin'].includes(r));
const office=(u,d)=>global(u)||(u?.dlos||[u?.dlo]).includes(d);
function refreshUser(data,u){
 u.compatibilityGrants=[];for(const role of data.customRoles||[]){if(!userRoles(u).includes(role.id))continue;const m=data.permissions[role.id]||{};
  for(const resource of ['applications','cases']){const actions=[];if(m[resource]?.modify)actions.push('prepare');if(resource==='applications'&&m.applications?.add)actions.push('intake');if(resource==='applications'&&m.typeClassification?.modify)actions.push('classify');if(resource==='applications'&&m.applications?.modify&&m.cases?.modify)actions.push('convert');if(resource==='cases'&&m.cases?.modify)actions.push('draft','assess','execute');u.compatibilityGrants.push({role:role.id,resource,dlo:role.dlo||'',actions});}
 }return u;
}
function compatible(u,action,c){return !!c&&(u.compatibilityGrants||[]).some(g=>g.resource===(c.caseId?'cases':'applications')&&(!g.dlo||g.dlo===c.dlo)&&g.actions.includes(action));}
function can(u,action,c){if(c&&['prepare','classify','assess','submit','draft','execute','assign','reassignCase'].includes(action)&&(['Completed','Rejected','Withdrawn','Cancelled'].includes(c.caseStatus)||['Rejected','Withdrawn','Cancelled'].includes(c.status)))return false;return !!enabled(u)&&(!c||(['policy','audit'].includes(action)?office(u,c.dlo):userRoles(u).includes('Super Admin')||(u.dlos||[u.dlo]).includes(c.dlo)))&&(userRoles(u).some(r=>grants[action]?.includes(r))||compatible(u,action,c)||(action==='prepare'&&userRoles(u).includes('Intake Officer')&&!c?.caseId&&c?.channel==='Paper form'&&c?.status==='Received / New'));}
function read(data,u,c){
 if(!enabled(u)||!office(u,c.dlo))return false;
 const rs=userRoles(u);if(rs.some(r=>['Policy Officer','Super Admin','Local Admin','Approving Officer'].includes(r)))return true;
 if(rs.includes('Watcher'))return true;
 const assigned=[...(c.handlers||[]),c.responsibility?.officer,c.responsibility?.approver,...(c.responsibility?.assistants||[]),...(c.responsibility?.reviewers||[])];
 return data.revamp.policy.officeRead==='all'||assigned.includes(u.id)||live(c);
}
function migrate(data){
 const fresh=!data.revamp;data.revamp ||= {version:1,policy:{officeRead:'all',longCoverageDays:14,decisionStatus:'Prototype defaults — pending LandsD confirmation'},offices:[],publications:[],jobs:[],adapters:{}};
 const rv=data.revamp;rv.policy.feeRule ||= 'strict';rv.policy.multiCaseRule ||= 'allow';
 if(!rv.offices.length)Object.keys(data.workflows).forEach((d,i)=>rv.offices.push({id:d,code:['IS','KE','ST'][i]||'D'+i,name:d,zh:['離島','九龍東','沙田'][i]||'',active:true}));
 const officeContacts={Islands:{tel:'2000 3101',post:'District Lands Officer',nameEng:'Islands District Lands Office',nameZh:'離島地政處',addrEng:'1/F, Harbour Building, 38 Pier Road, Central, Hong Kong',addrZh:'香港中環統一碼頭道38號海港政府大樓1樓',email:'islands.dlo@example.test'},'Kowloon East':{tel:'2000 3201',post:'District Lands Officer',nameEng:'Kowloon East District Lands Office',nameZh:'九龍東地政處',addrEng:'3/F, Kowloon East Government Offices, 12 Sample Street, Kowloon',addrZh:'九龍示例街12號九龍東政府合署3樓',email:'kowloon.east.dlo@example.test'},'Sha Tin':{tel:'2000 3301',post:'District Lands Officer',nameEng:'Sha Tin District Lands Office',nameZh:'沙田地政處',addrEng:'4/F, Sha Tin Government Offices, 8 Example Road, Sha Tin',addrZh:'沙田示例道8號沙田政府合署4樓',email:'shatin.dlo@example.test'}};
 rv.offices.forEach(o=>{const contact=officeContacts[o.id]||{};o.nameEng=o.nameEng||contact.nameEng||o.name||o.id;o.nameZh=o.nameZh||((!o.zh||o.zh===o.id||['離島','九龍東','沙田'].includes(o.zh))?contact.nameZh:o.zh)||contact.nameZh||'';o.addrEng=o.addrEng||contact.addrEng||'';o.addrZh=o.addrZh||contact.addrZh||'';o.email=o.email||contact.email||'';if(!o.tel)o.tel=contact.tel||'';if(!o.post||/^District Lands Officer \(/.test(o.post))o.post=contact.post||o.post||'';o.name=o.nameEng||o.name;o.zh=o.nameZh||o.zh;});
 for(const name of ['AD','B/D identity','Email OTP','CAPTCHA','iAM Smart','GIS','GDNS','SMTP','Malware scan','Shared backend'])rv.adapters[name] ||= {mode:'Unconfigured',lastResult:'No production connection'};
 if(fresh){
  data.users.forEach(u=>{u.legacyRoles=copy(u.roles||[u.role]);u.roles=userRoles(u);u.role=u.roles[0];});
  for(const [i,d] of Object.keys(data.workflows).entries()){
   for(const [suffix,role] of [['intake','Intake Officer'],['assistant','Case Assistant'],['review','Review Officer']]){
    if(data.users.some(u=>userRoles(u).includes(role)&&(u.dlos||[u.dlo]).includes(d)))continue;
    data.users.push({id:'rv-'+i+'-'+suffix,name:d+' '+role,username:(''+['is','ke','st'][i])+'.'+suffix,role,roles:[role],dlo:d,dlos:[d],enabled:true,approvalStatus:'Approved',availability:'Available',delegation:{enabled:false,target:'',from:'',to:''}});
   }
   for(const w of Object.values(data.workflows[d]))for(const s of w.steps){
    for(const key of ['handlersRoles','watchersRoles'])s[key]=(s[key]||[]).map(r=>aliases[r]||r);
    if(s.name==='Received / New')s.handlersRoles=['Intake Officer'];
    if(s.name==='Pending Approval')s.handlersRoles=['Review Officer','Approving Officer'];
   }
  }
  if(!data.users.some(u=>userRoles(u).includes('Policy Officer')))data.users.push({id:'rv-policy',name:'Policy Officer (demo)',username:'policy.officer',roles:['Policy Officer'],role:'Policy Officer',dlos:Object.keys(data.workflows),dlo:Object.keys(data.workflows)[0],enabled:true,approvalStatus:'Approved',availability:'Available',delegation:{enabled:false}});
 }
 for(const role of roles){if(fresh)data.permissions[role]={};const matrix=data.permissions[role] ||= {};for(const resource of PERMISSION_RESOURCES){const row=matrix[resource.key] ||= {};for(const action of resource.actions)if(row[action]===undefined){
  row[action]=['applications','cases'].includes(resource.key)?action==='view'||(action==='add'?canRole(role,'intake'):action==='modify'?(canRole(role,'prepare')||(resource.key==='applications'&&role==='Intake Officer')):false):resource.key==='typeClassification'?canRole(role,'classify'):['users','workflow'].includes(resource.key)?canRole(role,'admin'):role==='Super Admin'||(role==='Local Admin'&&action==='view');
 }}}
 data.users.forEach(u=>refreshUser(data,u));rv.identifierRules ||= {prefix:'WPS-',year:true,digits:6,resetYear:false};rv.caseWorkflows ||= copy(data.workflows);if(rootFlow())rootFlow().migrate(data);rv.executionWorkflows ||= {};for(const d of Object.keys(data.workflows)){rv.executionWorkflows[d] ||= {};for(const type of ['STW','TW'])rv.executionWorkflows[d][type] ||= {version:1,active:true,lead:2,targetDays:5,steps:['Ready','Awaiting signed instrument','Executed','Monitoring','Closed'].map((name,i,all)=>({category:'Execution',name,days:5,handlersRoles:['Case Officer'],watchersRoles:[],handlers:[],watchers:[],next:i<all.length-1?[all[i+1]]:[]}))};}for(const c of data.cases)initialize(data,c);
 rv.version=1;data.schemaVersion=3;return data;
}
function rootFlow(){return (typeof window!=='undefined'&&window.WpsApplicationFlow)||(typeof globalThis!=='undefined'&&globalThis.WpsApplicationFlow)||null;}
function live(c){return !!c?.caseId&&(['Approved','Approved - Offer Issued','Active','Renewal / Termination'].includes(c.status)||c.caseStatus==='Active'||c.caseStatus==='Completed'&&c.status==='Closed');}
function canRole(role,action){return grants[action]?.includes(role)||false;}
function eligible(data,d,role){return data.users.filter(u=>enabled(u)&&office(u,d)&&userRoles(u).includes(role));}
function actsFor(data,u,principal,c){
 if(!enabled(u)||!principal||!office(u,c.dlo))return false;if(u.id===principal)return true;
 const owner=data.users.find(x=>x.id===principal),d=owner?.delegation,t=today();
 return !!enabled(owner)&&!!d?.enabled&&((Date.parse(d.to)-Date.parse(d.from))/86400000<=data.revamp.policy.longCoverageDays||d.adminApproved===true)&&d.target===u.id&&d.from<=t&&d.to>=t&&userRoles(owner).some(role=>userRoles(u).includes(role))&&(owner.dlos||[owner.dlo]).includes(c.dlo)&&(u.dlos||[u.dlo]).includes(c.dlo);
}
function initialize(data,c){
 if(!c.recordVersion)c.recordVersion=1;if(!c.workflowSnapshot)c.workflowSnapshot=copy((c.caseId?data.revamp.caseWorkflows:data.workflows)?.[c.dlo]?.[c.type]||data.workflows[c.dlo][c.type]);
 c.docs ||= [];c.docs.forEach(d=>{d.id ||= id();d.version ||= 1;});
 if(!c.responsibility){const first=r=>eligible(data,c.dlo,r)[0]?.id||'';c.responsibility={officer:(c.handlers||[]).find(id=>eligible(data,c.dlo,'Case Officer').some(u=>u.id===id))||first('Case Officer'),approver:first('Approving Officer'),assistants:[],reviewers:[],segments:[]};const last=data.revamp.lastAssistant?.[c.responsibility.officer];if(last&&eligible(data,c.dlo,'Case Assistant').some(u=>u.id===last))c.responsibility.assistants=[last];}
 c.feeAssessments ||= [];c.packages ||= [];c.transfers ||= [];c.majorSteps ||= {};c.reviewEvents ||= [];c.initialSettlement ||= {accepted:false,waiver:false,registration:false,deposit:false,evidence:''};
 for(const fee of c.feeAssessments)normalizeAssessment(c,fee);
 return c;
}
function calendar(date,days){if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isInteger(Number(days))||Number(days)<0)throw Error('Enter a valid date and non-negative calendar days.');const d=new Date(date+'T00:00:00Z');if(isNaN(+d)||d.toISOString().slice(0,10)!==date)throw Error('Invalid calendar date.');d.setUTCDate(d.getUTCDate()+Number(days));return d.toISOString().slice(0,10);}
function today(){return new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Hong_Kong'});}
function calendarDiff(due){return due?Math.round((Date.parse(due+'T00:00:00Z')-Date.parse(today()+'T00:00:00Z'))/86400000):NaN;}
function latest(c){return Object.values(c.majorSteps||{}).sort((a,b)=>a.at.localeCompare(b.at)).at(-1)?.at||'Not recorded';}
function money(v){if(!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(String(v)))throw Error('Enter a non-negative amount with at most two decimal places.');const n=Math.round(Number(v)*100);if(!Number.isSafeInteger(n))throw Error('Amount is too large.');return n;}
function touch(c,step,actor){c.recordVersion++;c.majorSteps[step]={at:now(),by:actor.id,version:c.recordVersion};}
function registerDocument(c,file){
 const family=file.documentFamily||[file.sourceType||'DLO upload',file.type||'General',file.name.toLowerCase()].join('/');const previous=c.docs.filter(d=>(d.documentFamily||[d.sourceType||'DLO upload',d.type||'General',d.name.toLowerCase()].join('/'))===family).at(-1);
 const doc={...file,documentFamily:family,id:file.id||id(),version:(previous?.version||0)+1,previousVersionId:previous?.id||'',scanState:'Pending demo scan',verified:false,receivedAt:file.receivedAt||now(),enteredAt:now()};c.docs.push(doc);const p=c.packages.at(-1);if(p?.state!=='Approved'||p.snapshot.documents.some(d=>d.id===doc.previousVersionId))invalidate(c,'Document version added');return doc;
}
function assign(data,u,c,value){
 if(!can(u,'assign',c))throw Error('Assignment permission is required.');
 const fieldRoles={officer:'Case Officer',approver:'Approving Officer',assistants:'Case Assistant',reviewers:'Review Officer'};
 for(const [k,r] of Object.entries(fieldRoles)){const ids=Array.isArray(value[k])?value[k]:[value[k]];if((['officer','approver'].includes(k)&&!ids[0])||new Set(ids).size!==ids.length||ids.some(id=>!eligible(data,c.dlo,r).some(x=>x.id===id)))throw Error('Select eligible same-office '+r+' members.');}
 if(value.officer===value.approver||value.reviewers.includes(value.approver)||value.reviewers.includes(value.officer))throw Error('Officer, reviewers and approver must be separate people.');
 const previous=c.responsibility;c.responsibility={...copy(value),segments:previous.segments||[]};c.handlers=[value.officer];
 data.revamp.lastAssistant ||= {};data.revamp.lastAssistant[value.officer]=value.assistants[0]||'';invalidate(c,'Responsibilities changed');touch(c,'Assignment',u);
}
function invalidate(c,reason,documentId){const p=c.packages.at(-1);if(documentId&&p?.state==='Approved'&&!p.snapshot.documents.some(d=>d.id===documentId))return;if(p&&['Submitted','Approved'].includes(p.state)){p.state='Superseded';p.supersededAt=now();p.reason=reason;}}
function transfer(data,u,c,to,reason,newReference){
 if(!(can(u,'assign',c)||(c.caseId&&can(u,'reassignCase',c)))||['Rejected','Withdrawn','Cancelled'].includes(c.status)||c.caseStatus==='Completed')throw Error('Only an authorised application transfer is permitted.');
 if(!reason?.trim()||to===c.dlo||!data.revamp.offices.some(d=>d.id===to&&d.active))throw Error('Select another active DLO and enter a transfer reason.');
 const w=(c.caseId?data.revamp.caseWorkflows:data.workflows)[to]?.[c.type],step=w?.steps.find(s=>s.name===c.status),intake=eligible(data,to,c.caseId?'Case Officer':'Intake Officer');if(c.caseId&&(!newReference||data.cases.some(x=>x.caseId===newReference)))throw Error('Allocate a unique destination Case ID before transfer.');
 if(!step||!intake.length)throw Error('The destination needs a compatible workflow and an eligible Intake Officer.');
 const old=c.dlo,at=now(),previous=copy(c.responsibility);if(c.caseId){c.referenceAliases ||= [];c.referenceAliases.push({reference:c.caseId,dlo:old,closedAt:at});c.caseId=newReference;c.ref=newReference;}c.transfers.push({id:id(),from:old,to,reason:reason.trim(),by:u.id,at,closedHandlers:copy(c.handlers),previousResponsibility:previous});
 c.dlo=to;c.previous=[];c.handlers=intake.map(x=>x.id);delete c.responsibility;initialize(data,c);c.responsibility.segments=[...(previous.segments||[]),{office:old,closedAt:at,reason:reason.trim()}];
 data.inbox.filter(n=>n.caseId===c.id&&!n.closedAt).forEach(n=>{n.closedAt=at;n.readAt||=at;n.text+=' (Handling closed: transferred to '+to+')';});
 for(const user of intake)data.inbox.unshift({id:id(),caseId:c.id,userId:user.id,text:'Transferred from '+old+': '+reason.trim(),at,readAt:null});
 c.assignedBy=u.id;c.workflowSnapshot=copy(w);invalidate(c,'Office transfer');touch(c,'DLO transfer',u);return old;
}
const FEE_METHODS=['Standard Rate','Comparison','Other'];
const FEE_TYPES=['initial','periodic review','renewal','termination settlement'];
const FEE_RATE_TABLE={version:'WPS-RATE-2026',unit:'HKD per square metre per year',rates:{STW:12.5,TW:18}};
const FEE_DIFF_THRESHOLD=100;
function offerIssued(c){return (c.execution?.letters||[]).some(l=>l.kind==='Basic terms offer'&&l.issuedAt);}
function referenceFee(v){
 const area=Number(v?.area);if(!Number.isFinite(area)||area<=0||!v?.periodFrom||!v?.periodTo||v.periodTo<v.periodFrom)return null;
 const raw=v.method==='Comparison'?v.concludedRate:v.rate;if(raw===''||raw==null)return null;const rate=Number(raw);if(!Number.isFinite(rate)||rate<0)return null;
 const days=Math.round((Date.parse(v.periodTo+'T00:00:00Z')-Date.parse(v.periodFrom+'T00:00:00Z'))/86400000)+1;
 if(!Number.isFinite(days)||days<=0)return null;
 return Math.round(area*rate*(days/365)*100);
}
function feeMaterial(f){if(!f)return null;const {status,reviewer,reviewedAt,approver,approvedAt,offerLetterId,demandNoteId,...rest}=f;return rest;}
function comparisonReady(f){
 const cases=f?.referenceCases||[],refs=f?.references||[];
 if(!cases.length&&!refs.length&&!String(f?.comparables||'').trim())return 'Record at least one reference case or other reference for the Comparison method.';
 if(refs.some(item=>!String(item.source||'').trim()))return 'Record the source of information for each other reference.';
 return '';
}
function feeMoney(cents){return cents==null?'Not recorded':'HKD '+(Number(cents)/100).toFixed(2);}
function suggestedAmount(f){if(!f)return null;if(f.suggestedAmount!=null)return f.suggestedAmount;if(f.referenceAmount!=null)return f.referenceAmount;return null;}
function finalAmount(f){if(!f)return null;if(f.finalAmount!=null)return f.finalAmount;return null;}
function recordedWaiver(f){const final=finalAmount(f);if(final!=null)return final;const suggested=suggestedAmount(f);if(suggested!=null)return suggested;return f?.assessedAmount??f?.components?.waiver??null;}
function canRecordFinal(u,c){return !!enabled(u)&&!!c?.caseId&&office(u,c.dlo)&&userRoles(u).some(r=>['Review Officer','Approving Officer'].includes(r))&&!['Completed','Rejected','Withdrawn','Cancelled'].includes(c.caseStatus)&&!['Rejected','Withdrawn','Cancelled'].includes(c.status);}
function normalizeAssessment(c,f){
 if(!f)return f;
 if(f.suggestedAmount==null&&f.referenceAmount!=null)f.suggestedAmount=f.referenceAmount;
 if(f.finalAmount==null&&f.assessedAmount!=null&&(f.finalAt||['approved','endorsed'].includes(f.status)||live(c)||offerIssued(c))){
  f.finalAmount=f.assessedAmount;
  f.finalReason=f.finalReason||f.differenceNote||'';
  f.finalAt=f.finalAt||f.approvedAt||f.at||'';
 }
 return f;
}
function feeReady(c){
 const f=c.feeAssessments?.at(-1);if(!f)return 'Record a fee assessment first.';
 if(!FEE_METHODS.includes(f.method))return 'Record a fee assessment using Standard Rate, Comparison, or Other.';
 if(!f.periodFrom||!f.periodTo)return 'Record the effective period.';
 if(!(c.valuationNotes||[]).some(n=>n.assessmentId===f.id))return 'Generate and attach the Fee Valuation Note for this assessment.';
 if(['Comparison','Other'].includes(f.method)&&!String(f.reason||'').trim())return 'Record the justification for the '+f.method+' method.';
 if(f.method==='Other'&&!(f.documents||[]).length)return 'Attach at least one supporting document for the Other method.';
 if(f.method==='Comparison'){const missing=comparisonReady(f);if(missing)return missing;}
 if(f.method==='Comparison'&&!String(f.rvdReference||'').trim()&&!(f.documents||[]).some(d=>d.kind==='RVD reference'))return 'Attach the RVD fee reference for the Comparison method.';
 if(finalAmount(f)==null)return 'Record the senior officer final valuation.';
 if((suggestedAmount(f)==null||suggestedAmount(f)!==finalAmount(f))&&!String(f.finalReason||'').trim()&&!f.finalDocument)return 'Record a reason or supporting document for the final valuation.';
 return '';
}
function valuationNoteLines(c,row,part){
 const suggested=suggestedAmount(row),final=finalAmount(row);
 const head=['Fee Valuation Note','Unsigned demonstration note. This is not an official valuation.','Case: '+(c.caseId||c.id),'Applicant: '+(c.applicant||''),'Lot: '+(c.lot||''),'Assessment version: '+row.version,'Assessment type: '+row.assessmentType,'Method: '+row.method];
 if(part==='appendix')return ['Fee Valuation Note appendix','Case: '+(c.caseId||c.id),'Assessment version: '+row.version,'Lot area (m²): '+row.area,'Use type: '+row.useType,'Waiver period: '+row.periodFrom+' to '+row.periodTo,'Rate applied: '+(row.concludedRate??row.rate??'—'),'Rate table version: '+(row.rateTableVersion||'—'),'Reference cases: '+((row.referenceCases||[]).map(item=>item.caseId).join(', ')||'—'),'Other references: '+((row.references||[]).map(item=>[item.source,item.link,item.name,item.description].filter(Boolean).join(' · ')).join('; ')||row.comparables||'—'),'Adjustments: '+(row.adjustments||'—'),'Concluded rate: '+(row.concludedRate||'—'),'RVD reference: '+(row.rvdReference||'—'),'Suggested fee (HKD): '+(suggested==null?'Not calculated':(suggested/100).toFixed(2)),'Final fee (HKD): '+(final==null?'Not recorded':(final/100).toFixed(2)),'Final valuation reason: '+(row.finalReason||'None'),'Final supporting document: '+(row.finalDocument?.name||'None')+(row.finalDocument?.description?' · '+row.finalDocument.description:''),'Payment schedule: '+row.schedule,...(row.documents||[]).map(d=>d.kind+': '+d.name+(d.description?' · '+d.description:''))];
 return [...head,'Reason: '+(row.reason||'—'),'Basis: '+(row.basis||'—'),'Suggested fee: '+feeMoney(suggested)+' (reference only)','Final fee: '+feeMoney(final),'Effective period: '+row.periodFrom+' to '+row.periodTo,'Assessor: '+(row.by||''),'Final valuation: '+(row.finalBy||'Not recorded'),'Status: '+(final==null?'Suggested':(row.status||'Final recorded')),'The WPS calculation is a reference only. The final valuation is recorded by a senior officer.'];
}
function seniorFeeRank(u){return userRoles(u).some(r=>['Review Officer','Approving Officer'].includes(r));}
function writeValuationNote(c,row,u){
 c.valuationNotes ||= [];
 const note={id:id(),assessmentId:row.id,assessmentVersion:row.version,method:row.method,note:valuationNoteLines(c,row,'body').join('\n'),body:valuationNoteLines(c,row,'body'),appendixLines:valuationNoteLines(c,row,'appendix'),generated:true,by:u.id,at:now()};
 c.valuationNotes.push(note);row.valuationNoteId=note.id;return note;
}
function assess(u,c,v){
 if(!can(u,'assess',c)||!c.caseId)throw Error('Fee assessment permission on a case is required.');
 const locked=offerIssued(c),type=v.assessmentType||(locked?'periodic review':'initial');
 if(!FEE_TYPES.includes(type))throw Error('Select the assessment type.');
 if(locked&&type==='initial')throw Error('The issued assessment is locked. Record a new fee review, renewal, or termination settlement version.');
 if(!locked&&c.packages.at(-1)?.state==='Submitted')throw Error('Return or decide the submitted package before recording a new assessment version.');
 if(!FEE_METHODS.includes(v.method))throw Error('Select Standard Rate, Comparison, or Other.');
 if(['Comparison','Other'].includes(v.method)&&!String(v.reason||'').trim())throw Error('Record the reason for the '+v.method+' method.');
 if(!String(v.basis||'').trim())throw Error('Record the fee basis and evidence reference.');
 const area=Number(v.area||c.area);if(!Number.isFinite(area)||area<=0)throw Error('Enter the lot area.');
 calendar(v.periodFrom,0);calendar(v.periodTo,0);if(v.periodTo<v.periodFrom)throw Error('The waiver period end must not precede the start.');
 const useType=String(v.useType||c.use||'').trim();if(!useType)throw Error('Enter the use type.');
 let rate=v.rate,rateTableVersion=String(v.rateTableVersion||'').trim();
 if(v.method==='Standard Rate'){if(rate===''||rate==null)rate=String(FEE_RATE_TABLE.rates[c.type]??'');rateTableVersion=rateTableVersion||FEE_RATE_TABLE.version;if(rate===''||!Number.isFinite(Number(rate))||Number(rate)<0)throw Error('Enter the standard rate.');if(!rateTableVersion)throw Error('Record the rate table version.');}
 if(v.method==='Other'&&rate!==''&&rate!=null&&(!Number.isFinite(Number(rate))||Number(rate)<0))throw Error('Enter the rate applied.');
 const referenceCases=v.method==='Comparison'?(v.referenceCases||[]).map(item=>({id:String(item.id||''),caseId:String(item.caseId||'').slice(0,80),applicant:String(item.applicant||'').slice(0,160),lot:String(item.lot||'').slice(0,200),dlo:String(item.dlo||'').slice(0,80),source:String(item.source||'').slice(0,40)})).filter(item=>item.id&&item.caseId):[];
 const references=v.method==='Comparison'?(v.references||[]).map(item=>({id:item.id||id(),source:String(item.source||'').trim().slice(0,300),link:String(item.link||'').trim().slice(0,500),name:String(item.name||'').slice(0,160),content:item.content||'',description:String(item.description||'').trim().slice(0,300)})):[];
 if(v.method==='Comparison'){
  if(!Number.isFinite(Number(v.concludedRate))||Number(v.concludedRate)<0)throw Error('Record the concluded rate.');
  if(!referenceCases.length&&!references.length)throw Error('Record at least one reference case or other reference.');
  if(references.some(item=>!item.source))throw Error('Record the source of information for each other reference.');
  if(references.some(item=>item.link&&!/^https?:\/\/\S+$/i.test(item.link)))throw Error('Enter each reference link as a full http or https address.');
  if(references.some(item=>item.name&&!item.content))throw Error('Each reference file needs its contents.');
 }
 const referenceFiles=[];
 const savedReferences=references.map(item=>{
  let documentId='';
  if(item.name&&item.content){const doc={id:id(),kind:'Comparison reference',name:item.name,content:item.content,description:String(item.description||'').trim().slice(0,300)};referenceFiles.push(doc);documentId=doc.id;}
  return {id:item.id,source:item.source,link:item.link,name:item.name,documentId,description:String(item.description||'').trim().slice(0,300)};
 });
 const methodDocs={ 'Standard Rate':['Rate table extract','Applicant fee submission','Supporting document'], Comparison:['RVD reference'], Other:['Applicant fee submission','Supporting document'] }[v.method]||[];
 const documents=[...(v.documents||[]).filter(d=>methodDocs.includes(d.kind||'Supporting document')),...referenceFiles].map(d=>({id:d.id||id(),kind:String(d.kind||'Supporting document').slice(0,60),name:String(d.name||'').slice(0,160),content:d.content,description:String(d.description||'').trim().slice(0,300)}));
 if(documents.some(d=>!d.name||typeof d.content!=='string'))throw Error('Each supporting document needs a file.');
 if(v.method==='Other'&&!documents.length)throw Error('Attach at least one supporting document for the Other method.');
 if(v.method==='Comparison'&&!String(v.rvdReference||'').trim()&&!documents.some(d=>d.kind==='RVD reference'))throw Error('Attach the RVD fee reference for the Comparison method.');
 const comparables=v.method==='Comparison'?[referenceCases.map(item=>item.caseId).join(', '),savedReferences.map(item=>[item.source,item.link,item.name].filter(Boolean).join(' · ')).join('; ')].filter(Boolean).join(' | '):'';
 const referenceAmount=referenceFee({...v,area,rate}),suggested=referenceAmount;
 const components={};for(const k of ['administrative','waiver','registration','deposit','other'])components[k]=k==='waiver'?(suggested??0):money(v[k]||0);
 const fields={assessmentType:type,method:v.method,reason:v.method==='Standard Rate'?'':String(v.reason||'').trim(),basis:v.basis.trim(),area,useType,periodFrom:v.periodFrom,periodTo:v.periodTo,rate:v.method==='Comparison'?null:(rate===''||rate==null?null:Number(rate)),rateTableVersion:v.method==='Standard Rate'?rateTableVersion:'',comparables,referenceCases,references:savedReferences,adjustments:v.method==='Comparison'?String(v.adjustments||'').trim():'',concludedRate:v.method==='Comparison'?Number(v.concludedRate):null,rvdReference:v.method==='Comparison'?String(v.rvdReference||'').trim():'',referenceAmount,suggestedAmount:suggested,finalAmount:null,finalReason:'',finalDocument:null,finalBy:'',finalAt:'',assessedAmount:null,differenceNote:'',currency:'HKD',schedule:v.schedule==='recurring'?'recurring':'lump sum',components,total:Object.values(components).reduce((a,b)=>a+b,0),documents,status:'draft',by:u.id,at:now(),reviewer:'',approver:'',reviewedAt:'',approvedAt:''};
 const current=c.feeAssessments.at(-1);
 const revise=!!(current&&current.status!=='superseded'&&finalAmount(current)==null&&(!locked||current.assessmentType!=='initial'));
 let row;
 if(revise){
  row=current;
  Object.assign(row,fields,{id:row.id,version:row.version,caseId:row.caseId||c.caseId,offerLetterId:row.offerLetterId||'',demandNoteId:row.demandNoteId||'',overwrites:row.overwrites||[]});
 }else{
  const previous=c.feeAssessments.at(-1);if(previous&&previous.status!=='superseded')previous.status='superseded';
  const kept=c.feeAssessments.map(f=>({id:f.id,version:f.version,method:f.method,basis:f.basis,suggestedAmount:f.suggestedAmount,finalAmount:f.finalAmount,by:f.by,at:f.at,documents:JSON.stringify(f.documents||[])}));
  row={id:id(),version:c.feeAssessments.length+1,caseId:c.caseId,...fields,offerLetterId:'',demandNoteId:''};
  c.feeAssessments.push(row);
  if(kept.some((f,i)=>f.id!==c.feeAssessments[i].id||f.version!==c.feeAssessments[i].version||f.method!==c.feeAssessments[i].method||f.basis!==c.feeAssessments[i].basis||f.suggestedAmount!==c.feeAssessments[i].suggestedAmount||f.finalAmount!==c.feeAssessments[i].finalAmount||f.by!==c.feeAssessments[i].by||f.at!==c.feeAssessments[i].at||f.documents!==JSON.stringify(c.feeAssessments[i].documents||[])))throw Error('An earlier fee assessment version cannot be overwritten.');
 }
 writeValuationNote(c,row,u);
 if(!locked)invalidate(c,revise?'Suggested valuation revised':'Suggested valuation saved');touch(c,revise?'Suggested valuation revised':'Suggested valuation saved',u);return row;
}
function recordFinalValuation(u,c,v){
 if(!canRecordFinal(u,c))throw Error('A Review Officer or Approving Officer records the final valuation.');
 if(c.packages.at(-1)?.state==='Submitted')throw Error('Return or decide the submitted package before recording the final valuation.');
 const row=c.feeAssessments?.at(-1);if(!row||row.status==='superseded')throw Error('Save a suggested valuation first.');
 if(offerIssued(c)&&finalAmount(row)!=null)throw Error('The issued final valuation is locked. Save a new fee review version first.');
 const amount=money(v.amount),reason=String(v.reason||'').trim(),document=v.document||null;
 if(document&&(!document.name||typeof document.content!=='string'))throw Error('The supporting document needs a file.');
 const suggested=suggestedAmount(row);
 if((suggested==null||suggested!==amount)&&!reason&&!document)throw Error('Record a reason or attach a supporting document for the final valuation.');
 const components={...(row.components||{}),waiver:amount};
 row.finalAmount=amount;row.assessedAmount=amount;row.finalReason=reason;row.finalDocument=document?{id:document.id||id(),kind:'Senior supporting document',name:String(document.name).slice(0,160),content:document.content,description:String(document.description||'').trim().slice(0,300)}:null;row.finalBy=u.id;row.finalAt=now();row.components=components;row.total=Object.values(components).reduce((sum,value)=>sum+(Number(value)||0),0);row.differenceNote=reason;row.status=row.status==='superseded'?'superseded':'draft';
 if(row.finalDocument&&!(row.documents||[]).some(item=>item.id===row.finalDocument.id)){row.documents=[...(row.documents||[]),row.finalDocument];}
 writeValuationNote(c,row,u);
 if(!offerIssued(c))invalidate(c,'Final valuation recorded');touch(c,'Final valuation recorded',u);return row;
}
function reviewAssessment(data,u,c,decision,note){
 if(!offerIssued(c))throw Error('Use the approval package until the offer is issued.');
 const f=c.feeAssessments.at(-1);if(!f||f.assessmentType==='initial'||f.status==='superseded')throw Error('Record a current fee review assessment first.');
 if(!note?.trim())throw Error('Enter a decision note.');
 const ready=feeReady(c);if(ready)throw Error(ready);
 if(decision==='Endorse'){
  if(f.status!=='draft'||!can(u,'endorse',c)||!c.responsibility.reviewers.some(id=>actsFor(data,u,id,c)))throw Error('The nominated Review Officer must endorse this fee review.');
  f.status='endorsed';f.reviewer=u.id;f.reviewedAt=now();
 }else if(decision==='Approve'){
  if(!can(u,'approve',c)||!actsFor(data,u,c.responsibility.approver,c))throw Error('The nominated Approving Officer must approve this fee review.');
  if(c.responsibility.reviewers.length&&f.status!=='endorsed')throw Error('Review Officer endorsement is required before approval.');
  if(!['draft','endorsed'].includes(f.status))throw Error('This assessment is not awaiting approval.');
  f.status='approved';f.approver=u.id;f.approvedAt=now();
 }else throw Error('Select endorsement or approval.');
 touch(c,'Fee assessment '+decision,u);return f;
}
function linkFeeDocument(c,kind,recordId){const f=[...(c.feeAssessments||[])].reverse().find(x=>x.status!=='superseded')||c.feeAssessments?.at(-1);if(!f||!recordId)return;if(kind==='offer'&&!f.offerLetterId)f.offerLetterId=recordId;if(kind==='demand'&&!f.demandNoteId)f.demandNoteId=recordId;syncFeeMaterial(c);}
function syncFeeMaterial(c){const p=c.packages.at(-1);if(p&&['Submitted','Approved'].includes(p.state)){p.snapshot.fee=copy(c.feeAssessments.find(x=>x.id===p.snapshot.fee?.id)||c.feeAssessments.at(-1));p.material=material(c);}}
function material(c,all=false){const p=c.packages.at(-1),docs=!all&&p?.state==='Approved'?c.docs.filter(d=>p.snapshot.documents.some(x=>x.id===d.id)):c.docs;return JSON.stringify({type:c.type,application:c.application,applicant:c.applicant,lot:c.lot,use:c.use,area:c.area,conditions:c.active.conditions,fee:c.feeAssessments.at(-1),docs:docs.map(d=>({id:d.id,name:d.name,content:d.content,verified:d.verified,scan:d.scanState})),consultations:c.consultations,responsibility:c.responsibility});}
function submit(data,u,c){
 if(!can(u,'submit',c)||!actsFor(data,u,c.responsibility.officer,c))throw Error('The nominated Case Officer or eligible active delegate must submit the package.');
 if(c.status!=='Pending Approval')throw Error('Complete processing up to Pending Approval first.');
 const feeError=feeReady(c);if(feeError)throw Error(feeError);
 if(c.bdConsultationRequired&&!(c.bdConsultationWaived&&String(c.bdConsultationWaiver||'').trim())&&!((c.consultations||[]).length&&c.consultations.every(t=>t.replies?.length||t.closedReason)))throw Error('B/D consultation is required before approval.');
 if(c.consultations?.some(t=>!t.replies?.length&&!t.closedReason))throw Error('Resolve consultation requests or record an explicit closure reason.');
 if(!c.docs.length||c.docs.some(d=>!d.verified||d.scanState!=='Demo clean'))throw Error('Verify all package documents using the labelled demo scan before submission.');
 const r=c.responsibility;for(const [k,role] of [['officer','Case Officer'],['approver','Approving Officer']])if(!eligible(data,c.dlo,role).some(x=>x.id===r[k]))throw Error('Assign eligible officer and approver.');
 if(r.officer===r.approver||r.reviewers.includes(r.officer)||r.reviewers.includes(r.approver)||new Set(r.reviewers).size!==r.reviewers.length||r.reviewers.some(id=>!eligible(data,c.dlo,'Review Officer').some(x=>x.id===id)))throw Error('Assign separate eligible reviewers and approver.');
 if(c.packages.at(-1)?.state==='Submitted')throw Error('A package is already under review.');
 const p={id:id(),version:c.packages.length+1,state:'Submitted',by:u.id,at:now(),material:material(c,true),snapshot:copy({application:c.application,fee:c.feeAssessments.at(-1),documents:c.docs,responsibility:c.responsibility}),reviews:[],next:0};c.packages.push(p);c.handlers=[r.reviewers[0]||r.approver];touch(c,'Submitted for approval',u);return p;
}
function decide(data,u,c,decision,note){
 const p=c.packages.at(-1);if(!p||p.state!=='Submitted'||p.material!==material(c))throw Error('The submitted package changed. Resubmit a fresh version.');
 if(!note?.trim())throw Error('Enter a decision and evidence note.');
 const r=c.responsibility,reviewer=r.reviewers[p.next];
 if(reviewer){if(!can(u,'endorse',c)||!actsFor(data,u,reviewer,c)||!['Endorse','Return'].includes(decision))throw Error('Only the next nominated reviewer or active eligible delegate may endorse or return.');}
 else if(!can(u,'approve',c)||!actsFor(data,u,r.approver,c)||!['Approve','Return','Reject'].includes(decision))throw Error('Only the nominated Approving Officer or active eligible delegate may decide.');
 if(['Approve','Endorse'].includes(decision)&&(u.id===p.by||u.id===r.officer))throw Error('A package preparer cannot endorse or approve their own submission.');
 p.reviews.push({by:u.id,onBehalfOf:u.id===(reviewer||r.approver)?null:reviewer||r.approver,decision,note:note.trim(),at:now()});
 const fee=c.feeAssessments.find(x=>x.id===p.snapshot.fee?.id)||c.feeAssessments.at(-1);
 if(fee&&decision==='Endorse'){fee.status='endorsed';fee.reviewer=u.id;fee.reviewedAt=now();}
 if(fee&&decision==='Approve'){fee.status='approved';fee.approver=u.id;fee.approvedAt=now();}
 if(fee&&decision==='Return')fee.status='draft';
 if(decision==='Endorse'){p.next++;c.handlers=[r.reviewers[p.next]||r.approver];}
 else {p.state=decision==='Approve'?'Approved':decision==='Return'?'Returned':'Rejected';p.decidedAt=now();c.handlers=[r.officer];}
 if(fee)syncFeeMaterial(c);
 touch(c,'Review: '+decision,u);return p;
}
function approved(c){const p=c.packages.at(-1);return !!p&&p.state==='Approved'&&p.material===material(c);}
function requestFeeException(data,u,c,reason){
 if(data.revamp.policy.feeRule!=='reasoned-exception'||c.caseId||!can(u,'prepare',c)||!reason?.trim())throw Error('Select the reasoned-exception prototype policy and record the exception basis.');
 c.feeException={state:'Requested',reason:reason.trim(),by:u.id,at:now(),policy:'reasoned-exception'};touch(c,'Fee exception requested',u);
}
function decideFeeException(data,u,c,yes,note){
 const v=c.feeException;if(!v||v.state!=='Requested'||!can(u,'approve',c)||!actsFor(data,u,c.responsibility.approver,c)||v.by===u.id||!note?.trim())throw Error('The separate assigned Approving Officer must decide the fee exception.');
 Object.assign(v,{state:yes?'Approved':'Rejected',decisionBy:u.id,decisionAt:now(),decisionNote:note.trim()});touch(c,'Fee exception decision',u);
}
function proposeRate(u,c,value){
 if(!can(u,'assess',c)||!live(c))throw Error('An approved case and fee assessment permission are required.');
 calendar(value.effectiveFrom,0);if(!value.basis?.trim())throw Error('Record the revised fee basis.');
 c.rateReviews ||= [];const v={id:id(),version:c.rateReviews.length+1,state:'Requested',waiver:money(value.waiver),deposit:money(value.deposit),effectiveFrom:value.effectiveFrom,basis:value.basis.trim(),by:u.id,at:now()};c.rateReviews.push(v);touch(c,'Fee review requested',u);return v;
}
function decideRate(data,u,c,v,approve,note){
 if(!can(u,'approve',c)||!actsFor(data,u,c.responsibility.approver,c)||v.by===u.id||!c.rateReviews?.includes(v)||v.state!=='Requested'||!note?.trim())throw Error('The separate assigned Approving Officer must decide with a reason.');
 Object.assign(v,{state:approve?'Approved — awaiting acceptance':'Rejected',decisionBy:u.id,decisionAt:now(),decisionNote:note.trim()});touch(c,'Fee review decision',u);
}
function acceptRate(u,c,v,evidence){
 if(!can(u,'prepare',c)||v.state!=='Approved — awaiting acceptance'||!c.rateReviews?.includes(v)||!evidence?.trim())throw Error('Record applicant acceptance evidence for an approved fee revision.');
 v.state='Accepted';v.acceptance={evidence:evidence.trim(),by:u.id,at:now()};touch(c,'Revised fee accepted',u);
}
function library(data,u){const approvedOn=c=>{const hit=(c.history||[]).find(h=>/approved/i.test(h.text||'')),raw=String(c.approvedAt||hit?.time||'');if(/^\d{4}-\d{2}-\d{2}/.test(raw))return raw.slice(0,10);const m=raw.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):(c.received||'—');};return enabled(u)?data.cases.filter(c=>c.caseId&&live(c)).map(c=>{const form=c.application?.lao002||{},office=data.revamp.offices.find(o=>o.id===c.dlo)||{},officer=data.users.find(x=>x.id===(c.responsibility?.officer||(c.handlers||[])[0])),use=form.proposedUseOther||form.proposedUse||c.use||'—',lot=form.lotNo||c.lot||'',address=[form.propertyAddress1,form.propertyAddress2].filter(Boolean).join(', ')||c.address||'',fee=c.feeAssessments?.at(-1);return {caseId:c.caseId,previousCaseIds:[...(c.previousCaseIds||[])],dlo:c.dlo,type:c.type,status:c.caseStatus,use,user:c.applicant||'—',lot,address,lotLine:[lot,address].filter(Boolean).join(', ')||'—',officer:officer?.name||'—',tel:office.tel||'—',post:office.post||'—',approved:approvedOn(c),feeLine:fee?'Fee v'+fee.version+' · '+(finalAmount(fee)==null?'Suggested':'Final')+' · '+feeMoney(recordedWaiver(fee)):'No fee assessment',feeVersions:(c.feeAssessments||[]).map(f=>'v'+f.version+' · '+(f.assessmentType||'assessment')+' · '+(f.method||'legacy')+' · '+(f.status||'recorded'))};}):[];}
function adapter(data,name,input){const entry=data.revamp.adapters[name];if(!entry||entry.mode!=='Demo')return {ok:false,mode:'Unconfigured',error:'Production adapter is not configured.'};return {ok:input==='success',mode:'Demo',result:input==='success'?'Deterministic demo success':'Deterministic demo failure'};}
function validateExecutionFlow(data,w,district){
 const required=['Ready','Awaiting signed instrument','Executed','Monitoring','Closed'],names=w.steps.map(s=>s.name);
 if(required.some(n=>!names.includes(n))||new Set(names).size!==names.length||names.some(n=>!n.trim()))throw Error('Keep unique named core execution states.');
 for(const s of w.steps){if(!Number.isInteger(Number(s.days))||s.days<0||s.days>36500)throw Error('Use a non-negative calendar-day target.');if(s.next.some(n=>!names.includes(n)))throw Error('An execution transition references a missing state.');if(s.next.some(n=>required.indexOf(s.name)>=0&&required.indexOf(n)>required.indexOf(s.name)+1))throw Error('Do not bypass required execution states.');if(s.name!=='Closed'&&!data.users.some(u=>enabled(u)&&office(u,district)&&can(u,'execute',{dlo:district})&&userRoles(u).some(r=>s.handlersRoles.includes(r))))throw Error('Each active execution step needs an eligible handler role.');}
 const seen=new Set(),visit=n=>{if(seen.has(n))return;seen.add(n);w.steps.find(s=>s.name===n).next.forEach(visit);};visit('Ready');if(!seen.has('Closed'))throw Error('Connect Ready to Closed before activation.');return true;
}
function executionStep(data,u,c,to,note){
 if(!can(u,'execute',c)||!live(c)||c.caseStatus==='Completed')throw Error('An active approved case and Case Officer role are required.');
 const e=c.execution||{letters:[],demands:[],events:[],reminderDays:30};
 const route=e.route|| {state:'Ready',workflow:copy(data.revamp.executionWorkflows[c.dlo][c.type]),history:[]};const r=route,s=r.workflow.steps.find(s=>s.name===r.state);
 if(!s?.next.includes(to)||!userRoles(u).some(role=>s.handlersRoles.includes(role))||!note?.trim())throw Error('Select an allowed route with an eligible handler and outcome note.');
 if(['Executed','Monitoring'].includes(to)&&!e.executionEvidence?.length)throw Error('Complete signed instrument, acceptance/payment and execution evidence first.');
 if(to==='Closed')throw Error('Closure requires the separate lifecycle request and approval process.');
 c.execution=e;e.route=r;const at=now();r.history.push({from:r.state,to,note:note.trim(),by:u.id,at});r.state=to;r.due=calendar(at.slice(0,10),Number(r.workflow.steps.find(s=>s.name===to).days));touch(c,'Execution route: '+to,u);return r;
}
const api={roles,aliases,grants,copy,id,now,userRoles,enabled,global,office,refreshUser,can,read,migrate,initialize,eligible,actsFor,calendar,today,calendarDiff,latest,money,touch,registerDocument,assign,invalidate,transfer,assess,recordFinalValuation,reviewAssessment,linkFeeDocument,submit,decide,approved,live,offerIssued,referenceFee,feeReady,valuationNoteLines,seniorFeeRank,canRecordFinal,suggestedAmount,finalAmount,recordedWaiver,feeMoney,FEE_METHODS,FEE_TYPES,FEE_RATE_TABLE,FEE_DIFF_THRESHOLD,requestFeeException,decideFeeException,proposeRate,decideRate,acceptRate,material,library,adapter,validateExecutionFlow,executionStep};
if(typeof module!=='undefined')module.exports=api;else root.WpsRevamp=api;
})(typeof window==='undefined'?globalThis:window);
