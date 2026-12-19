import React from 'react'
import { Link } from 'react-router-dom'
import { Megaphone } from 'lucide-react'
import { API_ORIGIN } from '../services/backendUrl'

const resolveMediaUrl = (url) => {
  if (!url) return ''
  if (/^https?:\/\//i.test(url)) return url
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`
}

export default function SponsoredAdCard({ ad }) {
  const mediaUrl = resolveMediaUrl(ad.mediaUrl)
  const isVideo = /\.(mp4|webm|mov)(?:$|[?#])/i.test(mediaUrl)

  return (
    <article className="mx-auto my-4 w-full max-w-[600px] overflow-hidden rounded-2xl border border-amber-400/20 bg-[var(--bg-secondary)] shadow-lg">
      <header className="flex items-center gap-3 px-4 py-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-400/10 text-amber-300">
          <Megaphone size={19} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{ad.creatorDisplayName || 'Novarix advertiser'}</p>
          {ad.creatorUsername && <Link to={`/profile/${ad.creatorUsername}`} className="text-xs text-neutral-400 no-underline">@{ad.creatorUsername}</Link>}
        </div>
        <span className="rounded-full border border-amber-300/20 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-200">Sponsored</span>
      </header>
      {mediaUrl && (isVideo
        ? <video src={mediaUrl} controls playsInline preload="metadata" className="max-h-[520px] w-full bg-black object-contain" />
        : <img src={mediaUrl} alt={ad.title || 'Sponsored content'} loading="lazy" className="max-h-[520px] w-full bg-black object-contain" />)}
      <div className="px-4 py-3">
        {ad.title && <h3 className="text-sm font-semibold text-white">{ad.title}</h3>}
        {ad.description && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-neutral-300">{ad.description}</p>}
      </div>
    </article>
  )
}
