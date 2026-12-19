import { useState } from 'react'
import { Accessibility, ArrowRight, CircleCheck, Flame, LoaderCircle,
  MailOpen, Play, RotateCcw, ShieldCheck, TriangleAlert, UserRoundPlus, UsersRound, UserRoundMinus } from 'lucide-react'
import type { Wedding, Plan } from './api'
import { groupTables, number, type Group } from './seating'
import { Rangoli } from './Decor'
import { validatePlan } from './validation'
import { ConflictDemo } from './Conflict'

type StoryProps = {
  wedding:Wedding, plan:Plan, offline:boolean, loading:boolean, change:()=>void, index:number,
  showMove:(index:number)=>void, open:(id:string)=>void
}

function explain(base:Plan, plan:Plan, move:Plan['moved_guests'][number], options:Group[]) {
  // With zero moves a new wheelchair user can only use a currently open,
  // convertible seat. Explain a forced move only when we can prove it.
  const other = plan.guests.find(g=>g.wheelchair && !Object.hasOwn(base.assignments,g.id)
    && plan.never_together.some(pair=>pair.includes(g.id) && pair.includes(move.id)))
  if (other && options.length===1 && options[0].id===move.from) {
    const minimum=plan.moved_guests.length===1?' Keeping every table unchanged would break that rule. One move is enough.':''
    return `Only ${options[0].name} had an open wheelchair space. ${other.name} needs it and must sit apart from ${move.name.split(' ')[0]}.${minimum}`
  }
  return move.reasons.join(' ')
}

export function Story({wedding,plan,loading,change,index,showMove,open,offline}:StoryProps) {
  const base=wedding.plans[0]
  const count=plan.guests.length-base.guests.length
  const moves=plan.moved_guests
  const options=groupTables(base,base).filter(t=>t.accessibleOpen>0)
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
      {!!plan.late_count && <button disabled={loading || (offline && !wedding.plans[1])} onClick={change}>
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
    {!!moves.length && <ul className="moves" aria-label="Moved guests">
    {moves.map((move,i)=><li key={move.id} className="transfer" aria-current={i===index}>
      <div className="transfer-head">
        <b>{move.name}</b>
        <button className="replay" onClick={()=>showMove(i)}
          aria-label={moves.length===1?'Replay move':'Replay move for '+move.name}><Play/> Replay move</button>
      </div>
      <div className="journey">{[move.from,move.to].map((id,i)=>
        <button key={id} aria-label={(i===0?'From table ':'To table ')+number(id)+', '+table(id).name} onClick={()=>open(id)}><span>{number(id)}</span>{table(id).name}
          {i===0 && <ArrowRight/>}</button>)}</div>
      <h3>Why this move?</h3>
      <p>{explain(base,plan,move,options)}</p>
    </li>)}
    </ul>}
  </section>
}

export function Checks({plan,offline}:{plan:Plan,offline:boolean}) {
  const [conflict,setConflict] = useState(false)
  const result = validatePlan(plan)
  const total = plan.guests.length
  const wheel = plan.guests.filter(g=>g.wheelchair).length
  const pairs = plan.never_together.length
  const items = [
    {Icon:UsersRound, label:'Guests seated', value:result.seated, goal:total},
    {Icon:Flame, label:'Elders near heaters', value:result.warm, goal:result.elders},
    {Icon:Accessibility, label:'Wheelchair needs met', value:result.wheelchair, goal:wheel},
    {Icon:UserRoundMinus, label:'Pairs kept apart', value:result.separated, goal:pairs}
  ]
  return <section className="checks">
    <div className="check-head"><h2>Plan check</h2><ShieldCheck/></div>
    <ul>{items.map(({Icon,label,value,goal})=><li key={label} className={goal===value?'':'partial'}>
      <Icon/><span>{label}</span><b>{value} <small>/ {goal}</small></b>{goal===value?<CircleCheck/>:<TriangleAlert/>}
    </li>)}</ul>
    <div className="manual"><b>Compare to manual seating</b>
      <p>{result.passed} of {result.checks} checks passed across {total} assignments, {plan.tables.length*2} table limits and {pairs} separation rules.</p>
    </div>
    {plan.tables.length===40 && <button className="link test" disabled={offline} onClick={()=>setConflict(true)}>
      Test a conflict <ArrowRight/></button>}
    {conflict && <ConflictDemo tables={plan.tables} close={()=>setConflict(false)}/>}
  </section>
}
