// Local-only fault injection. The successful plans still come from SAM.
const {chromium} = require('playwright')
const assert = require('node:assert/strict')

;(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try {
    const ctx=await browser.newContext({viewport:{width:1440,height:900}})
    const p=await ctx.newPage(), errors=[]
    p.on('pageerror',e=>errors.push(e.name))
    const button=name=>p.getByRole('button',{name,exact:true})
    const sample=button('Open the sample')
    const rsvp=button('Add late RSVP')
    const offline=async flag=>{
      await ctx.setOffline(flag)
      await p.locator('.alert[role=status]').waitFor({state:flag?'visible':'hidden'})
    }
    await p.goto('http://127.0.0.1:5173')
    // Vite can finish navigation before React mounts the first tab stop.
    const first=button('Import CSV')
    await first.waitFor()
    await p.keyboard.press('Tab')
    assert.ok(await first.evaluate(el=>el===document.activeElement))
    await offline(true)
    let calls=0
    await p.route('**/api/events',r=>{
      calls++
      if(calls===1)return r.fulfill({json:{plans:[]}})
      if(calls===2)return r.fulfill({status:429,json:{}})
      if(calls===3)return r.fulfill({status:503,json:{message:'internal debug'}})
      return r.continue()
    })
    await sample.press('Enter')
    await rsvp.waitFor()
    assert.equal(calls,0)
    await offline(false)
    await p.locator('h1:focus').waitFor()
    await p.getByRole('searchbox').fill('unlisted family')
    await p.locator('.empty').waitFor()
    await button('Clear filters').click()
    await button('Import CSV').click()
    await p.locator('input[type=file]').setInputFiles({name:'empty.csv',mimeType:'text/csv',buffer:Buffer.alloc(0)})
    await button('Import & seat guests').click()
    await p.getByText(/This file is empty/).waitFor()
    await p.keyboard.press('Escape')
    await offline(true)
    assert.ok(await rsvp.isDisabled())
    assert.ok(await button('Save JSON').isEnabled())
    await offline(false)
    await rsvp.click()
    await p.getByText(/No complete seating plan/).waitFor()
    let posts=0
    await p.route('**/rsvp',r=>{
      posts++
      if(posts===1)return r.abort()
      if(posts===2)return r.fulfill({status:503,json:{message:'internal debug'}})
      return r.continue()
    })
    await rsvp.click()
    await p.getByText('Busy, retrying…',{exact:true}).waitFor()
    await p.getByText(/couldn’t reach/).waitFor()
    assert.equal(calls,4)
    assert.equal(posts,1)
    assert.equal(await p.locator('.chair.free').count(),4)

    // Keep the acknowledged V1 when a plausible V2 breaks hard rules.
    const session=()=>p.evaluate(()=>sessionStorage.getItem('mehfil.event.v2'))
    const original=await session()
    await p.route('**/rsvp',async route=>{
      const response=await route.fetch()
      const data=await response.json()
      const seats=data.plans[1].assignments
      ;[seats.g007,seats.g001]=[seats.g001,seats.g007]
      await route.fulfill({response,json:data})
    },{times:1})
    await rsvp.click()
    await p.getByText(/failed its checks/).waitFor()
    assert.ok(original && await session()===original,'Invalid response replaced the session')
    assert.equal(await p.locator('.chair.free').count(),4)
    assert.equal(await p.locator('.verdict').count(),0)
    assert.match(await p.locator('.manual').innerText(),/505 of 505/)

    await rsvp.click()
    await p.getByText('Busy, retrying…',{exact:true}).waitFor()
    await button('Replay move').waitFor()
    assert.equal(calls,4,'Retries should reuse V1')
    await offline(true)
    await button('Replay move').click()
    await button('Before').click()
    assert.equal(await p.locator('.focus .chair.free').count(),4)
    await button('Full map').click()
    assert.ok(await button('Test a conflict').isDisabled())
    await button('Reset demo').click()
    await rsvp.click()
    await p.locator('.verdict').waitFor()
    assert.equal(posts,3)
    await offline(false)
    // An expired imported V1 stays visible until an explicit choice.
    await p.setViewportSize({width:375,height:812})
    await button('Import CSV').click()
    const csv='id,name,family,side,elder,wheelchair,rsvp,never_together\na,A,A,bride,0,0,confirmed,\nb,B,B,groom,0,0,late,'
    await p.locator('input[type=file]').setInputFiles({name:'example.csv',mimeType:'text/csv',buffer:Buffer.from(csv)})
    await button('Import & seat guests').click()
    await p.locator('dialog').waitFor({state:'detached'})
    const imported=await session()
    const source=p.getByRole('combobox',{name:'Guest list'})
    assert.equal(await source.inputValue(),'csv')
    await p.route('**/rsvp',r=>r.fulfill({status:404,json:{}}),{times:1})
    await rsvp.click()
    await sample.waitFor()
    assert.equal(await source.inputValue(),'csv')
    assert.ok(await session()===imported && await rsvp.isDisabled())
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))

    // Lose the connection while restoring. Do not clear the saved session.
    await p.route('**/plans',async r=>{
      await ctx.setOffline(true)
      await r.abort()
    },{times:1})
    await p.reload()
    await p.locator('.alert[role=status]').waitFor()
    await sample.waitFor()
    assert.ok(await session()===imported)
    await sample.click()
    await rsvp.waitFor()
    assert.equal(await source.inputValue(),'wedding')
    await offline(false)
    await rsvp.click()
    await button('Replay move').waitFor()
    await p.reload()
    await button('Replay move').waitFor()

    const beforeExpiry=calls
    await p.route('**/plans',r=>r.fulfill({status:404,json:{}}))
    await p.reload()
    await p.getByText(/Plans expire/).waitFor()
    assert.equal(calls,beforeExpiry)
    await sample.click()
    await rsvp.waitFor()
    assert.equal(calls,beforeExpiry)
    await p.reload()
    await rsvp.waitFor()
    assert.equal(calls,beforeExpiry)
    // Let restoration finish moving focus and laying out the target before clicking.
    await p.locator('h1:focus').waitFor()
    await p.evaluate(()=>document.fonts.ready)
    let attempts=0
    await p.route('**/api/events',r=>{
      attempts++
      return r.fulfill({status:503,json:{message:'internal debug'}})
    })
    await Promise.all([
      p.waitForResponse(r=>r.url().endsWith('/api/events') && r.status()===503 && attempts===4),
      p.getByText('Busy, retrying…',{exact:true}).waitFor(),
      rsvp.click()
    ])
    await p.getByRole('alert').filter({hasText:/still busy/}).waitFor()
    assert.equal(attempts,4)
    assert.doesNotMatch(await p.locator('body').innerText(),/internal debug|503/)
    assert.ok(await rsvp.isEnabled())
    assert.deepEqual(errors,[])
    console.log('PASS keyboard, empty inputs, invalid V2, retries, dropped RSVP, replay, expiry and offline recovery')
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
