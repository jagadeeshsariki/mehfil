import { ArrowRight, LoaderCircle, Snowflake } from 'lucide-react'
import { Bloom, Flowers, Garland, Rangoli } from './Decor'

// The illustrated invitation shows the two tables in the sample scenario.
// Live plans, checks and timings are only displayed after a successful solve.
function InvitationArt() {
  return <div className="cover-art">
    <Rangoli/><Rangoli/>
    <svg viewBox="0 0 590 552" role="img" aria-label="Sample wedding invitation. Three open seats at Genda and one at Gulab.">
      <defs>
        <radialGradient id="bulb"><stop stopColor="#ffe588"/><stop offset="1" stopColor="#f9b33a" stopOpacity="0"/></radialGradient>
        <linearGradient id="cloth" x2="0" y2="1"><stop stopColor="#933e4e"/><stop offset="1" stopColor="#55172d"/></linearGradient>
      </defs>
      <g fill="none" stroke="#e6bd7c">
        <rect x="13" y="13" width="564" height="526" rx="15"/>
        <rect x="19" y="19" width="552" height="514" rx="12" strokeDasharray="2 5"/>
        <path d="M54 501V222Q54 191 83 187Q69 138 125 126Q121 91 189 85Q252 83 295 44Q338 83 401 85Q469 91 465 126Q521 138 507 187Q536 191 536 222V501" strokeWidth="1.7"/>
      </g>
      {Array.from({length:4},(_,i)=><g key={i} transform={`translate(${15+i*140} 12)`}><Garland span={140} depth={i===1||i===2?35:57}/></g>)}
      {[0,1].map(i=><g key={i} transform={i?'translate(590) scale(-1 1)':''}>
        <g transform="translate(24 22) scale(1.6)"><Flowers/></g>
        <g transform="translate(62 34) scale(.78)"><Flowers/></g>
        <g transform="translate(34 65) scale(.88)"><Flowers/></g>
        <g transform="translate(81 187) scale(.78)"><Flowers/></g>
        <g transform="translate(42 509) scale(1.42)"><Flowers/></g>
        <g transform="translate(78 519) scale(.78)"><Flowers/></g>
        <path d="M155 12V85 M103 508H249 M111 513H240" stroke="#cba76b" fill="none"/>
        <path d="M155 58l5 12 -5 11 -5 -11Z" fill="#ffcf72"/>
      </g>)}
      <g textAnchor="middle" fill="#f9d49a">
        <text x="295" y="127" fontSize="17" letterSpacing="3">WINTER RECEPTION</text>
        <text x="295" y="191" fill="#fff4d9" fontFamily="Cormorant,serif" fontSize="55" fontWeight="650">Aarav <tspan fill="#ffd180">&amp;</tspan> Ananya</text>
        <text x="295" y="225" fontSize="19">New Delhi  ·  20 December 2026</text>
        {['Genda','Gulab'].map((name,k)=><g key={name} transform={`translate(${181+k*228} 355)`}>
          <circle r="62" fill="url(#cloth)" stroke="#f1c885" strokeWidth="2"/>
          <circle r="55" fill="none" stroke="#e2b778" strokeDasharray="2 4"/>
          {Array.from({length:10},(_,i)=><circle key={i} cy="-81" r="11" transform={`rotate(${36*i})`}
            fill={i<(k?9:7)?'#ffca79':'#193733'} stroke="#ffe5ab" strokeWidth="2" strokeDasharray={i<(k?9:7)?undefined:'5 3'}/>)}
          <text y="10" fontSize="38" fontWeight="700" fill="#fff8d8">0{k+1}</text>
          <text y="126" fill="#ffedcc" fontSize="22" fontWeight="600">{name}</text>
        </g>)}
      </g>
      <g transform="translate(295 510) scale(.6)"><Flowers/></g>
    </svg>
  </div>
}

export function Welcome({start,waiting,slow,offline}:{offline:boolean,start:()=>void,waiting:boolean,slow:boolean}) {
  return <div className="welcome">
    <section>
      <div className="eyebrow"><Snowflake/> Winter wedding seating</div>
      <h1>Seat 400 guests.<br/><em>Move just one.</em></h1>
      <p>When four more guests RSVP at 7 PM, fit all 400 at the reception with just one table change.</p>
      <button className="start" disabled={waiting || offline} onClick={start}>
        {waiting?<><LoaderCircle className="spin"/>Solving…</>:<>Try the sample wedding <ArrowRight/></>}
      </button>
      <div className="cover-note" role="status">{waiting?
        (slow?'The first solve can take a little longer. Still checking the seating plan…':'Finding tables for the first 396 guests…'):
        '396 seated · 4 open seats · 1 late family'}</div>
    </section>
    <InvitationArt/>
    <div className="cover-foot"><Bloom/> <span>Built with AWS Lambda, API Gateway and DynamoDB</span></div>
  </div>
}
