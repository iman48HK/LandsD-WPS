// AIM-57: local-demo filing numbers; public inquiry tokens remain a separate identifier.
const WpsFilingNumbers=(()=>{
 'use strict';
 const codes={'Islands':'IS','Kowloon East':'KE','Sha Tin':'ST'},casePrefixes={};let rules={prefix:'WPS-',year:true,digits:6,resetYear:false};
 function configure(data){for(const o of data?.revamp?.offices||[]){codes[o.id]=o.code;casePrefixes[o.id]=o.casePrefix||'CX';}rules={...rules,...data?.revamp?.identifierRules};}
 const applicationPrefix=()=>rules.prefix+(rules.year?new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Hong_Kong'}).slice(0,4)+'-':'');
 const kinds=['application','case'];
 const limits={application:999999999,case:999999999};
 const floor={application:144,case:2914};
 const labels={application:'Application ID',case:'Case ID'};
 function clean(value){return String(value??'').trim().replace(/\s+/g,' ')}
 function key(value){return clean(value).toUpperCase()}
 function accept(value){const id=clean(value);if(!id||id.length>80||/[\u0000-\u001f\u007f]/.test(id))return '';return id}
 const tokenAlphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
 function randomToken(){
  const bytes=crypto.getRandomValues(new Uint8Array(3));
  return Array.from(bytes,value=>tokenAlphabet[value%tokenAlphabet.length]).join('');
 }
 function parse(value,kind,district){
  const input=String(value??'').trim().toUpperCase().replace(/\s+/g,' ');
  if(kind==='application'){
   const tagged=/^[A-Z][A-Z0-9-]*-[A-Z0-9]{3}(\d{4,9})$/.exec(input);
   if(tagged&&+tagged[1]>0)return {id:input,number:+tagged[1]};
   const match=/^[A-Z][A-Z0-9-]*-(\d{4,9})$/.exec(input);
   return match&&+match[1]>0?{id:input,number:+match[1]}:null;
  }
  if(kind!=='case')return null;
  const tagged=/^DLO\/([A-Z][A-Z0-9]{0,9}) ([A-Z]{1,10})([A-Z0-9]{3})(\d{4,9})$/.exec(input);
  const match=tagged||/^DLO\/([A-Z][A-Z0-9]{0,9}) ([A-Z]{1,10})(\d{4,9})$/.exec(input);
  if(!match||(district&&codes[district]!==match[1]))return null;
  const number=+(tagged?match[4]:match[3]);
  if(number<1)return null;
  return {id:input,number};
 }
 function format(kind,district,number,token='XXX'){
  if((kind==='application'&&number>=10**rules.digits)||!Number.isSafeInteger(number)||number<1||number>limits[kind]||!Object.hasOwn(codes,district))return '';
  const tag=String(token||'XXX').toUpperCase();
  return kind==='application'?applicationPrefix()+tag+String(number).padStart(rules.digits,'0'):'DLO/'+codes[district]+' '+(casePrefixes[district]||'CX')+tag+String(number).padStart(4,'0');
 }
 function source(current,saved,publicCases=[]){
  configure(current);const taken={application:new Set(),case:new Set()};
  let max={...floor};if(rules.resetYear)max.application=0;
  const record=(kind,value)=>{const id=accept(value);if(!id)return;taken[kind].add(key(id));const item=parse(value,kind);if(item&&(kind!=='application'||!rules.resetYear||item.id.startsWith(applicationPrefix())))max[kind]=Math.max(max[kind],item.number)};
  let overrides={},revision=0;
  for(const data of [saved,current]){
   if(!data)continue;
   const state=data.filingNumbers;
   if(state&&Number.isSafeInteger(state.revision)&&state.revision>=revision){
    revision=state.revision;overrides=state.next||{};
   }
   for(const c of data.cases||[]){record('application',c.id);record('application',c.filingApplicationId);for(const prev of c.previousApplicationIds||[])record('application',prev);record('case',c.caseId);for(const prev of c.previousCaseIds||[])record('case',prev);for(const alias of c.referenceAliases||[])record('case',alias?.reference||alias)}
   for(const a of data.audit||[]){
    const match=/^Record deleted: (.+)$/.exec(a.text||'');
    if(match)for(const kind of kinds)record(kind,match[1]);
   }
   for(const kind of kinds)for(const id of state?.issued?.[kind]||[])record(kind,id);
  }
  for(const row of publicCases)record('case',row.caseId);
  return {taken,max,overrides,revision};
 }
 function formatHint(kind,district){
  return kind==='application'?format('application',district,1,'XXX'):format('case',district,1,'XXX');
 }
 function generatedId(state,kind,district,number){
  for(let next=number;next<=limits[kind];next++){
   if(kind==='application'&&next>=10**rules.digits)return '';
   for(let attempt=0;attempt<24;attempt++){
    const id=format(kind,district,next,randomToken());
    if(id&&!state.taken[kind].has(key(id))&&!reserved(state,kind,district,id))return id;
   }
  }
  return '';
 }
 function reserved(state,kind,district,id){
  return Object.entries(state.overrides).some(([d,row])=>d!==district&&key(accept(row?.[kind]))===key(id));
 }
 function unusedFrom(state,kind,district,number){
  return generatedId(state,kind,district,number);
 }
 function candidate(state,kind,district){
  const override=state.overrides?.[district]?.[kind];
  if(override){
   const id=accept(override);
   if(!id) return {id:'',error:'Enter an unused '+labels[kind]+' of up to 80 characters.'};
   return {id,error:state.taken[kind].has(key(id))?id+' is already used. Change the next '+labels[kind]+' in System Settings.':''};
  }
  let number=state.max[kind]+1,id=format(kind,district,number);
  while(id&&state.taken[kind].has(key(id)))id=format(kind,district,++number);
  return {id,error:id?'':'No unused '+labels[kind]+' remains in the automatic sequence.'};
 }
 function stateWith(state,next,additional={}){
  return {revision:state.revision+1,next,issued:Object.fromEntries(kinds.map(kind=>[kind,[...new Set([...state.taken[kind],...(additional[kind]||[])])]]))};
 }
 function setNext(state,district,values){
  if(!Object.hasOwn(codes,district))throw Error('Select an authorised DLO first.');
  const next={...state.overrides},row={};
  for(const kind of kinds){
   const value=clean(values[kind]);
   if(!value)continue;
   const id=accept(value);
   if(!id)throw Error('Enter an unused '+labels[kind]+' of up to 80 characters.');
   if(state.taken[kind].has(key(id)))throw Error(id+' is already used.');
   if(reserved(state,kind,district,id))throw Error(id+' is already configured as next for another DLO.');
   row[kind]=id;
  }
  if(Object.keys(row).length)next[district]=row;else delete next[district];
  return stateWith(state,next);
 }
 function allocate(state,kind,district){
  const selected=candidate(state,kind,district);
  if(selected.error)throw Error(selected.error);
  const override=!!state.overrides?.[district]?.[kind];
  const id=override?selected.id:generatedId(state,kind,district,state.max[kind]+1);
  if(!id)throw Error('No unused '+labels[kind]+' remains in the automatic sequence.');
  const next={...state.overrides};
  if(override){
   const row={...next[district]},allocated=parse(id,kind,district);
   if(allocated){const following=unusedFrom(state,kind,district,allocated.number+1);if(following)row[kind]=following;else delete row[kind];}
   else delete row[kind];
   if(Object.keys(row).length)next[district]=row;else delete next[district];
  }
  return {id,state:stateWith(state,next,{[kind]:[id]})};
 }
 return Object.freeze({configure,source,candidate,setNext,allocate,formatHint,accept,key});
})();
