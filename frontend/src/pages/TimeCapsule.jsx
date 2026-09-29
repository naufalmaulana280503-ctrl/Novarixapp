import React, { useEffect, useState } from 'react'
import { Clock3, LockKeyhole, Plus, Sparkles } from 'lucide-react'
import { api } from '../services/api'

export default function TimeCapsule() {
  const [capsules, setCapsules] = useState([])
  const [form, setForm] = useState({ title: '', message: '', unlockAt: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    try { setError(''); const response = await api.get('/time-capsules'); setCapsules(response.data.capsules || []) }
    catch (err) { setError(err.response?.data?.message || 'Time Capsule could not be loaded') }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const submit = async (event) => {
    event.preventDefault()
    if (!form.message.trim() || !form.unlockAt) return setError('Please fill in the message and unlock time first')
    setSaving(true); setError('')
    try { await api.post('/time-capsules', form); setForm({ title: '', message: '', unlockAt: '' }); await load() }
    catch (err) { setError(err.response?.data?.message || 'Failed to create Time Capsule') }
    finally { setSaving(false) }
  }

  return <main className="feature-page">
    <header className="feature-header"><div><p className="eyebrow"><Sparkles size={15} /> NOVARIX FEATURE</p><h1>Time Capsule</h1><p className="feature-subtitle">Write something for your future self. The capsule opens only when the chosen time arrives.</p></div><Clock3 size={42} aria-hidden="true" /></header>
    <section className="feature-grid">
      <form className="feature-panel" onSubmit={submit}><h2><Plus size={20} /> Create capsule</h2><label>Title<input value={form.title} maxLength={120} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="Example: A note to myself next year" /></label><label>Message<textarea value={form.message} maxLength={5000} onChange={e => setForm({ ...form, message: e.target.value })} rows={7} placeholder="Write your message or resolution..." /></label><label>Unlock date<input type="datetime-local" value={form.unlockAt} onChange={e => setForm({ ...form, unlockAt: e.target.value })} /></label>{error && <p className="form-error" role="alert">{error}</p>}<button className="primary-button" disabled={saving}>{saving ? 'Saving...' : 'Lock capsule'}</button></form>
      <section className="feature-panel"><h2><LockKeyhole size={20} /> My capsules</h2>{loading ? <p className="muted">Loading capsules...</p> : capsules.length === 0 ? <p className="muted">No capsules yet. Create your first message.</p> : <div className="feature-list">{capsules.map(capsule => <article className="feature-item" key={capsule.id}><div><strong>{capsule.title || 'Untitled'}</strong><p>{new Date(capsule.unlock_at).toLocaleString()}</p></div><LockKeyhole size={19} aria-label="Locked" /></article>)}</div>}</section>
    </section>
  </main>
}
