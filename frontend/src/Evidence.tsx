import { BadgeCheck, Cloud, Database, Timer } from 'lucide-react'
import type { Plan, Wedding } from './api'
import { validatePlan } from './validation'

export function Evidence({wedding,plan}:{wedding:Wedding,plan:Plan}) {
  const cloud=!!import.meta.env.VITE_API_URL
  const added=plan.guests.length-wedding.plans[0].guests.length
  const {checks,passed}=validatePlan(plan)
  const ms=plan.metrics.elapsed_ms
  if (wedding.event_id===null) return <section className="evidence" aria-label="Sample details">
    <b><Cloud/>Precomputed sample</b>
    <span><Timer/>Original Lambda solve <strong>{ms} ms</strong></span>
    <span>Adding the late RSVP runs a live solve.</span>
  </section>
  const time=ms<50?'under 0.1':(ms/1000).toFixed(1)
  return <>
    {added>0 && <div className="verdict" role="status">
      <BadgeCheck/>
      <b>{added} {added===1?'guest':'guests'} added, {plan.moved_guests.length} moved</b>
      <span>{plan.quality==='proven_optimal'?'Proven optimal':'Best found'} in {time} s</span>
      <strong>{checks-passed} rules broken</strong>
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
