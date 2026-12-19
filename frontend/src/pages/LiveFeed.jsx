import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { liveKitApi } from '../services/api'
import { Eye, Plus, Radio, RadioTower, Search, X } from 'lucide-react'

const CATEGORIES = ['Semua', 'Gaming', 'Music', 'Food', 'Beauty', 'Education', 'Fitness', 'Tech', 'Art', 'General']

const formatViewers = (num = 0) => {
  const count = Number(num) || 0
  return count >= 1000 ? `${(count / 1000).toFixed(1)}K` : String(count)
}

const formatDuration = (timestamp) => {
  const startedAt = Date.parse(timestamp)
  if (!Number.isFinite(startedAt)) return 'Live'
  const totalMinutes = Math.max(0, Math.floor((Date.now() - startedAt) / 60000))
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`
}

const creatorName = (stream) => stream?.host || 'Creator'

export default function LiveFeed() {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [activeCategory, setActiveCategory] = useState('Semua')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [streams, setStreams] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const searchInputRef = useRef(null)

  useEffect(() => {
    let mounted = true
    const refresh = async () => {
      try {
        const { data } = await liveKitApi.active()
        if (mounted) {
          setStreams(Array.isArray(data?.streams) ? data.streams : [])
          setError('')
        }
      } catch (requestError) {
        if (mounted) setError(requestError?.response?.data?.message || 'Live streams are temporarily unavailable.')
      } finally {
        if (mounted) setLoading(false)
      }
    }
    refresh()
    const interval = setInterval(refresh, 15000)
    return () => { mounted = false; clearInterval(interval) }
  }, [])

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus()
  }, [searchOpen])

  const filteredStreams = useMemo(() => streams.filter((stream) => {
    const matchesCategory = activeCategory === 'Semua' || stream.category === activeCategory
    const needle = searchQuery.trim().toLowerCase()
    const matchesSearch = !needle
      || String(stream.title || '').toLowerCase().includes(needle)
      || creatorName(stream).toLowerCase().includes(needle)
    return matchesCategory && matchesSearch
  }), [activeCategory, searchQuery, streams])

  const featured = searchQuery ? null : filteredStreams[0]
  const cards = featured ? filteredStreams.slice(1) : filteredStreams

  return (
    <main className="min-h-screen w-full bg-[#05060a] text-white pb-24">
      <header className="sticky top-0 z-30 bg-[#05060a]/95 backdrop-blur-sm border-b border-white/5">
        <div className="px-4 sm:px-6 py-3 max-w-[1200px] mx-auto">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 shrink-0 rounded-xl bg-gradient-to-br from-pink-500 via-red-500 to-rose-500 flex items-center justify-center">
                <RadioTower className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-black tracking-tight">{t('live')}</h1>
                <p className="text-[11px] text-neutral-400 font-semibold">Live streams currently active</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {searchOpen ? (
                <div className="flex items-center gap-2 max-w-[65vw] bg-neutral-900 rounded-xl px-3 py-2 border border-neutral-800">
                  <Search className="w-4 h-4 text-neutral-500 shrink-0" />
                  <input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search live streams"
                    aria-label="Search live streams"
                    className="bg-transparent outline-none text-sm min-w-0 w-32 sm:w-56"
                  />
                  <button aria-label="Close search" onClick={() => { setSearchOpen(false); setSearchQuery('') }} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-neutral-800">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
                  <button aria-label="Search live streams" onClick={() => setSearchOpen(true)} className="w-10 h-10 flex items-center justify-center rounded-xl bg-neutral-900 border border-neutral-800">
                    <Search className="w-5 h-5" />
                  </button>
                  <Link to="/live/studio" className="min-h-10 px-3 sm:px-4 flex items-center gap-2 rounded-xl bg-gradient-to-r from-red-500 to-pink-500 text-white font-bold text-sm">
                    <Plus className="w-4 h-4" /><span>Go Live</span>
                  </Link>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 mt-3 overflow-x-auto no-scrollbar pb-1">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                onClick={() => setActiveCategory(category)}
                aria-pressed={activeCategory === category}
                className={`min-h-9 px-3.5 rounded-full text-xs font-bold whitespace-nowrap ${
                  activeCategory === category ? 'bg-gradient-to-r from-pink-500 to-red-500 text-white' : 'bg-neutral-900 text-neutral-400 border border-neutral-800'
                }`}
              >
                {category === 'Semua' ? 'All' : category}
              </button>
            ))}
          </div>
        </div>
      </header>

      <section className="px-4 sm:px-6 max-w-[1200px] mx-auto mt-5">
        {error && (
          <div role="alert" className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
            {error}
          </div>
        )}
        {featured && (
          <button
            type="button"
            onClick={() => navigate(`/live/watch/${encodeURIComponent(featured.id)}`)}
            className="relative text-left w-full rounded-3xl overflow-hidden aspect-[16/10] sm:aspect-[21/9] border border-white/5 mb-6 bg-gradient-to-br from-indigo-950 via-neutral-900 to-rose-950"
          >
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 to-transparent" />
            <div className="absolute top-4 left-4 flex items-center gap-2">
              <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500 text-[11px] font-black"><Radio className="w-3 h-3" />LIVE</span>
              <span className="px-3 py-1.5 rounded-full bg-black/50 text-[11px] font-bold">{formatDuration(featured.startedAt)}</span>
            </div>
            <div className="absolute top-4 right-4 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/50 text-[11px] font-bold">
              <Eye className="w-3 h-3 text-pink-400" />{formatViewers(featured.viewers)}
            </div>
            <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6">
              <h2 className="text-xl sm:text-2xl font-black line-clamp-2">{featured.title}</h2>
              <div className="flex items-center gap-2 mt-2 text-sm">
                <span className="w-8 h-8 rounded-full bg-cyan-700 flex items-center justify-center font-bold">{creatorName(featured).slice(0, 1).toUpperCase()}</span>
                <span className="font-bold truncate">{creatorName(featured)}</span>
                <span className="text-neutral-300">{featured.category}</span>
              </div>
            </div>
          </button>
        )}

        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-base sm:text-lg font-black flex items-center gap-2 min-w-0">
            <Radio className="w-5 h-5 text-pink-500 shrink-0" />
            <span className="truncate">{searchQuery ? `Results for "${searchQuery}"` : 'Live now'}</span>
            <span className="px-2 py-0.5 rounded-lg bg-pink-500/20 text-pink-400 text-xs">{filteredStreams.length}</span>
          </h2>
          {loading && <span className="text-xs text-neutral-400" role="status">Loading…</span>}
        </div>

        {cards.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
            {cards.map((stream) => (
              <button
                key={stream.id}
                type="button"
                onClick={() => navigate(`/live/watch/${encodeURIComponent(stream.id)}`)}
                className="relative text-left rounded-2xl overflow-hidden aspect-[9/14] border border-white/5 bg-gradient-to-br from-indigo-950 via-neutral-900 to-rose-950"
              >
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/15 to-transparent" />
                <span className="absolute top-2.5 left-2.5 px-2 py-1 rounded-full bg-red-500 text-[10px] font-black">LIVE</span>
                <span className="absolute top-2.5 right-2.5 flex items-center gap-1 px-2 py-1 rounded-full bg-black/60 text-[10px] font-bold">
                  <Eye className="w-3 h-3 text-pink-400" />{formatViewers(stream.viewers)}
                </span>
                <div className="absolute bottom-0 left-0 right-0 p-3">
                  <div className="flex items-center gap-2 mb-2 min-w-0">
                    <span className="w-7 h-7 shrink-0 rounded-full bg-cyan-700 flex items-center justify-center text-xs font-bold">C</span>
                    <span className="text-xs font-bold truncate">{creatorName(stream)}</span>
                  </div>
                  <h3 className="text-xs font-bold line-clamp-2 mb-2">{stream.title}</h3>
                  <div className="flex items-center justify-between gap-1 text-[10px] text-neutral-300">
                    <span className="truncate">{stream.category}</span>
                    <span className="shrink-0">{formatDuration(stream.startedAt)}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {!loading && !error && filteredStreams.length === 0 && (
          <div className="text-center py-16">
            <Radio className="w-12 h-12 text-neutral-600 mx-auto mb-4" />
            <h3 className="text-lg font-bold mb-1">No active live streams</h3>
            <p className="text-sm text-neutral-400 mb-5">Streams appear here when a creator is broadcasting.</p>
            <Link to="/live/studio" className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-red-500 to-pink-500 font-bold text-sm">
              <Plus className="w-4 h-4" />Start a live stream
            </Link>
          </div>
        )}
      </section>
    </main>
  )
}
