import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Box, Circle, Code2, Copy, Eye, LoaderCircle, Play, Plus, Rocket, Trash2, X } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'
import SceneViewport from '../components/SceneViewport.jsx'
import { createTemplateParts, getExperienceTemplate } from '../data/experienceTemplates.js'

const StudioScriptEditor = lazy(() => import('../components/StudioScriptEditor.jsx'))

const genres = ['Adventure', 'Building', 'Obby', 'Racing', 'Roleplay', 'Simulator', 'Strategy', 'Other']

const initialForm = { title: 'Untitled World', description: 'A new world made in Golast Studio.', genre: 'Building', thumbnailUrl: '' }
const scriptStorageKey = 'golast-studio-script-v1'
const initialScript = '-- Goa script draft\nprint("Welcome to Goa in Golast Studio")\n'

function loadScriptDraft() {
  try {
    return { source: window.localStorage.getItem(scriptStorageKey) ?? initialScript, error: '' }
  } catch {
    return { source: initialScript, error: 'Browser storage is unavailable; this draft will only last for this session.' }
  }
}

function createPart(shape, count) {
  return {
    id: crypto.randomUUID(),
    name: `${shape === 'sphere' ? 'Sphere' : 'Part'} ${count}`,
    shape,
    x: 0,
    y: 0.5,
    z: 0,
    scaleX: 2,
    scaleY: 1,
    scaleZ: 2,
    color: shape === 'sphere' ? '#83b7e9' : '#7cdb9b',
    roughness: shape === 'sphere' ? 0.48 : 0.72,
    metalness: shape === 'sphere' ? 0.08 : 0,
    clearcoat: shape === 'sphere' ? 0.08 : 0,
  }
}

