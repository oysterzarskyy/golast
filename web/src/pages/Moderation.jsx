import { useCallback, useEffect, useState } from 'react'
import { BadgeCheck, Clipboard, LoaderCircle, Search, ShieldCheck, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'

function AssetType({ type }) {
  return <span className="rounded bg-zinc-800 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-zinc-400">{type}</span>
}

export default function Moderation() {
  const { token, user } = useAuth()
  const [queue, setQueue] = useState([])
  const [links, setLinks] = useState({})
  const [users, setUsers] = useState([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [workingId, setWorkingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refreshQueue = useCallback(async () => {
    const result = await apiRequest('/moderation/ugc', { token })
    setQueue(result)
  }, [token])

  useEffect(() => {
    let active = true
    Promise.resolve().then(refreshQueue)
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshQueue])

  async function createReviewLink(itemId) {
    setWorkingId(itemId)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest(`/moderation/ugc/${encodeURIComponent(itemId)}/link`, { method: 'POST', token })
      setLinks((current) => ({ ...current, [itemId]: result.reviewUrl }))
      setNotice('Review link created. It expires in 24 hours and requires a moderator account.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorkingId('')
    }
  }

  async function copyReviewLink(itemId) {
    const reviewUrl = links[itemId]
    try {
      await navigator.clipboard.writeText(reviewUrl)
      setNotice('Review link copied.')
    } catch {
      setNotice('Clipboard access is unavailable. Select and copy the displayed review link.')
    }
  }

  async function searchUsers(event) {
    event.preventDefault()
    setError('')
    try {
      setUsers(await apiRequest(`/admin/users?search=${encodeURIComponent(query.trim())}`, { token }))
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function updateUser(userId, endpoint, body) {
    setWorkingId(userId)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/admin/users/${encodeURIComponent(userId)}/${endpoint}`, {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      })
      await searchUsers({ preventDefault() {} })
      setNotice('Account settings updated.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorkingId('')
    }
  }

  if (!user) return <main className="flex min-w-0 flex-1 items-center justify-center px-5"><Link className="font-bold text-emerald-300" to="/auth?returnTo=%2Fmoderation">Sign in to open moderation tools</Link></main>
  if (!['admin', 'moderator'].includes(user.role)) return <main className="flex min-w-0 flex-1 items-center justify-center px-5 text-center"><div><ShieldCheck className="mx-auto text-zinc-600" size={30} /><h1 className="mt-3 text-lg font-bold text-white">Moderator access required</h1><p className="mt-1 text-sm text-zinc-500">This area is only available to approved moderators.</p></div></main>

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6"><p className="text-[11px] font-bold uppercase tracking-[.16em] text-sky-300">Staff tools</p><h1 className="mt-1 text-2xl font-black text-white">UGC moderation</h1><p className="mt-1 text-sm text-zinc-400">Submissions remain private until reviewed. Secret links are single-use, expire in 24 hours, and still require staff sign-in.</p></header>
        {error && <p className="mb-4 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}
        {notice && <p className="mb-4 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200" role="status">{notice}</p>}

        <section className="rounded-2xl border border-white/8 bg-zinc-900 p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-extrabold text-white">Pending assets</h2><span className="rounded-full bg-zinc-800 px-2.5 py-1 text-[10px] font-bold text-zinc-400">{queue.length}</span></div>
          {loading ? <p className="flex items-center gap-2 py-8 text-xs text-zinc-500"><LoaderCircle className="animate-spin" size={15} /> Loading review queue…</p> : queue.length === 0 ? <p className="py-8 text-xs text-zinc-500">No assets are awaiting review.</p> : <div className="space-y-3">
            {queue.map((item) => <article className="rounded-xl border border-white/6 bg-zinc-950/70 p-3 sm:p-4" key={item.id}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-bold text-white">{item.title}</h3><AssetType type={item.assetType} /><span className="text-[10px] text-zinc-600">{item.rigs.join(' / ')}</span></div>
                  <p className="mt-1 text-[11px] text-zinc-400">{item.description || 'No description supplied.'}</p>
                  <p className="mt-1 text-[10px] text-zinc-600">by {item.creator} · {(item.size / 1024).toFixed(1)} KiB · {new Date(item.createdAt).toLocaleString()}</p>
                  {item.assetType === 'script' && <p className="mt-2 text-[10px] text-amber-200">Script text is not executed during review or by the web client.</p>}
                </div>
                <button className="inline-flex h-9 items-center gap-2 rounded-lg bg-sky-500/10 px-3 text-[11px] font-bold text-sky-200 hover:bg-sky-500/20 disabled:opacity-50" disabled={workingId === item.id} onClick={() => createReviewLink(item.id)} type="button">{workingId === item.id ? <LoaderCircle className="animate-spin" size={14} /> : <ShieldCheck size={14} />}{links[item.id] ? 'Create new link' : 'Create review link'}</button>
              </div>
              {links[item.id] && <div className="mt-3 flex gap-2"><input aria-label="One-time review link" className="h-9 min-w-0 flex-1 rounded-md border border-white/8 bg-black px-2.5 text-[10px] text-zinc-300" onFocus={(event) => event.target.select()} readOnly value={links[item.id]} /><button aria-label="Copy review link" className="grid size-9 place-items-center rounded-md border border-white/10 text-zinc-300 hover:bg-white/5" onClick={() => copyReviewLink(item.id)} type="button"><Clipboard size={14} /></button><a className="inline-flex h-9 items-center rounded-md border border-white/10 px-3 text-[10px] font-bold text-zinc-300 hover:bg-white/5" href={links[item.id]}>Open</a></div>}
            </article>)}
          </div>}
        </section>

        {user.role === 'admin' && <section className="mt-5 rounded-2xl border border-white/8 bg-zinc-900 p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2"><UserRound className="text-emerald-300" size={17} /><h2 className="text-sm font-extrabold text-white">Creator verification & moderators</h2></div>
          <form className="mb-3 flex gap-2" onSubmit={searchUsers}>
            <label className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={15} /><input className="h-9 w-full rounded-md border border-white/8 bg-zinc-950 pl-9 pr-3 text-xs text-white outline-none focus:border-sky-400/50" onChange={(event) => setQuery(event.target.value)} placeholder="Search account usernames" value={query} /></label>
            <button className="h-9 rounded-md bg-zinc-800 px-3 text-[10px] font-bold text-zinc-200 hover:bg-zinc-700" type="submit">Search</button>
          </form>
          {users.map((account) => <div className="flex flex-wrap items-center gap-2 border-t border-white/6 py-3" key={account.id}>
            <span className="min-w-0 flex-1 truncate text-xs font-bold text-zinc-200">@{account.username}</span><span className="text-[9px] uppercase text-zinc-600">{account.role}</span>
            <button className="inline-flex h-8 items-center gap-1.5 rounded-md border border-white/8 px-2.5 text-[10px] font-bold text-zinc-300 hover:bg-white/5 disabled:opacity-50" disabled={workingId === account.id} onClick={() => updateUser(account.id, 'creator-verification', { verified: !account.creatorVerified })} type="button"><BadgeCheck size={13} />{account.creatorVerified ? 'Unverify creator' : 'Verify creator'}</button>
            {account.id !== user.id && account.role !== 'admin' && <button className="h-8 rounded-md border border-white/8 px-2.5 text-[10px] font-bold text-zinc-300 hover:bg-white/5 disabled:opacity-50" disabled={workingId === account.id} onClick={() => updateUser(account.id, 'moderator', { enabled: account.role !== 'moderator' })} type="button">{account.role === 'moderator' ? 'Remove moderator' : 'Make moderator'}</button>}
          </div>)}
        </section>}
      </div>
    </main>
  )
}
