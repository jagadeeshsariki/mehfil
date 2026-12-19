import { useMemo, useRef, useState } from 'react'
import { Accessibility, ChevronLeft, ChevronRight, CircleDashed, LayoutGrid, List, Search, X } from 'lucide-react'
import type { Wedding, Plan } from './api'
import { groupTables, matchesTable, matches, number, type Group } from './seating'
import { GuestName, RoundTable, TableDetails, Venue, zones } from './Venue'
import { MoveFocus } from './MoveFocus'
import { Checks, Story } from './Story'

const PAGE=5

function TableList({tables,query,open}:{tables:Group[],query:string,open:(id:string)=>void}) {
  const [page,setPage]=useState(0)
  const pages=Math.ceil(tables.length/PAGE)
  return <div className="list">
    <table>
      <thead><tr><th>Table</th><th>Guests</th><th>Seats</th></tr></thead>
      <tbody>{tables.slice(page*PAGE,(page+1)*PAGE).map(t=>{
        const Zone=zones[t.zone]
        return <tr key={t.id}>
          <td><button className="list-title" data-zone={t.zone} onClick={()=>open(t.id)}>
            <RoundTable group={t} query={query}/>
            <div><b>{t.name}</b><span><Zone/>{t.zone}</span></div>
          </button></td>
          <td><div className="wrap">{t.people.map(g=><GuestName seat={g} query={query} key={g.id}/>)}</div></td>
          <td>{t.people.length} / {t.capacity}</td>
        </tr>
      })}</tbody>
    </table>
    {pages>1 && <div className="pages">
      <button className="icon" disabled={!page} aria-label="Previous page" onClick={()=>setPage(page-1)}><ChevronLeft/></button>
      {page+1} / {pages}
      <button className="icon" disabled={page+1===pages} aria-label="Next page" onClick={()=>setPage(page+1)}><ChevronRight/></button>
    </div>}
  </div>
}

type Props = {offline:boolean,expired:boolean,wedding:Wedding,plan:Plan,loading:boolean,change:()=>void}
const filters = {...zones, 'Accessible':Accessibility, 'Open seats':CircleDashed}
type Filter = keyof typeof filters

export function Planner({wedding,plan,loading,change,offline,expired}:Props) {
  const [search,setSearch]=useState('')
  const [filter,setFilter]=useState<Filter>()
  const [changes,setChanges]=useState(false)
  const [list,setList]=useState(false)
  const [opened,setOpened]=useState('')
  const [index,setIndex]=useState(0)
  const [replay,setReplay]=useState(0)
  const [focus,setFocus]=useState(false)
  const panel=useRef<HTMLElement>(null)
  const base=wedding.plans[0]
  const groups=useMemo(()=>groupTables(plan,base),[plan,base])
  const query=search.trim().toLowerCase()
  const selected=groups.find(t=>t.id===opened)
  const visible=groups.filter(t=>(!changes || t.touched) && matchesTable(t,query)
    && (!filter || (filter==='Accessible'? t.accessible>0 : filter==='Open seats'?t.open>0:t.zone===filter)))
  const filtered=!!(query || filter || changes)
  function clear() {setSearch('');setFilter(undefined);setChanges(false)}
  function showMove(i:number) {
    clear()
    setList(false)
    setIndex(i)
    setFocus(true)
    setReplay(v=>v+1)
    requestAnimationFrame(()=>{
      panel.current?.querySelector<HTMLButtonElement>('.focus button')?.focus({preventScroll:true})
      const rect=panel.current?.getBoundingClientRect()
      if (rect && (rect.top<0 || rect.bottom>innerHeight)) panel.current?.scrollIntoView({block:'start'})
    })
  }
  const late=plan.version===2
  return <div className="layout">
    <section ref={panel} className="sheet" aria-label="Seating plan">
      {focus && plan.moved_guests[index] ? <MoveFocus key={replay} move={plan.moved_guests[index]}
        groups={groups} base={base} plan={plan} back={()=>{
          setFocus(false)
          requestAnimationFrame(()=>panel.current?.querySelector<HTMLButtonElement>('.segment button')?.focus())
        }}/> : <>
      <div className="tools">
        <div className="segment" role="group" aria-label="View">
          <button aria-pressed={!list} onClick={()=>setList(false)}><LayoutGrid/>Map</button>
          <button aria-pressed={list} onClick={()=>setList(true)}><List/>List</button>
        </div>
        <label className="search">
          <Search/><span>Find</span><input type="search" value={search} aria-label="Find a guest, family or table"
            onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{
              if(e.key==='Enter' && visible.length===1 && !e.nativeEvent.isComposing) {
                // Avoid activating Close when the dialog takes focus during this keystroke.
                e.preventDefault()
                setOpened(visible[0].id)
              }
            }}/>
        </label>
        {late && <button className="only" aria-pressed={changes} onClick={()=>setChanges(!changes)}>Changes only</button>}
        <span className="table-count" aria-live="polite">{visible.length} {visible.length===1?'table':'tables'}</span>
      </div>
      {filtered && <div className="results">
        {!visible.length?'No matching tables.':query ? visible.slice(0,4).map(t=>
          <button className="link" key={t.id} onClick={()=>setOpened(t.id)}>
            {number(t.id)} · {t.people.find(g=>matches(g,query))?.name || t.name}
          </button>):'Showing '+(filter || 'changed tables')}
        {query && visible.length>4 && <span>+{visible.length-4}</span>}
        <button className="link clear" onClick={clear}><X/>Clear filters</button>
      </div>}
      {!visible.length ? <p className="empty" role="status">Try another guest or table name, or clear the filters to see everyone.</p> : list ? <TableList tables={visible} key={JSON.stringify([query,filter,changes])} query={query} open={setOpened}/> :
        <Venue groups={groups} visible={visible} query={query} open={t=>setOpened(t.id)} filtered={filtered}
          move={plan.moved_guests[index]} replay={replay}/>}
      <div className="legend" role="group" aria-label="Filter tables">
        {Object.entries(filters).map(([name,Icon])=><button key={name} data-zone={name} aria-pressed={filter===name}
          onClick={()=>setFilter(filter===name?undefined:name as Filter)}><Icon/>{name}</button>)}
      </div>
      <div className="key">
        <span>{list?'Select a table name for details.':'Select any table to see its guests.'}</span>
        {late && <><span><i/>New guest</span>{!!plan.moved_guests.length && <span><i className="rose"/>Moved guest</span>}</>}
      </div>
    </>}
    </section>
    <Story offline={offline || expired} wedding={wedding} plan={plan} loading={loading} change={change} index={index} showMove={showMove} open={setOpened}/>
    <Checks plan={plan} offline={offline}/>
    {selected && <TableDetails group={selected} query={query} plan={plan} close={()=>setOpened('')} go={t=>setOpened(t.id)}/>}
  </div>
}
