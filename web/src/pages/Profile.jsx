import { useState } from 'react'
import { Award, BadgeCheck, LoaderCircle, Palette, ShieldCheck, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'

export default function Profile() {
  const auth = useAuth()
  if (auth.loading) return <main className="flex min-w-0 flex-1 items-center justify-center px-5 text-zinc-400">Loading your profile…</main>
  if (!auth.user) return <main className="flex min-w-0 flex-1 items-center justify-center px-5"><Link className="font-bold text-emerald-300" to="/auth?returnTo=%2Fprofile">Sign in to edit your profile</Link></main>
  return <ProfileEditor key={auth.user.id} token={auth.token} user={auth.user} setUser={auth.setUser} />
}

function ProfileEditor({ token, user, setUser }) {
  const [form, setForm] = useState(() => ({
    displayName: user.displayName || user.username,
    bio: user.bio || '',
    theme: user.preferences?.theme || 'dark',
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function saveProfile(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest('/profile', {
        method: 'PUT',
        token,
        body: JSON.stringify(form),
      })
      setUser(result.user)
      setNotice('Your profile and style preferences are saved to your account.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 flex items-center gap-4">
          <span className="grid size-16 place-items-center rounded-2xl text-white shadow-lg" style={{ backgroundColor: user.avatarColor || '#38bdf8' }}><UserRound size={30} /></span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[.16em] text-emerald-300">Golast profile</p>
            <h1 className="truncate text-2xl font-black text-white">{user.displayName || user.username}</h1>
            <p className="text-sm text-zinc-400">@{user.username}</p>
          </div>
          {user.creatorVerified && <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-sky-400/10 px-3 py-1.5 text-xs font-bold text-sky-200"><BadgeCheck size={15} /> Verified creator</span>}
        </header>

        <form className="rounded-2xl border border-white/8 bg-zinc-900 p-5 sm:p-7" onSubmit={saveProfile}>
          <div className="mb-5 flex items-center gap-2"><Palette className="text-emerald-300" size={18} /><h2 className="text-sm font-extrabold text-white">Profile & styles</h2></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-bold text-zinc-300">Display name
              <input className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 text-sm text-white outline-none focus:border-emerald-400/50" maxLength={32} minLength={1} onChange={(event) => setForm((current) => ({ ...current, displayName: event.target.value }))} required value={form.displayName} />
            </label>
            <label className="text-xs font-bold text-zinc-300">Interface style
              <select className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 text-sm text-white outline-none focus:border-emerald-400/50" onChange={(event) => setForm((current) => ({ ...current, theme: event.target.value }))} value={form.theme}>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </label>
            <label className="text-xs font-bold text-zinc-300 sm:col-span-2">About you
              <textarea className="mt-2 min-h-28 w-full resize-y rounded-lg border border-white/10 bg-zinc-950 px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400/50" maxLength={300} onChange={(event) => setForm((current) => ({ ...current, bio: event.target.value }))} placeholder="What are you building or playing?" value={form.bio} />
              <span className="mt-1 block text-right text-[10px] font-medium text-zinc-600">{form.bio.length}/300</span>
            </label>
          </div>

          {error && <p className="mt-4 rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}
          {notice && <p className="mt-4 rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200" role="status">{notice}</p>}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            {['admin', 'moderator'].includes(user.role) ? <Link className="inline-flex items-center gap-2 text-xs font-bold text-sky-300 hover:text-sky-200" to="/moderation"><ShieldCheck size={15} /> Moderation tools</Link> : <span className="text-xs text-zinc-600">Account-backed settings sync across your devices.</span>}
            <button className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-400 px-4 text-xs font-extrabold text-zinc-950 hover:bg-emerald-300 disabled:opacity-50" disabled={saving} type="submit">{saving && <LoaderCircle className="animate-spin" size={15} />}{saving ? 'Saving…' : 'Save profile'}</button>
          </div>
        </form>

        <section className="mt-4 rounded-2xl border border-white/8 bg-zinc-900/70 p-5">
          <h2 className="text-sm font-extrabold text-white">Your avatar</h2>
          <p className="mt-1 text-xs text-zinc-500">Choose an R6 or R15 rig, customize its colors, and wear approved catalog items.</p>
          <Link className="mt-4 inline-flex h-9 items-center rounded-lg border border-white/10 px-3 text-xs font-bold text-zinc-200 hover:bg-white/5" to="/avatar">Customize avatar</Link>
        </section>

        <section className="mt-4 rounded-2xl border border-white/8 bg-zinc-900/70 p-5">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-white"><Award className="text-amber-300" size={17} /> Badges</h2>
          {user.badges?.length ? <div className="mt-3 grid gap-2 sm:grid-cols-2">{user.badges.map((badge) => (
            <article className="rounded-lg border border-amber-300/10 bg-zinc-950/70 p-3" key={badge.id}>
              <h3 className="text-xs font-bold text-amber-200">{badge.name}</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{badge.description}</p>
            </article>
          ))}</div> : <p className="mt-2 text-xs text-zinc-500">Earn badges by exploring and creating.</p>}
        </section>
      </div>
    </main>
  )
}
