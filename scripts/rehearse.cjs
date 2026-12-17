const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 const base=process.argv[2] || 'http://127.0.0.1:5173', n=Number(process.argv[3]||1)
 const widths=[1440,1920,375], results=[]
 try{
 assert.ok(Number.isInteger(n) && n>=1 && n<=10,'Choose 1 to 10 rehearsals')
 for(let i=0;i<n;i++){
   const width=widths[i%3],mobile=width===375
   const ctx=await b.newContext({viewport:{width,height:mobile?812:width===1440?900:1080},isMobile:mobile,hasTouch:mobile})
   assert.deepEqual(await ctx.storageState(),{cookies:[],origins:[]})
   const p=await ctx.newPage()
   p.setDefaultTimeout(32500)
   const network=[],errors=[]
   p.on('pageerror',e=>errors.push(e.name))
   p.on('console',m=>{if(m.type()==='error' && !m.text().includes('422')) errors.push(m.text().slice(0,70))})
   p.on('request',r=>{if(['fetch','xhr'].includes(r.resourceType()))network.push(r.method())})
   const btn=name=>p.getByRole('button',{name,exact:true})
   const d={i:i+1,width},now=Date.now
   let stage='open'
   try{
     const start=now()
     assert.equal((await p.goto(base,{waitUntil:'domcontentloaded'})).status(),200)
     await btn('Try the sample wedding').click()
     await btn('Add late RSVP').waitFor()
     assert.equal(await p.locator('.place-btn').count(),40)
     d.load=now()-start
     stage='late'
     let then=now()
     await btn('Add late RSVP').click()
     await btn('Replay move').waitFor()
     d.rsvp=now()-then
     assert.equal(await p.locator('.moves li').count(),1)
     assert.ok((await p.locator('.outcome').innerText()).includes('395'))
     assert.match(await p.locator('.verdict').innerText(),/0 rules broken/)
     assert.match(await p.locator('.transfer').innerText(),/Vijay Sethi/)
     if(base.startsWith('https://'))assert.match(await p.locator('.gateway code').innerText(),/^[a-zA-Z0-9_+=/-]{10,}$/)
     stage='replay'
     then=now()
     const calls=network.length
     await btn('Replay move').click()
     await p.locator('.focus .marker').waitFor({state:'attached'})
     d.replay=now()-then
     await p.waitForFunction(()=>getComputedStyle(document.querySelector('.marker')).opacity==='0')
     await btn('Before').click()
     assert.equal(await p.locator('.focus .chair.free').count(),4)
     await btn('After').click()
     await btn('Full map').click()
     assert.equal(network.length,calls)
     stage='conflict'
     then=now()
     await btn('Test a conflict').click()
     await p.locator('.stress .conflict').waitFor()
     d.conflict=now()-then
     assert.match(await p.locator('.stress .conflict').innerText(),/Add 1 wheelchair space/)
     await btn('Back to my plan').click()
     assert.equal(await p.locator('.chair.free').count(),0)
     assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
     assert.equal(await p.locator('.verdict').count(),1)
     d.pass=true
   }catch(e){d.pass=false;d.stage=stage;d.error=e.message.split('\n')[0].slice(0,105)}
   d.errors=errors
   console.log(JSON.stringify(d))
   results.push(d)
   await ctx.close()
   await new Promise(r=>setTimeout(r,1250))
 }
   for(const key of ['load','rsvp','replay','conflict']){
     const times=results.filter(d=>d.pass).map(d=>d[key]).sort((a,b)=>a-b)
     const mid=Math.floor(times.length/2)
     if(times.length)console.log(key,'min/median/max ms',times[0],(times[mid]+times[times.length-1-mid])/2,times.at(-1))
   }
 }finally{await b.close()}
 if(!results.every(x=>x.pass&&!x.errors.length))process.exitCode=1
})().catch(e=>{console.error(e);process.exitCode=1})
