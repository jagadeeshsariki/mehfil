import type { Plan } from './api'

// Validate at the network boundary, then use the same counts in both panels.
// Only assignments, table limits and separation rules count toward the audit.
export function validatePlan(plan:Plan, original?:Plan) {
  function check(ok:boolean): asserts ok {
    if (!ok) throw Error('The seating plan failed its checks. Please try again.')
  }
  check(Array.isArray(plan?.guests) && plan.guests.length>0 &&
    Array.isArray(plan.tables) && plan.tables.length>0 &&
    !!plan.assignments && Array.isArray(plan.moved_guests) && Array.isArray(plan.never_together) &&
    Number.isFinite(plan.metrics?.elapsed_ms) &&
    ((plan.status==='OPTIMAL' && plan.quality==='proven_optimal') ||
     (plan.status==='FEASIBLE' && plan.quality==='best_found')))

  const occupancy = new Map<string,{seats:number,riders:number,heated:boolean}>()
  for (const t of plan.tables) {
    check(typeof t?.id==='string' && !occupancy.has(t.id) &&
      Number.isInteger(t.capacity) && t.capacity>=0 && Number.isInteger(t.accessible) && t.accessible>=0)
    occupancy.set(t.id,{seats:0,riders:0,heated:t.zone==='Heated'})
  }
  const ids = new Set<string>()
  const seats = plan.assignments
  let wheelchair=0, elders=0, warm=0, spare=0, openAccess=0, separated=0, limitsPassed=0
  for (const g of plan.guests) {
    check(typeof g?.id==='string' && !ids.has(g.id) && Object.hasOwn(seats,g.id))
    ids.add(g.id)
    const at=occupancy.get(seats[g.id])
    check(!!at)
    at.seats++
    if (g.wheelchair) { at.riders++; wheelchair++ }
    if (g.elder) { elders++; if (at.heated) warm++ }
  }
  check(Object.keys(seats).length===ids.size)
  for (const t of plan.tables) {
    const at=occupancy.get(t.id)!
    if (at.seats<=t.capacity) limitsPassed++
    if (at.riders<=t.accessible) limitsPassed++
    spare+=t.capacity-at.seats
    openAccess+=Math.min(t.capacity-at.seats,t.accessible-at.riders)
  }
  for (const pair of plan.never_together) {
    check(Array.isArray(pair) && pair.length===2)
    const [a,b]=pair
    check(ids.has(a) && ids.has(b))
    if (seats[a]!==seats[b]) separated++
  }
  const checks=ids.size+2*occupancy.size+plan.never_together.length
  const passed=ids.size+limitsPassed+separated
  check(passed===checks)
  const m=plan.metrics
  check(m.spare_seats===spare && m.spare_accessible===openAccess &&
    m.elders===elders && m.warm_elders===warm && m.moves===plan.moved_guests.length)
  for (const move of plan.moved_guests) {
    check(ids.has(move?.id) && occupancy.has(move.from) && move.from!==move.to &&
      seats[move.id]===move.to && Array.isArray(move.reasons))
  }
  if (original) {
    const changed=new Set(original.guests.filter(g=>seats[g.id]!==original.assignments[g.id]).map(g=>g.id))
    check(ids.size===original.guests.length+original.late_count)
    for (const move of plan.moved_guests) {
      check(changed.delete(move.id) && original.assignments[move.id]===move.from)
    }
    check(changed.size===0)
  }
  return {checks,passed,seated:ids.size,wheelchair,separated,elders,warm}
}
