import { BadgeCheck, CircleCheck } from 'lucide-react'
import type { Plan } from './api'

export function Quality({plan}:{plan:Plan}) {
  const proven = plan.quality==='proven_optimal'
  const Icon = proven ? BadgeCheck : CircleCheck
  return <span className="quality" data-quality={plan.quality}
    title={proven?'The solver proved that no valid plan has a better score.':'A valid plan was found. The solver has not proved it is optimal.'}>
    <Icon/>{proven?'Proven optimal':'Best found'}
  </span>
}
