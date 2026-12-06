import { useCallback, useEffect, useRef, useState } from 'react'
import { BadgeCheck, Box, Code2, Image, LoaderCircle, PackagePlus, ShieldCheck, Upload } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest, API_BASE_URL } from '../lib/api.js'

const acceptByType = {
  decal: '.png,.jpg,.jpeg,.webp',
  image: '.png,.jpg,.jpeg,.webp',
  model3d: '.glb',
  script: '.lua,.luau,.goa',
}

function assetUrl(path) {
  return `${API_BASE_URL}${path.replace(/^\/api/, '')}`
}

function AssetIcon({ type, size = 17, className = '' }) {
  const Icon = type === 'decal' || type === 'image' ? Image : type === 'model3d' ? Box : Code2
  return <Icon className={className} size={size} />
}

export default function Catalog() {
  const { token, user } = useAuth()
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [mine, setMine] = useState([])
  const [assetType, setAssetType] = useState('decal')
  const [rigs, setRigs] = useState(['R6', 'R15'])
  const [dialect, setDialect] = useState('luau')
  const [attachment, setAttachment] = useState('hat')
  const [file, setFile] = useState(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const fileInputRef = useRef(null)

  const refresh = useCallback(async () => {
    const query = new URLSearchParams()
    if (filter) query.set('type', filter)
    if (search.trim()) query.set('search', search.trim())
    const catalog = await apiRequest(`/catalog/items${query.size ? `?${query}` : ''}`)
    setItems(catalog)
    if (token) setMine(await apiRequest('/ugc/mine', { token }))
    else setMine([])
  }, [filter, search, token])

  useEffect(() => {
    let active = true
    Promise.resolve().then(refresh)
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refresh])

  function toggleRig(rig) {
    setRigs((current) => current.includes(rig)
      ? current.filter((entry) => entry !== rig)
      : [...current, rig])
  }

  async function submitAsset(event) {
    event.preventDefault()
    if (!token || !file) return
    if (rigs.length === 0) {
      setError('Select at least one compatible avatar rig.')
      return
    }
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const body = new FormData()
      body.append('metadata', JSON.stringify({
        title,
        description,
        assetType,
        rigs,
        ...(assetType === 'script' ? { dialect } : {}),
        ...(assetType === 'model3d' ? { attachment } : {}),
      }))
      body.append('file', file)
      await apiRequest('/ugc', { method: 'POST', token, body })
      setFile(null)
      setTitle('')
      setDescription('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      await refresh()
      setNotice('Submitted for moderation. It will stay private until a moderator approves it.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function searchCatalog(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  async function openScriptInStudio(item) {
    setError('')
    try {
      const response = await fetch(assetUrl(item.assetUrl))
      if (!response.ok) throw new Error('Could not download the approved script.')
      const source = await response.text()
      window.localStorage.setItem('golast-studio-script-v1', source)
      navigate(`/studio?dialect=${encodeURIComponent(item.dialect || 'luau')}`)
    } catch (requestError) {
      setError(requestError.message || 'Could not save this script as a local Studio draft.')
    }
  }

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-[11px] font-bold uppercase tracking-[.16em] text-emerald-300">Community creations</p><h1 className="mt-1 text-2xl font-black text-white">Catalog</h1><p className="mt-1 text-sm text-zinc-400">Browse moderated decals, images, 3D assets, and Goa scripts.</p></div>
          {['admin', 'moderator'].includes(user?.role) && <Link className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs font-bold text-sky-300 hover:bg-white/5" to="/moderation"><ShieldCheck size={15} /> Moderation</Link>}
        </header>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="min-w-0">
            <form className="mb-4 flex flex-wrap gap-2" onSubmit={searchCatalog}>
              <input aria-label="Search catalog" className="h-10 min-w-44 flex-1 rounded-lg border border-white/8 bg-zinc-900 px-3 text-sm text-white outline-none focus:border-sky-400/50" onChange={(event) => setSearch(event.target.value)} placeholder="Search approved items" value={search} />
              <select aria-label="Filter by item type" className="h-10 rounded-lg border border-white/8 bg-zinc-900 px-3 text-xs text-zinc-200" onChange={(event) => setFilter(event.target.value)} value={filter}>
                <option value="">All types</option><option value="decal">Decals</option><option value="image">2D images</option><option value="model3d">3D models</option><option value="script">Goa scripts</option>
              </select>
              <button className="h-10 rounded-lg bg-sky-600 px-4 text-xs font-extrabold text-white hover:bg-sky-500" type="submit">Search</button>
            </form>

            {error && <p className="mb-3 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}
            {loading ? <p className="flex items-center gap-2 py-12 text-sm text-zinc-500"><LoaderCircle className="animate-spin" size={17} /> Loading catalog…</p> : items.length === 0 ? <div className="rounded-2xl border border-white/8 bg-zinc-900 px-5 py-12 text-center"><PackagePlus className="mx-auto text-zinc-600" size={28} /><p className="mt-3 text-sm font-bold text-zinc-300">Nothing published here yet</p><p className="mt-1 text-xs text-zinc-500">Approved community items will appear in this catalog.</p></div> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item) => <article className="overflow-hidden rounded-xl border border-white/8 bg-zinc-900" key={item.id}>
                <div className="grid aspect-[4/3] place-items-center overflow-hidden bg-zinc-950">
                  {item.assetType === 'image' || item.assetType === 'decal' ? <img alt={item.title} className="h-full w-full object-contain" loading="lazy" src={assetUrl(item.assetUrl)} /> : <AssetIcon className="text-emerald-300" size={32} type={item.assetType} />}
                </div>
                <div className="p-3">
                  <div className="flex items-start gap-2"><h2 className="min-w-0 flex-1 truncate text-sm font-extrabold text-white">{item.title}</h2><BadgeCheck className="shrink-0 text-emerald-400" size={15} /></div>
                  <p className="mt-1 line-clamp-2 min-h-8 text-[11px] leading-relaxed text-zinc-500">{item.description || 'Community asset'}</p>
                  <div className="mt-3 flex items-center justify-between gap-2"><span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-zinc-500"><AssetIcon type={item.assetType} size={12} />{item.assetType}</span><span className="text-[9px] text-zinc-600">{item.rigs.join(' · ')}</span></div>
                  <div className="mt-3 flex items-center justify-between gap-2"><span className="truncate text-[10px] text-zinc-500">by {item.creator}</span>{item.assetType === 'script' ? <button className="rounded-md border border-white/10 px-2.5 py-1.5 text-[10px] font-bold text-zinc-300 hover:bg-white/5" onClick={() => openScriptInStudio(item)} type="button">Open in Studio</button> : <a className="rounded-md border border-white/10 px-2.5 py-1.5 text-[10px] font-bold text-zinc-300 hover:bg-white/5" download href={assetUrl(item.assetUrl)}>Get asset</a>}</div>
                </div>
              </article>)}
            </div>}
          </section>

          <aside className="space-y-4">
            <section className="rounded-xl border border-white/8 bg-zinc-900 p-4">
              <div className="mb-3 flex items-center gap-2"><Upload className="text-emerald-300" size={17} /><h2 className="text-sm font-extrabold text-white">Submit an asset</h2></div>
              {user ? <form className="space-y-3" onSubmit={submitAsset}>
                <label className="block text-[11px] font-bold text-zinc-400">Title
                  <input className="mt-1.5 h-9 w-full rounded-md border border-white/8 bg-zinc-950 px-2.5 text-xs text-white outline-none focus:border-emerald-400/50" maxLength={80} minLength={3} onChange={(event) => setTitle(event.target.value)} required value={title} />
                </label>
                <label className="block text-[11px] font-bold text-zinc-400">Description
                  <textarea className="mt-1.5 min-h-16 w-full rounded-md border border-white/8 bg-zinc-950 px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-400/50" maxLength={1000} onChange={(event) => setDescription(event.target.value)} value={description} />
                </label>
                <label className="block text-[11px] font-bold text-zinc-400">Asset type
                  <select className="mt-1.5 h-9 w-full rounded-md border border-white/8 bg-zinc-950 px-2 text-xs text-white" onChange={(event) => { setAssetType(event.target.value); setFile(null) }} value={assetType}>
                    <option value="decal">Decal</option><option value="image">2D image</option><option value="model3d">3D model (GLB)</option><option value="script">Goa script</option>
                  </select>
                </label>
                {assetType === 'script' && <label className="block text-[11px] font-bold text-zinc-400">Goa dialect
                  <select className="mt-1.5 h-9 w-full rounded-md border border-white/8 bg-zinc-950 px-2 text-xs text-white" onChange={(event) => setDialect(event.target.value)} value={dialect}><option value="luau">Luau</option><option value="lua55">Lua 5.5</option></select>
                </label>}
                {assetType === 'model3d' && <label className="block text-[11px] font-bold text-zinc-400">Avatar attachment
                  <select className="mt-1.5 h-9 w-full rounded-md border border-white/8 bg-zinc-950 px-2 text-xs text-white" onChange={(event) => setAttachment(event.target.value)} value={attachment}>
                    <option value="hat">Head</option><option value="back">Back</option><option value="torso">Torso</option><option value="leftHand">Left hand</option><option value="rightHand">Right hand</option>
                  </select>
                </label>}
                <fieldset><legend className="mb-1.5 text-[11px] font-bold text-zinc-400">Compatible avatar rigs</legend><div className="flex gap-2">
                  {['R6', 'R15'].map((rig) => <label className="inline-flex items-center gap-1.5 rounded-md bg-zinc-950 px-2.5 py-2 text-[10px] font-semibold text-zinc-300" key={rig}><input checked={rigs.includes(rig)} onChange={() => toggleRig(rig)} type="checkbox" />{rig}</label>)}
                </div></fieldset>
                <label className="block text-[11px] font-bold text-zinc-400">Asset file
                  <input accept={acceptByType[assetType]} className="mt-1.5 block w-full text-[10px] text-zinc-500 file:mr-2 file:rounded-md file:border-0 file:bg-zinc-800 file:px-2 file:py-1.5 file:text-[10px] file:font-bold file:text-zinc-200" onChange={(event) => setFile(event.target.files?.[0] ?? null)} ref={fileInputRef} required type="file" />
                </label>
                {error && <p className="rounded-md border border-red-400/20 bg-red-400/10 px-2.5 py-2 text-[10px] text-red-300" role="alert">{error}</p>}
                {notice && <p className="rounded-md border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-2 text-[10px] text-emerald-200" role="status">{notice}</p>}
                <button className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-emerald-400 text-xs font-extrabold text-zinc-950 hover:bg-emerald-300 disabled:opacity-50" disabled={submitting || !file} type="submit">{submitting ? <LoaderCircle className="animate-spin" size={14} /> : <Upload size={14} />}{submitting ? 'Submitting…' : 'Submit for review'}</button>
                <p className="text-[10px] leading-relaxed text-zinc-600">All uploads are private until approved. PNG/JPEG/WebP ≤ 8 MiB; GLB ≤ 25 MiB with no external resources; Goa source ≤ 64 KiB. Scripts are stored as text and are never run by this website or API.</p>
              </form> : <p className="text-xs leading-relaxed text-zinc-500">Sign in to submit an asset. All submissions are held for moderator review.</p>}
            </section>

            {user && <section className="rounded-xl border border-white/8 bg-zinc-900 p-4">
              <h2 className="mb-3 text-sm font-extrabold text-white">Your submissions</h2>
              {mine.length === 0 ? <p className="text-xs text-zinc-600">No submissions yet.</p> : <div className="space-y-2">{mine.map((item) => <div className="flex items-center gap-2 rounded-lg bg-zinc-950 p-2.5" key={item.id}>
                <AssetIcon type={item.assetType} size={15} /><span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-zinc-300">{item.title}</span><span className={`shrink-0 rounded px-1.5 py-1 text-[9px] font-bold uppercase ${item.status === 'approved' ? 'bg-emerald-400/10 text-emerald-300' : item.status === 'rejected' ? 'bg-red-400/10 text-red-300' : 'bg-amber-400/10 text-amber-200'}`}>{item.status.replace('-', ' ')}</span>
              </div>)}</div>}
            </section>}
          </aside>
        </div>
      </div>
    </main>
  )
}
