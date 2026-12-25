const { chromium }=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
  const ctx=await browser.newContext({viewport:{width:1360,height:900}});
  const p=await ctx.newPage();
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const base=process.env.WPS_BASE_URL||'http://127.0.0.1:17883';
  const button=name=>p.getByRole('button',{name,exact:true});
  const dialog=p.getByRole('dialog');
  const notice=p.getByText(/^The task will be passed to /);
  async function login(account='is.admin'){
   await p.getByLabel('LandsD demo account').selectOption(account);
   await button('Sign in with LandsD account →').click();
  }
  async function openApp(id){await button('Waiver Applications').click();await button(id).click();}
  async function setNext(value){
   await button('Update status').click();
   await dialog.locator('select').selectOption(value);
  }
  await p.goto(base);await login();await button('Sign out').click();
  // Existing browser workspace with distinct roles in the active TW workflow;
  // STW remains unchanged to verify preview scope follows the record type.
  await p.evaluate(()=>{
   const d=JSON.parse(localStorage.getItem('wps-aim30-v1'));
   const tw=d.workflows.Islands.TW.steps;
   tw.find(s=>s.name==='Pending Internal Review').handlersRoles=['Case Manager','DLO Admin'];
   tw.find(s=>s.name==='Pending Clarification (Applicant)').handlersRoles=['Case Manager'];
   localStorage.setItem('wps-aim30-v1',JSON.stringify(d));
  });
  await p.reload();await login();
  await openApp('WPS-2026-000146'); // TW, Under Validation, Emily (Case Handler).
  const currentRecord=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('wps-aim30-v1')).cases.find(c=>c.id==='WPS-2026-000146'));
  await setNext('Pending Internal Review');
  await dialog.getByText('The task will be passed to Case Manager, DLO Admin',{exact:true}).waitFor();
  assert.equal((await currentRecord()).status,'Under Validation');
  await dialog.locator('select').selectOption('Pending External Comment');
  assert.equal(await notice.count(),0);
  await dialog.locator('select').selectOption('Pending Internal Review');
  await button('Cancel').click();
  assert.equal((await currentRecord()).status,'Under Validation');
  assert.deepEqual((await currentRecord()).handlers,['u01']);
  await p.getByRole('tab',{name:/^Supplement/}).click();
  await p.getByText('The task will be passed to Case Manager',{exact:true}).waitFor();
  await button('Route / assign').click();
  assert.equal(await dialog.getByRole('status').textContent(),'');
  await dialog.getByLabel('Chris Lee · Case Handler',{exact:true}).check();
  assert.equal(await dialog.getByRole('status').textContent(),'');
  await dialog.getByLabel('Chris Lee · Case Handler',{exact:true}).uncheck();
  await dialog.getByLabel('Jordan Chan · Case Manager',{exact:true}).check();
  await dialog.getByText('The task will be passed to Case Manager',{exact:true}).waitFor();
  await button('Confirm').click();
  assert.equal((await currentRecord()).status,'Pending Internal Review');
  assert.deepEqual((await currentRecord()).handlers,['manager0']);
  await button('Return').click();
  await dialog.getByText('The task will be passed to Case Handler',{exact:true}).waitFor();
  await button('Confirm').click();
  assert.equal((await currentRecord()).status,'Returned to Previous Handler');
  assert.deepEqual((await currentRecord()).handlers,['u01']);
  await openApp('WPS-2026-000147'); // STW, unaffected next role.
  await setNext('Under Validation');
  assert.equal(await dialog.getByRole('status').textContent(),'');
  await button('Confirm').click();
  await p.getByText('Case updated and recorded in history.',{exact:true}).waitFor();
  await button('Sign out').click();await login('is.viewer');
  await openApp('WPS-2026-000146');
  assert.equal(await button('Update status').count(),0);
  assert.equal(await button('Route / assign').count(),0);
  assert.equal(await notice.count(),0);
  assert.deepEqual(errors,[]);
  console.log('AIM-52: different/equal roles, reactive preview, cancelled change, supplement, route and return, status type scope and watcher read-only passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
