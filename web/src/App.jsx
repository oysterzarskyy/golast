import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Activity, ArrowLeftRight, Backpack, Coins, MessageCircle, Shirt, UserRound, UsersRound } from 'lucide-react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Navbar from './components/Navbar.jsx'
import Sidebar from './components/Sidebar.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { useAuth } from './context/useAuth.js'
import { apiRequest } from './lib/api.js'
import AccountModerated from './pages/AccountModerated.jsx'
import Auth from './pages/Auth.jsx'
import GameDetails from './pages/GameDetails.jsx'
import Home from './pages/Home.jsx'

const ExperiencePlayer = lazy(() => import('./pages/ExperiencePlayer.jsx'))
const Studio = lazy(() => import('./pages/Studio.jsx'))
const Avatar = lazy(() => import('./pages/Avatar.jsx'))
const Catalog = lazy(() => import('./pages/Catalog.jsx'))
const Friends = lazy(() => import('./pages/Friends.jsx'))
const Messages = lazy(() => import('./pages/Messages.jsx'))
const Moderation = lazy(() => import('./pages/Moderation.jsx'))
const ModerationReview = lazy(() => import('./pages/ModerationReview.jsx'))
const Profile = lazy(() => import('./pages/Profile.jsx'))
const Groups = lazy(() => import('./pages/Groups.jsx'))
const GroupDetails = lazy(() => import('./pages/GroupDetails.jsx'))
const ActivityPage = lazy(() => import('./pages/Activity.jsx'))
const Notifications = lazy(() => import('./pages/Notifications.jsx'))

const sections = {
  '/profile': { title: 'Your Profile', description: 'Show the community who you are and what you love to play.', icon: UserRound },
  '/messages': { title: 'Messages', description: 'Catch up with your friends and keep the conversation going.', icon: MessageCircle },
  '/friends': { title: 'Friends', description: 'Find your crew and discover what they are playing.', icon: UsersRound },
  '/activity': { title: 'Activity', description: 'See what your friends have been creating and playing.', icon: Activity },
  '/avatar': { title: 'Avatar', description: 'Make your character unmistakably yours.', icon: Shirt },
  '/inventory': { title: 'Inventory', description: 'All your favorite items, in one place.', icon: Backpack },
  '/trade': { title: 'Trade', description: 'Swap collectibles and make a great deal.', icon: ArrowLeftRight },
  '/wallet': { title: 'Robux', description: 'Your virtual currency balance and transaction history.', icon: Coins },
  '/create': { title: 'Create', description: 'Build a world of your own and invite everyone in.', icon: UserRound },
}

