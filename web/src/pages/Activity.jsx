import { useEffect, useState } from 'react'
import { Activity as ActivityIcon, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'

function activityText(entry) {
  if (entry.type === 'world-published') return 'published a world'
  if (entry.type === 'world-forked') return 'forked a world'
  if (entry.type === 'group-created') return 'created a group'
  if (entry.type === 'group-joined') return 'joined a group'
  return 'was active'
}

export default function Activity() {
  const { token, user } = useAuth()
  const [entries, setEntries] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!token) return undefined
    const controller = new AbortController()
    apiRequest('/activity', { token, signal: controller.signal })
      .then(setEntries)
      .catch((requestError) => { if (requestError.name !== 'AbortError') setError(requestError.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [token])

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7">
      <div className="mx-auto max-w-3xl">
        <header className="mb-5"><p className="text-[11px] font-bold uppercase tracking-[.16em] text-emerald-300">Community</p><h1 className="mt-1 flex items-center gap-2 text-2xl font-black text-white"><ActivityIcon size={22} />Activity</h1><p className="mt-1 text-sm text-zinc-400">Recent public worlds and group activity from you and your friends.</p></header>
        {!user && <p className="rounded-xl border border-white/8 bg-zinc-900 p-4 text-xs text-zinc-400"><Link className="font-bold text-emerald-300" to="/auth?returnTo=%2Factivity">Sign in</Link> to see your friends’ activity.</p>}
        {error && <p className="mb-3 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}
        {token && loading ? <p className="flex items-center gap-2 py-8 text-sm text-zinc-500"><LoaderCircle className="animate-spin" size={16} /> Loading activity…</p> : entries.length === 0 && user ? <p className="rounded-xl border border-white/8 bg-zinc-900 p-6 text-center text-xs text-zinc-500">Nothing in your feed yet. Publish a world or invite friends to get started.</p> : <div className="space-y-2">
          {entries.map((entry) => <article className="rounded-xl border border-white/8 bg-zinc-900 p-4" key={entry.id}>
            <p className="text-sm text-zinc-300"><span className="font-bold text-white">{entry.actor.displayName}</span> {activityText(entry)}</p>
            {entry.targetTitle && <Link className="mt-1 inline-block text-xs font-bold text-sky-300 hover:text-sky-200" to={`/games/${entry.targetId}`}>{entry.targetTitle}</Link>}
            {entry.groupName && <Link className="mt-1 inline-block text-xs font-bold text-emerald-300 hover:text-emerald-200" to={`/groups/${entry.groupId}`}>{entry.groupName}</Link>}
            <time className="mt-2 block text-[10px] text-zinc-600" dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString()}</time>
          </article>)}
        </div>}
      </div>
    </main>
  )
}
