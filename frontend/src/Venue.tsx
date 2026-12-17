import {useEffect, useRef, useState} from 'react'
import { Accessibility, ArrowRight, ChevronLeft, ChevronRight, Flame, House, Sun, Wind, X } from 'lucide-react'
import type { Plan, Table } from './api'
import { Hall } from './Decor'
import { matches, number, type Group, type Seat } from './seating'

export const zones = { Heated: Flame, Sheltered: House, 'By the door': Wind }

export function RoundTable({group, query='', inspect=false, person}: {group: Group, query?: string, inspect?: boolean, person?: string}) {
  const {capacity, id, people} = group
  return <svg viewBox="-46 -46 92 92" className="round" aria-hidden="true">
    <circle className="linen" r="27"/>
    <circle r="23.8" fill="none" stroke="currentColor" opacity=".35" strokeWidth=".85" strokeDasharray="2 2.8"/>
    <text className="number" y="7" textAnchor="middle">{number(id)}</text>
    {Array.from({length:capacity}, (_,i) => {
      const seat = people[i]
      const a = Math.PI*2*i/capacity
      const highlight = seat && (person ? seat.id===person : matches(seat, query))
      return <g key={i} transform={`translate(${36*Math.sin(a)} ${-36*Math.cos(a)})`}
        className={'chair ' + (seat ? seat.change || '' : 'free') + (highlight?' found':'')}>
        {(highlight || seat?.change) && <circle r="8.5" className="outline-dot"/>}
        <circle r={inspect?7:5.1} className="place"/>
        {inspect && seat && <text fontSize="8" y="2.8" textAnchor="middle" fontWeight="800" fill="#1b2e30">{i+1}</text>}
      </g>
    })}
  </svg>
}

type Point = {x:number,y:number}

// Keep the animated and stationary paths identical and clear of the chairs.
// The top margin fits a high arc. Elsewhere follow the lanes between rows.
function routePath(a:Point, b:Point, size:number, step:number, rowHeight:number) {
  const edge = size/2 + 2
  if (a.y===b.y && a.y<80+rowHeight) {
    const top=a.y-edge
    return `M${a.x} ${top} C${a.x} ${top-32} ${b.x} ${top-32} ${b.x} ${top}`
  }
  if (a.x===b.x) {
    const x=a.x-step/2
    const dir=Math.sign(b.y-a.y)
    return `M${a.x-edge} ${a.y} L${x} ${a.y+16*dir} V${b.y-24*dir} L${b.x-edge+4} ${b.y-16*dir}`
  }
  const dir=Math.sign(b.x-a.x)
  const side=b.y>a.y?1:-1
  const y=a.y+side*rowHeight/2
  const x=b.x-dir*step/2
  if (a.y===b.y) {
    return `M${a.x} ${a.y-edge} L${a.x+20*dir} ${y} H${b.x-25*dir} L${b.x-12*dir} ${b.y-edge+1}`
  }
  return `M${a.x} ${a.y+side*edge} L${a.x+18*dir} ${y} H${x} V${b.y-24*side} L${b.x-dir*(edge-4)} ${b.y-16*side}`
}

function Route({path,reduced}: {path:string, reduced:boolean}) {
  return <>
    <defs><marker id="direction" markerWidth="12" markerHeight="12" refX="9" refY="6"
      markerUnits="userSpaceOnUse" orient="auto">
      <path d="M0 0L12 6L0 12L3 6Z" fill="#fff5cc"/>
    </marker></defs>
    <path d={path} stroke="#351725" strokeWidth="5" fill="none" strokeLinejoin="round"/>
    <path className="arrow" d={path} pathLength="1" stroke="#fff0ce" strokeWidth="2.5"
      fill="none" strokeLinejoin="round" markerEnd="url(#direction)"/>
    {!reduced && <circle r="4" className="traveller" fill="#ff6890" stroke="#fff6d4" strokeWidth="1.5">
      <animateMotion path={path} begin="0s" dur="1.6s" fill="freeze"/>
    </circle>}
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
        title={label+(t.accessible?', wheelchair accessible':'')}
        aria-label={label+', '+t.open+' open seats'+(t.accessible?', wheelchair accessible, '+t.accessibleOpen+(t.accessibleOpen===1?' wheelchair space open':' wheelchair spaces open'):'')}
        style={{width:size/w*100+'%',left:x/w*100+'%',top:y/h*100+'%'}}
        onClick={()=>open(t)}>
        <RoundTable group={t} query={query}/>
        {!!t.accessible && <span className="access-badge"><Accessibility aria-label="Accessible table"/></span>}
        <span className="hover-label">{t.name} · {t.people.length}/{t.capacity}</span>
      </button>
    })}
    {route && <svg className="route" key={replay+move.id+cols} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <Route path={routePath(origin,dest,size,step,(h-125)/rows)} reduced={reduced}/>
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
  const elders = t.people.filter(g=>g.elder).length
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
          <span><Sun/>{elders} {elders===1?'elder':'elders'}</span>
          <span><Accessibility/>{wheelchair} wheelchair {wheelchair===1?'user':'users'}</span>
          <span>{t.accessible ? t.accessibleOpen+(t.accessibleOpen===1?' wheelchair space open':' wheelchair spaces open') : 'No wheelchair spaces'}</span>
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
