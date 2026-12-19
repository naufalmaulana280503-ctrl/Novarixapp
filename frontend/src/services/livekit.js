import { Room, RoomEvent } from 'livekit-client'
import { liveKitApi } from './api'

export const connectToLiveKitRoom = async (roomName, options = {}) => {
  const response = await liveKitApi.token(roomName)
  const { url, token } = response.data || {}
  if (!url || !token) throw new Error('LiveKit viewer credentials are unavailable.')

  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
    ...options,
  })
  await room.connect(url, token)
  return room
}

export const startLiveKitBroadcast = async (metadata, options = {}) => {
  const response = await liveKitApi.host(metadata)
  const { url, token, stream } = response.data || {}
  if (!url || !token || !stream?.room) throw new Error('LiveKit host credentials are unavailable.')

  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
    ...options,
  })
  try {
    await room.connect(url, token)
    return { room, stream }
  } catch (error) {
    try { await liveKitApi.end(stream.room) } catch { /* best-effort room cleanup */ }
    throw error
  }
}

export { RoomEvent }
