import { useEffect, useState } from 'react'
import { ArrowLeft, LoaderCircle } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'
import SceneViewport from '../components/SceneViewport.jsx'

export default function ExperiencePlayer() {
  const { id } = useParams()
  const { token } = useAuth()
  const [result, setResult] = useState({ id: null, game: null, error: '' })

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`/games/${encodeURIComponent(id)}`, { token, signal: controller.signal })
      .then((game) => setResult({ id, game, error: '' }))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setResult({ id, game: null, error: requestError.message })
      })
    return () => controller.abort()
  }, [id, token])

  if (result.id !== id) return <main className="flex min-w-0 flex-1 items-center justify-center gap-2 text-sm text-zinc-400"><LoaderCircle className="animate-spin" size={18} /> Loading experience…</main>
  if (result.error || !result.game) return <main className="flex min-w-0 flex-1 flex-col items-center justify-center px-5 text-center"><h1 className="text-xl font-extrabold text-white">Could not load this experience</h1><p className="mt-2 text-sm text-zinc-400">{result.error || 'This experience is unavailable.'}</p><Link className="mt-5 text-sm font-bold text-emerald-300" to="/">Back to discover</Link></main>

  const { game } = result
  const parts = Array.isArray(game.scene) ? game.scene : []

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-[#0d1114] p-3 sm:p-5">
      <div className="mx-auto flex w-full max-w-[1500px] flex-1 flex-col">
        <div className="mb-3 flex items-center justify-between gap-3">
          <Link className="inline-flex items-center gap-2 text-xs font-bold text-zinc-400 hover:text-white" to={`/games/${id}`}><ArrowLeft size={15} /> Exit</Link>
          <div className="text-right"><h1 className="text-sm font-extrabold text-white">{game.title}</h1><p className="text-[10px] text-zinc-500">Created by {game.creator}</p></div>
        </div>
        <div className="flex min-h-[65vh] flex-1 flex-col overflow-hidden rounded-xl border border-white/10">
          {parts.length ? <SceneViewport className="min-h-[65vh] flex-1" parts={parts} /> : <div className="grid min-h-[65vh] flex-1 place-items-center bg-[#141a20] px-5 text-center"><div><h2 className="text-lg font-bold text-white">This world has no scene yet</h2><p className="mt-2 text-sm text-zinc-400">Open Studio and add a few parts to make it playable.</p></div></div>}
        </div>
        <p className="mt-2 text-center text-[10px] text-zinc-600">Prototype runtime · use the mouse to orbit and zoom</p>
      </div>
    </main>
  )
}
