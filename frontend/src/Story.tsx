import { useState } from 'react'
import { Accessibility, ArrowRight, BadgeCheck, ChevronLeft, ChevronRight, CircleCheck, Flame, LoaderCircle,
  MailOpen, Play, RotateCcw, ShieldCheck, TriangleAlert, UserRoundPlus, UsersRound, UserRoundMinus } from 'lucide-react'
import type { Wedding, Plan } from './api'
import { groupTables, number } from './seating'
import { Rangoli } from './Decor'
import { ConflictDemo } from './Conflict'

type StoryProps = {
  wedding:Wedding, plan:Plan, loading:boolean, change:()=>void, index:number,
  showMove:(index:number)=>void, open:(id:string)=>void
}

function explain(base:Plan, plan:Plan, move:Plan['moved_guests'][number]) {
  // With zero moves a new wheelchair user can only use a currently open,
  // convertible seat. Explain a forced move only when we can prove it.
  const options=groupTables(base,base).filter(t=>t.accessibleOpen>0)
  const other = plan.guests.find(g=>g.wheelchair && !Object.hasOwn(base.assignments,g.id)
    && plan.never_together.some(pair=>pair.includes(g.id) && pair.includes(move.id)))
  if (other && options.length===1 && options[0].id===move.from) {
    return `Only ${options[0].name} had an open wheelchair space. ${other.name} needs it and must sit apart from ${move.name.split(' ')[0]}.`
  }
  return move.reasons.join(' ')
}

export function Story({wedding,plan,loading,change,index,showMove,open}:StoryProps) {
  const base=wedding.plans[0]
  const count=plan.guests.length-base.guests.length
  const moves=plan.moved_guests
  const move=moves[index]
  const sample=wedding.source!=='csv'
  const table=(id:string)=>plan.tables.find(t=>t.id===id)!
  const arrived=plan.guests.filter(g=>!Object.hasOwn(base.assignments,g.id))
  const arrivalTables = [...new Set(arrived.map(g=>plan.assignments[g.id]))]
  if (plan.version===1) {
    return <section className="invitation">
      <Rangoli/>
      <div className="eyebrow"><MailOpen/> {plan.late_count?'Late RSVP':'Guest list complete'}</div>
      <h2>{!plan.late_count?'Everyone is seated.':sample?'The Mehtas can make it.':`${plan.late_count} pending ${plan.late_count===1?'guest':'guests'}`}</h2>
      <p>{!plan.late_count?'Select a table to see its guests, or search for a name.':sample?
        'Four guests. Four seats left. Nirmala needs wheelchair access. Can the family sit together?':
        'Confirm all guests marked late and see who needs to change tables.'}</p>
      {!!plan.late_count && <button disabled={loading} onClick={change}>
        {loading?<><LoaderCircle className="spin"/> Solving…</>:<><UserRoundPlus/>Add late RSVP<ArrowRight/></>}
      </button>}
    </section>
  }
  return <section className="invitation outcome">
    <Rangoli/>
    <div className="eyebrow"><CircleCheck/> After RSVP
      <button className="reset" onClick={change} disabled={loading}><RotateCcw/>{sample?'Reset demo':'View original'}</button>
    </div>
    <h2>{moves.length===1?'Only 1 guest moved.':moves.length===0?'Nobody moved.':moves.length+' guests moved.'}</h2>
    <p className="delta">{count} added <i/> {base.guests.length-moves.length} kept their tables</p>
    {arrivalTables.length===1 && <button className="destination" onClick={()=>open(arrivalTables[0])}>
      {sample?'Mehtas':'New guests'} at {number(arrivalTables[0])} · {table(arrivalTables[0]).name}<ArrowRight/>
    </button>}
    {move && <div className="transfer">
      <div className="transfer-head">
        <b>{move.name}</b>
        {moves.length>1 && <div className="switch">
          <button aria-label="Previous move" onClick={()=>showMove((index+moves.length-1)%moves.length)}><ChevronLeft/></button>
          {index+1}/{moves.length}
          <button aria-label="Next move" onClick={()=>showMove((index+1)%moves.length)}><ChevronRight/></button>
        </div>}
        <button className="replay" onClick={()=>showMove(index)}><Play/> Replay move</button>
      </div>
      <div className="journey">{[move.from,move.to].map((id,i)=>
        <button key={id} onClick={()=>open(id)}><span>{number(id)}</span>{table(id).name}
          {i===0 && <ArrowRight/>}</button>)}</div>
      <p>{explain(base,plan,move)}</p>
    </div>}
  </section>
}

export function Checks({plan}:{plan:Plan}) {
  const [conflict,setConflict] = useState(false)
  const m = plan.metrics
  const total = plan.guests.length
  const wheel = plan.guests.filter(g=>g.wheelchair).length
  const pairs = plan.never_together.length
  const items = [
    {Icon:UsersRound, label:'Guests seated', value:total, goal:total},
    {Icon:Flame, label:'Elders near heaters', value:m.warm_elders, goal:m.elders},
    {Icon:Accessibility, label:'Wheelchair needs met', value:wheel, goal:wheel},
    {Icon:UserRoundMinus, label:'Pairs kept apart', value:pairs, goal:pairs}
  ]
  return <section className="checks">
    <div className="check-head"><h2>Plan check</h2><ShieldCheck/></div>
    <ul>{items.map(({Icon,label,value,goal})=><li key={label} className={goal===value?'':'partial'}>
      <Icon/><span>{label}</span><b>{value} <small>/ {goal}</small></b>{goal===value?<CircleCheck/>:<TriangleAlert/>}
    </li>)}</ul>
    <div className="quality"><BadgeCheck/>{plan.quality==='proven_optimal'?'Proven optimal':'Best found'} <small>{import.meta.env.VITE_API_URL?'AWS Lambda':'Local SAM'} · {m.elapsed_ms} ms</small></div>
    {plan.tables.length===40 && <button className="link test" onClick={()=>setConflict(true)}>
      Test a conflict <ArrowRight/></button>}
    {conflict && <ConflictDemo tables={plan.tables} close={()=>setConflict(false)}/>}
  </section>
}
