import { useCallback, useEffect, useState } from 'react'
import { Check, LoaderCircle, MessageCircle, Search, UserMinus, UserPlus, UserRound, UserX, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'

function Presence({ presence }) {
  const online = presence?.status === 'online'
  return <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${online ? 'text-emerald-300' : 'text-zinc-500'}`}><span className={`size-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-zinc-600'}`} />{online ? 'Online' : 'Offline'}</span>
}

export default function Friends() {
  const { token, user } = useAuth()
  const [friends, setFriends] = useState([])
  const [requests, setRequests] = useState({ incoming: [], outgoing: [] })
  const [results, setResults] = useState([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [workingId, setWorkingId] = useState('')

  const refresh = useCallback(async () => {
    if (!token) return
    const [friendList, pending] = await Promise.all([
      apiRequest('/friends', { token }),
      apiRequest('/friends/requests', { token }),
    ])
    setFriends(friendList)
    setRequests(pending)
  }, [token])

  useEffect(() => {
    let active = true
    Promise.resolve().then(refresh)
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refresh])

  async function searchUsers(event) {
    event.preventDefault()
    setError('')
    try {
      const users = await apiRequest(`/users/search?q=${encodeURIComponent(query.trim())}`, { token })
      setResults(users)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function mutateUser(userId, action) {
    setWorkingId(userId)
    setError('')
    try {
      await action()
      await refresh()
      setResults((current) => current.filter((entry) => entry.id !== userId))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorkingId('')
    }
  }

  async function decideRequest(requestId, decision) {
    setWorkingId(requestId)
    setError('')
    try {
      await apiRequest(`/friends/requests/${encodeURIComponent(requestId)}/${decision}`, { method: 'POST', token })
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorkingId('')
    }
  }

  if (!user) return <main className="flex min-w-0 flex-1 items-center justify-center px-5"><Link className="font-bold text-emerald-300" to="/auth?returnTo=%2Ffriends">Sign in to find friends</Link></main>

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6"><p className="text-[11px] font-bold uppercase tracking-[.16em] text-emerald-300">Community</p><h1 className="mt-1 text-2xl font-black text-white">Friends</h1><p className="mt-1 text-sm text-zinc-400">Find players, accept requests, and see who is online.</p></header>
        {error && <p className="mb-4 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}

        <form className="mb-6 flex gap-2 rounded-xl border border-white/8 bg-zinc-900 p-3" onSubmit={searchUsers}>
          <label className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
            <input aria-label="Search users" className="h-10 w-full rounded-lg border border-white/8 bg-zinc-950 pl-9 pr-3 text-sm text-white outline-none focus:border-sky-400/50" minLength={2} onChange={(event) => setQuery(event.target.value)} placeholder="Search usernames" value={query} />
          </label>
          <button className="h-10 rounded-lg bg-sky-600 px-4 text-xs font-extrabold text-white hover:bg-sky-500" type="submit">Search</button>
        </form>

        {results.length > 0 && <section className="mb-6 rounded-xl border border-white/8 bg-zinc-900 p-4">
          <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-zinc-400">Search results</h2>
          <div className="space-y-2">{results.map((result) => <div className="flex items-center gap-3 rounded-lg bg-zinc-950/70 p-3" key={result.id}>
            <span className="grid size-9 place-items-center rounded-full text-white" style={{ backgroundColor: result.avatarColor }}><UserRound size={17} /></span>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-white">{result.displayName}</p><p className="text-[11px] text-zinc-500">@{result.username}</p></div>
            <Presence presence={result.presence} />
            <button aria-label={`Add ${result.username}`} className="grid size-9 place-items-center rounded-lg bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20 disabled:opacity-40" disabled={workingId === result.id} onClick={() => mutateUser(result.id, () => apiRequest('/friends/requests', { method: 'POST', token, body: JSON.stringify({ userId: result.id }) }))} type="button"><UserPlus size={16} /></button>
          </div>)}</div>
        </section>}

        <div className="grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
          <section className="rounded-xl border border-white/8 bg-zinc-900 p-4">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-extrabold text-white">Your friends</h2><span className="rounded-full bg-zinc-800 px-2 py-1 text-[10px] font-bold text-zinc-400">{friends.length}</span></div>
            {loading ? <p className="flex items-center gap-2 py-6 text-xs text-zinc-500"><LoaderCircle className="animate-spin" size={15} /> Loading friends…</p> : friends.length === 0 ? <p className="py-6 text-xs text-zinc-500">No friends yet. Search for a player above to send a request.</p> : <div className="space-y-2">{friends.map((friend) => <div className="flex items-center gap-3 rounded-lg bg-zinc-950/70 p-3" key={friend.id}>
              <span className="grid size-9 place-items-center rounded-full text-white" style={{ backgroundColor: friend.avatarColor }}><UserRound size={17} /></span>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-white">{friend.displayName}</p><p className="text-[11px] text-zinc-500">@{friend.username}</p><Presence presence={friend.presence} /></div>
              <Link aria-label={`Message ${friend.username}`} className="grid size-9 place-items-center rounded-lg text-sky-300 hover:bg-sky-400/10" to={`/messages?user=${encodeURIComponent(friend.id)}`}><MessageCircle size={16} /></Link>
              <button aria-label={`Remove ${friend.username}`} className="grid size-9 place-items-center rounded-lg text-zinc-500 hover:bg-red-400/10 hover:text-red-300 disabled:opacity-40" disabled={workingId === friend.id} onClick={() => mutateUser(friend.id, () => apiRequest(`/friends/${encodeURIComponent(friend.id)}`, { method: 'DELETE', token }))} type="button"><UserMinus size={16} /></button>
              <button aria-label={`Block ${friend.username}`} className="grid size-9 place-items-center rounded-lg text-zinc-500 hover:bg-red-400/10 hover:text-red-300 disabled:opacity-40" disabled={workingId === friend.id} onClick={() => mutateUser(friend.id, () => apiRequest(`/blocks/${encodeURIComponent(friend.id)}`, { method: 'POST', token }))} type="button"><UserX size={16} /></button>
            </div>)}</div>}
          </section>

          <section className="rounded-xl border border-white/8 bg-zinc-900 p-4">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-extrabold text-white">Friend requests</h2><span className="rounded-full bg-zinc-800 px-2 py-1 text-[10px] font-bold text-zinc-400">{requests.incoming.length}</span></div>
            {requests.incoming.length === 0 && requests.outgoing.length === 0 ? <p className="py-6 text-xs text-zinc-500">You are all caught up.</p> : <div className="space-y-2">
              {requests.incoming.map((request) => <div className="flex items-center gap-2 rounded-lg bg-zinc-950/70 p-3" key={request.id}>
                <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-white">{request.user?.displayName || request.user?.username}</p><p className="text-[10px] text-zinc-500">wants to be friends</p></div>
                <button aria-label="Accept request" className="grid size-8 place-items-center rounded-md bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/20" disabled={workingId === request.id} onClick={() => decideRequest(request.id, 'accept')} type="button"><Check size={15} /></button>
                <button aria-label="Decline request" className="grid size-8 place-items-center rounded-md text-zinc-500 hover:bg-zinc-800" disabled={workingId === request.id} onClick={() => decideRequest(request.id, 'decline')} type="button"><X size={15} /></button>
              </div>)}
              {requests.outgoing.map((request) => <div className="flex items-center gap-2 rounded-lg bg-zinc-950/70 p-3" key={request.id}><div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-white">{request.user?.displayName || request.user?.username}</p><p className="text-[10px] text-zinc-500">Request sent</p></div><span className="text-[10px] font-semibold text-amber-300">Pending</span></div>)}
            </div>}
          </section>
        </div>
      </div>
    </main>
  )
}
