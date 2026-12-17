import {useEffect, useRef, useState} from 'react'
import { Accessibility, ArrowRight, ChevronLeft, ChevronRight, Flame, House, Sun, Wind, X } from 'lucide-react'
import type { Plan, Table } from './api'
import { Hall } from './Decor'
import { matches, number, type Group, type Seat } from './seating'

export const zones = { Heated: Flame, Sheltered: House, 'By the door': Wind }

export function RoundTable({group, query='', inspect=false}: {group: Group, query?: string, inspect?: boolean}) {
  const {capacity, id, people} = group
  return <svg viewBox="-46 -46 92 92" className="round" aria-hidden="true">
    <circle className="linen" r="27"/>
    <circle r="23.8" fill="none" stroke="currentColor" opacity=".35" strokeWidth=".85" strokeDasharray="2 2.8"/>
    <text className="number" y="7" textAnchor="middle">{number(id)}</text>
    {Array.from({length:capacity}, (_,i) => {
      const seat = people[i]
      const a = Math.PI*2*i/capacity
      const highlight = seat && matches(seat, query)
      return <g key={i} transform={`translate(${36*Math.sin(a)} ${-36*Math.cos(a)})`}
        className={'chair ' + (seat ? seat.change || '' : 'free') + (highlight?' found':'')}>
        {(highlight || seat?.change) && <circle r="8.5" className="outline-dot"/>}
        <circle r={inspect?7:5.1} className="place"/>
        {inspect && seat && <text fontSize="8" y="2.8" textAnchor="middle" fontWeight="800" fill="#1b2e30">{i+1}</text>}
        {!inspect && seat?.wheelchair && <circle r="2.45" fill="#20353f"/>}
      </g>
    })}
  </svg>
}

type Point = {x:number,y:number}

function arc(a:Point, b:Point, w:number, size:number) {
  // Trim the permanent arrow outside the seat rings. The moving marker
  // takes the full trip, including the source and destination tables.
  const vertical = a.x === b.x
  const cx = (a.x+b.x)/2 + (vertical?(a.x<w/2?125:-125):0)
  const cy = (a.y+b.y)/2 - (vertical?0:143)
  const edge = (p:Point) => {
    const dx=cx-p.x, dy=cy-p.y
    const scale=(size/2+4)/Math.hypot(dx,dy)
    return {x:p.x+dx*scale,y:p.y+dy*scale}
  }
  const start=edge(a), end=edge(b)
  const bend=vertical ? (a.x<w/2?35:-35) : 0
  const path = `M${start.x} ${start.y} Q${(start.x+end.x)/2+bend} ${(start.y+end.y)/2-(vertical?0:39)} ${end.x} ${end.y}`
  return {path, trip:`M${a.x} ${a.y} Q${cx} ${cy} ${b.x} ${b.y}`}
}

function Route({path, trip, name, reduced}: {path:string, trip:string, name:string, reduced:boolean}) {
  const initials=name.split(/\s+/).slice(0,2).map(s=>s[0]).join('')
  return <>
    <defs><marker id="direction" markerWidth="12" markerHeight="12" refX="9" refY="6"
      markerUnits="userSpaceOnUse" orient="auto">
      <path d="M0 0L12 6L0 12L3 6Z" fill="#fff5cc"/>
    </marker></defs>
    <path d={path} stroke="#351725" strokeWidth="7" fill="none"/>
    <path d={path} stroke="#fff0ce" strokeWidth="2.5" fill="none" markerEnd="url(#direction)"/>
    {!reduced && <g className="traveller">
      <circle r="18" fill="#9d254a" stroke="#fff4d4" strokeWidth="2"/>
      <text textAnchor="middle" y="5" fontSize="14" fontWeight="800" fill="#fff">{initials}</text>
      <animateMotion path={trip} begin="0s" dur="1.9s" fill="freeze" calcMode="spline"
        keyPoints="0;1" keyTimes="0;1" keySplines="0.3 0 0.35 1"/>
    </g>}
  </>
}

function usePreference(query:string) {
  const [active, setActive] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const list = matchMedia(query)
    const update = () => setActive(list.matches)
    list.addEventListener('change',update)
    return () => list.removeEventListener('change', update)
  },[query])
  return active
}

type MapProps = {
  groups: Group[], visible: Group[], query:string, open:(t:Group)=>void,
  move?:Plan['moved_guests'][number], replay:number, filtered:boolean
}

