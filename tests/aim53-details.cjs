const test=require('node:test'),assert=require('node:assert/strict');
const {sections}=require(process.env.LAO002_MODULE || '../static/lao002-details.js');
const rows=record=>Object.fromEntries(sections(record).flatMap(p=>p.rows.map(r=>[r.key,r.value])));
test('five ordered official titles, unknown values and document slots',()=>{
 const data=sections({applicant:'Fictional legacy',address:'Site only',dlo:'Islands',docs:[{name:'unclassified.pdf'}]});
 assert.deepEqual(data.map(x=>x.title),['Particulars of the Applicant','Details of the Lot and Property under Application','Upload of Supporting Documents','Consent to Disclosure of Personal Data','Authentication']);
 const r=rows({applicant:'Fictional legacy',address:'Site only',dlo:'Islands',docs:[{name:'unclassified.pdf'}]});
 assert.equal(r.nameOfApplicants,'Fictional legacy');assert.equal(r.propertyAddress1,'Site only');
 for(const k of ['correspondenceAddress1','hkid','waiverApplicationArea','declare_notice','ownerSignature','authentication','documentA'])assert.equal(r[k],'—');
});
test('structured field projection preserves conditional values; never exposes raw signature or CAPTCHA',()=>{
 const input={phone:'DEMO ONLY',area:50,application:{identity:'A9999999(9)',lao002:{
   identityOfTheApplicant:'Co-Owners',hkid:'WX23',coOwners:[{name:'Fictional Co-Owner',hkid:'A123456(7)',phone:'DEMO ONLY',email:'coowner@example.test',signatureStatus:'Recorded',signature:'PRIVATE_DATA'}],
   containedIn:'Special Condition of New Grant',specialConditionNo:'SYN-11',conditionsOf:'TEST-GRANT',otherRestrictions:'Demonstration only',waiverApplicationAreaType:'Site Area',proposedUseOther:'Demo use',
   projectTitle:'Demo project',nameRecordedInThePreclearanceSurvey:'Fictional applicant',documentDType:'Others',documentDOther:'Synthetic specification',
   documentEType:['Records / photos of pre-clearance survey number marked by Lands Department'],
   declare_notice:false,ownerSignatureStatus:'Recorded',signature:'PRIVATE_DATA',captchaInput:'PRIVATE_DATA'
 }},docs:[{name:'planning-sample.pdf',lao002Slot:'planning'},{name:'owned.pdf',lao002Slot:'A'},{name:'unclassified.pdf'}]};
 const r=rows(input);
 assert.equal(r.hkid,'WX23');assert.equal(sections(input)[0].subgroups[0].rows[1].value,'—');
 assert.equal(r.newGrantNo,'TEST-GRANT');assert.equal(r.conditionsOf,'—');assert.equal(r.otherRestrictions,'Demonstration only');assert.equal(r.sqM,'50');
 assert.equal(r.planningPermissionFromTownPlanningBoardObtained,'planning-sample.pdf');assert.equal(r.documentA,'owned.pdf');assert.equal(r.documentB,'—');
 assert.equal(r.documentECheckbox1,'Yes');assert.equal(r.documentECheckbox2,'No');assert.equal(r.declare_notice,'No');
 assert.equal(r.ownerSignature,'Recorded');assert.equal(r.coOwnerSignature0,'Recorded');assert.equal(r.authentication,'—');
 assert.doesNotMatch(JSON.stringify(sections(input)),/PRIVATE_DATA|A9999999|A123456|unclassified/);
});
test('demo files are classified by original submission, not untyped clarification',()=>{
 const record={publicDemo:true,applicant:'Demo Applicant Company',lease:'Agricultural use only',area:54,publicDemoIntake:{scenario:'company',planningZone:'Mixed use',businessAffected:false,originalDocs:['authority','plan','plan']},docs:[{name:'DEMO-location-plan.txt'}]};
 const r=rows(record);
 assert.equal(r.identityOfTheApplicant,'Company representative (demo)');assert.equal(r.hkid,'—');
 assert.equal(r.zoning,'Mixed use');assert.equal(r.leaseRestriction,'Agricultural use only');assert.equal(r.businessAffected,'No');
 assert.equal(r.documentB,'DEMO-authority.txt');assert.equal(r.documentD,'DEMO-site-plan.txt');
 assert.match(r.declare_notice,/Demo consent/);assert.match(r.ownerSignature,/no signature collected/);assert.match(r.authentication,/no CAPTCHA challenge/);
});
