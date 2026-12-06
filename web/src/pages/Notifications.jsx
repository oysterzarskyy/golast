import { useCallback, useEffect, useState } from 'react'
import { Bell, CheckCheck, LoaderCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'

function notificationLink(item) {
  if (item.type === 'direct-message' || item.type.startsWith('friend-')) {
    return item.type === 'direct-message' ? `/messages?user=${encodeURIComponent(item.targetId)}` : '/friends'
  }
  if (item.type === 'group-join') return `/groups/${encodeURIComponent(item.targetId)}`
  return null
}

export default function Notifications() {
  const { token, user } = useAuth()
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!token) return
    const result = await apiRequest('/notifications', { token })
    setNotifications(result.notifications)
    setUnreadCount(result.unreadCount)
  }, [token])

  useEffect(() => {
    let active = true
    Promise.resolve().then(refresh)
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refresh])

  async function markAllRead() {
    setWorking(true)
    setError('')
    try {
      await apiRequest('/notifications/read', { method: 'POST', token })
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setWorking(false)
    }
  }

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7">
      <div className="mx-auto max-w-3xl">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-[.16em] text-emerald-300">Community</p><h1 className="mt-1 flex items-center gap-2 text-2xl font-black text-white"><Bell size={22} />Notifications</h1><p className="mt-1 text-sm text-zinc-400">{unreadCount} unread</p></div>
          {user && unreadCount > 0 && <button className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs font-bold text-zinc-300 hover:bg-white/5 disabled:opacity-50" disabled={working} onClick={markAllRead} type="button"><CheckCheck size={15} />{working ? 'Saving…' : 'Mark all read'}</button>}
        </header>
        {!user && <p className="rounded-xl border border-white/8 bg-zinc-900 p-4 text-xs text-zinc-400"><Link className="font-bold text-emerald-300" to="/auth?returnTo=%2Fnotifications">Sign in</Link> to view your notifications.</p>}
        {error && <p className="mb-3 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}
        {loading ? <p className="flex items-center gap-2 py-8 text-sm text-zinc-500"><LoaderCircle className="animate-spin" size={16} /> Loading notifications…</p> : notifications.length === 0 && user ? <p className="rounded-xl border border-white/8 bg-zinc-900 p-6 text-center text-xs text-zinc-500">You are all caught up.</p> : <div className="space-y-2">
          {notifications.map((item) => {
            const href = notificationLink(item)
            return <article className={`rounded-xl border p-4 ${item.readAt ? 'border-white/8 bg-zinc-900' : 'border-sky-400/20 bg-sky-400/5'}`} key={item.id}>
              <p className="text-sm text-zinc-200">{item.summary}</p>
              <time className="mt-2 block text-[10px] text-zinc-600" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
              {href && <Link className="mt-2 inline-block text-[11px] font-bold text-sky-300 hover:text-sky-200" to={href}>Open</Link>}
            </article>
          })}
        </div>}
      </div>
    </main>
  )
}
