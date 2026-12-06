import { useState } from 'react'
import { ArrowLeft, Box, LoaderCircle, LockKeyhole, UserRound } from 'lucide-react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'

export default function Auth() {
  const { user, login, register, markAccountModerated } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [mode, setMode] = useState(searchParams.get('mode') === 'register' ? 'register' : 'login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const returnTo = searchParams.get('returnTo')
  const destination = returnTo?.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/'

  if (user) return <Navigate replace to={destination} />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const credentials = { username: username.trim(), password }
      if (mode === 'register') await register(credentials)
      else await login(credentials)
      navigate(destination, { replace: true })
    } catch (requestError) {
      if (requestError.code === 'ACCOUNT_BANNED') markAccountModerated(requestError.moderation)
      else setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-w-0 flex-1 items-center justify-center px-4 py-10">
      <section className="w-full max-w-[440px] rounded-3xl border border-white/8 bg-zinc-900 p-6 shadow-2xl shadow-black/20 sm:p-8">
        <Link className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-zinc-400 transition hover:text-white" to="/"><ArrowLeft size={16} /> Back to discover</Link>
        <div className="mb-6 grid size-12 place-items-center rounded-2xl bg-emerald-400 text-zinc-950"><Box size={25} strokeWidth={2.7} /></div>
        <h1 className="text-2xl font-black tracking-tight text-white">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
        <p className="mt-1.5 text-sm text-zinc-400">{mode === 'login' ? 'Sign in and jump back into your worlds.' : 'Join the community and get 1,000 starter coins.'}</p>

        <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
          <label className="block text-xs font-bold text-zinc-300" htmlFor="username">Username
            <span className="relative mt-2 block">
              <UserRound className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" size={17} />
              <input autoComplete="username" className="h-11 w-full rounded-xl border border-white/8 bg-zinc-950 pl-10 pr-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-emerald-400/50" id="username" maxLength={20} minLength={mode === 'register' ? 3 : 1} onChange={(event) => setUsername(event.target.value)} placeholder="Your username" required value={username} />
            </span>
          </label>
          <label className="block text-xs font-bold text-zinc-300" htmlFor="password">Password
            <span className="relative mt-2 block">
              <LockKeyhole className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" size={17} />
              <input autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="h-11 w-full rounded-xl border border-white/8 bg-zinc-950 pl-10 pr-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-emerald-400/50" id="password" maxLength={72} minLength={mode === 'register' ? 8 : 1} onChange={(event) => setPassword(event.target.value)} placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'} required type="password" value={password} />
            </span>
          </label>
          {error && <p className="rounded-xl border border-red-400/20 bg-red-400/10 px-3 py-2 text-sm text-red-300" role="alert">{error}</p>}
          <button className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 text-sm font-extrabold text-zinc-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60" disabled={submitting} type="submit">
            {submitting && <LoaderCircle className="animate-spin" size={16} />}{mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-zinc-500">
          {mode === 'login' ? 'New to Golast?' : 'Already have an account?'}{' '}
          <button className="font-bold text-emerald-300 hover:text-emerald-200" onClick={() => { setError(''); setMode((current) => current === 'login' ? 'register' : 'login') }} type="button">
            {mode === 'login' ? 'Create account' : 'Sign in'}
          </button>
        </p>
        {mode === 'login' && import.meta.env.DEV && <p className="mt-5 rounded-xl bg-zinc-950 px-3 py-2 text-center text-xs text-zinc-600">development account: <span className="text-zinc-400">admin</span> / <span className="text-zinc-400">password123</span></p>}
      </section>
    </main>
  )
}
