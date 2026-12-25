const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright'),fs=require('fs'),assert=require('assert');
(async()=>{let b=await chromium.launch({channel:'chrome'}),dir=__dirname+'/'+process.argv[2],errors=[];fs.mkdirSync(dir,{recursive:true});
try{for(let width of [1280,1920]){
const p=await b.newPage({viewport:{width,height:width===1280?768:925}}),url=(process.env.WPS_BASE_URL || 'http://127.0.0.1:17883')+'/';
p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text().slice(0,130))});
const snap=async n=>p.screenshot({path:dir+'/'+width+n+'.png'}), run=async fn=>p.evaluate('('+fn+')(window.testWps)');
await p.route("**/app.js*",async r=>{let response=await r.fetch();await r.fulfill({response,body:(await response.text()).replace("createApp({","window.testWps=createApp({")})});await p.goto(url);await snap('login');
console.log(width,await run(async v=>{let seen=new Set(),n=0;for(let u of v.adUsers){if(seen.has(v.roleNames(u)))continue;v.adAccount=u.username;v.login();await Vue.nextTick();if(!v.current)continue;seen.add(v.roleNames(u));for(let el of document.querySelectorAll('nav button:not(:disabled)')){el.click();await Vue.nextTick();if(!document.querySelector('main')?.innerText.trim())throw Error(v.page);n++}v.logout();await Vue.nextTick()}return [seen.size,n]}));
await run(v=>{let u=v.adUsers.find(u=>v.roleNames(u).includes('Admin')&&u.approvalStatus==='Approved'&&u.dlo==='Islands');v.adAccount=u.username;v.login()});await snap('dashboard');
await run(v=>v.nav('Waiver Applications'));await snap('list');await run(v=>v.open(v.visible.find(c=>!c.caseId)));await snap('application');
await run(v=>v.open(v.visible.find(c=>c.caseId)));await snap('overview');await run(v=>v.tab='Processing');await snap('processing');
await run(v=>{v.nav('Case Execution');v.exe.show(v.exe.rows[0])});await snap('execution');await run(v=>v.nav('User Management'));await snap('admin');
await p.goto(url+'waiver-application.html');await snap('public');await p.close()}
assert.deepEqual(errors,[]);console.log('PASS')}finally{await b.close()}})().catch(e=>{console.error(e.message.slice(0,400));process.exitCode=1})
