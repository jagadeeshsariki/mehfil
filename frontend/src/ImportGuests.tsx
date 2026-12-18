import { useEffect, useRef, useState } from 'react'
import { Download, FileSpreadsheet, LoaderCircle, Upload, X } from 'lucide-react'
import { ConflictNotice } from './Conflict'
import { request, type Wedding } from './api'

export function ImportGuests({close, select}: {close:()=>void, select:(e:Wedding)=>void}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [file, setFile] = useState<File>()
  const [loading, setLoading] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error, setError] = useState<Error>()
  useEffect(()=>{ dialog.current?.showModal() },[])
  async function submit() {
    if (!file || loading) return
    setError(undefined)
    setLoading(true)
    try {
      if (!file.size) throw Error('This file is empty. Choose a CSV with at least one guest.')
      if (file.size > 128 * 1024) throw Error('Choose a CSV smaller than 128 KB.')
      const csv = new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer())
      const event = await request({csv},undefined,setBusy)
      select(event)
      close()
    } catch (e) {
      setError(e instanceof TypeError ? new Error('Save your CSV with UTF-8 encoding and try again.') :
        e instanceof Error ? e : new Error('Could not import. Check the CSV and try again.'))
      setLoading(false)
    }
  }
  return <dialog ref={dialog} aria-labelledby="upload-title" onCancel={e=>loading ? e.preventDefault() : close()}>
    <div className="dialog-head">
      <h2 id="upload-title">Import guest list</h2>
      <button className="icon" aria-label="Close" disabled={loading} onClick={close}><X/></button>
    </div>
    <p>Seat up to 400 guests at this venue. Use fictional data only. Imported plans are saved in DynamoDB and available for 24 hours in this tab.</p>
    <a href="/wedding-400.csv" download><Download size={16}/> Download sample CSV</a>
    <label className="file"><FileSpreadsheet size={25}/><b>{file?.name || 'Choose a CSV file'}</b>
      <span>UTF-8 · Up to 128 KB</span>
      <input type="file" aria-label="Choose a CSV file" accept=".csv,text/csv" disabled={loading}
        onChange={e=>{setFile(e.target.files?.[0]);setError(undefined)}}/>
    </label>
    <details>
      <summary>How to fill in the eight columns</summary>
      <p>Use a unique <b>id</b>, a guest <b>name</b> and a shared <b>family</b> label. Set <b>side</b> to bride or groom.</p>
      <p>For <b>elder</b> and <b>wheelchair</b>, use 1 for yes and 0 for no. Set <b>rsvp</b> to confirmed or late.</p>
      <p>Leave <b>never_together</b> blank or list guest IDs separated by a vertical bar, such as g012|g025.</p>
    </details>
    <p className="note">A successful import replaces the open wedding in this tab. Save JSON first to keep a copy.</p>
    {error && <ConflictNotice error={error}/>}
    <div className="actions">
      <button className="link" disabled={loading} onClick={close}>Cancel</button>
      <button disabled={loading || !file} onClick={()=>void submit()}>
        {loading ? <><LoaderCircle className="spin"/>{busy?'Busy, retrying…':'Seating guests…'}</> : <><Upload/>Import &amp; seat guests</>}
      </button>
    </div>
  </dialog>
}
