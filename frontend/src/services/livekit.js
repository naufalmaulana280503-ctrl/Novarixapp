import { Room, RoomEvent } from 'livekit-client'
import { liveKitApi } from './api'

export const connectToLiveKitRoom = async (roomName, options = {}) => {
  const response = await liveKitApi.token(roomName)
  const { url, token } = response.data || {}
  if (!url || !token) throw new Error('Token LiveKit tidak tersedia')

  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
    ...options,
  })
  await room.connect(url, token)
  return room
}

export { RoomEvent }
