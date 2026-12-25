const assert = require('node:assert/strict')
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright')
const url = process.env.WPS_BASE_URL || 'http://127.0.0.1:17883'
const shot = async (p,name) => {
 if (process.env.WPS_SCREENSHOTS) await p.screenshot({path:process.env.WPS_SCREENSHOTS+'/'+name+'.png'})
}
async function staff(p){
 const button = name=>p.getByRole('button',{name,exact:true}).first()
 await p.goto(url)
 const trigger=p.locator('.login-form .wps-select-trigger')
 await trigger.click()
 await p.locator('.wps-select-option').filter({hasText:'Morgan Cheung'}).click()
 assert.equal(await p.locator('.login select').inputValue(),'st.admin')
 await p.locator('.login .primary').click()
 await p.locator('.identity').getByText('Morgan Cheung').waitFor()
 await button('Sign out').click()
 await trigger.press('ArrowDown')
 await p.locator('.login input[type=search]').fill('Alex Chan')
 await p.keyboard.press('ArrowDown')
 await p.keyboard.press('Enter')
 assert.equal(await p.locator('.login select').inputValue(),'is.admin')
 await p.locator('.login .primary').click()
 await p.locator('.identity').getByText('Alex Chan').waitFor()
 const width=await p.locator('.staff-logo').evaluate(el=>el.getBoundingClientRect().width)
 assert(Math.abs(width-1453*.13*4)<1)
 for(const page of ['My Work','Waiver Applications','Case Processing','Case Execution']){
  await button(page).click()
  assert.equal(await p.locator('main select:not(.wps-select-native)').count(),0)
  const fields=p.locator('main .wps-select-trigger:visible')
  assert(await fields.count()>0)
  if(page==='Case Execution'){
   await fields.first().click()
   await p.locator('.wps-select-option:visible').filter({hasText:'Monitoring'}).click()
   assert.equal(await fields.first().innerText(),'Monitoring')
   continue
  }
  for(const [index,value] of [[1,'STW'],[2,'High']]){
   const f=p.locator('.record-filters .wps-select-trigger').nth(index)
   await f.click()
   await p.locator('.wps-select-popup:visible input').fill(value)
   await p.locator('.wps-select-option:visible').filter({hasText:value}).click()
   assert.equal(await f.innerText(),value)
   await f.click()
   assert((await p.locator('.wps-select-option[aria-selected=true]:visible').innerText()).includes(value))
   await p.keyboard.press('Escape')
  }
  await button('Clear all').click()
  assert.equal(await fields.nth(1).innerText(),'All types')
  if(page==='My Work'){
   await fields.nth(1).click()
   await shot(p,'type-filter')
   await p.keyboard.press('Escape')
  }
 }
 await p.reload()
 await p.locator('.staff-logo').waitFor()
 assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage).filter(k=>/before-|pre-aim/.test(k))),[])
 console.log('PASS mouse and keyboard login, role switch, four workspace pages, filter reset and reload')
}
async function quota(p){
 await p.evaluate(()=>{
  const raw=localStorage['wps-aim30-v1']
  localStorage['wps-before-aim79']=raw
  localStorage['wps-before-aim50-62']=raw
  localStorage['wps-aim30-pre-aim31']='unique backup'
  const set=Storage.prototype.setItem
  Storage.prototype.setItem=function(k,v){
   if(k==='wps-aim30-v1'&&this.getItem('wps-before-aim79'))throw new DOMException('test quota','QuotaExceededError')
   return set.call(this,k,v)
  }
 })
 await p.getByRole('button',{name:'Sign out',exact:true}).click()
 await p.locator('.login .primary').click()
 await p.locator('.staff-logo').waitFor()
 assert.equal(await p.locator('.warning').count(),0)
 assert.deepEqual(await p.evaluate(()=>[!!localStorage['wps-before-aim50-62'],!!localStorage['wps-before-aim79'],localStorage['wps-aim30-pre-aim31']]),[true,false,'unique backup'])
 await p.evaluate(()=>{Storage.prototype.setItem=function(){throw new DOMException('test quota','QuotaExceededError')}})
 await p.getByRole('button',{name:'Sign out',exact:true}).click()
 await p.locator('.login .primary').click()
 await p.locator('.warning').waitFor()
 console.log('PASS duplicate-only quota recovery and genuine storage failure warning')
}
async function form(p,width){
 await p.setViewportSize({width,height:940})
 await p.goto(url+'/waiver-application.html')
 const next=()=>p.locator('.tabActive [name=nextButton]').click()
 const verifyPart=async n=>{
  assert.equal(await p.locator('.selected input').getAttribute('id'),'tab'+n)
  assert.equal(await p.locator('.selected label').evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)')
  assert.equal(await p.locator('.tabNext>div:not(.selected) label').first().evaluate(el=>getComputedStyle(el).color),'rgb(3, 148, 173)')
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal scroll part '+n)
 }
 if(width>=1367)assert.equal((await p.locator('.public-header img').boundingBox()).width,540)
 await verifyPart(1)
 await p.locator('#prefillBtn').click()
 if(width<800){
  await p.selectOption('#identityOfTheApplicant',{label:'Co-Owners'})
  await p.click('#add-owner')
  assert.equal(await p.locator('.co-signature canvas').count(),2)
  await p.click('#remove-owner')
  for(const [field,value] of Object.entries({coName0:'Sample',coHkid0:'Z123',coPhone0:'23456789',coEmail0:'co@example.test'}))await p.fill('#'+field,value)
 }
 await next()
 await verifyPart(2)
 await p.fill('#lotNo','DEMO LOT')
 await p.fill('#propertyAddress1','Sample Address')
 await p.selectOption('#leaseRestriction',{label:'Other restrictions'})
 await p.fill('#otherRestrictions','Sample')
 await p.selectOption('#containedIn',{label:'Special Condition of New Grant'})
 await p.fill('#specialConditionNo','11')
 await p.fill('#conditionsOf','123')
 await p.selectOption('#waiverApplicationArea',{label:'Portion of the Lot'})
 await p.fill('#sqM','100')
 await p.selectOption('#waiverApplicationAreaType',{label:'Site Area'})
 await p.selectOption('#proposedUse',{label:'Office'})
 await p.click('#map-pick')
 await next()
 await verifyPart(3)
 await p.locator('.tabNext').scrollIntoViewIfNeeded()
 await p.evaluate(()=>document.querySelector('.tabNext').scrollIntoView())
 await shot(p,'upload-'+width)
 const name=p.locator('[data-document=documentA] .upload-name')
 assert.equal(await name.innerText(),'Choose file...')
 const choice=p.waitForEvent('filechooser')
 await p.locator('#documentA').click()
 await (await choice).setFiles({name:'wrong.txt',mimeType:'text/plain',buffer:Buffer.from('sample')})
 assert.equal(await name.innerText(),'Choose file...')
 await p.click('[data-sample=documentA]')
 await p.click('[data-lang=tc]')
 assert.equal(await name.innerText(),'DEMO-documentA.pdf')
 assert.equal(await p.locator('[data-document=documentB] .upload-name').innerText(),'選擇檔案...')
 await p.click('[data-lang=en]')
 await p.selectOption('#documentDType',{label:'Site Plans'})
 await p.click('[data-sample=documentD]')
 await next()
 await verifyPart(4)
 await p.check('#declare_notice')
 await next()
 await verifyPart(5)
 const pad=p.locator('.signature-pad canvas').first()
 await p.click('[name=submitForm]')
 assert.equal(await pad.getAttribute('aria-invalid'),'true')
 const draw=async()=>{
  await pad.scrollIntoViewIfNeeded()
  const {x,y,width:w,height:h}=await pad.boundingBox()
  await p.mouse.move(x+.2*w,y+.6*h)
  await p.mouse.down()
  for(const [dx,dy] of [[.45,.2],[.35,.75],[.55,.4],[.76,.45]])await p.mouse.move(x+w*dx,y+h*dy,{steps:6})
  await p.mouse.up()
  assert(await p.isChecked('#ownerSignatureStatus'))
 }
 await draw()
 await p.locator('.clear-signature').first().click()
 assert(!(await p.isChecked('#ownerSignatureStatus')))
 await draw()
 if(width<800)await p.locator('.co-signature canvas').press('Enter')
 await p.click('[data-lang=sc]')
 await p.click('[data-lang=en]')
 await p.evaluate(()=>document.querySelector('h1').scrollIntoView())
 await shot(p,'signature-'+width)
 await p.click('[name=submitForm]')
 await p.click('[name=back]')
 assert(await p.isChecked('#ownerSignatureStatus'))
 if(width<800){
  p.once('dialog',d=>d.accept())
  await p.click('[name=resetAll]')
  await p.locator('.tab1.tabActive').waitFor()
  assert(!(await p.isChecked('#ownerSignatureStatus')))
  assert.equal(await p.locator('.co-signature').count(),0)
  assert.equal(await name.textContent(),'Choose file...')
 }else{
  await p.click('[name=submitForm]')
  await p.click('[name=confirmSubmit]')
  await p.locator('#receipt a').waitFor()
  const data=await p.evaluate(()=>JSON.parse(localStorage['wps-public-demo-v1'])[0].form.lao002)
  assert.equal(data.ownerSignatureStatus,'Recorded')
  assert.equal(data.attachments.length,2)
  assert(!JSON.stringify(data).includes('data:image/'))
 }
 console.log('PASS LAO-002',width,'navigation, PDF, translations, signature validation, drawing, clearing, review and '+(width<800?'reset':'submit'))
}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 const errors=[]
 try{
  const p=await browser.newPage({viewport:{width:1453,height:890}})
  p.setDefaultTimeout(5000)
  p.on('pageerror',e=>errors.push(e.message))
  await staff(p)
  await quota(p)
  await form(p,1367)
  await form(p,390)
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
