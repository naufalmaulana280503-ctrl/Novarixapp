import { supabase } from './supabase'

const safeRecordPreference = async ({ userId, postId, preferenceType, metadata = {} }) => {
  if (!userId || !postId) {
    return { ok: false, reason: 'missing-user-or-post' }
  }

  if (!supabase?.from) {
    return { ok: false, reason: 'supabase-unavailable' }
  }

  try {
    const payload = {
      user_id: userId,
      post_id: String(postId),
      preference_type: preferenceType,
      metadata: metadata || {},
      created_at: new Date().toISOString(),
    }

    const { error } = await supabase
      .from('user_content_preferences')
      .upsert(payload, { onConflict: 'user_id,post_id' })

    if (error) {
      console.warn('[Novarix] Unable to persist content preference:', error)
      return { ok: false, reason: error.message }
    }

    return { ok: true }
  } catch (error) {
    console.warn('[Novarix] Failed to record content preference:', error)
    return { ok: false, reason: error?.message || 'unknown-error' }
  }
}

export const recordContentPreference = ({ userId, postId, preferenceType, metadata = {} }) => (
  safeRecordPreference({ userId, postId, preferenceType, metadata })
)

export const recordInterest = (userId, postId, metadata = {}) => (
  recordContentPreference({ userId, postId, preferenceType: 'interested', metadata })
)

export const recordDisinterest = (userId, postId, metadata = {}) => (
  recordContentPreference({ userId, postId, preferenceType: 'not_interested', metadata })
)

export default {
  recordContentPreference,
  recordInterest,
  recordDisinterest,
}