export default function Studio() {
  const { user, token, loading } = useAuth()
  const navigate = useNavigate()
  const template = getExperienceTemplate(new URLSearchParams(window.location.search).get('template'))
  const [form, setForm] = useState(() => ({
    ...initialForm,
    title: template.title,
    description: template.summary,
    genre: template.genre,
  }))
  const [parts, setParts] = useState(() => createTemplateParts(template).map((part) => ({
    roughness: part.shape === 'sphere' ? 0.48 : 0.72,
    metalness: part.shape === 'sphere' ? 0.08 : 0,
    clearcoat: part.shape === 'sphere' ? 0.08 : 0,
    ...part,
  })))
  const [selectedId, setSelectedId] = useState(() => parts[0]?.id ?? '')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [playtesting, setPlaytesting] = useState(false)
  const [workspace, setWorkspace] = useState('world')
  const [scriptDialect, setScriptDialect] = useState(() => (
    new URLSearchParams(window.location.search).get('dialect') === 'lua55' ? 'lua55' : 'luau'
  ))
  const [scriptDraft, setScriptDraft] = useState(loadScriptDraft)
  const selectedPart = useMemo(() => parts.find((part) => part.id === selectedId) ?? null, [parts, selectedId])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(scriptStorageKey, scriptDraft.source)
        setScriptDraft((current) => current.error ? { ...current, error: '' } : current)
      } catch {
        setScriptDraft((current) => ({
          ...current,
          error: 'Could not save this draft on the device; it will only last for this session.',
        }))
      }
    }, 300)
    return () => window.clearTimeout(timer)
  }, [scriptDraft.source])

  if (loading) return <main className="flex min-w-0 flex-1 items-center justify-center text-zinc-400">Loading your account…</main>
  if (!user) return <Navigate replace to="/auth?returnTo=%2Fstudio" />

  function updatePart(field, value) {
    if (['x', 'y', 'z'].includes(field)) value = Math.max(-100, Math.min(100, value))
    if (['scaleX', 'scaleY', 'scaleZ'].includes(field)) value = Math.max(0.25, Math.min(24, value))
    if (['roughness', 'metalness', 'clearcoat'].includes(field)) value = Math.max(0, Math.min(1, value))
    setParts((current) => current.map((part) => part.id === selectedId ? { ...part, [field]: value } : part))
  }

  function addPart(shape) {
    if (parts.length >= 100) return
    const part = createPart(shape, parts.length + 1)
    setParts((current) => [...current, part])
    setSelectedId(part.id)
  }

  function duplicatePart() {
    if (!selectedPart || parts.length >= 100) return
    const duplicate = { ...selectedPart, id: crypto.randomUUID(), name: `${selectedPart.name} Copy`, x: selectedPart.x + 2 }
    setParts((current) => [...current, duplicate])
    setSelectedId(duplicate.id)
  }

  function deletePart() {
    if (!selectedPart) return
    const nextParts = parts.filter((part) => part.id !== selectedId)
    setParts(nextParts)
    setSelectedId(nextParts[0]?.id ?? '')
  }

  function updateScript(source) {
    setScriptDraft((current) => ({ ...current, source }))
  }

  async function publishExperience(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const game = await apiRequest('/games', {
        method: 'POST',
        token,
        body: JSON.stringify({ ...form, scene: parts }),
      })
      navigate(`/games/${game.id}`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-w-0 flex-1 px-3 py-5 sm:px-5 lg:px-7">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link aria-label="Back to discover" className="grid size-9 place-items-center rounded-lg border border-white/8 bg-zinc-900 text-zinc-300 hover:bg-zinc-800" to="/"><ArrowLeft size={17} /></Link>
            <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-300">Official Golast Studio</p><h1 className="text-lg font-extrabold text-white">Studio <span className="text-xs font-medium text-zinc-500">· {template.name}</span></h1></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-zinc-900 px-3 text-xs font-bold text-zinc-200 hover:bg-zinc-800" onClick={() => setPlaytesting(true)} type="button"><Play fill="currentColor" size={14} /> Playtest</button>
            <button className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-400 px-3 text-xs font-extrabold text-zinc-950 hover:bg-emerald-300" onClick={() => document.getElementById('publish-experience')?.scrollIntoView({ behavior: 'smooth' })} type="button"><Rocket size={15} /> Publish</button>
          </div>
        </div>

        <div className="grid min-h-[570px] overflow-hidden rounded-2xl border border-white/8 bg-zinc-950 lg:grid-cols-[210px_minmax(0,1fr)_270px]">
          <aside className="border-b border-white/8 bg-[#191c1f] p-3 lg:border-b-0 lg:border-r">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400">Explorer</h2><span className="text-[10px] text-zinc-600">{parts.length} objects</span></div>
            <div className="space-y-1">
              <div className="flex h-8 items-center gap-2 rounded-md px-2 text-xs font-semibold text-zinc-300"><Eye className="text-emerald-300" size={14} /> Workspace</div>
              {parts.map((part) => (
                <button className={`flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-xs ${selectedId === part.id ? 'bg-sky-400/15 font-bold text-sky-200' : 'text-zinc-400 hover:bg-white/5 hover:text-white'}`} key={part.id} onClick={() => setSelectedId(part.id)} type="button">
                  {part.shape === 'sphere' ? <Circle size={13} /> : <Box size={13} />}{part.name}
                </button>
              ))}
            </div>
            <div className="mt-5 border-t border-white/8 pt-3">
              <h3 className="mb-2 px-1 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Insert object</h3>
              <div className="grid grid-cols-2 gap-2">
                <button className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-white/8 bg-zinc-900 text-[11px] font-bold text-zinc-300 hover:border-emerald-300/30 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40" disabled={parts.length >= 100} onClick={() => addPart('block')} type="button"><Plus size={13} /><Box size={13} /> Block</button>
                <button className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-white/8 bg-zinc-900 text-[11px] font-bold text-zinc-300 hover:border-emerald-300/30 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40" disabled={parts.length >= 100} onClick={() => addPart('sphere')} type="button"><Plus size={13} /><Circle size={13} /> Sphere</button>
              </div>
            </div>
          </aside>

          <section aria-label={workspace === 'world' ? 'Studio workspace' : 'Goa script workspace'} className="flex min-h-[400px] flex-col bg-[#111519]">
            <div className="flex h-10 items-center justify-between border-b border-white/8 px-3">
              <div aria-label="Studio workspace" className="flex items-center gap-1" role="group">
                <button aria-pressed={workspace === 'world'} className={`rounded-md px-2 py-1 text-[10px] font-bold ${workspace === 'world' ? 'bg-white/10 text-zinc-200' : 'text-zinc-500 hover:text-zinc-300'}`} onClick={() => setWorkspace('world')} type="button"><Eye className="mr-1 inline" size={12} />World</button>
                <button aria-pressed={workspace === 'script'} className={`rounded-md px-2 py-1 text-[10px] font-bold ${workspace === 'script' ? 'bg-white/10 text-zinc-200' : 'text-zinc-500 hover:text-zinc-300'}`} onClick={() => setWorkspace('script')} type="button"><Code2 className="mr-1 inline" size={12} />Script</button>
              </div>
              {workspace === 'world' && <div className="flex gap-1">
                <button aria-label="Duplicate selected object" className="grid size-7 place-items-center rounded text-zinc-400 hover:bg-white/5 hover:text-white disabled:opacity-40" disabled={!selectedPart || parts.length >= 100} onClick={duplicatePart} type="button"><Copy size={14} /></button>
                <button aria-label="Delete selected object" className="grid size-7 place-items-center rounded text-zinc-400 hover:bg-red-400/10 hover:text-red-300 disabled:opacity-40" disabled={!selectedPart} onClick={deletePart} type="button"><Trash2 size={14} /></button>
              </div>}
              {workspace === 'script' && <span className="pr-1 text-[10px] text-zinc-600">Editor only</span>}
            </div>
            {workspace === 'world' ? <>
              <SceneViewport className="min-h-[400px] flex-1" onSelect={setSelectedId} parts={parts} selectedId={selectedId} />
              <div className="flex h-8 items-center justify-between border-t border-white/8 px-3 text-[10px] text-zinc-600"><span>Golast scene preview</span><span>Drag to orbit · Scroll to zoom</span></div>
            </> : (
              <Suspense fallback={<div className="grid min-h-[400px] flex-1 place-items-center text-xs text-zinc-500">Loading Goa editor…</div>}>
                <StudioScriptEditor
                  dialect={scriptDialect}
                  onChange={updateScript}
                  onDialectChange={setScriptDialect}
                  storageError={scriptDraft.error}
                  value={scriptDraft.source}
                />
              </Suspense>
            )}
          </section>

          <aside className="border-t border-white/8 bg-[#191c1f] p-4 lg:border-l lg:border-t-0">
            <h2 className="mb-4 text-[11px] font-extrabold uppercase tracking-wider text-zinc-400">Properties</h2>
            {selectedPart ? (
              <div className="space-y-4">
                <label className="block text-[11px] font-bold text-zinc-400">Name
                  <input className="mt-1.5 h-9 w-full rounded-md border border-white/8 bg-zinc-950 px-2.5 text-xs text-white outline-none focus:border-emerald-400/50" maxLength={40} onChange={(event) => updatePart('name', event.target.value)} required value={selectedPart.name} />
                </label>
                <div><p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Position</p><div className="grid grid-cols-3 gap-2">
                  {['x', 'y', 'z'].map((axis) => <label className="text-[10px] font-semibold uppercase text-zinc-500" key={axis}>{axis}<input className="mt-1 h-8 w-full rounded-md border border-white/8 bg-zinc-950 px-2 text-xs text-white outline-none focus:border-emerald-400/50" max={100} min={-100} onChange={(event) => updatePart(axis, Number(event.target.value))} step="0.5" type="number" value={selectedPart[axis]} /></label>)}
                </div></div>
                <div><p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500">Scale</p><div className="grid grid-cols-3 gap-2">
                  {[['scaleX', 'X'], ['scaleY', 'Y'], ['scaleZ', 'Z']].map(([axis, label]) => <label className="text-[10px] font-semibold uppercase text-zinc-500" key={axis}>{label}<input className="mt-1 h-8 w-full rounded-md border border-white/8 bg-zinc-950 px-2 text-xs text-white outline-none focus:border-emerald-400/50" max={24} min={0.25} onChange={(event) => updatePart(axis, Number(event.target.value))} step="0.25" type="number" value={selectedPart[axis]} /></label>)}
                </div></div>
                <label className="flex items-center justify-between text-[11px] font-bold text-zinc-400">Color<input aria-label="Part color" className="size-8 cursor-pointer rounded border-0 bg-transparent" onChange={(event) => updatePart('color', event.target.value)} type="color" value={selectedPart.color} /></label>
                <div className="space-y-3 border-t border-white/8 pt-3">
                  <h3 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">PBR surface</h3>
                  {[['roughness', 'Roughness'], ['metalness', 'Metalness'], ['clearcoat', 'Clearcoat']].map(([field, label]) => {
                    const fallback = field === 'roughness'
                      ? selectedPart.shape === 'sphere' ? 0.48 : 0.72
                      : field === 'metalness' || field === 'clearcoat'
                        ? selectedPart.shape === 'sphere' ? 0.08 : 0
                        : 0
                    const value = selectedPart[field] ?? fallback
                    return <label className="block text-[10px] font-semibold text-zinc-400" key={field}>{label}<span className="float-right tabular-nums text-zinc-500">{value.toFixed(2)}</span>
                      <input aria-label={label} className="mt-1.5 w-full accent-emerald-400" max="1" min="0" onChange={(event) => updatePart(field, Number(event.target.value))} step="0.01" type="range" value={value} />
                    </label>
                  })}
                </div>
                <div className="rounded-md border border-white/6 bg-zinc-950/60 p-2.5 text-[10px] leading-relaxed text-zinc-600">Changes appear in the viewport immediately.</div>
              </div>
            ) : <p className="text-xs text-zinc-500">Select an object to edit its properties.</p>}
          </aside>
        </div>

        <form className="mt-4 rounded-2xl border border-white/8 bg-zinc-900 p-4 sm:p-5" id="publish-experience" onSubmit={publishExperience}>
          <div className="mb-4"><h2 className="text-sm font-extrabold text-white">Publish experience</h2><p className="mt-1 text-xs text-zinc-500">Your {template.name.toLowerCase()} template is now your own editable scene. Publish it for players to explore.</p></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input aria-label="Experience title" className="h-10 rounded-lg border border-white/8 bg-zinc-950 px-3 text-xs text-white outline-none focus:border-emerald-400/50" maxLength={80} minLength={3} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} placeholder="Experience title" required value={form.title} />
            <input aria-label="Description" className="h-10 rounded-lg border border-white/8 bg-zinc-950 px-3 text-xs text-white outline-none focus:border-emerald-400/50" maxLength={3000} minLength={10} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="Short description (at least 10 characters)" required value={form.description} />
            <select aria-label="Genre" className="h-10 rounded-lg border border-white/8 bg-zinc-950 px-3 text-xs text-white outline-none focus:border-emerald-400/50" onChange={(event) => setForm((current) => ({ ...current, genre: event.target.value }))} value={form.genre}>{genres.map((genre) => <option key={genre}>{genre}</option>)}</select>
            <input aria-label="Thumbnail URL (optional)" className="h-10 rounded-lg border border-white/8 bg-zinc-950 px-3 text-xs text-white outline-none focus:border-emerald-400/50" maxLength={2048} onChange={(event) => setForm((current) => ({ ...current, thumbnailUrl: event.target.value }))} placeholder="Thumbnail URL (optional)" type="url" value={form.thumbnailUrl} />
          </div>
          {error && <p className="mt-3 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-zinc-600">Up to 100 blocks and spheres · no uploaded scripts</p>
            <button className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-xs font-extrabold text-zinc-950 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-50" disabled={submitting || parts.length === 0} type="submit">{submitting ? <LoaderCircle className="animate-spin" size={15} /> : <Rocket size={15} />}{submitting ? 'Publishing…' : 'Publish world'}</button>
          </div>
        </form>
      </div>

      {playtesting && <div aria-label="Playtest" aria-modal="true" className="fixed inset-0 z-50 flex flex-col bg-[#0b0f12]" role="dialog">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4"><div className="flex items-center gap-2 text-sm font-bold text-white"><Play className="text-emerald-300" size={16} /> Playtest</div><button aria-label="Close playtest" className="grid size-9 place-items-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white" onClick={() => setPlaytesting(false)} type="button"><X size={18} /></button></div>
        <SceneViewport className="min-h-0 flex-1" parts={parts} />
      </div>}
    </main>
  )
}
