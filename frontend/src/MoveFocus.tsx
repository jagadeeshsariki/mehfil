import {useState} from 'react'
import { ArrowLeft, ArrowRight, Play } from 'lucide-react'
import type {Plan} from './api'
import {Quality} from './Quality'
import {Rangoli} from './Decor'
import {groupTables, number, type Group} from './seating'
import {RoundTable} from './Venue'

type Props={base:Plan,plan:Plan,groups:Group[],move:Plan['moved_guests'][number],back:()=>void}

// Playback is entirely local. The rings always compare the two saved snapshots.
export function MoveFocus({base,plan,groups,move,back}:Props) {
  const [before,setBefore]=useState(false)
  const [run,setRun]=useState(0)
  const original=groupTables(base,base)
  const initials=move.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('')
  const arrivals=groups.filter(t=>t.id===move.from || t.id===move.to)
    .flatMap(t=>t.people.filter(g=>g.change==='new').map(g=>({...g,table:t.name})))
  return <section className="focus" aria-label="Move replay">
    <div className="tools">
      <button className="link" onClick={back}><ArrowLeft/> Full map</button>
      <div className="segment">
        <button aria-pressed={before} onClick={()=>setBefore(true)}>Before</button>
        <button aria-pressed={!before} onClick={()=>setBefore(false)}>After</button>
      </div>
      <button className="link" onClick={()=>{setBefore(false);setRun(r=>r+1)}}><Play/>Replay</button>
    </div>
    <div className={'theatre'+(before?' before':'')} key={String(before)+run}>
      <Rangoli/><Rangoli/>
      <div className="eyebrow">Table {number(move.from)} <ArrowRight/> Table {number(move.to)}</div>
      <h2>{move.name}</h2>
      <Quality plan={before?base:plan}/>
      <div className="duet">
        {[move.from,move.to].map(id=>{
          const old=original.find(t=>t.id===id)!
          const updated=groups.find(t=>t.id===id)!
          const t=before?old:updated
          return <div key={id} className="focus-table" data-zone={t.zone}>
            <RoundTable group={t} person={before?move.id:undefined}/>
            <h3>{t.name}</h3>
            <p>{t.people.length} of {t.capacity} seated</p>
          </div>
        })}
        <div className="flight" aria-hidden="true">
          <svg viewBox="0 0 120 60" fill="none" stroke="#f4c992" strokeWidth="3" strokeLinecap="round">
            <path d="M4 40 Q60 -12 116 40" strokeDasharray="4 6"/>
            <path d="M98 40H116L112 23"/>
          </svg>
          {!before && <div className="marker">{initials}</div>}
        </div>
      </div>
      <div className="focus-summary">
        {before ? <p>The pink dot marks {move.name}’s original table.</p> :
          arrivals.length>0 ? <>
            <div className="eyebrow">New arrivals at {[...new Set(arrivals.map(g=>g.table))].join(' & ')}</div>
            <div className="arrivals">{arrivals.map(g=><span key={g.id}>{g.name}</span>)}</div>
          </> : <p>{move.reasons.join(' ')}</p>}
      </div>
    </div>
  </section>
}
