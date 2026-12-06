import { useCallback, useEffect, useState } from 'react'
import { LoaderCircle, Plus, UsersRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'

export default function Groups() {
  const { token, user } = useAuth()
  const [groups, setGroups] = useState([])
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [workingId, setWorkingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async (query = '') => {
    const result = await apiRequest(`/groups${query ? `?search=${encodeURIComponent(query)}` : ''}`, { token })
    setGroups(result)
  }, [token])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => refresh())
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refresh])

  async function submitSearch(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      await refresh(search.trim())
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  async function createGroup(event) {
    event.preventDefault()
    setWorkingId('create')
    setError('')
    setNotice('')
    try {
      await apiRequest('/groups', {
        method: 'POST',
        token,
        body: JSON.stringify({ name, description }),
      })
      setName('')
      setDescription('')
      await refresh()
      setNotice('Your group is live. Invite your friends to join.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorkingId('')
    }
  }

  async function changeMembership(group) {
    setWorkingId(group.id)
    setError('')
    setNotice('')
    try {
      if (group.isMember) {
        await apiRequest(`/groups/${encodeURIComponent(group.id)}/membership`, { method: 'DELETE', token })
      } else {
        await apiRequest(`/groups/${encodeURIComponent(group.id)}/join`, { method: 'POST', token })
      }
      await refresh(search.trim())
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorkingId('')
    }
  }

  async function deleteGroup(group) {
    setWorkingId(group.id)
    setError('')
    try {
      await apiRequest(`/groups/${encodeURIComponent(group.id)}`, { method: 'DELETE', token })
      await refresh(search.trim())
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorkingId('')
    }
  }

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6"><p className="text-[11px] font-bold uppercase tracking-[.16em] text-emerald-300">Community</p><h1 className="mt-1 text-2xl font-black text-white">Groups</h1><p className="mt-1 text-sm text-zinc-400">Create a public group or find a crew to build and play with.</p></header>
        {error && <p className="mb-4 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}
        {notice && <p className="mb-4 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200" role="status">{notice}</p>}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section>
            <form className="mb-4 flex gap-2" onSubmit={submitSearch}>
              <input aria-label="Search groups" className="h-10 min-w-0 flex-1 rounded-lg border border-white/8 bg-zinc-900 px-3 text-sm text-white outline-none focus:border-sky-400/50" maxLength={40} onChange={(event) => setSearch(event.target.value)} placeholder="Search groups" value={search} />
              <button className="h-10 rounded-lg bg-sky-600 px-4 text-xs font-extrabold text-white hover:bg-sky-500" type="submit">Search</button>
            </form>
            {loading ? <p className="flex items-center gap-2 py-10 text-sm text-zinc-500"><LoaderCircle className="animate-spin" size={16} /> Loading groups…</p> : groups.length === 0 ? <p className="rounded-xl border border-white/8 bg-zinc-900 p-6 text-center text-xs text-zinc-500">No groups found yet.</p> : <div className="space-y-2">
              {groups.map((group) => <article className="flex flex-wrap items-center gap-3 rounded-xl border border-white/8 bg-zinc-900 p-4" key={group.id}>
                <span className="grid size-10 place-items-center rounded-lg bg-emerald-400/10 text-emerald-300"><UsersRound size={18} /></span>
                <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-bold text-white">{group.name}</h2><p className="mt-0.5 truncate text-[11px] text-zinc-500">{group.description || `Created by ${group.owner?.displayName || 'a Golast player'}`}</p><p className="mt-1 text-[10px] text-zinc-600">{group.memberCount} members · owner @{group.owner?.username}</p></div>
                {user && <div className="flex gap-2">
                  <Link className="rounded-md border border-white/10 px-2.5 py-2 text-[10px] font-bold text-zinc-300 hover:bg-white/5" to={`/groups/${group.id}`}>Details</Link>
                  {group.owner?.id === user.id
                    ? <button className="rounded-md border border-red-400/20 px-2.5 py-2 text-[10px] font-bold text-red-300 hover:bg-red-400/10 disabled:opacity-50" disabled={workingId === group.id} onClick={() => deleteGroup(group)} type="button">Delete</button>
                    : <button className={`rounded-md px-2.5 py-2 text-[10px] font-bold disabled:opacity-50 ${group.isMember ? 'border border-white/10 text-zinc-300 hover:bg-white/5' : 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300'}`} disabled={workingId === group.id} onClick={() => changeMembership(group)} type="button">{workingId === group.id ? 'Saving…' : group.isMember ? 'Leave' : 'Join'}</button>}
                </div>}
              </article>)}
            </div>}
          </section>

          <aside className="h-fit rounded-xl border border-white/8 bg-zinc-900 p-4">
            <div className="mb-3 flex items-center gap-2"><Plus className="text-emerald-300" size={17} /><h2 className="text-sm font-extrabold text-white">Create a group</h2></div>
            {user ? <form className="space-y-3" onSubmit={createGroup}>
              <label className="block text-[11px] font-bold text-zinc-400">Name
                <input className="mt-1.5 h-9 w-full rounded-md border border-white/8 bg-zinc-950 px-2.5 text-xs text-white outline-none focus:border-emerald-400/50" maxLength={40} minLength={3} onChange={(event) => setName(event.target.value)} required value={name} />
              </label>
              <label className="block text-[11px] font-bold text-zinc-400">Description
                <textarea className="mt-1.5 min-h-20 w-full resize-y rounded-md border border-white/8 bg-zinc-950 p-2.5 text-xs text-white outline-none focus:border-emerald-400/50" maxLength={300} onChange={(event) => setDescription(event.target.value)} value={description} />
              </label>
              <button className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-emerald-400 text-xs font-extrabold text-zinc-950 hover:bg-emerald-300 disabled:opacity-50" disabled={workingId === 'create'} type="submit">{workingId === 'create' ? <LoaderCircle className="animate-spin" size={14} /> : <Plus size={14} />}Create group</button>
              <p className="text-[10px] leading-relaxed text-zinc-600">Groups are public. Owners can remove a group; members can leave at any time.</p>
            </form> : <p className="text-xs text-zinc-500"><Link className="font-bold text-emerald-300" to="/auth?returnTo=%2Fgroups">Sign in</Link> to create or join groups.</p>}
          </aside>
        </div>
      </div>
    </main>
  )
}
