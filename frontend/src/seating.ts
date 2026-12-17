import type { Guest, Plan, Table } from './api'

export type Seat = Guest & { change?: 'new' | 'moved' }
export type Group = Table & {
  people: Seat[]
  touched: boolean
  open: number
  accessibleOpen: number
}

export function groupTables(plan: Plan, base: Plan): Group[] {
  const groups = new Map<string, Seat[]>()
  for (const {id} of plan.tables) groups.set(id, [])
  for (const guest of plan.guests) {
    const id = plan.assignments[guest.id]
    const change = !Object.hasOwn(base.assignments, guest.id) ? 'new'
      : base.assignments[guest.id] !== id ? 'moved' : undefined
    groups.get(id)!.push({...guest, change})
  }
  return plan.tables.map(table => {
    const people = groups.get(table.id)!
    const open = table.capacity - people.length
    return {
      ...table, people, open,
      touched: people.some(g => g.change) || plan.moved_guests.some(g => g.from === table.id),
      accessibleOpen: Math.min(open, table.accessible - people.filter(g => g.wheelchair).length)
    }
  })
}

export function number(id: string) {
  return id.slice(1).padStart(2, '0')
}

export function matches(guest: Guest, query: string) {
  return !!query && [guest.id, guest.family, guest.name].some(s => s.toLowerCase().includes(query))
}

export function matchesTable(t: Group, query: string) {
  return !query || [t.name, t.id, number(t.id), t.zone].some(s => s.toLowerCase().includes(query))
    || t.people.some(g => matches(g, query))
}
