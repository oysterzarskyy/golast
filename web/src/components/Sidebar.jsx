import { Activity, ArrowLeftRight, Backpack, Bell, Box, Home, MessageCircle, Shirt, UserRound, UsersRound, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const items = [
  { label: 'Home', to: '/', icon: Home },
  { label: 'Studio', to: '/studio', icon: Box },
  { label: 'Profile', to: '/profile', icon: UserRound },
  { label: 'Messages', to: '/messages', icon: MessageCircle },
  { label: 'Friends', to: '/friends', icon: UsersRound },
  { label: 'Groups', to: '/groups', icon: UsersRound },
  { label: 'Activity', to: '/activity', icon: Activity },
  { label: 'Notifications', to: '/notifications', icon: Bell },
  { label: 'Avatar', to: '/avatar', icon: Shirt },
  { label: 'Inventory', to: '/inventory', icon: Backpack },
  { label: 'Trade', to: '/trade', icon: ArrowLeftRight },
]

export default function Sidebar({ open, onClose, theme }) {
  if (!open) return null

  const isDark = theme === 'dark'

  return (
    <>
      <button aria-label="Close navigation" className="fixed inset-0 top-14 z-40 cursor-default bg-black/40" onClick={onClose} type="button" />
      <aside aria-label="Site navigation" className={`fixed bottom-0 left-0 top-14 z-50 flex w-64 flex-col border-r p-4 shadow-xl ${isDark ? 'border-zinc-800 bg-[#202224] text-white' : 'border-zinc-200 bg-white text-zinc-900'}`}>
        <div className="mb-3 flex items-center justify-between px-2">
          <span className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Navigation</span>
          <button aria-label="Close navigation" className={`grid size-8 place-items-center rounded-md ${isDark ? 'text-zinc-300 hover:bg-zinc-800' : 'text-zinc-500 hover:bg-zinc-100'}`} onClick={onClose} type="button"><X size={17} /></button>
        </div>
        <nav className="flex flex-col gap-1">
          {items.map(({ label, to, icon: Icon }) => (
            <NavLink
              className={({ isActive }) => `flex h-10 items-center gap-3 rounded-md px-3 text-sm font-semibold transition-colors ${isActive ? (isDark ? 'bg-zinc-800 text-white' : 'bg-sky-50 text-sky-700') : (isDark ? 'text-zinc-300 hover:bg-zinc-800' : 'text-zinc-700 hover:bg-zinc-100')}`}
              end={to === '/'}
              key={label}
              onClick={onClose}
              to={to}
            >
              <Icon size={18} strokeWidth={1.9} />{label}
            </NavLink>
          ))}
        </nav>
      </aside>
    </>
  )
}
