import React, { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LockKeyhole, Music2, Radio, RefreshCw, Users } from 'lucide-react'
import { api } from '../services/api'
import { useToast } from '../context/ToastContext'

const roomTypeLabel = (type) => ({
  general: 'Community',
  music: 'Music',
  idol: 'Idol',
}[type] || 'Community')

export default function RoomDirectory() {
  const [rooms, setRooms] = useState([])
  const [loading, setLoading] = useState(true)
  const [joining, setJoining] = useState(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const { addToast } = useToast()

  const loadRooms = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await api.get('/groups/discover')
      setRooms(response.data?.rooms || [])
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not load public rooms')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadRooms() }, [loadRooms])

  const openRoom = async (room) => {
    if (room.isMember) {
      navigate(`/groups/${room.id}`)
      return
    }
    setJoining(room.id)
    try {
      await api.post(`/groups/${room.id}/join`, {})
      addToast({ type: 'success', text: 'Joined room' })
      navigate(`/groups/${room.id}`)
    } catch (err) {
      addToast({ type: 'error', text: err?.response?.data?.message || 'Could not join this room' })
    } finally {
      setJoining(null)
    }
  }

  const visibleRooms = rooms.filter((room) => {
    const needle = query.trim().toLowerCase()
    return !needle || `${room.name} ${room.description || ''} ${roomTypeLabel(room.roomType)}`.toLowerCase().includes(needle)
  })

  return (
    <section className="border-b border-[#222d34] px-3 py-3" aria-label="Discover public rooms">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="text-sm font-semibold text-[#e9edef]">Discover rooms</h2>
        <button type="button" onClick={loadRooms} disabled={loading} aria-label="Refresh rooms" className="p-2 rounded-lg text-[#8696a0] hover:bg-white/5 disabled:opacity-50">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search public rooms"
        aria-label="Search public rooms"
        className="w-full mb-2 bg-[#202c33] rounded-lg px-3 py-2 text-sm text-[#e9edef] placeholder:text-[#8696a0] outline-none focus:ring-1 focus:ring-emerald-500"
      />
      {loading && <p className="text-xs text-[#8696a0] py-2" role="status">Loading rooms…</p>}
      {!loading && error && (
        <div className="text-xs text-rose-300 py-2" role="status">
          {error} <button type="button" className="underline ml-1" onClick={loadRooms}>Retry</button>
        </div>
      )}
      {!loading && !error && visibleRooms.length === 0 && <p className="text-xs text-[#8696a0] py-2">No public rooms found.</p>}
      <ul className="space-y-1 max-h-52 overflow-y-auto">
        {visibleRooms.slice(0, 20).map((room) => {
          const Icon = room.roomType === 'music' ? Music2 : room.roomType === 'idol' ? Radio : Users
          return (
            <li key={room.id} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-white/5">
              <div className="w-8 h-8 rounded-full bg-emerald-500/10 text-emerald-300 flex items-center justify-center shrink-0">
                <Icon size={16} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#e9edef] truncate">{room.name}</p>
                <p className="text-[10px] text-[#8696a0] truncate">{roomTypeLabel(room.roomType)} · {room.memberCount} members {room.hasPassword ? '· password' : ''}</p>
              </div>
              {room.hasPassword && <LockKeyhole size={13} className="text-[#8696a0] shrink-0" aria-label="Password protected" />}
              <button
                type="button"
                disabled={joining === room.id}
                onClick={() => openRoom(room)}
                className="shrink-0 rounded-lg bg-[#00a884]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#5be0b5] disabled:opacity-50"
              >
                {joining === room.id ? '…' : room.isMember ? 'Open' : 'Join'}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
