/* Role-status defaults from WPS-role-status-matrix. Officer confirmations are prototype evidence. */
(function(root){
'use strict';
const stages=[
 ['In Assessment','Complete assessment, fee valuation and the valuation note before review.'],
 ['In Review','Record the review endorsement, or return the case to assessment.'],
 ['Pending Approval','Record the Approver decision before issuing the offer.'],
 ['Approved - Offer Issued','Record offer acceptance and the initial fee before the case becomes active.'],
 ['Active','Confirm the three-year re-evaluation dates for valuation, inspection and other checks.'],
 ['Renewal / Termination','Record the Case Officer preparation and the Approver decision.'],
 ['Closed','']
];
const names=stages.map(s=>s[0]);
const applicationStatuses=['Submitted','Supplement Requested','In Assessment','Closed'];
const caseStatuses=['In Assessment','In Review','Pending Approval','Approved - Offer Issued','Active','Renewal / Termination','Closed'];
const legacy={
 'Received / New':'Submitted','Under Validation':'Submitted','Returned to Previous Handler':'Submitted','Pending Internal Review':'In Review','Pending External Comment':'In Assessment','Validated – Ready for Processing':'Submitted','Pending Clarification (Applicant)':'Supplement Requested',
 'Preliminary Lease Check':'In Assessment','Category Check':'In Assessment','Pending Dept Consultation':'In Assessment','Pending Local Consultation':'In Assessment','Under Site Inspection':'In Assessment','Under Fee Assessment':'In Assessment','Draft Conditions':'In Assessment',
 'Offer Issued':'Approved - Offer Issued','Pending Acceptance / Payment':'Approved - Offer Issued','Instrument Issued':'Approved - Offer Issued','Pending Registration':'Approved - Offer Issued',
 'Rejected':'Closed','Withdrawn':'Closed','Cancelled':'Closed','Approved':'Active','Completed':'Closed'
};
const stepRoles={
 'Submitted':['Intake Officer'],'Supplement Requested':['Intake Officer'],'In Assessment':['Case Officer','Case Assistant'],'In Review':['Review Officer'],'Pending Approval':['Approving Officer'],'Approved - Offer Issued':['Case Officer'],'Active':['Case Officer'],'Renewal / Termination':['Case Officer','Approving Officer'],'Closed':[]
};
const applicationNext={
 'Submitted':['Supplement Requested','In Assessment','Closed'],
 'Supplement Requested':['Submitted','Closed'],
 'In Assessment':['Closed'],
 'Closed':[]
};
const caseNext={
 'In Assessment':['In Review','Closed'],
 'In Review':['Pending Approval','In Assessment'],
 'Pending Approval':['Approved - Offer Issued','Closed','In Assessment'],
 'Approved - Offer Issued':['Active','Closed'],
 'Active':['Renewal / Termination','Closed'],
 'Renewal / Termination':['Active','Closed'],
 'Closed':[]
};
function requirement(record,next){const i=names.indexOf(record?.status);return i>=0&&names.indexOf(next)>i?stages[i][1]:'';}
function consultationSettled(record){
 if(record?.bdConsultationWaived&&String(record.bdConsultationWaiver||'').trim())return true;
 const topics=record?.consultations||[];
 return topics.length>0&&topics.every(t=>t.replies?.length||t.closedReason);
}
function guard(record,next,confirmed,note,manager){
 if(record.status==='In Assessment'&&next==='In Review'&&record.bdConsultationRequired&&!consultationSettled(record))return 'B/D consultation is required. Record every reply, or waive it with a reason, before In Review.';
 if(record.status==='Pending Approval'&&['Approved - Offer Issued','Approved'].includes(next)&&!manager)return 'An Approver must record the approval decision.';
 if(requirement(record,next)&&(!confirmed||!String(note||'').trim()))return 'Confirm the stage checks and record the outcome / document reference.';
 if(names.includes(next)&&next!=='Closed'&&!record.checks?.every(Boolean)&&record.caseId)return 'Complete all four validation checks first.';
 return '';
}
function mappedStatus(c){
 if(c.caseId&&c.caseStatus==='Completed')return 'Closed';
 if(c.caseId&&c.caseStatus==='Active'&&(!c.status||c.status==='Approved'))return 'Active';
 if(c.status==='Converted to Cases')return c.status;
 return legacy[c.status]||c.status;
}
function makeSteps(list,nextMap){
 return list.map(name=>({name,days:name==='Supplement Requested'?14:5,handlers:[],watchers:[],handlersRoles:[...(stepRoles[name]||[])],watchersRoles:[],next:[...(nextMap[name]||[])]}));
}
function replaceWorkflow(w,list,nextMap){
 const legacyNames=new Set(Object.keys(legacy).concat(['Approved','Pending Dept Consultation','Pending Local Consultation','Under Fee Assessment','Offer Issued','Pending Acceptance / Payment']));
 if(w.matrixVersion===1&&list.every(name=>w.steps.some(s=>s.name===name))&&!w.steps.some(s=>legacyNames.has(s.name)&&!list.includes(s.name)))return;
 const previous=new Map((w.steps||[]).map(s=>[s.name,s]));
 w.steps=makeSteps(list,nextMap).map(step=>{
  const old=previous.get(step.name)||previous.get(Object.keys(legacy).find(k=>legacy[k]===step.name));
  if(old?.handlers?.length)step.handlers=[...old.handlers];
  return step;
 });
 w.matrixVersion=1;w.referenceFlowVersion=2;w.version=(w.version||1)+ (w.matrixVersion===1?0:0);
}
function migrate(data){
 for(const group of Object.values(data.workflows||{}))for(const w of [group.STW,group.TW].filter(Boolean))replaceWorkflow(w,applicationStatuses,applicationNext);
 for(const group of Object.values(data.revamp?.caseWorkflows||{}))for(const w of [group.STW,group.TW].filter(Boolean))replaceWorkflow(w,caseStatuses,caseNext);
 for(const c of data.cases||[]){
  const next=mappedStatus(c);
  if(next&&next!==c.status){c.legacyStatus=c.legacyStatus||c.status;c.status=next;}
  if(c.caseId&&c.status==='Closed'&&!['Rejected','Withdrawn','Cancelled','Completed'].includes(c.caseStatus))c.caseStatus=c.approvedAt||c.active?.commencement?'Completed':(c.caseStatus||'Completed');
  if(c.caseId&&c.status==='Active')c.caseStatus='Active';
  if(c.caseId&&['In Assessment','In Review','Pending Approval','Approved - Offer Issued'].includes(c.status)&&!['Rejected','Withdrawn','Cancelled','Completed'].includes(c.caseStatus))c.caseStatus='Processing';
  if(c.bdConsultationRequired==null)c.bdConsultationRequired=c.application?.lao002?.bdConsultationRequired==='Yes';
  c.valuationNotes ||= [];
  if(c.caseId){
   c.reevaluation ||= {};
   const start=c.active?.commencement||c.active?.executionDate||'';
   for(const key of ['valuation','inspection','other']){
    c.reevaluation[key] ||= {last:'',next:'',note:''};
    if(!c.reevaluation[key].next&&start){const d=new Date(start+'T00:00:00Z');d.setUTCFullYear(d.getUTCFullYear()+3);c.reevaluation[key].next=d.toISOString().slice(0,10);}
   }
  }
 }
 if(data.revamp)data.matrixVersion=1;
}
const api=Object.freeze({stages,names,applicationStatuses,caseStatuses,requirement,guard,migrate,consultationSettled,legacy});if(typeof module!=='undefined')module.exports=api;else root.WpsApplicationFlow=api;
})(typeof window==='undefined'?null:window);
