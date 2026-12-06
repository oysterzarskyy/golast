import { useEffect, useMemo, useState } from 'react'
import { BadgeCheck, Download, LoaderCircle, ShieldCheck, XCircle } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import SceneViewport from '../components/SceneViewport.jsx'
import { useAuth } from '../context/useAuth.js'
import { apiRequest, API_BASE_URL } from '../lib/api.js'

export default function ModerationReview() {
  const { token, user, loading } = useAuth()
  const { token: reviewToken } = useParams()
  const navigate = useNavigate()
  const [item, setItem] = useState(null)
  const [assetUrl, setAssetUrl] = useState('')
  const [script, setScript] = useState('')
  const [notes, setNotes] = useState('')
  const [loadingAsset, setLoadingAsset] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const previewParts = useMemo(() => [], [])
  const previewAssets = useMemo(() => (
    item?.assetType === 'model3d' && assetUrl
      ? [{ attachment: item.attachment, name: item.title, url: assetUrl }]
      : []
  ), [assetUrl, item])

  useEffect(() => {
    if (!token || !reviewToken) return undefined
    let active = true
    let objectUrl = ''
    async function loadReview() {
      try {
        const [reviewItem, response] = await Promise.all([
          apiRequest(`/moderation/review/${encodeURIComponent(reviewToken)}`, { token }),
          fetch(`${API_BASE_URL}/moderation/review/${encodeURIComponent(reviewToken)}/asset`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ])
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(payload?.error || 'Could not load the asset file.')
        }
        const blob = await response.blob()
        if (!active) return
        setItem(reviewItem)
        if (reviewItem.assetType === 'script') setScript(await blob.text())
        else {
          objectUrl = URL.createObjectURL(blob)
          setAssetUrl(objectUrl)
        }
      } catch (requestError) {
        if (active) setError(requestError.message)
      } finally {
        if (active) setLoadingAsset(false)
      }
    }
    loadReview()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [reviewToken, token])

  async function decide(decision) {
    setSubmitting(true)
    setError('')
    try {
      await apiRequest(`/moderation/review/${encodeURIComponent(reviewToken)}`, {
        method: 'POST',
        token,
        body: JSON.stringify({ decision, notes }),
      })
      navigate('/moderation', { replace: true })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <main className="flex min-w-0 flex-1 items-center justify-center text-sm text-zinc-400">Checking moderator account…</main>
  if (!user) return <Navigate replace to={`/auth?returnTo=${encodeURIComponent(`/moderation/review/${reviewToken}`)}`} />
  if (!['admin', 'moderator'].includes(user.role)) return <main className="flex min-w-0 flex-1 items-center justify-center px-5 text-center"><div><ShieldCheck className="mx-auto text-zinc-600" size={28} /><p className="mt-3 text-sm font-bold text-white">Moderator access required</p><Link className="mt-3 inline-block text-xs font-bold text-emerald-300" to="/">Return home</Link></div></main>

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7">
      <div className="mx-auto max-w-4xl">
        <Link className="text-xs font-bold text-zinc-500 hover:text-white" to="/moderation">← Moderation queue</Link>
        <header className="mb-5 mt-4"><p className="text-[11px] font-bold uppercase tracking-[.16em] text-sky-300">Private review · single-use link</p><h1 className="mt-1 text-2xl font-black text-white">{item?.title || 'Review submission'}</h1><p className="mt-1 text-sm text-zinc-400">Check the submitted asset and its metadata before deciding.</p></header>
        {error && <p className="mb-4 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}
        {!item && !error && <p className="flex items-center gap-2 py-10 text-sm text-zinc-500"><LoaderCircle className="animate-spin" size={16} /> Loading review…</p>}
        {item && <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <section className="overflow-hidden rounded-2xl border border-white/8 bg-zinc-900">
            <div className="grid min-h-72 place-items-center bg-zinc-950 p-4">
              {loadingAsset ? <LoaderCircle className="animate-spin text-zinc-500" size={22} /> : item.assetType === 'decal' || item.assetType === 'image'
                ? <img alt={item.title} className="max-h-[460px] max-w-full object-contain" src={assetUrl} />
                : item.assetType === 'script'
                  ? <pre className="max-h-[460px] w-full overflow-auto whitespace-pre-wrap rounded-lg bg-black p-4 text-xs leading-relaxed text-emerald-200">{script}</pre>
                  : <SceneViewport assets={previewAssets} className="h-[460px] w-full" parts={previewParts} />}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-white/8 p-4">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{item.assetType} · {(item.size / 1024).toFixed(1)} KiB</span>
              {assetUrl && <a className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-[10px] font-bold text-zinc-300 hover:bg-white/5" download href={assetUrl}><Download size={13} />Download for inspection</a>}
            </div>
          </section>

          <section className="rounded-2xl border border-white/8 bg-zinc-900 p-4">
            <h2 className="text-sm font-extrabold text-white">Submission details</h2>
            <dl className="mt-4 space-y-3 text-xs">
              <div><dt className="text-[10px] font-bold uppercase text-zinc-600">Creator</dt><dd className="mt-1 text-zinc-200">{item.creator}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase text-zinc-600">Description</dt><dd className="mt-1 break-words leading-relaxed text-zinc-300">{item.description || 'No description'}</dd></div>
              <div><dt className="text-[10px] font-bold uppercase text-zinc-600">Compatible rigs</dt><dd className="mt-1 text-zinc-300">{item.rigs.join(', ')}</dd></div>
              {item.dialect && <div><dt className="text-[10px] font-bold uppercase text-zinc-600">Goa dialect</dt><dd className="mt-1 text-zinc-300">{item.dialect}</dd></div>}
              <div><dt className="text-[10px] font-bold uppercase text-zinc-600">SHA-256</dt><dd className="mt-1 break-all font-mono text-[9px] text-zinc-500">{item.sha256}</dd></div>
            </dl>
            <label className="mt-5 block text-[11px] font-bold text-zinc-400">Moderator note
              <textarea className="mt-1.5 min-h-20 w-full resize-y rounded-md border border-white/8 bg-zinc-950 p-2.5 text-xs text-white outline-none focus:border-sky-400/50" maxLength={1000} onChange={(event) => setNotes(event.target.value)} value={notes} />
            </label>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-emerald-400 text-[11px] font-extrabold text-zinc-950 hover:bg-emerald-300 disabled:opacity-50" disabled={submitting || loadingAsset || Boolean(error)} onClick={() => decide('approve')} type="button"><BadgeCheck size={14} />Approve</button>
              <button className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-red-400/10 text-[11px] font-extrabold text-red-200 hover:bg-red-400/20 disabled:opacity-50" disabled={submitting || loadingAsset || Boolean(error)} onClick={() => decide('reject')} type="button"><XCircle size={14} />Reject</button>
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-zinc-600">Approving publishes the asset in the catalog. Script assets remain inert text in the web client and are only usable through native Goa tooling.</p>
          </section>
        </div>}
      </div>
    </main>
  )
}
