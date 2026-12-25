const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright'),assert=require('node:assert/strict')
;(async()=>{const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:1280,height:768}}),errors=[]
p.setDefaultTimeout(4000);p.on('pageerror',e=>errors.push(e.message))
try{
await p.goto((process.env.WPS_BASE_URL || 'http://127.0.0.1:17883')+'/')
const btn=n=>p.getByRole('button',{name:n,exact:true}).first()
await btn('System Admin (IT)').click();await p.locator('.login-form form button.primary').first().click();await btn('Administration').click()
for(let el of await p.locator('.admin-menu button').all()){await el.click();assert(await p.locator('.admin-layout .panel:visible').count(),await el.innerText())}
console.log('System administrator PASS')
await btn('Sign out').click();await p.locator('.login-form form button.primary').click()
await btn('Case Execution').click();await p.locator('.execution-workspace tbody button').first().click()
for(let el of await p.locator('[role=tab]').all()){await el.click();assert(await p.locator('main .panel:visible').count(),await el.innerText())}
await btn('Documents').click();await p.getByRole('tab',{name:'Overview',exact:true}).click();await btn("View applicant's form").click()
await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await p.waitForTimeout(300)
const top=await p.locator('.record-heading').boundingBox()
assert(top.y>=0&&top.y<100,JSON.stringify(top))
console.log('Execution, cross-link and sticky header PASS')
await btn('My Work').click()
for(let name of ['Assigned to me','I assigned','Mentions & updates','Overdue'])await btn(name).click()
assert.deepEqual(errors,[]);console.log('My Work PASS')
}finally{console.log(errors);await b.close()}})().catch(e=>{console.error(e.message.slice(0,420),e.stack.split('\n').at(-1));process.exitCode=1})
