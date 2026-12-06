import { ArrowLeft, ArrowUpRight, Box, Circle, Layers, Mountain, Orbit } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { experienceTemplates } from '../data/experienceTemplates.js'

export default function Create() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()

  if (loading) return <main className="flex min-w-0 flex-1 items-center justify-center text-zinc-400">Loading your account…</main>
  if (!user) return <Navigate replace to="/auth?returnTo=%2Fcreate" />

  const templateIcons = [Layers, Mountain, Box, Orbit]

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7 lg:px-10">
      <div className="mx-auto max-w-5xl">
        <Link className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-400 hover:text-white" to="/"><ArrowLeft size={16} /> Back to discover</Link>
        <div className="mt-6">
          <div className="mb-7">
            <p className="text-xs font-bold uppercase tracking-[.16em] text-emerald-300">Golast Studio</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-white">Start from a template</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">Choose a ready-to-edit world, then build it in Studio. Every template is a starting point: move, recolor, duplicate, or remove anything.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {experienceTemplates.map((template, index) => {
              const Icon = templateIcons[index] ?? Circle
              return (
                <button
                  className="group overflow-hidden rounded-2xl border border-white/8 bg-zinc-900 text-left transition hover:-translate-y-0.5 hover:border-emerald-300/30 hover:bg-zinc-800/90"
                  key={template.id}
                  onClick={() => navigate(`/studio?template=${encodeURIComponent(template.id)}`)}
                  type="button"
                >
                  <div className={`relative flex h-36 items-center justify-center overflow-hidden bg-linear-to-br ${template.accent}`}>
                    <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_50%_120%,rgba(255,255,255,.15),transparent_55%)]" />
                    <Icon aria-hidden="true" className="relative text-white/85 transition group-hover:scale-110" size={42} strokeWidth={1.3} />
                    <span className="absolute bottom-3 left-3 rounded-md bg-black/35 px-2 py-1 text-[10px] font-bold text-white/80">{template.parts.length} starter objects</span>
                    <ArrowUpRight aria-hidden="true" className="absolute right-3 top-3 text-white/55 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white" size={18} />
                  </div>
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="text-sm font-extrabold text-white">{template.name}</h2>
                      <span className="rounded-full bg-white/5 px-2 py-1 text-[10px] font-bold text-zinc-400">{template.genre}</span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-zinc-400">{template.description}</p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </main>
  )
}