export function Venue({groups, visible, query, open, move, replay, filtered}: MapProps) {
  const narrow = usePreference('(max-width: 600px)')
  const reduced = usePreference('(prefers-reduced-motion: reduce)')
  const mini = groups.length === 4
  const compact = narrow && !mini
  const cols = mini?2:compact?4:8
  const rows = Math.ceil(groups.length/cols)
  const w = mini?600:compact?440:960
  const h = mini?410:compact?1035:590
  const size = mini?124:compact?84:86
  const gap = mini?70:compact?36:74
  const step = (w-gap-(mini?70:compact?48:90))/cols
  const layout = groups.map((table, i) => {
    const col = (i%cols)-cols/2
    return {table, x:w/2+(col+.5)*step+(col<0?-1:1)*gap/2, y:80+(Math.floor(i/cols)+.5)*(h-125)/rows}
  })
  const origin=layout.find(p=>p.table.id===move?.from)
  const dest=layout.find(p=>p.table.id===move?.to)
  const route=move && origin && dest && visible.includes(origin.table) && visible.includes(dest.table)
  return <div className={'venue'+(mini?' mini':'')} role="group" aria-label="Reception seating map" data-changed={!!move && !filtered}
    style={{aspectRatio:w+'/'+h}}>
    <Hall w={w} h={h} compact={compact} mini={mini}/>
    {layout.map(({table:t, x, y})=>{
      const match=visible.includes(t)
      const label = `Table ${number(t.id)}, ${t.name}, ${t.zone}, ${t.people.length} of ${t.capacity} seated`
      return <button key={t.id} type="button" disabled={!match} data-zone={t.zone} data-id={t.id}
        className={'place-btn'+(t.touched?' touched':'')+(filtered && match?' highlight':'')}
        title={label+(t.accessible?', wheelchair accessible':'')} aria-label={label}
        style={{width:size/w*100+'%',left:x/w*100+'%',top:y/h*100+'%'}}
        onClick={()=>open(t)}>
        <RoundTable group={t} query={query}/>
        {!!t.accessible && <span className="access-badge"><Accessibility aria-label="Accessible table"/></span>}
        <span className="hover-label">{t.name} · {t.people.length}/{t.capacity}</span>
      </button>
    })}
    {route && <svg className="route" key={replay+move.id+cols} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <Route name={move.name} {...arc(origin,dest,w,size)} reduced={reduced}/>
    </svg>}
  </div>
}

export function GuestName({seat,query}: {seat:Seat,query:string}) {
  return <span className={'guest '+(seat.change||'')+(matches(seat,query)?' match':'')} title={seat.name+' · '+seat.id}>
    <span>{seat.name}</span>
    {seat.elder && <Sun className="elder" aria-label="Elder"/>}
    {seat.wheelchair && <Accessibility className="access" aria-label="Wheelchair user"/>}
    {seat.change && <small>{seat.change}</small>}
  </span>
}

type DetailsProps = {group:Group, query:string, plan:Plan, close:()=>void, go:(t:Table)=>void}

export function TableDetails({group:t, query, plan, close, go}:DetailsProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(()=>{dialog.current?.showModal()},[])
  const Zone = zones[t.zone]
  const changes = plan.moved_guests.filter(g=>g.from===t.id || g.to===t.id)
  const wheelchair = t.people.filter(g=>g.wheelchair).length
  const index = plan.tables.findIndex(g => g.id === t.id)
  return <dialog className="table-pop" ref={dialog} aria-labelledby="table-title" onCancel={close}
    onClick={e=>{if(e.target===e.currentTarget) close()}}>
    <div>
      <div className="dialog-head">
        <div><div className="eyebrow">Table {number(t.id)} · {t.zone}</div><h2 id="table-title">{t.name}</h2></div>
        <button className="icon" aria-label="Close" onClick={close}><X/></button>
      </div>
      <div className="overview" data-zone={t.zone}>
        <RoundTable group={t} query={query} inspect/>
        <div>
          <b>{t.people.length} of {t.capacity} seated</b>
          <span><Zone/>{t.zone}</span>
          <span><Sun/>{t.people.filter(g=>g.elder).length} elders</span>
          <span><Accessibility/>{wheelchair} using wheelchair spaces</span>
          <span>{t.accessible ? t.accessibleOpen+' wheelchair spaces open' : 'No wheelchair spaces'}</span>
        </div>
      </div>
      <ol>{t.people.map((g,i)=><li key={g.id}><b>{i+1}</b><GuestName seat={g} query={query}/></li>)}</ol>
      {t.open>0 && <p className="open-seats">{t.open} {t.open===1?'seat':'seats'} open</p>}
      {changes.map(m=><div className="table-move" key={m.id}>
        <b>{m.name} · {number(m.from)} <ArrowRight/> {number(m.to)}</b> {m.reasons.join(' ')}
      </div>)}
      <p className="legend-note">Dots show occupancy. Guests choose their seats at the table.</p>
      <div className="stepper">
        <button className="link" onClick={()=>go(plan.tables[(index+plan.tables.length-1)%plan.tables.length])}><ChevronLeft/> Previous</button>
        <button className="link" onClick={()=>go(plan.tables[(index+1)%plan.tables.length])}>Next table <ChevronRight/></button>
      </div>
    </div>
  </dialog>
}
