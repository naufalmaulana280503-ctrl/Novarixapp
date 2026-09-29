import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'

const STORAGE_KEY = 'novarix-music-player'

const defaultTrack = {
  id: 'novarix-radio',
  title: 'Novarix Pulse',
  artist: 'Global Night Mix',
  src: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
}

const safeReadStorage = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

const MusicPlayerContext = createContext(null)

export const MusicPlayerProvider = ({ children }) => {
  const [track, setTrackState] = useState(() => {
    const saved = safeReadStorage()
    return saved?.track || defaultTrack
  })
  const [isPlaying, setIsPlaying] = useState(() => {
    const saved = safeReadStorage()
    return Boolean(saved?.isPlaying)
  })
  const [isMinimized, setIsMinimized] = useState(() => {
    const saved = safeReadStorage()
    return Boolean(saved?.isMinimized)
  })
  const [volume, setVolume] = useState(() => {
    const saved = safeReadStorage()
    return typeof saved?.volume === 'number' ? saved.volume : 0.7
  })
  const audioRef = useRef(null)

  useEffect(() => {
    if (!audioRef.current) return
    audioRef.current.volume = volume
  }, [volume])

  useEffect(() => {
    if (!audioRef.current) return
    if (track?.src) {
      audioRef.current.src = track.src
      audioRef.current.load()
    }

    if (isPlaying) {
      audioRef.current.play().catch(() => setIsPlaying(false))
    } else {
      audioRef.current.pause()
    }
  }, [track, isPlaying])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const onEnded = () => setIsPlaying(false)
    audio.addEventListener('ended', onEnded)

    return () => audio.removeEventListener('ended', onEnded)
  }, [])

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        track,
        isPlaying,
        isMinimized,
        volume,
      })
    )
  }, [track, isPlaying, isMinimized, volume])

  const setTrack = (nextTrack) => {
    const normalized = {
      ...defaultTrack,
      ...(nextTrack || {}),
      id: nextTrack?.id || nextTrack?.title || defaultTrack.id,
    }
    setTrackState(normalized)
    setIsPlaying(true)
  }

  const play = (nextTrack = track) => {
    if (nextTrack) setTrack(nextTrack)
    setIsPlaying(true)
  }

  const pause = () => setIsPlaying(false)
  const togglePlay = () => setIsPlaying((prev) => !prev)

  const value = useMemo(
    () => ({
      track,
      isPlaying,
      isMinimized,
      volume,
      setTrack,
      play,
      pause,
      togglePlay,
      setIsMinimized,
      setVolume,
      audioRef,
    }),
    [track, isPlaying, isMinimized, volume]
  )

  return (
    <MusicPlayerContext.Provider value={value}>
      <audio ref={audioRef} preload="auto" loop src={track?.src || ''} />
      {children}
    </MusicPlayerContext.Provider>
  )
}

export const useMusicPlayer = () => {
  const context = useContext(MusicPlayerContext)

  if (!context) {
    throw new Error('useMusicPlayer must be used inside MusicPlayerProvider')
  }

  return context
}

export default MusicPlayerContext
