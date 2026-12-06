import { CalendarDays, LogOut, ShieldAlert } from 'lucide-react'

export default function AccountModerated({ moderation, onSignOut }) {
  const timestamp = moderation?.timestamp
    ? new Date(moderation.timestamp).toLocaleString(undefined, { timeZone: 'UTC', timeZoneName: 'short' })
    : 'Not provided'

  return (
    <main className="grid min-h-screen place-items-center bg-[#e9edf1] px-4 py-10 text-[#333]">
      <section aria-labelledby="moderation-title" className="w-full max-w-xl overflow-hidden rounded border border-[#c8d0d8] bg-white shadow-lg">
        <div className="flex items-center gap-3 bg-[#0074bd] px-6 py-5 text-white">
          <ShieldAlert aria-hidden="true" size={27} />
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-white/75">Golast moderation</p>
            <h1 className="text-xl font-bold" id="moderation-title">Account Deleted</h1>
          </div>
        </div>
        <div className="space-y-5 px-6 py-6">
          <p className="text-sm leading-6">
            This account is currently banned from Golast. Review the moderation details below.
          </p>
          <dl className="space-y-4 rounded border border-[#d8dee5] bg-[#f7f9fb] p-4 text-sm">
            <div>
              <dt className="font-bold text-[#4c5966]">Violation reason</dt>
              <dd className="mt-1 break-words">{moderation?.reason || 'No reason provided.'}</dd>
            </div>
            <div>
              <dt className="font-bold text-[#4c5966]">Moderator note</dt>
              <dd className="mt-1 break-words">{moderation?.note || 'No moderator note.'}</dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-2 font-bold text-[#4c5966]"><CalendarDays size={15} />Issued (UTC)</dt>
              <dd className="mt-1">{timestamp}</dd>
            </div>
          </dl>
          <p className="text-xs leading-5 text-[#65717d]">
            Security reports are reviewed by a moderator. Client reports alone do not automatically ban accounts.
          </p>
          <button className="inline-flex h-10 items-center gap-2 rounded bg-[#00b06f] px-4 text-sm font-bold text-white hover:bg-[#009b60]" onClick={onSignOut} type="button">
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </section>
    </main>
  )
}
