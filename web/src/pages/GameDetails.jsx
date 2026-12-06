import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Copy, ExternalLink, Flag, Gamepad2, LoaderCircle, Play, Server, ThumbsUp, Users } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'

function formatPlayers(value = 0) {
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export default function GameDetails() {
  const { id } = useParams()
  const { user, token, setUser } = useAuth()
  const navigate = useNavigate()
  const [game, setGame] = useState(null)
  const [loadedId, setLoadedId] = useState(null)
  const [error, setError] = useState('')
  const [liking, setLiking] = useState(false)
  const [forking, setForking] = useState(false)
  const [forkedGame, setForkedGame] = useState(null)
  const [launching, setLaunching] = useState(false)
  const [launch, setLaunch] = useState(null)
  const [copied, setCopied] = useState(false)
  const [reportDetails, setReportDetails] = useState('')
  const [reporting, setReporting] = useState(false)
  const [reportFeedback, setReportFeedback] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    apiRequest(`/games/${encodeURIComponent(id)}`, { token, signal: controller.signal })
      .then((result) => {
        setGame(result)
        setError('')
        setLoadedId(id)
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          setError(requestError.message)
          setLoadedId(id)
        }
      })
    return () => controller.abort()
  }, [id, token])

  async function handleLike() {
    if (!user) {
      navigate(`/auth?returnTo=${encodeURIComponent(`/games/${id}`)}`)
      return
    }
    setLiking(true)
    setError('')
    try {
      const result = await apiRequest(`/games/${encodeURIComponent(id)}/like`, { method: 'POST', token })
      setGame((current) => ({ ...current, ...result, likedByMe: result.liked }))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLiking(false)
    }
  }

  async function handleFork() {
    if (!user) {
      navigate(`/auth?returnTo=${encodeURIComponent(`/games/${id}`)}`)
      return
    }
    setForking(true)
    setError('')
    setForkedGame(null)
    try {
      const result = await apiRequest(`/games/${encodeURIComponent(id)}/fork`, { method: 'POST', token })
      setUser(result.user)
      setForkedGame({ game: result.game, awardedBadge: result.awardedBadge })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setForking(false)
    }
  }

  async function handlePlay() {
    if (game.scene?.length) {
      navigate(`/experiences/${id}`)
      return
    }
    if (!user) {
      navigate(`/auth?returnTo=${encodeURIComponent(`/games/${id}`)}`)
      return
    }
    setLaunching(true)
    setError('')
    try {
      const ticket = await apiRequest(`/games/${encodeURIComponent(id)}/launch`, { method: 'POST', token })
      setLaunch(ticket)
      try {
        window.location.href = ticket.launchUrl
      } catch {
        // If this browser cannot handle custom protocols, the ticket remains available in the modal.
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLaunching(false)
    }
  }

  async function copyTicket() {
    try {
      await navigator.clipboard.writeText(launch.gameLaunchTicket)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Could not access the clipboard. You can still select and copy the ticket.')
    }
  }

  async function submitReport(event) {
    event.preventDefault()
    if (!user) {
      navigate(`/auth?returnTo=${encodeURIComponent(`/games/${id}`)}`)
      return
    }

    setReporting(true)
    setReportFeedback('')
    try {
      const report = await apiRequest('/security/reports', {
        method: 'POST',
        token,
        body: JSON.stringify({ category: 'player-report', details: reportDetails.trim() }),
      })
      setReportDetails('')
      setReportFeedback(report.alertSent
        ? 'Report sent to moderators.'
        : 'Report saved for moderator review. Email alerts are not configured.')
    } catch (requestError) {
      setReportFeedback(requestError.message)
    } finally {
      setReporting(false)
    }
  }

  if (loadedId !== id) return <main className="flex min-w-0 flex-1 items-center justify-center gap-2 text-sm text-zinc-400"><LoaderCircle className="animate-spin" size={18} /> Loading experience…</main>
  if (error && !game) return <main className="flex min-w-0 flex-1 flex-col items-center justify-center px-5 text-center"><p className="text-lg font-bold text-white">Could not load this experience</p><p className="mt-2 text-sm text-zinc-400">{error}</p><Link className="mt-5 text-sm font-bold text-emerald-300" to="/">Back to discover</Link></main>
  if (!game) return <Navigate replace to="/" />

  return (
    <main className="min-w-0 flex-1 px-4 py-7 sm:px-7 lg:px-10">
      <div className="mx-auto max-w-5xl">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-400 transition hover:text-white" to="/"><ArrowLeft size={16} /> Back to discover</Link>
        <div className="mt-5 overflow-hidden rounded-3xl border border-white/8 bg-zinc-900">
          <div className="relative flex min-h-64 items-center justify-center overflow-hidden bg-linear-to-br from-emerald-950 via-zinc-900 to-indigo-950 sm:min-h-90">
            {game.thumbnailUrl ? <img alt={`${game.title} thumbnail`} className="absolute inset-0 size-full object-cover" src={game.thumbnailUrl} /> : <><div aria-hidden="true" className="absolute -right-10 -top-20 size-80 rounded-full border-32 border-white/5" /><div aria-hidden="true" className="absolute -bottom-40 left-1/4 size-96 rounded-full bg-emerald-400/10 blur-3xl" /><Gamepad2 aria-hidden="true" className="relative text-emerald-100/70" size={96} strokeWidth={1} /></>}
            <div className="absolute inset-0 bg-linear-to-t from-zinc-950/90 via-zinc-950/10 to-transparent" />
            <span className="absolute bottom-5 left-5 rounded-lg bg-black/40 px-3 py-1.5 text-xs font-bold text-white backdrop-blur">{game.genre}</span>
            <span className="absolute bottom-5 right-5 inline-flex items-center gap-1.5 rounded-lg bg-black/40 px-3 py-1.5 text-xs font-bold text-white backdrop-blur"><span className="size-2 rounded-full bg-emerald-400" />{formatPlayers(game.activePlayers)} playing</span>
          </div>
          <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[1fr_260px]">
            <div>
              <h1 className="text-3xl font-black tracking-tight text-white">{game.title}</h1>
              <p className="mt-2 text-sm text-zinc-500">Created by <span className="font-semibold text-zinc-300">{game.creator}</span></p>
              <p className="mt-6 whitespace-pre-wrap text-sm leading-7 text-zinc-300">{game.description}</p>
              <div className="mt-6 flex flex-wrap items-center gap-4 text-sm text-zinc-400">
                <span className="inline-flex items-center gap-2"><Users size={17} />{formatPlayers(game.activePlayers)} active</span>
                <span>{game.likes} likes · {game.likePercentage}% positive</span>
              </div>
              {error && <p className="mt-5 rounded-xl border border-red-400/20 bg-red-400/10 px-3 py-2 text-sm text-red-300" role="alert">{error}</p>}
            </div>
            <aside className="self-start rounded-2xl border border-white/6 bg-zinc-950 p-4">
              <h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-zinc-500">Experience</h2>
              <button className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 text-sm font-extrabold text-zinc-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60" disabled={launching} onClick={handlePlay} type="button">
                {launching ? <LoaderCircle className="animate-spin" size={17} /> : <Play fill="currentColor" size={15} />}{launching ? 'Preparing…' : game.scene?.length ? 'Play in browser' : 'Launch desktop'}
              </button>
              <button className={`mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-xl border text-sm font-bold transition disabled:opacity-60 ${game.likedByMe ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300' : 'border-white/8 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'}`} disabled={liking} onClick={handleLike} type="button">
                <ThumbsUp size={16} />{liking ? 'Saving…' : game.likedByMe ? 'Liked' : 'Like'} <span className="text-zinc-500">{game.likes}</span>
              </button>
              <button className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/8 bg-zinc-900 text-sm font-bold text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-60" disabled={forking} onClick={handleFork} type="button">
                {forking ? <LoaderCircle className="animate-spin" size={16} /> : <Copy size={16} />}{forking ? 'Forking…' : 'Fork world'}
              </button>
              {forkedGame && <p className="mt-2 rounded-lg border border-emerald-400/20 bg-emerald-400/10 p-2.5 text-[11px] leading-relaxed text-emerald-200" role="status">
                {forkedGame.awardedBadge ? 'Fork published. You earned the World Forker badge. ' : 'Another fork published. '}
                <Link className="font-bold underline" to={`/games/${forkedGame.game.id}`}>Open your fork</Link>
              </p>}
              {game.forkedFrom && <p className="mt-3 text-[10px] text-zinc-500">Forked from <Link className="font-semibold text-sky-300 hover:text-sky-200" to={`/games/${game.forkedFrom.id}`}>{game.forkedFrom.title}</Link></p>}
              <div className="mt-5 border-t border-white/6 pt-4">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white"><Server className="text-zinc-400" size={16} /> Servers</h3>
                <p className="mt-2 text-xs leading-relaxed text-zinc-500">Server browser coming soon. Join the experience to play with the community.</p>
              </div>
              <form className="mt-5 border-t border-white/6 pt-4" onSubmit={submitReport}>
                <label className="block text-xs font-bold text-zinc-300" htmlFor="report-details">
                  <span className="inline-flex items-center gap-2"><Flag size={14} /> Report for review</span>
                  <textarea
                    className="mt-2 min-h-20 w-full resize-y rounded-lg border border-white/8 bg-zinc-900 p-2.5 text-xs font-normal text-white outline-none focus:border-sky-400/50"
                    id="report-details"
                    maxLength={2000}
                    minLength={5}
                    onChange={(event) => setReportDetails(event.target.value)}
                    placeholder="Describe the issue (5–2,000 characters)"
                    required
                    value={reportDetails}
                  />
                </label>
                <button className="mt-2 h-9 w-full rounded-lg border border-white/10 bg-zinc-800 text-xs font-bold text-zinc-200 hover:bg-zinc-700 disabled:opacity-50" disabled={reporting} type="submit">
                  {reporting ? 'Sending…' : user ? 'Send moderator report' : 'Sign in to report'}
                </button>
                {reportFeedback && <p className="mt-2 text-xs leading-relaxed text-zinc-400" role="status">{reportFeedback}</p>}
              </form>
            </aside>
          </div>
        </div>
      </div>

      {launch && <div aria-label="Game launch ticket" aria-modal="true" className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setLaunch(null)} role="dialog">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-zinc-900 p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
          <div className="mb-4 flex items-start justify-between gap-4"><div><h2 className="text-lg font-extrabold text-white">Your game is ready</h2><p className="mt-1 text-sm text-zinc-400">Use this one-time ticket to join {game.title}.</p></div><button aria-label="Close dialog" className="rounded-lg px-2 py-1 text-zinc-400 hover:bg-zinc-800 hover:text-white" onClick={() => setLaunch(null)} type="button">×</button></div>
          <div className="rounded-xl border border-white/6 bg-zinc-950 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Launch ticket · expires in 5 minutes</p><p className="mt-2 break-all font-mono text-xs text-emerald-300">{launch.gameLaunchTicket}</p></div>
          <p className="mt-3 break-all text-xs text-zinc-500">{launch.launchUrl}</p>
          <div className="mt-5 flex gap-2">
            <button className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-white/8 bg-zinc-800 text-sm font-bold text-white hover:bg-zinc-700" onClick={copyTicket} type="button">{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Copied' : 'Copy ticket'}</button>
            <a className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-400 text-sm font-extrabold text-zinc-950 hover:bg-emerald-300" href={launch.launchUrl}><ExternalLink size={16} /> Open game</a>
          </div>
        </div>
      </div>}
    </main>
  )
}
