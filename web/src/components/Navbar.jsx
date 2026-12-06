import { Bell, Box, Coins, Menu, Moon, Search, Sun, UserRound } from 'lucide-react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'

const links = [
  { label: 'Games', to: '/' },
  { label: 'Catalog', to: '/catalog' },
  { label: 'Studio', to: '/studio' },
  { label: 'Robux', to: '/wallet' },
]

export default function Navbar({ onMenuClick, onThemeToggle, theme }) {
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()

  function handleSearch(event) {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get('search')?.toString().trim() || ''
    navigate(query ? `/?search=${encodeURIComponent(query)}` : '/')
  }

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white text-zinc-900 shadow-sm dark:border-zinc-800 dark:bg-[#191a1c] dark:text-white">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-3 sm:gap-4 sm:px-5">
        <button aria-label="Open navigation" className="grid size-9 shrink-0 place-items-center rounded-lg text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800" onClick={onMenuClick} type="button">
          <Menu size={20} />
        </button>
        <Link aria-label="Golast home" className="flex shrink-0 items-center gap-2" to="/">
          <span className="grid size-8 place-items-center rounded-md bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"><Box size={19} strokeWidth={2.7} /></span>
          <span className="hidden text-sm font-black uppercase tracking-wide sm:inline">Golast</span>
        </Link>

        <nav aria-label="Main navigation" className="hidden shrink-0 items-center gap-0.5 lg:flex">
          {links.map(({ label, to }) => (
            <NavLink
              className={({ isActive }) => `rounded-md px-2.5 py-2 text-[13px] font-semibold transition-colors ${isActive ? 'text-sky-600 dark:text-sky-400' : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'}`}
              end={to === '/'}
              key={label}
              to={to}
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <form className="relative ml-auto w-full max-w-70" key={location.key} onSubmit={handleSearch} role="search">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
          <input
            aria-label="Search games"
            className="h-9 w-full rounded-md border border-zinc-300 bg-zinc-50 pl-9 pr-3 text-sm text-zinc-900 outline-none placeholder:text-zinc-500 focus:border-sky-500 dark:border-zinc-700 dark:bg-[#252729] dark:text-zinc-100 dark:placeholder:text-zinc-500"
            defaultValue={searchParams.get('search') || ''}
            name="search"
            placeholder="Search"
            type="search"
          />
        </form>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <Link aria-label={`${(user?.coins ?? 0).toLocaleString()} Robux`} className="flex h-9 items-center gap-1.5 rounded-md px-2 text-sm font-bold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800" to="/wallet">
            <Coins className="text-emerald-500" size={16} /><span>{(user?.coins ?? 0).toLocaleString()}</span>
          </Link>
          <button aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} className="hidden size-9 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 sm:grid" onClick={onThemeToggle} type="button">
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          <Link aria-label="Notifications" className="hidden size-9 place-items-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 sm:grid" to="/notifications"><Bell size={17} /></Link>
          {user ? (
            <div className="flex items-center gap-1">
              <Link aria-label={`${user.username} profile`} className="grid size-8 place-items-center rounded-full text-white" style={{ backgroundColor: user.avatarColor || '#38bdf8' }} to="/profile"><UserRound size={16} /></Link>
              <button aria-label="Sign out" className="hidden rounded-md px-2 py-1.5 text-xs font-semibold text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white md:block" onClick={logout} type="button">Log out</button>
            </div>
          ) : <Link className="rounded-md bg-sky-600 px-2.5 py-2 text-xs font-bold text-white hover:bg-sky-700 sm:px-3 sm:text-sm" to="/auth">Sign in</Link>}
        </div>
      </div>
    </header>
  )
}
