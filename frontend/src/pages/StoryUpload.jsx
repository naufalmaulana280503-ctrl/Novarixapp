import React, { useEffect, useState, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { storiesApi } from '../services/api'
import { useToast } from '../context/ToastContext'
import { Upload, Camera, Film, Type, X, Check, Loader2, SwitchCamera, Radio } from 'lucide-react'

const StoryUpload = () => {
  const navigate = useNavigate()
  const { addToast } = useToast()
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const fileInputRef = useRef(null)
  const streamRef = useRef(null)
  const recorderRef = useRef(null)
  const recorderChunksRef = useRef([])
  const cameraRequestRef = useRef(0)

  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [mediaType, setMediaType] = useState('image')
  const [facing, setFacing] = useState('environment')
  const [stream, setStream] = useState(null)
  const [cameraError, setCameraError] = useState('')
  const [isRecording, setIsRecording] = useState(false)
  const [caption, setCaption] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)

  const stopCamera = useCallback(() => {
    cameraRequestRef.current += 1
    const recorder = recorderRef.current
    recorderRef.current = null
    if (recorder && recorder.state !== 'inactive') {
      recorder.ondataavailable = null
      recorder.onstop = null
      recorder.onerror = null
      recorder.stop()
    }
    recorderChunksRef.current = []
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setStream(null)
    setIsRecording(false)
  }, [])

  const startCamera = useCallback(async () => {
    stopCamera()
    const requestId = cameraRequestRef.current
    setCameraError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera tidak tersedia di browser ini. Pilih file dari galeri.')
      return
    }
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })
      if (cameraRequestRef.current !== requestId) {
        nextStream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = nextStream
      setStream(nextStream)
    } catch (error) {
      setCameraError(
        error?.name === 'NotAllowedError'
          ? 'Izin kamera ditolak. Aktifkan izin kamera atau pilih file dari galeri.'
          : 'Kamera tidak dapat dibuka. Pilih file dari galeri.'
      )
    }
  }, [facing, stopCamera])

  useEffect(() => {
    if (!file) startCamera()
    return () => stopCamera()
  }, [file, startCamera, stopCamera])

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream
      videoRef.current.play().catch((error) => {
        setCameraError(error?.message || 'Pratinjau kamera tidak dapat diputar.')
      })
    }
  }, [stream])

  useEffect(() => {
    if (!preview) return undefined
    return () => URL.revokeObjectURL(preview)
  }, [preview])

  const handleFileSelect = useCallback((e) => {
    const selected = e.target.files?.[0]
    e.target.value = ''
    if (!selected) return

    const isVideo = selected.type.startsWith('video/')
    const isImage = selected.type.startsWith('image/')

    if (!isVideo && !isImage) {
      addToast({ type: 'error', text: 'Hanya file gambar dan video yang didukung' })
      return
    }

    // Max 100MB
    if (selected.size > 100 * 1024 * 1024) {
      addToast({ type: 'error', text: 'Ukuran file maksimal 100MB' })
      return
    }

    stopCamera()
    setFile(selected)
    setMediaType(isVideo ? 'video' : 'image')
    setPreview(URL.createObjectURL(selected))
  }, [addToast, preview, stopCamera])

  const capturePhoto = () => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !video.videoWidth || !video.videoHeight) {
      addToast({ type: 'error', text: 'Kamera belum siap; coba lagi sebentar.' })
      return
    }
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) {
      addToast({ type: 'error', text: 'Tidak dapat mengambil foto di perangkat ini.' })
      return
    }
    if (facing === 'user') {
      context.translate(canvas.width, 0)
      context.scale(-1, 1)
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((blob) => {
      if (!blob) {
        addToast({ type: 'error', text: 'Foto gagal diproses; silakan coba lagi.' })
        return
      }
      const imageFile = new File([blob], `status-${Date.now()}.jpg`, { type: 'image/jpeg' })
      setFile(imageFile)
      setMediaType('image')
      setPreview(URL.createObjectURL(blob))
      stopCamera()
    }, 'image/jpeg', 0.95)
  }

  const toggleVideoRecording = () => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop()
      return
    }
    if (!stream || typeof MediaRecorder === 'undefined') {
      addToast({ type: 'error', text: 'Perekaman video tidak didukung browser ini.' })
      return
    }
    try {
      const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']
        .find((type) => MediaRecorder.isTypeSupported(type))
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      recorderRef.current = recorder
      recorderChunksRef.current = []
      recorder.ondataavailable = (event) => {
        if (event.data.size) recorderChunksRef.current.push(event.data)
      }
      recorder.onstop = () => {
        const outputType = recorder.mimeType || mimeType || 'video/webm'
        const extension = outputType.includes('mp4') ? 'mp4' : 'webm'
        const videoFile = new File(
          recorderChunksRef.current,
          `status-${Date.now()}.${extension}`,
          { type: outputType }
        )
        recorderChunksRef.current = []
        setFile(videoFile)
        setMediaType('video')
        setPreview(URL.createObjectURL(videoFile))
        stopCamera()
      }
      recorder.start()
      setIsRecording(true)
    } catch (error) {
      addToast({ type: 'error', text: error?.message || 'Perekaman video gagal dimulai.' })
    }
  }

  const handleUpload = useCallback(async () => {
    if (!file) {
      addToast({ type: 'error', text: 'Pilih file terlebih dahulu' })
      return
    }

    setUploading(true)
    setUploadProgress(0)

    try {
      const formData = new FormData()
      formData.append('media', file)
      formData.append('mediaType', mediaType)
      if (caption.trim()) {
        formData.append('caption', caption.trim())
      }

      await storiesApi.uploadStory(formData, (progress) => {
        setUploadProgress(progress)
      })

      addToast({ type: 'success', text: 'Story berhasil diupload!' })
      navigate(-1)
    } catch (err) {
      console.error('Story upload failed:', err)
      addToast({ type: 'error', text: err?.response?.data?.message || 'Gagal upload story' })
    } finally {
      setUploading(false)
    }
  }, [file, mediaType, caption, navigate, addToast])

  const clearFile = () => {
    setFile(null)
    setPreview(null)
    setMediaType('image')
    setCaption('')
  }

  return (
    <div style={styles.container}>
      <div style={styles.content}>
        {/* Header */}
        <div style={styles.header}>
          <button onClick={() => navigate(-1)} style={styles.backBtn}>
            <X size={24} />
          </button>
          <h2 style={styles.title}>Upload Story</h2>
          <div style={styles.headerActions}>
            <button type="button" onClick={() => navigate('/live/studio')} style={styles.liveButton} aria-label="Mulai siaran langsung">
              <Radio size={16} /> Live
            </button>
            <button
              onClick={handleUpload}
              disabled={!file || uploading}
              style={{
                ...styles.uploadBtn,
                opacity: !file || uploading ? 0.5 : 1,
                cursor: !file || uploading ? 'not-allowed' : 'pointer',
              }}
              aria-label="Bagikan status"
            >
              {uploading ? <Loader2 size={20} className="animate-spin" /> : <Check size={20} />}
            </button>
          </div>
        </div>

        {/* Upload progress */}
        {uploading && (
          <div style={styles.progressContainer}>
            <div style={{ ...styles.progressBar, width: `${uploadProgress}%` }} />
            <span style={styles.progressText}>{uploadProgress}%</span>
          </div>
        )}

        {/* Preview area */}
        {preview ? (
          <div style={styles.previewContainer}>
            {(mediaType === 'video' || mediaType === 'boomerang') ? (
              <video
                src={preview}
                style={styles.previewMedia}
                autoPlay
                loop={mediaType === 'boomerang'}
                muted
                playsInline
              />
            ) : (
              <img src={preview} alt="Preview" style={styles.previewMedia} />
            )}
            <button onClick={clearFile} style={styles.clearBtn}>
              <X size={20} />
            </button>
          </div>
        ) : stream ? (
          <div style={styles.cameraPreview}>
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              style={{ ...styles.previewMedia, transform: facing === 'user' ? 'scaleX(-1)' : 'none' }}
              aria-label="Pratinjau kamera status"
            />
            <canvas ref={canvasRef} style={{ display: 'none' }} />
            <button type="button" onClick={() => setFacing((value) => value === 'user' ? 'environment' : 'user')} style={styles.flipButton} aria-label="Ganti kamera depan atau belakang">
              <SwitchCamera size={20} />
            </button>
          </div>
        ) : (
          <div style={styles.uploadArea} onClick={() => fileInputRef.current?.click()}>
            <div style={styles.uploadIcon}>
              <Camera size={48} />
            </div>
            <p style={styles.uploadText}>{cameraError || 'Kamera sedang disiapkan…'}</p>
            <p style={styles.uploadHint}>Maksimal 100MB</p>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleFileSelect}
          style={{ display: 'none' }}
        />
        {!file && (
          <div style={styles.captureActions}>
            <button type="button" onClick={capturePhoto} disabled={!stream || isRecording} style={styles.cameraButton}>
              <Camera size={18} /> Ambil foto
            </button>
            <button type="button" onClick={toggleVideoRecording} disabled={!stream} style={styles.cameraButton}>
              <Film size={18} /> {isRecording ? 'Selesai merekam' : 'Rekam video'}
            </button>
            <button type="button" onClick={() => fileInputRef.current?.click()} style={styles.cameraButton}>
              <Upload size={18} /> Pilih foto/video
            </button>
          </div>
        )}

        {/* Media type selector */}
        {file && (
          <div style={styles.typeSelector}>
            <button
              onClick={() => setMediaType('image')}
              style={{
                ...styles.typeBtn,
                ...(mediaType === 'image' ? styles.typeBtnActive : {}),
              }}
              disabled={!file.type.startsWith('image/')}
            >
              <Camera size={18} />
              <span>Foto</span>
            </button>
            <button
              onClick={() => setMediaType('video')}
              style={{
                ...styles.typeBtn,
                ...(mediaType === 'video' ? styles.typeBtnActive : {}),
              }}
              disabled={!file.type.startsWith('video/')}
            >
              <Film size={18} />
              <span>Video</span>
            </button>
            <button
              onClick={() => setMediaType('boomerang')}
              style={{
                ...styles.typeBtn,
                ...(mediaType === 'boomerang' ? styles.typeBtnActive : {}),
              }}
              disabled={!file.type.startsWith('video/')}
            >
              <Upload size={18} />
              <span>Boomerang</span>
            </button>
          </div>
        )}

        {/* Caption input */}
        {file && (
          <div style={styles.captionContainer}>
            <Type size={18} style={{ color: '#666', flexShrink: 0 }} />
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Tambahkan caption..."
              maxLength={200}
              style={styles.captionInput}
            />
            <span style={styles.charCount}>{caption.length}/200</span>
          </div>
        )}
      </div>
    </div>
  )
}

