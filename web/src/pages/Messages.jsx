import { useCallback, useEffect, useState } from 'react'
import { LoaderCircle, MessageCircle, Send, UserRound } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'

export default function Messages() {
  const { token, user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [conversations, setConversations] = useState([])
  const [messages, setMessages] = useState([])
  const [activeContact, setActiveContact] = useState(null)
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const selectedId = searchParams.get('user') || ''
  const selectedConversation = conversations.find((entry) => entry.user.id === selectedId) ?? activeContact

  const refreshConversations = useCallback(async () => {
    if (!token) return
    const result = await apiRequest('/messages', { token })
    setConversations(result)
    if (!selectedId && result[0]) setSearchParams({ user: result[0].user.id }, { replace: true })
  }, [selectedId, setSearchParams, token])

  const refreshMessages = useCallback(async () => {
    if (!token || !selectedId) {
      setMessages([])
      setActiveContact(null)
      return
    }
    const result = await apiRequest(`/messages/${encodeURIComponent(selectedId)}?limit=50`, { token })
    setMessages(result.messages)
    setActiveContact({ user: result.user, presence: result.presence })
  }, [selectedId, token])

  useEffect(() => {
    let active = true
    Promise.resolve().then(refreshConversations)
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshConversations])

  useEffect(() => {
    let active = true
    Promise.resolve().then(refreshMessages).catch((requestError) => {
      if (active) {
        setError(requestError.message)
        setMessages([])
        setActiveContact(null)
      }
    })
    return () => { active = false }
  }, [refreshMessages])

  async function sendMessage(event) {
    event.preventDefault()
    if (!draft.trim() || !selectedId) return
    setSending(true)
    setError('')
    try {
      const message = await apiRequest(`/messages/${encodeURIComponent(selectedId)}`, {
        method: 'POST',
        token,
        body: JSON.stringify({ text: draft }),
      })
      setMessages((current) => [...current, message])
      setDraft('')
      await refreshConversations()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSending(false)
    }
  }

  if (!user) return <main className="flex min-w-0 flex-1 items-center justify-center px-5"><Link className="font-bold text-emerald-300" to="/auth?returnTo=%2Fmessages">Sign in to read messages</Link></main>

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7">
      <div className="mx-auto max-w-6xl">
        <header className="mb-5"><p className="text-[11px] font-bold uppercase tracking-[.16em] text-emerald-300">Community</p><h1 className="mt-1 text-2xl font-black text-white">Messages</h1><p className="mt-1 text-sm text-zinc-400">Private messages are available between friends.</p></header>
        {error && <p className="mb-3 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}

        <div className="grid min-h-[65vh] overflow-hidden rounded-2xl border border-white/8 bg-zinc-950 md:grid-cols-[270px_minmax(0,1fr)]">
          <aside className="border-b border-white/8 bg-zinc-900 p-3 md:border-b-0 md:border-r">
            <h2 className="mb-2 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">Conversations</h2>
            {loading ? <p className="flex items-center gap-2 px-2 py-4 text-xs text-zinc-500"><LoaderCircle className="animate-spin" size={14} /> Loading…</p> : conversations.length === 0 ? <p className="px-2 py-4 text-xs leading-relaxed text-zinc-500">Start by adding a friend. Only accepted friends can message you.</p> : conversations.map((entry) => (
              <button className={`mb-1 flex w-full items-center gap-3 rounded-lg px-2.5 py-3 text-left ${selectedId === entry.user.id ? 'bg-sky-400/10' : 'hover:bg-white/5'}`} key={entry.user.id} onClick={() => setSearchParams({ user: entry.user.id })} type="button">
                <span className="grid size-9 shrink-0 place-items-center rounded-full text-white" style={{ backgroundColor: entry.user.avatarColor }}><UserRound size={16} /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-white">{entry.user.displayName}</span><span className="block truncate text-[10px] text-zinc-500">{entry.lastMessage.text}</span></span>
                <span aria-label={entry.presence.status} className={`size-2 rounded-full ${entry.presence.status === 'online' ? 'bg-emerald-400' : 'bg-zinc-600'}`} />
              </button>
            ))}
          </aside>

          <section aria-label="Message conversation" className="flex min-h-[50vh] min-w-0 flex-col">
            {selectedConversation ? <>
              <header className="flex items-center gap-3 border-b border-white/8 px-4 py-3">
                <span className="grid size-9 place-items-center rounded-full text-white" style={{ backgroundColor: selectedConversation.user.avatarColor }}><UserRound size={16} /></span>
                <div><h2 className="text-sm font-bold text-white">{selectedConversation.user.displayName}</h2><p className="text-[10px] text-zinc-500">{selectedConversation.presence.status === 'online' ? 'Online' : 'Offline'}</p></div>
              </header>
              <div aria-live="polite" className="flex-1 space-y-3 overflow-y-auto p-4">
                {messages.map((message) => <div className={`flex ${message.senderId === user.id ? 'justify-end' : 'justify-start'}`} key={message.id}>
                  <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${message.senderId === user.id ? 'rounded-br-sm bg-sky-600 text-white' : 'rounded-bl-sm bg-zinc-800 text-zinc-100'}`}>
                    <p className="whitespace-pre-wrap break-words text-sm">{message.text}</p>
                    <time className="mt-1 block text-right text-[9px] opacity-60" dateTime={message.sentAt}>{new Date(message.sentAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>
                  </div>
                </div>)}
                {messages.length === 0 && <p className="grid h-full place-items-center text-xs text-zinc-600">Say hello to start the conversation.</p>}
              </div>
              <form className="flex gap-2 border-t border-white/8 p-3" onSubmit={sendMessage}>
                <input aria-label="Message" className="h-10 min-w-0 flex-1 rounded-lg border border-white/8 bg-zinc-900 px-3 text-sm text-white outline-none focus:border-sky-400/50" maxLength={2000} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message…" value={draft} />
                <button aria-label="Send message" className="grid size-10 place-items-center rounded-lg bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-40" disabled={sending || !draft.trim()} type="submit">{sending ? <LoaderCircle className="animate-spin" size={16} /> : <Send size={16} />}</button>
              </form>
            </> : <div className="grid flex-1 place-items-center px-5 text-center"><div><MessageCircle className="mx-auto text-zinc-700" size={28} /><p className="mt-3 text-sm font-bold text-zinc-400">Choose a conversation</p><Link className="mt-2 inline-block text-xs font-bold text-emerald-300" to="/friends">Find friends</Link></div></div>}
          </section>
        </div>
      </div>
    </main>
  )
}
