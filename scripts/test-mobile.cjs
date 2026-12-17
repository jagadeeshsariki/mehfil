const {chromium} = require('playwright')
const assert = require('node:assert/strict')
;(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true})
  try {
    const c=await b.newContext({viewport:{width:375,height:812},isMobile:true,hasTouch:true,deviceScaleFactor:1})
    assert.deepEqual(await c.storageState(),{cookies:[],origins:[]})
    const p=await c.newPage()
    const name = process.argv[2]?.startsWith('https:')?'live':'local'
    const url = process.argv[2] || 'http://127.0.0.1:5173'
    const btn = name=>p.getByRole('button',{name,exact:true})
    const check=async(label,selector,fullPage=false)=>{
      await p.locator(selector).first().waitFor()
      await p.evaluate(()=>document.fonts.ready)
      await p.waitForTimeout(250)
      const state=await p.evaluate(()=>{
        // Corner ornaments extend past the clipped card. Measure every control
        // and text block in the two illustrated panels independently.
        const bad=[...document.querySelectorAll('.nav,.sheet,.moves,.theatre > :not(.rangoli),.focus,.tools,.intro,.venue,.quality,.checks,dialog,.invitation > :not(.rangoli),.journey,.legend,.stepper,.actions,.overview,.spot-chart')].filter(t=>{
          const rect=t.getBoundingClientRect()
          return rect.left < -1 || rect.right>376 || t.scrollWidth>t.clientWidth+1
        }).map(t=>t.className)
        return {width:innerWidth,content:document.documentElement.scrollWidth,bad}
      })
      console.log(label,state)
      if(process.argv[3]) await p.screenshot({path:require('path').join(process.argv[3],name+'-375-'+label+'.png'),fullPage})
      assert.deepEqual(state,{width:375,content:375,bad:[]})
    }
    const r=await p.goto(url)
    assert.equal(r.status(),200)
    await check('welcome','.welcome',true)
    await btn('Try the sample wedding').tap()
    await check('base','.venue',true)
    await p.locator('[data-id="T01"]').tap()
    await check('table','.table-pop')
    await btn('Close').tap()
    await btn('Add late RSVP').tap()
    await btn('Replay move').waitFor()
    await p.waitForTimeout(2000)
    await check('after','.outcome',true)
    await btn('Replay move').tap()
    await check('fly','.focus')
    await btn('Before').tap()
    await check('before','.before')
    await btn('After').tap()
    await p.waitForTimeout(2800)
    await check('replay','.focus .arrivals')
    await btn('Full map').tap()
    await btn('Test a conflict').tap()
    await check('conflict','.stress .conflict')
    await btn('Back to my plan').tap()
    await btn('List').tap()
    await check('list','tbody')
    console.log('PASS touch 375x812')
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