const styles = {
  container: {
    minHeight: '100vh',
    background: 'var(--bg-primary, #0f0f0f)',
    display: 'flex',
    justifyContent: 'center',
  },
  content: {
    width: '100%',
    maxWidth: 480,
    padding: '0 16px',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 0',
  },
  headerActions: { display: 'flex', alignItems: 'center', gap: 8 },
  backBtn: {
    background: 'none', border: 'none', color: '#fff', cursor: 'pointer',
    display: 'flex', alignItems: 'center', padding: 8,
  },
  title: {
    color: '#fff', fontSize: 18, fontWeight: 700, margin: 0,
  },
  uploadBtn: {
    background: '#0891b2', border: 'none', color: '#fff', borderRadius: 20,
    width: 40, height: 40, cursor: 'pointer', display: 'flex',
    alignItems: 'center', justifyContent: 'center',
  },
  progressContainer: {
    position: 'relative', height: 4, background: '#333', borderRadius: 2,
    overflow: 'hidden', marginBottom: 16,
  },
  progressBar: {
    height: '100%', background: 'linear-gradient(90deg, #0891b2, #06b6d4)',
    borderRadius: 2, transition: 'width 0.3s',
  },
  progressText: {
    position: 'absolute', top: -20, right: 0, color: '#999', fontSize: 12,
  },
  uploadArea: {
    border: '2px dashed #333', borderRadius: 16, padding: '60px 20px',
    textAlign: 'center', cursor: 'pointer', marginTop: 20,
    transition: 'border-color 0.2s',
  },
  uploadIcon: {
    color: '#0891b2', marginBottom: 16,
  },
  uploadText: {
    color: '#fff', fontSize: 16, fontWeight: 600, margin: '0 0 8px',
  },
  uploadHint: {
    color: '#666', fontSize: 13, margin: 0,
  },
  cameraButton: {
    marginTop: 18, display: 'inline-flex', alignItems: 'center', gap: 8,
    border: '1px solid rgba(8,145,178,0.55)', borderRadius: 10,
    background: 'rgba(8,145,178,0.18)', color: '#67e8f9',
    padding: '10px 14px', fontWeight: 600, cursor: 'pointer',
  },
  captureActions: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 12 },
  liveButton: {
    display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid rgba(255,255,255,0.22)',
    borderRadius: 20, background: '#161616', color: '#fff', padding: '9px 12px', fontWeight: 600, cursor: 'pointer',
  },
  cameraPreview: {
    position: 'relative', width: '100%', aspectRatio: '9/16', maxHeight: '60vh',
    borderRadius: 16, overflow: 'hidden', background: '#000', marginTop: 16,
  },
  flipButton: {
    position: 'absolute', top: 12, right: 12, width: 40, height: 40, display: 'flex',
    alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(255,255,255,0.3)',
    borderRadius: '50%', background: 'rgba(0,0,0,0.6)', color: '#fff', cursor: 'pointer',
  },
  previewContainer: {
    position: 'relative', width: '100%', aspectRatio: '9/16',
    maxHeight: '60vh', borderRadius: 16, overflow: 'hidden',
    background: '#000', marginTop: 16,
  },
  previewMedia: {
    width: '100%', height: '100%', objectFit: 'cover',
  },
  clearBtn: {
    position: 'absolute', top: 12, right: 12,
    background: 'rgba(0,0,0,0.6)', border: 'none', color: '#fff',
    borderRadius: '50%', width: 36, height: 36, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  typeSelector: {
    display: 'flex', gap: 8, marginTop: 16,
  },
  typeBtn: {
    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
    gap: 6, padding: '10px 12px', background: '#1a1a1a', border: '1px solid #333',
    borderRadius: 10, color: '#999', fontSize: 13, fontWeight: 600, cursor: 'pointer',
    transition: 'all 0.2s',
  },
  typeBtnActive: {
    background: 'rgba(8,145,178,0.15)', borderColor: '#0891b2', color: '#06b6d4',
  },
  captionContainer: {
    display: 'flex', alignItems: 'center', gap: 10, marginTop: 16,
    background: '#1a1a1a', borderRadius: 12, padding: '10px 14px',
    border: '1px solid #333',
  },
  captionInput: {
    flex: 1, background: 'none', border: 'none', color: '#fff',
    fontSize: 14, outline: 'none',
  },
  charCount: {
    color: '#666', fontSize: 12, flexShrink: 0,
  },
}

export default StoryUpload
