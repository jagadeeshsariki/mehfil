import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CalendarDays, Check, ChevronDown, Download, LoaderCircle, MapPin, Upload, X } from 'lucide-react'
import './style.css'
import { Welcome } from './Welcome'
import { Evidence } from './Evidence'
import { download, initialEvent, savedSession, remember, request, type Wedding } from './api'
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
  const [slow, setSlow] = useState(false)
  const [error, setError] = useState<Error>()
  const [upload, setUpload] = useState(false)
  const [offline,setOffline] = useState(!navigator.onLine)
  const title = useRef<HTMLHeadingElement>(null)
  const [saved, setSaved] = useState(true)
  const plan = wedding?.plans[index]
  const welcome = !restore && !wedding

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
  function show(i:number) {
    setError(undefined)
    if (wedding?.plans[i]) setIndex(i)
    else if (wedding && i===1) void load(()=>request({},wedding))
  }
  useEffect(() => { if(restore) void load(initialEvent) }, [restore])
  return <>
    <header><div className="container nav">
      <div className="brand"><Bloom/>Mehfil</div>
      {plan && <label className="source">
        <select aria-label="Guest list" disabled={loading || offline} value={wedding?.source ?? 'wedding'} onChange={e=>{
          const sample = e.target.value
          void load(()=>request({sample}))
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
      {offline && <p className="alert" role="status">You’re offline. {plan?
        'You can still review the open plan. Reconnect for new seating changes.':
        'Reconnect to load a seating plan.'}</p>}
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
        {plan ? <button className="icon" aria-label="Dismiss" onClick={()=>setError(undefined)}><X/></button> :
          restore && <><button onClick={()=>void load(initialEvent)}>Retry</button>
          <button onClick={()=>void load(()=>request({sample:'wedding'}))}>Try the sample wedding</button></>}
      </div>}
      {welcome && <Welcome offline={offline} waiting={loading} slow={slow} start={()=>void load(()=>request({sample:'wedding'}))}/>}
      {loading && !welcome && <div role="status" className={'solving'+(plan?'':' initial-wait')}>
        <LoaderCircle className="spin"/><span>{slow?'Still solving…':'Solving…'}</span>
        {slow?'The first solve can take a little longer. You can leave this page open.':plan?'Checking tables and seating rules.':'Finding a table for every guest.'}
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
        <Planner offline={offline} key={wedding.event_id+index} plan={plan} wedding={wedding} loading={loading} change={()=>show(1-index)}/>
        <footer><Bloom/> <span>Fictional guest lists only · Plan available in this tab for 24 hours</span>
          <span>OR-Tools CP-SAT</span></footer>
      </> : null}
    </main>
    {upload && <ImportGuests close={()=>setUpload(false)} select={select}/>}
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
