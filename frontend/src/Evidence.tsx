import { BadgeCheck, Cloud, Database, Timer, TriangleAlert } from 'lucide-react'
import type { Plan, Wedding } from './api'

// Audit the returned assignments independently. This counts logical checks,
// not iterations in CP-SAT, and excludes preferences such as heater proximity.
export function audit(plan:Plan) {
  const occupancy=new Map(plan.tables.map(t=>[t.id,{seats:0,riders:0}]))
  let broken=0
  for(const guest of plan.guests) {
    const counts=occupancy.get(plan.assignments[guest.id])
    if(!counts) {broken++;continue}
    counts.seats++
    if(guest.wheelchair)counts.riders++
  }
  for(const t of plan.tables) {
    const counts=occupancy.get(t.id)!
    if(counts.seats>t.capacity)broken++
    if(counts.riders>t.accessible)broken++
  }
  for(const [a,b] of plan.never_together) {
    if(plan.assignments[a]===plan.assignments[b])broken++
  }
  return {broken,checks:plan.guests.length+2*plan.tables.length+plan.never_together.length}
}

export function Evidence({wedding,plan}:{wedding:Wedding,plan:Plan}) {
  const cloud=!!import.meta.env.VITE_API_URL
  const added=plan.guests.length-wedding.plans[0].guests.length
  const {broken}=audit(plan)
  const ms=plan.metrics.elapsed_ms
  if (wedding.event_id===null) return <section className="evidence" aria-label="Sample details">
    <b><Cloud/>Precomputed sample</b>
    <span><Timer/>Original Lambda solve <strong>{ms} ms</strong></span>
    <span>Adding the late RSVP runs a live solve.</span>
  </section>
  const time=ms<50?'under 0.1':(ms/1000).toFixed(1)
  return <>
    {added>0 && <div className={'verdict'+(broken?' failed':'')} role="status">
      {broken?<TriangleAlert/>:<BadgeCheck/>}
      <b>{added} {added===1?'guest':'guests'} added, {plan.moved_guests.length} moved</b>
      <span>{plan.quality==='proven_optimal'?'Proven optimal':'Best found'} in {time} s</span>
      <strong>{broken} {broken===1?'rule':'rules'} broken</strong>
    </div>}
    <section className="evidence" aria-label="Execution details">
      <b><Cloud/>{cloud?'Powered by AWS':'Local SAM'}</b>
      <span><Timer/>{cloud?'Lambda':'Local'} solve <strong>{ms} ms</strong></span>
      <span><Database/>{cloud?'DynamoDB':'Local database'} <strong>V{plan.version} saved</strong></span>
      {cloud && <span className="gateway" title="ID of the latest plan request, including a reload.">
        API Gateway {wedding.read?'read':'request'} ID <code>{wedding.requestId || 'Unavailable'}</code>
      </span>}
    </section>
  </>
}
