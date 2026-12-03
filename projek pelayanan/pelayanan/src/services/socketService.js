import { io } from 'socket.io-client'
import apiClient from './api.js'
import logoPald from '@/assets/logo.png'

const rawBaseUrl = import.meta.env.VITE_SOCKET_URL || apiClient.defaults.baseURL || window.location.origin
const SOCKET_URL = String(rawBaseUrl).replace(/\/api\/?$/, '').replace(/\/$/, '')

let socket = null

// Memainkan suara ting-tong bawaan browser (tanpa file .mp3)
export const playNotificationSound = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return

    const ctx = new AudioCtx()
    if (ctx.state === 'suspended') {
      ctx.resume()
    }

    const now = ctx.currentTime

    // Nada pertama (E5)
    const osc1 = ctx.createOscillator()
    const gain1 = ctx.createGain()
    osc1.type = 'sine'
    osc1.frequency.setValueAtTime(659.25, now)
    gain1.gain.setValueAtTime(0.18, now)
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25)
    osc1.connect(gain1)
    gain1.connect(ctx.destination)
    osc1.start(now)
    osc1.stop(now + 0.25)

    // Nada kedua (C6)
    const osc2 = ctx.createOscillator()
    const gain2 = ctx.createGain()
    osc2.type = 'sine'
    osc2.frequency.setValueAtTime(1046.5, now + 0.14)
    gain2.gain.setValueAtTime(0.22, now + 0.14)
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55)
    osc2.connect(gain2)
    gain2.connect(ctx.destination)
    osc2.start(now + 0.14)
    osc2.stop(now + 0.55)
  } catch (err) {
    console.warn('Suara notifikasi ditahan browser sampai ada klik di halaman:', err)
  }
}

export const requestBrowserNotificationPermission = async () => {
  if (!('Notification' in window)) return false
  if (Notification.permission === 'granted') return true
  if (Notification.permission !== 'denied') {
    const permission = await Notification.requestPermission()
    return permission === 'granted'
  }
  return false
}

export const showSystemNotification = (title, body, targetUrl = '/daftar_pelanggan') => {
  if (!('Notification' in window) || Notification.permission !== 'granted') return

  const iconUrl = `${logoPald}${logoPald.includes('?') ? '&' : '?'}v=${Date.now()}`

  const notif = new Notification(title, {
    body,
    icon: iconUrl,
    badge: iconUrl,
    tag: `pengaduan-${Date.now()}`
  })

  notif.onclick = () => {
    window.focus()
    if (targetUrl) {
      window.location.href = targetUrl
    }
    notif.close()
  }
}

export const connectSocket = ({ onPengaduanCreated } = {}) => {
  const token = localStorage.getItem('token')
  if (!token) return null

  if (socket && socket.connected) {
    return socket
  }

  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true
  })

  socket.on('pengaduan:created', (notification) => {
    if (typeof onPengaduanCreated === 'function') {
      onPengaduanCreated(notification)
    }
  })

  return socket
}

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect()
    socket = null
  }
}