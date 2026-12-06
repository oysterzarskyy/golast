import { useEffect, useMemo, useState } from 'react'
import { BadgeCheck, LoaderCircle, Save, Shirt } from 'lucide-react'
import { Link } from 'react-router-dom'
import SceneViewport from '../components/SceneViewport.jsx'
import { useAuth } from '../context/useAuth.js'
import { apiRequest, API_BASE_URL } from '../lib/api.js'

const defaultAvatar = {
  rig: 'R6',
  bodyColors: {
    head: '#f2c9a5',
    torso: '#3b82f6',
    leftArm: '#f2c9a5',
    rightArm: '#f2c9a5',
    leftLeg: '#334155',
    rightLeg: '#334155',
  },
  itemIds: [],
}

function createAvatarParts(avatar) {
  const c = avatar.bodyColors
  const makePart = (id, name, color, x, y, z, scaleX, scaleY, scaleZ, shape = 'block') => ({
    id, name, color, x, y, z, scaleX, scaleY, scaleZ, shape,
  })

  if (avatar.rig === 'R15') {
    return [
      makePart('head', 'Head', c.head, 0, 3.45, 0, 0.78, 0.78, 0.78, 'sphere'),
      makePart('upper-torso', 'Upper torso', c.torso, 0, 2.55, 0, 1.05, 0.78, 0.58),
      makePart('lower-torso', 'Lower torso', c.torso, 0, 1.91, 0, 0.98, 0.54, 0.55),
      makePart('left-upper-arm', 'Left upper arm', c.leftArm, -0.78, 2.46, 0, 0.42, 0.78, 0.46),
      makePart('left-lower-arm', 'Left lower arm', c.leftArm, -0.8, 1.67, 0, 0.38, 0.72, 0.42),
      makePart('left-hand', 'Left hand', c.leftArm, -0.8, 1.22, 0, 0.39, 0.3, 0.42),
      makePart('right-upper-arm', 'Right upper arm', c.rightArm, 0.78, 2.46, 0, 0.42, 0.78, 0.46),
      makePart('right-lower-arm', 'Right lower arm', c.rightArm, 0.8, 1.67, 0, 0.38, 0.72, 0.42),
      makePart('right-hand', 'Right hand', c.rightArm, 0.8, 1.22, 0, 0.39, 0.3, 0.42),
      makePart('left-upper-leg', 'Left upper leg', c.leftLeg, -0.32, 1.28, 0, 0.47, 0.76, 0.5),
      makePart('left-lower-leg', 'Left lower leg', c.leftLeg, -0.32, 0.55, 0, 0.43, 0.68, 0.48),
      makePart('left-foot', 'Left foot', c.leftLeg, -0.32, 0.17, 0.15, 0.48, 0.3, 0.76),
      makePart('right-upper-leg', 'Right upper leg', c.rightLeg, 0.32, 1.28, 0, 0.47, 0.76, 0.5),
      makePart('right-lower-leg', 'Right lower leg', c.rightLeg, 0.32, 0.55, 0, 0.43, 0.68, 0.48),
      makePart('right-foot', 'Right foot', c.rightLeg, 0.32, 0.17, 0.15, 0.48, 0.3, 0.76),
    ]
  }

  return [
    makePart('head', 'Head', c.head, 0, 3.3, 0, 0.8, 0.8, 0.8, 'sphere'),
    makePart('torso', 'Torso', c.torso, 0, 2.1, 0, 1.25, 1.5, 0.65),
    makePart('left-arm', 'Left arm', c.leftArm, -0.88, 2.1, 0, 0.5, 1.5, 0.55),
    makePart('right-arm', 'Right arm', c.rightArm, 0.88, 2.1, 0, 0.5, 1.5, 0.55),
    makePart('left-leg', 'Left leg', c.leftLeg, -0.34, 0.78, 0, 0.58, 1.45, 0.62),
    makePart('right-leg', 'Right leg', c.rightLeg, 0.34, 0.78, 0, 0.58, 1.45, 0.62),
  ]
}

function itemAssetUrl(path) {
  return `${API_BASE_URL}${path.replace(/^\/api/, '')}`
}

export default function Avatar() {
  const auth = useAuth()
  if (auth.loading) return <main className="flex min-w-0 flex-1 items-center justify-center text-sm text-zinc-400">Loading your avatar…</main>
  if (!auth.user) return <main className="flex min-w-0 flex-1 items-center justify-center px-5"><Link className="font-bold text-emerald-300" to="/auth?returnTo=%2Favatar">Sign in to customize your avatar</Link></main>
  return <AvatarEditor key={auth.user.id} token={auth.token} user={auth.user} setUser={auth.setUser} />
}

