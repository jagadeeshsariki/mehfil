import { validatePlan } from './validation'
import precomputed from './sample-plan.json'

export type Guest = {
  id: string, name: string, family: string, elder?: boolean, wheelchair?: boolean, late?: boolean
}
export type Table = {
  id: string, name: string, capacity: number, accessible: number,
  zone: 'Heated' | 'Sheltered' | 'By the door'
}
export type Plan = {
  guests: Guest[], tables: Table[], assignments: Record<string, string>,
  status: 'OPTIMAL' | 'FEASIBLE', quality: 'proven_optimal' | 'best_found', never_together: [string, string][],
  version: number, created_at: number, late_count: number,
  moved_guests: {id: string, name: string, from: string, to: string, reasons: string[]}[],
  metrics: {moves: number, elapsed_ms: number, spare_seats: number, spare_accessible: number, warm_elders: number, elders: number}
}
export type Sample = 'wedding' | 'mini'
export type Session = {event_id: string, token: string}
export type LiveWedding = Session & {source: Sample | 'csv', requestId:string | null, read:boolean, plans: Plan[], expires_at: number}

type Preview = {event_id:null, token:null, source:'wedding', requestId:null, read:false, plans:Plan[]}
export const sample:Preview = {
  event_id:null, token:null, source:'wedding', requestId:null, read:false,
  plans:[precomputed as unknown as Plan]
}
validatePlan(sample.plans[0])
export type Wedding = LiveWedding | Preview

const api = import.meta.env.VITE_API_URL || '/api'
const key = 'mehfil.event.v2'

export function savedSession(): Session | 'sample' | null {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (data==='sample') return data
    if (data && /^[a-f0-9]{32}$/.test(data.event_id) && /^[a-f0-9]{64}$/.test(data.token)) return data
  } catch { /* Private browsing may disable storage. */ }
  return null
}

export function remember({event_id,token}:Wedding) {
  try {
    sessionStorage.setItem(key, JSON.stringify(event_id===null?'sample':{event_id,token}))
    return true
  } catch { return false }
}

export class ExpiredPlan extends Error {}

export class SeatingConflict extends Error {
  conflicts: string[]
  constructor(conflicts: string[]) {
    super(conflicts.join(' '))
    this.conflicts = conflicts
  }
}

export async function request(body?: object, session?: Session, busy?:(retrying:boolean)=>void): Promise<LiveWedding> {
  const path = session ? '/events/' + session.event_id + (body ? '/rsvp' : '/plans') : '/events'
  const headers = new Headers({'Content-Type':'application/json'})
  if (session) headers.set('Authorization', 'Bearer ' + session.token)
  const send = async () => {
    if (!navigator.onLine) throw Error('You’re offline. Reconnect and try again.')
    try {
      return await fetch(api + path, {
        method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000)
      })
    } catch (err) {
      if (err instanceof DOMException && err.name==='TimeoutError')
        throw Error('The solver took too long. Check your connection and try again.')
      throw Error('We couldn’t reach the seating service. Check your connection and try again.')
    }
  }
  let res = await send()
  // Stagger retries across browsers. Never repeat an ambiguous network failure.
  const overloaded = () => res.status===429 || res.status===503
  if (overloaded()) {
    busy?.(true)
    try {
      for (const delay of [600,1200,2400]) {
        await new Promise(resolve=>setTimeout(resolve,delay*(1+Math.random())))
        res = await send()
        if (!overloaded()) break
      }
    } finally { busy?.(false) }
    if (overloaded()) throw Error('The seating service is still busy. Your plan is safe. Please try again in a moment.')
  }
  if (res.status===404 && session) throw new ExpiredPlan('This saved wedding is no longer available. Plans expire after 24 hours. Open the sample or import your CSV again.')
  if (res.status>=500) throw Error('The seating service is temporarily unavailable. Try again in a moment.')
  if (!res.headers.get('content-type')?.includes('application/json')) throw Error('Check the API connection and try again.')
  const data = await res.json().catch(()=>null)
  if (!data) throw Error('The seating service sent an empty response. Try again.')
  if (res.status === 422 && data.conflicts?.length) throw new SeatingConflict(data.conflicts)
  if (!res.ok) {
    if (res.status===400 && body && 'csv' in body && typeof data.error==='string') throw Error(data.error)
    throw Error('We couldn’t load that plan. Please try again or open a new sample.')
  }
  if (!Array.isArray(data.plans) || !data.plans.length || data.plans.length>2 ||
      (session && body && data.plans.length!==2) || (session && data.event_id!==session.event_id) ||
      !data.event_id || !(session?.token || data.token))
    throw Error('No complete seating plan arrived. Please try again.')
  for (const [index,plan] of data.plans.entries()) {
    if (plan?.version!==index+1) throw Error('No complete seating plan arrived. Please try again.')
    validatePlan(plan,index===1 ? data.plans[0] : undefined)
  }
  return {...data, token: session?.token ?? data.token, requestId:res.headers.get('apigw-requestid'), read:!body}
}

export function initialEvent(busy?:(retrying:boolean)=>void) {
  const session = savedSession()
  return session && session!=='sample' ? request(undefined,session,busy) : Promise.resolve(sample)
}

export function download(plan: Plan) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2)], {type:'application/json'}))
  const link = document.createElement('a')
  link.download = 'mehfil-' + plan.guests.length + '.json'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