function SectionPage({ section }) {
  const Icon = section.icon

  return (
    <main className="flex min-w-0 flex-1 items-center justify-center px-5 py-16">
      <div className="max-w-md text-center">
        <span className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl bg-emerald-400/10 text-emerald-300"><Icon size={26} /></span>
        <h1 className="text-2xl font-black tracking-tight text-white">{section.title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">{section.description}</p>
        <p className="mt-6 inline-flex rounded-full border border-white/[0.07] bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-500">Coming soon</p>
      </div>
    </main>
  )
}

function AppShell({ theme, menuOpen, onMenuClick, onThemeToggle }) {
  const { moderation, logout, token, user, setUser } = useAuth()
  const [presenceError, setPresenceError] = useState('')
  const [themeError, setThemeError] = useState('')
  const themeSaveQueue = useRef(Promise.resolve())

  useEffect(() => {
    if (user?.preferences?.theme && user.preferences.theme !== theme) onThemeToggle(user.preferences.theme)
  }, [onThemeToggle, theme, user?.id, user?.preferences?.theme])

  useEffect(() => {
    if (!token) {
      return undefined
    }
    let active = true
    const ping = () => {
      if (document.visibilityState !== 'visible') return
      apiRequest('/presence', { method: 'POST', token })
        .then(() => { if (active) setPresenceError('') })
        .catch((error) => { if (active) setPresenceError(`Could not update online status: ${error.message}`) })
    }
    ping()
    const intervalId = window.setInterval(ping, 30_000)
    document.addEventListener('visibilitychange', ping)
    return () => {
      active = false
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', ping)
    }
  }, [token])

  function handleThemeToggle() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    onThemeToggle(nextTheme)
    setThemeError('')
    if (!token) return
    themeSaveQueue.current = themeSaveQueue.current
      .catch(() => undefined)
      .then(() => apiRequest('/profile', {
        method: 'PUT',
        token,
        body: JSON.stringify({ theme: nextTheme }),
      }))
      .then(({ user: updatedUser }) => setUser(updatedUser))
      .catch((error) => setThemeError(`Could not save your theme preference: ${error.message}`))
  }

  if (moderation) return <AccountModerated moderation={moderation} onSignOut={logout} />

  return (
    <div className={theme === 'dark' ? 'dark min-h-screen bg-[#191a1c] text-zinc-100' : 'min-h-screen bg-[#f3f4f6] text-zinc-900'}>
      <Navbar onMenuClick={onMenuClick} onThemeToggle={handleThemeToggle} theme={theme} />
      <Sidebar onClose={() => onMenuClick(false)} open={menuOpen} theme={theme} />
      <div className="flex min-h-[calc(100vh-56px)]">
        <Suspense fallback={<main className="flex min-w-0 flex-1 items-center justify-center text-sm text-zinc-400">Loading page…</main>}>
          {(token && presenceError || themeError) && <div className="fixed right-4 top-16 z-40 max-w-md space-y-2">
            {presenceError && <p className="rounded-lg border border-amber-400/20 bg-zinc-950/95 px-3 py-2 text-xs text-amber-200 shadow-xl" role="status">{presenceError}</p>}
            {themeError && <p className="rounded-lg border border-red-400/20 bg-zinc-950/95 px-3 py-2 text-xs text-red-200 shadow-xl" role="alert">{themeError}</p>}
          </div>}
          <Routes>
            <Route element={<Home />} path="/" />
            <Route element={<Home />} path="/discover" />
            <Route element={<Catalog />} path="/catalog" />
            <Route element={<Auth />} path="/auth" />
            <Route element={<Studio />} path="/studio" />
            <Route element={<Navigate replace to="/studio" />} path="/create" />
            <Route element={<GameDetails />} path="/games/:id" />
            <Route element={<ExperiencePlayer />} path="/experiences/:id" />
            <Route element={<Profile />} path="/profile" />
            <Route element={<Messages />} path="/messages" />
            <Route element={<Friends />} path="/friends" />
            <Route element={<Groups />} path="/groups" />
            <Route element={<GroupDetails />} path="/groups/:id" />
            <Route element={<ActivityPage />} path="/activity" />
            <Route element={<Notifications />} path="/notifications" />
            <Route element={<Avatar />} path="/avatar" />
            <Route element={<Moderation />} path="/moderation" />
            <Route element={<ModerationReview />} path="/moderation/review/:token" />
            {Object.entries(sections).filter(([path]) => path !== '/create' && !['/profile', '/messages', '/friends', '/avatar', '/activity'].includes(path)).map(([path, section]) => (
              <Route element={<SectionPage section={section} />} key={path} path={path} />
            ))}
            <Route element={<Navigate replace to="/" />} path="*" />
          </Routes>
        </Suspense>
      </div>
    </div>
  )
}

export default function App() {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('golast-theme') === 'light' ? 'light' : 'dark'
    } catch {
      return 'dark'
    }
  })
  const [menuOpen, setMenuOpen] = useState(false)

  function toggleTheme(nextTheme) {
    setTheme(nextTheme)
    try {
      localStorage.setItem('golast-theme', nextTheme)
    } catch {
      // Theme selection still works for the current session when storage is disabled.
    }
  }

  return (
    <BrowserRouter>
      <AuthProvider>
        <AppShell
          menuOpen={menuOpen}
          onMenuClick={(open) => setMenuOpen((current) => typeof open === 'boolean' ? open : !current)}
          onThemeToggle={toggleTheme}
          theme={theme}
        />
      </AuthProvider>
    </BrowserRouter>
  )
}
