const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright'),assert=require('node:assert/strict')
;(async()=>{const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:1280,height:768}}),url=(process.env.WPS_BASE_URL || 'http://127.0.0.1:17883')+'/',errors=[]
p.setDefaultTimeout(4000);p.on('pageerror',e=>errors.push(e.message))
try{
await p.goto(url)
await p.locator('.login-form form button.primary').click()
const btn=n=>p.getByRole('button',{name:n,exact:true}).first()
await btn('Case Processing').click();await p.locator('.table-panel tbody .link').first().click()
const tab=n=>p.getByRole('tab',{name:n,exact:true})
await tab('Processing').click();const route=p.url();assert(route.includes('Processing'))
await tab('Documents').click();await p.goBack();await p.waitForURL(route);await p.reload();await tab('Processing').waitFor();assert.equal(await tab('Processing').getAttribute('aria-selected'),'true')
for(let name of ['Overview','Processing','Correspondence','Valuation & Payment','Approval','Documents','History']){
 await tab(name).click();assert(await p.locator('main .panel:visible').count(),name)
}
await tab('Overview').click();await btn('繁').click();await p.evaluate(()=>document.documentElement.style.fontSize='200%');await p.screenshot({path:__dirname+'/tc.png'});await btn('EN').click();await p.evaluate(()=>document.documentElement.style.fontSize='100%')
await btn('Administration').click()
for(let el of await p.locator('.admin-menu button').all()){await el.click();assert(await p.locator('.admin-layout .panel:visible').count(),await el.innerText())}
await btn('Waiver Applications').click();await p.locator('.record-filters .search input').fill('no-such-record');await btn('Clear all').click();await p.locator('.table-panel tbody input').first().check();await btn('Export selected').waitFor()
await p.goto(url+'waiver-application.html');await p.locator('#nameOfApplicants').evaluate(el=>{el.value='Test Applicant';el.dispatchEvent(new Event('input',{bubbles:true}))})
for(let lang of ['tc','sc','en']){await p.locator('[data-lang='+lang+']').click();assert.equal(await p.locator('#nameOfApplicants').inputValue(),'Test Applicant')}
assert.deepEqual(errors,[]);console.log('PASS routing, reload, case tabs, TC 200%, admin panels, filters, selection, public trilingual value')
}finally{console.log(errors);await b.close()}})().catch(e=>{console.error(e.message.slice(0,420),e.stack.split('\n').at(-1));process.exitCode=1})