function AvatarEditor({ token, user, setUser }) {
  const [avatar, setAvatar] = useState(user.avatar ?? defaultAvatar)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const parts = useMemo(() => createAvatarParts(avatar), [avatar])
  const equippedItems = useMemo(() => items.filter((item) => avatar.itemIds.includes(item.id)), [avatar.itemIds, items])
  const modelAssets = useMemo(() => equippedItems
    .filter((item) => item.assetType === 'model3d')
    .slice(0, 5)
    .map((item) => ({
      id: item.id,
      name: item.title,
      url: itemAssetUrl(item.assetUrl),
      attachment: item.attachment,
    })), [equippedItems])

  useEffect(() => {
    let active = true
    apiRequest('/catalog/items')
      .then((catalog) => {
        if (active) setItems(catalog.filter((item) => item.assetType !== 'script'))
      })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  function updateColor(part, color) {
    setAvatar((current) => ({ ...current, bodyColors: { ...current.bodyColors, [part]: color } }))
  }

  function toggleItem(itemId) {
    setAvatar((current) => ({
      ...current,
      itemIds: current.itemIds.includes(itemId)
        ? current.itemIds.filter((id) => id !== itemId)
        : [...current.itemIds, itemId],
    }))
  }

  async function saveAvatar() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest('/profile/avatar', {
        method: 'PUT',
        token,
        body: JSON.stringify(avatar),
      })
      setUser(result.user)
      setAvatar(result.user.avatar)
      setNotice('Your avatar is saved to your account.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="min-w-0 flex-1 px-4 py-8 sm:px-7">
      <div className="mx-auto max-w-6xl">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-[11px] font-bold uppercase tracking-[.16em] text-emerald-300">Avatar editor</p><h1 className="mt-1 text-2xl font-black text-white">Make it yours</h1><p className="mt-1 text-sm text-zinc-400">Customize a block-style R6 or segmented R15 avatar.</p></div>
          <Link className="inline-flex h-9 items-center rounded-lg border border-white/10 px-3 text-xs font-bold text-zinc-200 hover:bg-white/5" to="/catalog">Browse catalog</Link>
        </header>

        <div className="grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
          <section className="overflow-hidden rounded-2xl border border-white/8 bg-zinc-900">
            <SceneViewport assets={modelAssets} className="h-[460px]" parts={parts} />
            <div className="border-t border-white/8 p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Wearing</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {equippedItems.length ? equippedItems.map((item) => <span className="inline-flex items-center gap-2 rounded-full bg-zinc-800 px-2.5 py-1 text-[10px] font-semibold text-zinc-300" key={item.id}>{item.assetType === 'image' || item.assetType === 'decal' ? <img alt="" className="size-5 rounded object-cover" src={itemAssetUrl(item.assetUrl)} /> : <Shirt size={13} />}{item.title}</span>) : <span className="text-[11px] text-zinc-600">No catalog items equipped.</span>}
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-white/8 bg-zinc-900 p-4 sm:p-5">
            <label className="block text-xs font-bold text-zinc-300">Avatar rig
              <select className="mt-2 h-10 w-full rounded-lg border border-white/8 bg-zinc-950 px-3 text-sm text-white outline-none focus:border-emerald-400/50" onChange={(event) => setAvatar((current) => ({ ...current, rig: event.target.value }))} value={avatar.rig}>
                <option value="R6">R6 · 6 parts</option><option value="R15">R15 · 15 parts</option>
              </select>
            </label>

            <div><h2 className="mb-2 text-xs font-bold text-zinc-300">Body colors</h2><div className="grid grid-cols-2 gap-2">
              {Object.entries(avatar.bodyColors).map(([part, color]) => <label className="flex items-center justify-between rounded-lg bg-zinc-950 px-3 py-2 text-[11px] capitalize text-zinc-400" key={part}>{part.replace(/([A-Z])/g, ' $1')}<input aria-label={`${part} color`} className="size-7 cursor-pointer rounded border-0 bg-transparent" onChange={(event) => updateColor(part, event.target.value)} type="color" value={color} /></label>)}
            </div></div>

            <div><div className="mb-2 flex items-center justify-between"><h2 className="text-xs font-bold text-zinc-300">Approved catalog items</h2><span className="text-[10px] text-zinc-600">{avatar.itemIds.length}/20 equipped</span></div>
              {loading ? <p className="flex items-center gap-2 py-3 text-xs text-zinc-500"><LoaderCircle className="animate-spin" size={14} /> Loading catalog…</p> : items.length === 0 ? <p className="rounded-lg bg-zinc-950 p-3 text-[11px] text-zinc-500">No approved wearable items yet.</p> : <div className="max-h-52 space-y-1 overflow-y-auto">
                {items.map((item) => {
                  const compatible = item.rigs.includes(avatar.rig)
                  const selected = avatar.itemIds.includes(item.id)
                  return <label className={`flex cursor-pointer items-center gap-2 rounded-lg p-2 ${compatible ? 'hover:bg-zinc-950' : 'cursor-not-allowed opacity-40'}`} key={item.id}>
                    <input checked={selected} disabled={!compatible || (!selected && avatar.itemIds.length >= 20)} onChange={() => toggleItem(item.id)} type="checkbox" />
                    {item.assetType === 'image' || item.assetType === 'decal' ? <img alt="" className="size-8 rounded object-cover" src={itemAssetUrl(item.assetUrl)} /> : <span className="grid size-8 place-items-center rounded bg-zinc-800"><Shirt size={15} /></span>}
                    <span className="min-w-0 flex-1"><span className="block truncate text-[11px] font-bold text-zinc-200">{item.title}</span><span className="text-[9px] uppercase text-zinc-600">{item.assetType} · {item.rigs.join(' / ')}</span></span>
                    <BadgeCheck className="text-emerald-400" size={14} />
                  </label>
                })}
              </div>}
            </div>

            {error && <p className="rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300" role="alert">{error}</p>}
            {notice && <p className="rounded-lg border border-emerald-400/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200" role="status">{notice}</p>}
            <button className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-400 text-xs font-extrabold text-zinc-950 hover:bg-emerald-300 disabled:opacity-50" disabled={saving} onClick={saveAvatar} type="button">{saving ? <LoaderCircle className="animate-spin" size={15} /> : <Save size={15} />}{saving ? 'Saving…' : 'Save avatar'}</button>
          </section>
        </div>
      </div>
    </main>
  )
}
