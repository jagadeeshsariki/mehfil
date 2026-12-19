import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CalendarDays, Check, ChevronDown, Download, LoaderCircle, MapPin, Upload, X } from 'lucide-react'
import './style.css'
import { Welcome } from './Welcome'
import { Evidence } from './Evidence'
import { ExpiredPlan, sample, download, initialEvent, savedSession, remember, request, type Wedding } from './api'
import { ImportGuests } from './ImportGuests'
import { ConflictNotice } from './Conflict'
import { Bloom } from './Decor'
import { Quality } from './Quality'
import { Planner } from './Planner'

function App() {
  const [wedding, setWedding] = useState<Wedding>()
  const [index, setIndex] = useState(0)
  const [restore] = useState(()=>!!savedSession())
  const [loading, setLoading] = useState(restore)
  const [busy,setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const [error, setError] = useState<Error>()
  const [upload, setUpload] = useState(false)
  const [offline,setOffline] = useState(!navigator.onLine)
  const title = useRef<HTMLHeadingElement>(null)
  const [saved, setSaved] = useState(true)
  const plan = wedding?.plans[index]
  const welcome = !restore && !wedding
  const expired = error instanceof ExpiredPlan

  useEffect(()=>{
    if (!loading) { setSlow(false); return }
    const id = setTimeout(()=>setSlow(true),4500)
    return ()=>clearTimeout(id)
  },[loading])

  useEffect(()=>{
    const update=()=>setOffline(!navigator.onLine)
    window.addEventListener('online',update)
    window.addEventListener('offline',update)
    return ()=>{
      window.removeEventListener('online',update)
      window.removeEventListener('offline',update)
    }
  },[])
  useEffect(()=>{
    if (plan) {
      title.current?.focus({preventScroll:true})
      window.scrollTo(0,0)
    }
  },[plan])
  function select(event: Wedding) {
    setSaved(remember(event))
    setWedding(event)
    setIndex(event.plans.length-1)
    setError(undefined)
  }
  async function load(task:()=>Promise<Wedding>) {
    setLoading(true)
    setError(undefined)
    try { select(await task()) }
    catch (err) { setError(err instanceof Error ? err : new Error('The solver is unavailable.')) }
    finally { setLoading(false) }
  }
  async function addLate(current:Wedding) {
    // No network work on first click. Keep a successful V1 if V2 needs another try.
    let live = current
    if (live.event_id===null) {
      live=await request({sample:'wedding'},undefined,setBusy)
      select(live)
    }
    return request({},live,setBusy)
  }
  function show(i:number) {
    setError(undefined)
    if (wedding?.plans[i]) setIndex(i)
    else if (wedding && i===1) void load(()=>addLate(wedding))
  }
  useEffect(() => { if(restore) void load(()=>initialEvent(setBusy)) }, [restore])
  const openSample = <>
    {(wedding?.source==='csv' || (!wedding && restore)) &&
      <span>Opening the sample replaces the saved wedding in this tab.</span>}
    <button disabled={loading} onClick={()=>select(sample)}>Open the sample</button>
  </>
  return <>
    <header><div className="container nav">
      <div className="brand"><Bloom/>Mehfil</div>
      {plan && <label className="source">
        <select aria-label="Guest list" disabled={loading || offline} value={wedding?.source ?? 'wedding'} onChange={e=>{
          const source = e.target.value
          if (source==='wedding') select(sample)
          else void load(()=>request({sample:source},undefined,setBusy))
        }}>
          <option value="wedding">400-guest wedding</option>
          <option value="mini">20-guest demo</option>
          {wedding?.source==='csv' && <option value="csv">Imported guest list</option>}
        </select>
        <ChevronDown/>
      </label>}
      <button className="outline" aria-label="Import CSV" disabled={loading || offline} onClick={()=>setUpload(true)}><Upload/> Import <span>CSV</span></button>
      {plan && <button className="outline" aria-label="Save JSON" disabled={!plan||loading} onClick={()=>plan&&download(plan)}><Download/> Save <span>JSON</span></button>}
    </div></header>
    <main className="container">
      {offline && <div className="alert" role="status">
        <p>You’re offline. {plan?
          'You can still review the open plan. Reconnect for new seating changes.':
          'The sample works offline. Reconnect for live seating changes.'}</p>
        {!welcome && wedding?.event_id!==null && openSample}
      </div>}
      {plan && <div className="intro">
        <div>
          <h1 tabIndex={-1} ref={title}>Aarav <em>&amp;</em> Ananya</h1>
          <div className="location"><MapPin/>New Delhi <i/><CalendarDays/>20 Dec 2026 <i/> Winter reception</div>
        </div>
        {plan && <div className="stats">
          <div><strong>{plan.guests.length}<small> / {plan.guests.length+plan.metrics.spare_seats}</small></strong>Guests seated</div>
          <div><strong>{plan.metrics.spare_seats}</strong>Open seats</div>
          <div><strong>{plan.metrics.spare_accessible}</strong>Wheelchair spaces open</div>
        </div>}
      </div>}
      {error && !offline && <div className="alert"><ConflictNotice error={error}/>
        {!plan && restore && <button onClick={()=>void load(()=>initialEvent(setBusy))}>Retry</button>}
        {(expired || (!plan && restore)) && openSample}
        {plan && !expired && <button className="icon" aria-label="Dismiss" onClick={()=>setError(undefined)}><X/></button>}
      </div>}
      {welcome && <Welcome offline={offline} start={()=>select(sample)}/>}
      {loading && !welcome && <div role="status" className={'solving'+(plan?'':' initial-wait')}>
        <LoaderCircle className="spin"/><span>{busy?'Busy, retrying…':slow?'Still solving…':'Solving…'}</span>
        {busy?'You can leave this page open.':slow?'The first solve can take a little longer. You can leave this page open.':plan?'Checking tables and seating rules.':'Finding a table for every guest.'}
      </div>}
      <div role="status" className="sr">{!loading && plan ? plan.guests.length+' seated. '+plan.moved_guests.length+' moved.' : ''}</div>
      {plan && wedding ? <>
        <Evidence wedding={wedding} plan={plan}/>
        <div className="section-head"><h2>Seating plan</h2>
          <Quality plan={plan}/>
          <div className="versions" role="group" aria-label="Plan history">
            {wedding.plans.map((v,i)=><button key={i} disabled={loading}
              aria-pressed={index===i} onClick={()=>show(i)}>
              {index===i && <Check/>}V{v.version} · {i?'After RSVP':'Original'}
            </button>)}
          </div>
          {!saved && <span className="storage">Tab storage unavailable</span>}
        </div>
        <Planner expired={expired} offline={offline} key={(wedding.event_id ?? 'sample')+index} plan={plan} wedding={wedding} loading={loading} change={()=>show(1-index)}/>
        <footer><Bloom/> <span>Fictional guest lists only · {wedding.event_id===null?'Sample loaded on this device':'Plan available in this tab for 24 hours'}</span>
          <span>OR-Tools CP-SAT</span></footer>
      </> : null}
    </main>
    {upload && <ImportGuests close={()=>setUpload(false)} select={select}/>}
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
