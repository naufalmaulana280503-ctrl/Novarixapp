import React, { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Eye, Radio, Share2, Volume2 } from 'lucide-react'
import { liveKitApi } from '../services/api'
import { connectToLiveKitRoom, RoomEvent } from '../services/livekit'

const displayDuration = (startedAt, now) => {
  const start = Date.parse(startedAt)
  if (!Number.isFinite(start)) return ''
  const seconds = Math.max(0, Math.floor((now - start) / 1000))
  const minutes = Math.floor(seconds / 60)
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

export default function LiveViewer() {
  const { streamId } = useParams()
  const navigate = useNavigate()
  const [stream, setStream] = useState(null)
  const [error, setError] = useState('')
  const [connected, setConnected] = useState(false)
  const [hasVideo, setHasVideo] = useState(false)
  const [audioEnabled, setAudioEnabled] = useState(false)
  const [viewerCount, setViewerCount] = useState(0)
  const [now, setNow] = useState(Date.now())
  const videoRef = useRef(null)
  const roomRef = useRef(null)

  useEffect(() => {
    let mounted = true
    let attachedTracks = []
    let room
    const attachVideo = (track) => {
      if (!mounted || !videoRef.current || track?.kind !== 'video') return
      track.attach(videoRef.current)
      attachedTracks.push(track)
      setHasVideo(true)
    }
    const updateViewerCount = () => {
      if (mounted && room) setViewerCount(Math.max(0, room.remoteParticipants.size - 1))
    }

    const joinStream = async () => {
      try {
        const { data } = await liveKitApi.active()
        const activeStream = data?.streams?.find((item) => item.id === streamId)
        if (!activeStream) throw new Error('This live stream has ended or is not available.')
        if (!mounted) return
        setStream(activeStream)
        room = await connectToLiveKitRoom(activeStream.room)
        if (!mounted) {
          room.disconnect()
          return
        }
        roomRef.current = room
        room.remoteParticipants.forEach((participant) => {
          participant.trackPublications.forEach((publication) => {
            if (publication.track) attachVideo(publication.track)
          })
        })
        room.on(RoomEvent.TrackSubscribed, attachVideo)
        room.on(RoomEvent.TrackUnsubscribed, (track) => {
          track.detach(videoRef.current)
          attachedTracks = attachedTracks.filter((item) => item !== track)
          setHasVideo(attachedTracks.length > 0)
        })
        room.on(RoomEvent.ParticipantConnected, updateViewerCount)
        room.on(RoomEvent.ParticipantDisconnected, updateViewerCount)
        room.on(RoomEvent.Disconnected, () => {
          if (mounted) {
            setConnected(false)
            setError('The LiveKit connection ended.')
          }
        })
        setConnected(true)
        updateViewerCount()
      } catch (joinError) {
        if (mounted) setError(joinError?.response?.data?.message || joinError.message || 'Unable to join this live stream.')
      }
    }

    joinStream()
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      mounted = false
      clearInterval(timer)
      attachedTracks.forEach((track) => track.detach(videoRef.current))
      roomRef.current?.disconnect()
      roomRef.current = null
    }
  }, [streamId])

  const shareStream = async () => {
    try {
      await navigator.share({ title: stream?.title || 'Novarix live stream', url: window.location.href })
    } catch (shareError) {
      if (shareError?.name !== 'AbortError') {
        try { await navigator.clipboard.writeText(window.location.href) } catch {}
      }
    }
  }

  return (
    <main className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-black text-white">
      <div className="absolute inset-0 bg-neutral-950">
        <video ref={videoRef} autoPlay playsInline muted={!audioEnabled} controls={false} className="absolute inset-0 h-full w-full object-contain" />
        {!hasVideo && (
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-neutral-950 via-neutral-900 to-indigo-950">
            <div className="text-center px-6">
              <Radio className="w-14 h-14 text-red-500 mx-auto mb-3" />
              <p className="font-bold">{connected ? 'Waiting for the host video…' : error ? 'Stream unavailable' : 'Connecting to live stream…'}</p>
              {error && <p role="alert" className="max-w-sm mt-2 text-sm text-red-200">{error}</p>}
            </div>
          </div>
        )}
        <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/65 via-transparent to-black/75" />
      </div>

      <header className="relative z-10 flex items-start gap-3 p-3 sm:p-5">
        <button aria-label="Go back" onClick={() => navigate(-1)} className="w-11 h-11 shrink-0 rounded-full bg-black/50 border border-white/10 flex items-center justify-center">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="min-w-0 flex-1 rounded-2xl bg-black/45 border border-white/10 p-3">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 shrink-0 rounded-full bg-cyan-700 flex items-center justify-center font-bold">C</span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-sm truncate">{stream?.title || 'Live stream'}</p>
              <p className="text-xs text-neutral-300 truncate">{stream ? `${stream.host || 'Creator'} · ${stream.category}` : 'Loading stream details'}</p>
            </div>
            <span className="flex items-center gap-1 rounded-full bg-red-500 px-2.5 py-1 text-[10px] font-black shrink-0"><Radio className="w-3 h-3" />LIVE</span>
          </div>
          <div className="mt-2 flex items-center gap-4 text-xs text-neutral-200">
            <span className="flex items-center gap-1"><Eye className="w-3.5 h-3.5" />{viewerCount} viewers</span>
            <span>{displayDuration(stream?.startedAt, now)}</span>
            {connected && <span className="text-emerald-300">Connected</span>}
          </div>
        </div>
        <button aria-label="Share live stream" onClick={shareStream} className="w-11 h-11 shrink-0 rounded-full bg-black/50 border border-white/10 flex items-center justify-center">
          <Share2 className="w-4 h-4" />
        </button>
      </header>

      <footer className="relative z-10 mt-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-12">
        {connected && !audioEnabled && (
          <button
            onClick={async () => {
              try {
                await roomRef.current?.startAudio()
                if (videoRef.current) videoRef.current.muted = false
                setAudioEnabled(true)
              } catch { setError('Tap again to allow audio playback in this browser.') }
            }}
            className="mx-auto mb-3 min-h-11 rounded-full bg-white px-4 py-2 text-sm font-bold text-black"
          >
            Tap to enable live audio
          </button>
        )}
        <div className="mx-auto max-w-xl rounded-xl border border-white/10 bg-black/55 p-3 text-xs text-neutral-200 flex items-center gap-2">
          <Volume2 className="w-4 h-4 shrink-0" />
          <span>LiveKit video and audio are streamed here. Live chat, likes, and gifts are not connected yet.</span>
        </div>
      </footer>
    </main>
  )
}
