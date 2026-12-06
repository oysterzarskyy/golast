import { useEffect, useState } from 'react'
import { LoaderCircle, UserRound, UsersRound } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'

export default function GroupDetails() {
  const { id } = useParams()
  const { token, user } = useAuth()
  const [group, setGroup] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`/groups/${encodeURIComponent(id)}`, { token, signal: controller.signal })
      .then(setGroup)
      .catch((requestError) => { if (requestError.name !== 'AbortError') setError(requestError.message) })
    return () => controller.abort()
  }, [id, token])

  if (error) return <main className="flex min-w-0 flex-1 items-center justify-center px-5 text-sm text-red-300">{error}</main>
  if (!group) return <main className="flex min-w-0 flex-1 items-center justify-center gap-2 text-sm text-zinc-400"><LoaderCircle className="animate-spin" size={17} /> Loading group…</main>

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7">
      <div className="mx-auto max-w-3xl">
        <Link className="text-xs font-bold text-zinc-500 hover:text-white" to="/groups">← All groups</Link>
        <header className="mt-5 rounded-2xl border border-white/8 bg-zinc-900 p-5 sm:p-7">
          <div className="flex items-start gap-4"><span className="grid size-12 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300"><UsersRound size={23} /></span><div className="min-w-0"><h1 className="text-2xl font-black text-white">{group.name}</h1><p className="mt-1 text-sm text-zinc-400">{group.description || 'A Golast community group.'}</p><p className="mt-3 text-xs text-zinc-500">{group.memberCount} members · owned by @{group.owner?.username}</p></div></div>
        </header>
        <section className="mt-4 rounded-xl border border-white/8 bg-zinc-900 p-4">
          <h2 className="mb-3 text-sm font-extrabold text-white">Members</h2>
          <div className="space-y-2">{group.members.map((member) => <div className="flex items-center gap-3 rounded-lg bg-zinc-950/70 p-3" key={member.id}>
            <span className="grid size-8 place-items-center rounded-full text-white" style={{ backgroundColor: member.avatarColor || '#38bdf8' }}><UserRound size={15} /></span>
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-white">{member.displayName}</p><p className="text-[10px] text-zinc-500">@{member.username}</p></div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{member.role}</span>
          </div>)}</div>
          {!user && <p className="mt-4 text-xs text-zinc-500"><Link className="font-bold text-emerald-300" to={`/auth?returnTo=${encodeURIComponent(`/groups/${id}`)}`}>Sign in</Link> to join this group.</p>}
        </section>
      </div>
    </main>
  )
}
