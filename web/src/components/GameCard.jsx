import { ThumbsUp, Users } from 'lucide-react'
import { Link } from 'react-router-dom'

const artByGenre = {
  Adventure: '🧭',
  Building: '🏡',
  Obby: '🌈',
  Racing: '🏎️',
  Roleplay: '🏙️',
  Simulator: '✨',
  Strategy: '🗺️',
  Other: '🎮',
}

const palettes = [
  ['#2f6d79', '#9ad9d0'],
  ['#5b4b96', '#ed9bb7'],
  ['#2b6cb0', '#75d3e6'],
  ['#8a4c32', '#e7aa56'],
  ['#386c54', '#bfd876'],
]

function formatPlayers(value = 0) {
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export default function GameCard({ game }) {
  const paletteIndex = [...game.id].reduce((sum, character) => sum + character.charCodeAt(0), 0) % palettes.length
  const [start, end] = palettes[paletteIndex]
  const art = artByGenre[game.genre] || artByGenre.Other

  return (
    <article className="group w-37 shrink-0 snap-start sm:w-42">
      <Link aria-label={`View ${game.title}`} className="relative block aspect-square overflow-hidden rounded-md bg-cover bg-center shadow-sm transition hover:brightness-105" style={{ backgroundImage: game.thumbnailUrl ? `linear-gradient(0deg, rgb(0 0 0 / 15%), transparent), url('${game.thumbnailUrl}')` : `linear-gradient(145deg, ${start}, ${end})` }} to={`/games/${game.id}`}>
        {!game.thumbnailUrl && <>
          <span aria-hidden="true" className="absolute -right-7 -top-8 size-32 rounded-full border-14 border-white/15" />
          <span aria-hidden="true" className="absolute -bottom-7 left-2 size-24 rotate-12 rounded-3xl border border-white/25 bg-white/10 shadow-xl backdrop-blur-sm" />
          <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-6xl drop-shadow-lg transition-transform duration-300 group-hover:scale-110">{art}</span>
        </>}
        {game.thumbnailUrl && <span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-black/25 to-transparent" />}
      </Link>
      <div className="pt-2">
        <h3 className="truncate text-[13px] font-semibold leading-4 text-zinc-900 dark:text-zinc-100" title={game.title}><Link className="hover:underline" to={`/games/${game.id}`}>{game.title}</Link></h3>
        <p className="mt-0.5 truncate text-[11px] leading-4 text-zinc-500 dark:text-zinc-400">{game.creator}</p>
        <div className="mt-1 flex items-center gap-2.5 text-[11px] leading-4 text-zinc-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1"><ThumbsUp size={11} />{game.likePercentage ?? 0}%</span>
          <span className="inline-flex items-center gap-1"><Users size={11} />{formatPlayers(game.activePlayers)}</span>
        </div>
      </div>
    </article>
  )
}
