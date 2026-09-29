import React from 'react'
import { Check, Maximize2, Minimize2, Pause, Play, Volume2 } from 'lucide-react'
import { useMusicPlayer } from '../context/MusicPlayerContext'

const MusicPlayerWidget = () => {
  const {
    track,
    isPlaying,
    isMinimized,
    volume,
    togglePlay,
    setIsMinimized,
    setVolume,
  } = useMusicPlayer()

  if (!track?.title) return null

  return (
    <div className="fixed bottom-5 right-4 z-50 max-w-[360px] w-[calc(100%-2rem)] md:w-[330px]">
      <div className="rounded-2xl border border-white/10 bg-slate-950/85 backdrop-blur-xl shadow-2xl shadow-cyan-500/10">
        <div className="flex items-center gap-3 px-3 py-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 text-lg text-white shadow-lg shadow-cyan-500/20">
            <span aria-hidden="true">♪</span>
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{track.title}</p>
            <p className="truncate text-[11px] text-slate-300">{track.artist}</p>
          </div>

          <button
            type="button"
            onClick={() => setIsMinimized((prev) => !prev)}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-200 transition hover:bg-white/10"
            aria-label={isMinimized ? 'Maximize player' : 'Minimize player'}
          >
            {isMinimized ? <Maximize2 size={16} /> : <Minimize2 size={16} />}
          </button>
        </div>

        {!isMinimized && (
          <div className="border-t border-white/10 px-3 pb-3 pt-3">
            <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-cyan-400 to-indigo-500" />
            </div>

            <div className="mb-3 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>Live</span>
              <span className="inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-cyan-300">
                <Check size={10} /> Background
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={togglePlay}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-r from-cyan-500 to-indigo-600 text-white shadow-lg shadow-cyan-500/20 transition hover:scale-[1.02]"
                aria-label={isPlaying ? 'Pause music' : 'Play music'}
              >
                {isPlaying ? <Pause size={18} /> : <Play size={18} className="ml-0.5" />}
              </button>

              <div className="flex flex-1 items-center gap-2 rounded-full border border-white/10 bg-white/5 px-2 py-1.5">
                <Volume2 size={14} className="text-slate-300" />
                <input
                  aria-label="Volume"
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={volume}
                  onChange={(event) => setVolume(Number(event.target.value))}
                  className="h-1.5 w-full accent-cyan-400"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default MusicPlayerWidget
