/* AIM-53: read-only LAO-002 field projection. Never handles a live submission or credential. */
(function (root) {
 'use strict';
 const groups = [
  [1, 'Particulars of the Applicant'],
  [2, 'Details of the Lot and Property under Application'],
  [3, 'Upload of Supporting Documents'],
  [4, 'Consent to Disclosure of Personal Data'],
  [5, 'Authentication']
 ];
 const displacementRecords = 'Records / photos of pre-clearance survey number marked by Lands Department';
 const displacementLetters = 'Notices / letters sent from Lands Department or other departments';
 const demoDocSlots = Object.freeze({ authority:'B', location:'D', plan:'D' });
 const missing = '—';
 const validText = value => typeof value === 'string' && value.trim() !== '';
 const labelValue = value => typeof value === 'boolean' ? (value ? 'Yes' : 'No') :
  (validText(value) ? value.trim() : (typeof value === 'number' && Number.isFinite(value) ? String(value) : missing));
 const prefer = (...values) => values.find(v => labelValue(v) !== missing);
 const hkidPrefix = value => validText(value) && /^(?:[A-Z][0-9]{3}|[A-Z]{2}[0-9]{2})$/i.test(value.trim()) ? value.trim().toUpperCase() : undefined;
 const distinctStrings = values => [...new Set(values.filter(validText).map(value => value.trim()))];
 const row = (key, label, value, full = false) => ({ key, label, value: labelValue(value), full });
 const localDocNames = (record, slot) => {
  const accepted = Object.keys(demoDocSlots);
  const formDocs = Array.isArray(record.publicDemoIntake?.originalDocs) ? record.publicDemoIntake.originalDocs : [];
  const publicFiles = record.publicDemo === true ? formDocs.filter(key => accepted.includes(key) && demoDocSlots[key] === slot)
   .map(key => ({ authority:'DEMO-authority.txt', location:'DEMO-location-plan.txt', plan:'DEMO-site-plan.txt' })[key]) : [];
  const staffFiles = Array.isArray(record.docs) ? record.docs.filter(file => file?.lao002Slot === slot).map(file => file.name) : [];
  return distinctStrings([...publicFiles, ...staffFiles]).join(' · ');
 };
 function sections(record) {
  const a = record.application || {}, s = a.lao002 || {};
  const demo = record.publicDemo === true || record.sourcePublicDemo === true;
  const coOwners = Array.isArray(s.coOwners) ? s.coOwners.filter(c => c && typeof c === 'object').slice(0, 3) : [];
  const coOwnerRows = coOwners.length ? coOwners : [{}];
  const formDocs = Array.isArray(record.publicDemoIntake?.originalDocs) ? record.publicDemoIntake.originalDocs : [];
  const checks = Array.isArray(s.documentEType) ? s.documentEType : null;
  const demoSignature = demo ? 'Simulated in the demo; no signature collected' : undefined;
  const signature = status => status === 'Recorded' ? 'Recorded' : status === 'Not provided' ? 'Not provided' : undefined;
  const one = [
   row('nameOfApplicants', '(1) Name of the Applicants (in Block Letters)', prefer(s.nameOfApplicants,record.applicant)),
   row('companyName', 'C/O', s.companyName),
   row('hkid', '(2) Hong Kong Identity Card Number', hkidPrefix(s.hkid)),
   row('identityOfTheApplicant', '(3) Identity of the Applicant', prefer(s.identityOfTheApplicant, a.applicantCapacity,
    demo && record.publicDemoIntake?.scenario === 'company' ? 'Company representative (demo)' : demo && record.publicDemoIntake?.scenario === 'individual' ? 'Individual (demo)' : undefined)),
   row('identityOfTheApplicantFileType','Identity of the Applicant — document type',s.identityOfTheApplicantFileType),
   row('identityOfTheApplicantFile','Identity of the Applicant — supporting document', localDocNames(record,'capacity')),
   row('correspondenceAddress1','(4) Correspondence Address',prefer(s.correspondenceAddress1,a.correspondenceAddress,demo ? 'Fictional address · demo only' : undefined)),
   row('correspondenceAddress2','Correspondence Address — second line',s.correspondenceAddress2),
   row('phone','(5) Telephone Number',prefer(s.phone,record.phone)),
   row('email','(6) Email Address',prefer(s.email,record.email))
  ];
  const two = [
   row('lotNo','(1) Lot No.',prefer(s.lotNo,record.lot)),
   row('propertyAddress1','Property Address',prefer(s.propertyAddress1,record.address)),
   row('propertyAddress2','Property Address — second line',s.propertyAddress2),
   row('district','(2) District Lands Office',prefer(s.district,record.dlo)),
   row('map','Location on map',prefer(a.locationOnMap,a.demoLocationOnMap)),
   row('zoning','(3) Zoning',prefer(s.zoning,a.planningZone,record.publicDemoIntake?.planningZone)),
   row('planningPermissionFromTownPlanningBoard','(4) Planning Permission from Town Planning Board',s.planningPermissionFromTownPlanningBoard),
   row('planningPermissionFromTownPlanningBoardObtained','Planning permission copy',localDocNames(record,'planning')),
   row('leaseRestriction','(5) Lease Restriction',prefer(s.leaseRestriction,demo ? record.lease : undefined)),
   row('otherRestrictions','Lease Restriction — Please Specify',s.otherRestrictions),
   row('containedIn','contained in',s.containedIn),
   row('specialConditionNo','Special Condition No.',s.specialConditionNo),
   row('newGrantNo','of New Grant No.',/new grant/i.test(s.containedIn||'') ? prefer(s.newGrantNo,s.conditionsOf) : s.newGrantNo),
   row('conditionsOf','of Conditions of',/new grant/i.test(s.containedIn||'') ? undefined : s.conditionsOf),
   row('waiverApplicationArea','(6) Waiver Application Area',s.waiverApplicationArea),
   row('sqM','sq. m.:',prefer(s.sqM,record.area)),
   row('waiverApplicationAreaType','Area type',s.waiverApplicationAreaType),
   row('proposedUse','(7) Proposed Use',prefer(s.proposedUse,record.use)),
   row('bdConsultationRequired','B/D consultation required',s.bdConsultationRequired|| (record.bdConsultationRequired?'Yes':'No')),
   row('proposedUseOther','Proposed Use — Please Specify',s.proposedUseOther),
   row('businessAffected','(8) Others (For Business Operator Affected by Land Resumption and Clearance Exercise)',
    prefer(s.othersForBusinessOperatorAffectedByLandResumptionAndClearanceExercise,record.publicDemoIntake?.businessAffected),true),
   row('projectTitle','Project Title',s.projectTitle),
   row('nameRecordedInThePreclearanceSurvey','Name recorded in the preclearance survey',s.nameRecordedInThePreclearanceSurvey)
  ];
  const three = [
   row('documentA','(A) A plain copy of a computer printout containing the current ownership particulars of the said lot / premises',localDocNames(record,'A'),true),
   row('documentB',"(B) A certified true copy or copies of the Deed of Trust / Power of Attorney / Probate / Letters of Administration / Provisional Agreement for Sale and Purchase / Agreement for Sale and Purchase / Owner's Consent (if applicable)",localDocNames(record,'B'),true),
   row('documentC','(C) One photocopy of the applicant(s) Business Registration Certificate (if applicable)',localDocNames(record,'C'),true),
   row('documentD','(D) Building plans / Site formation plans / Drainage plans of the proposal (if any)',localDocNames(record,'D'),true),
   row('documentDType','Plan type',prefer(s.documentDType,demo && formDocs.includes('plan') ? 'Site Plans (demo)' : undefined)),
   row('documentDOther','Plan type — Please Specify',s.documentDOther),
   row('documentE','(E) To demonstrate I am / my tenant was / is the business operator affected by land resumption and clearance exercise under the government development project',localDocNames(record,'E'),true),
   row('documentECheckbox1',displacementRecords,checks ? checks.includes(displacementRecords) : undefined),
   row('documentECheckbox2',displacementLetters,checks ? checks.includes(displacementLetters) : undefined)
  ];
  const four = [row('declare_notice','I have read and understood the above notice',
   typeof s.declare_notice === 'boolean' ? s.declare_notice : demo ? 'Demo consent acknowledged; no official declaration' : undefined,true)];
  const five = [row('ownerSignature','Signature of Owner',prefer(demoSignature,signature(s.ownerSignatureStatus))),
   ...coOwnerRows.map((c,i)=>row('coOwnerSignature'+i,'Signature of Co-Owner'+(coOwners.length ? ' '+(i+1) : ''),signature(c.signatureStatus))),
   row('authentication','CAPTCHA verification', demo ? 'Simulated; no CAPTCHA challenge was run' : undefined)];
  const subgroups = coOwnerRows.map((c,i)=>({id:'coOwner'+i,title:'Co-Owner'+(coOwners.length ? ' '+(i+1) : ''),rows:[
   row('coOwnerName','Name',c.name),
   row('coOwnerHkid','Hong Kong Identity Card Number',hkidPrefix(c.hkid)),
   row('coOwnerTelephone','Telephone Number',c.phone),
   row('coOwnerEmail','Email Address',c.email)
  ]}));
  return [one,two,three,four,five].map((rows,i)=>({number:groups[i][0],title:groups[i][1],rows,subgroups:i===0?subgroups:[]}));
 }
 const api = Object.freeze({ sections });
 if (typeof module !== 'undefined' && module.exports) module.exports = api;
 else root.WpsLao002 = api;
})(typeof window === 'undefined' ? null : window);
