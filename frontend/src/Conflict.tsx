import { useEffect, useRef, useState } from 'react'
import { Accessibility, CircleAlert, LoaderCircle, X } from 'lucide-react'
import { request, SeatingConflict, type Table } from './api'
import { number } from './seating'

function explainShortage(message:string) {
  const match = /^Wheelchair spaces required (\d+), available (\d+)\. (Add .*)$/.exec(message)
  if (!match) return message
  const [,needed,available,fix] = match
  return `${needed} guests need wheelchair access. The hall has space for only ${available}. ${fix}`
}

export function ConflictNotice({error}:{error:Error}) {
  if (!(error instanceof SeatingConflict)) return <p role="alert" className="file-error">{error.message}</p>
  return <div role="alert" className="conflict">
    <strong><CircleAlert/> No valid seating plan</strong>
    {error.conflicts.slice(0,5).map((s,i)=><p key={i}>{explainShortage(s)}</p>)}
    {error.conflicts.length>5 && <details><summary>All other conflicts</summary>
      {error.conflicts.slice(5).map((s,i)=><p key={i}>{explainShortage(s)}</p>)}</details>}
    <p>Your current plan is unchanged.</p>
  </div>
}

// A separate fictional import exercises the same capacity check as real CSVs.
// Never send the open event's token or switch the session for this test.
export function ConflictDemo({tables,close}:{tables:Table[],close:()=>void}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy,setBusy] = useState(false)
  const [result, setResult] = useState<Error>()
  const spots = tables.filter(t=>t.accessible>0)
  const capacity = spots.reduce((sum,t)=>sum+t.accessible,0)
  const needed = capacity+1
  useEffect(()=>{
    dialog.current?.showModal()
    const csv = ['id,name,family,side,elder,wheelchair,rsvp,never_together',
      ...Array.from({length:needed},(_,i)=>`test${i},Guest ${i+1},Group ${i},bride,0,1,confirmed,`)].join('\n')
    request({csv},undefined,setBusy).then(()=>setResult(new Error('This example was feasible. Your plan is unchanged.')))
      .catch(e=>setResult(e instanceof Error?e:new Error('Could not run the check.')))
  }, [needed])
  return <dialog className="stress" ref={dialog} onCancel={close} aria-labelledby="test-title">
    <div className="dialog-head">
      <div className="eyebrow">Separate test · Fictional guests</div>
      <button className="icon" aria-label="Close" onClick={close}><X/></button>
    </div>
    <h2 id="test-title">What if {needed} guests need wheelchair access?</h2>
    <p>The hall has {capacity} wheelchair spaces across {spots.length} tables. Each symbol below represents one space.</p>
    <div className="spot-chart">
      {spots.map(t=><div key={t.id}>
        {Array.from({length:t.accessible},(_,i)=><Accessibility key={i}/>)}<span>{number(t.id)}</span>
      </div>)}
      <div className="short"><Accessibility/><span>Short 1</span></div>
    </div>
    {result?<ConflictNotice error={result}/>:<div className="wait" role="status"><LoaderCircle className="spin"/>{busy?'Busy, retrying…':'Checking with the solver…'}</div>}
    <div className="actions"><button onClick={close}>Back to my plan</button></div>
  </dialog>
}
