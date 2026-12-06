import { useEffect, useState } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { apiRequest } from '../lib/api.js'
import GameCard from '../components/GameCard.jsx'

function GameShelf({ title, games, loading, headingId }) {
  return (
    <section aria-labelledby={headingId} className="mb-8">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="text-[17px] font-bold tracking-tight text-zinc-900 dark:text-white" id={headingId}>{title}</h2>
        <Link className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400" to="/catalog">See All <ArrowRight size={13} /></Link>
      </div>
      {loading ? (
        <div className="flex gap-4 overflow-hidden pb-2">{Array.from({ length: 6 }, (_, index) => <div className="w-37 shrink-0 sm:w-42" key={index}><div className="aspect-square animate-pulse rounded-md bg-zinc-200 dark:bg-zinc-800" /><div className="mt-2 h-3 w-3/4 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" /></div>)}</div>
      ) : games.length ? (
        <div className="-mb-2 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-4 scrollbar-none">{games.map((game) => <GameCard game={game} key={`${headingId}-${game.id}`} />)}</div>
      ) : (
        <p className="rounded-md border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500 dark:border-zinc-700">No games here yet. Be the first to <Link className="font-semibold text-sky-600 dark:text-sky-400" to="/create">publish one</Link>.</p>
      )}
    </section>
  )
}

function SearchResults({ games, loading }) {
  if (loading) return <div aria-label="Loading search results" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 10 }, (_, index) => <div className="aspect-square animate-pulse rounded-md bg-zinc-200 dark:bg-zinc-800" key={index} />)}</div>
  if (!games.length) return <div className="rounded-lg border border-dashed border-zinc-300 px-5 py-12 text-center dark:border-zinc-700"><Search className="mx-auto text-zinc-400" size={25} /><p className="mt-3 text-sm font-bold text-zinc-800 dark:text-white">No games found</p><p className="mt-1 text-xs text-zinc-500">Try another search or publish something new.</p></div>
  return <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">{games.map((game) => <GameCard game={game} key={game.id} />)}</div>
}

export default function Home() {
  const [searchParams] = useSearchParams()
  const { token } = useAuth()
  const search = searchParams.get('search')?.trim() || ''
  const [result, setResult] = useState({ search: null, games: [], error: '' })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const query = search ? `?search=${encodeURIComponent(search)}` : ''
    apiRequest(`/games${query}`, { token, signal: controller.signal })
      .then((games) => setResult({ search, games, error: '' }))
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setResult({ search, games: [], error: requestError.message })
      })
    return () => controller.abort()
  }, [search, token, reloadKey])

  const loading = result.search !== search
  const games = loading ? [] : result.games
  const error = loading ? '' : result.error
  const popular = [...games].sort((a, b) => b.activePlayers - a.activePlayers)
  const topRated = [...games].sort((a, b) => b.likePercentage - a.likePercentage)
  const featured = [...games].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  return (
    <main className="min-w-0 flex-1 px-4 py-6 sm:px-7 lg:px-9">
      <div className="mx-auto max-w-330">
        {!search && <div className="mb-5"><h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">Discover</h1><p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Find your next favorite experience.</p></div>}
        {error && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300" role="alert"><span>{error}</span><button className="font-semibold underline" onClick={() => setReloadKey((value) => value + 1)} type="button">Retry</button></div>}

        {search ? (
          <section aria-label={`Search results for ${search}`}>
            <div className="mb-5 flex items-end justify-between"><div><h1 className="text-lg font-bold text-zinc-900 dark:text-white">Search results</h1><p className="mt-1 text-sm text-zinc-500">Games matching “{search}”</p></div><Link className="text-xs font-semibold text-sky-600 hover:underline dark:text-sky-400" to="/">Clear search</Link></div>
            <SearchResults games={games} loading={loading} />
          </section>
        ) : (
          <>
            <GameShelf games={popular} headingId="popular-games" loading={loading} title="Popular" />
            <GameShelf games={topRated} headingId="top-rated-games" loading={loading} title="Top Rated" />
            <GameShelf games={featured} headingId="featured-games" loading={loading} title="Featured" />
          </>
        )}
      </div>
    </main>
  )
}
