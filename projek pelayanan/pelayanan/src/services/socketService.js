import { io } from 'socket.io-client'
import apiClient from './api.js'
import logoPald from '@/assets/logo.png'

const rawBaseUrl = import.meta.env.VITE_SOCKET_URL || apiClient.defaults.baseURL || window.location.origin
const SOCKET_URL = String(rawBaseUrl).replace(/\/api\/?$/, '').replace(/\/$/, '')

let socket = null
let sharedAudioCtx = null

// 1. Daftarkan Service Worker agar notif sistem stabil di HP
export const registerServiceWorker = async () => {
  if ('serviceWorker' in navigator) {
    try {
      return await navigator.serviceWorker.register('/sw.js')
    } catch (err) {
      console.warn('Service Worker gagal didaftarkan:', err)
    }
  }
  return null
}

// 2. Buka kunci audio saat pengguna menyentuh layar HP pertama kali
export const unlockNotificationAudio = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx()
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume()
    }
  } catch (err) {
    // Abaikan jika belum ada interaksi pengguna
  }
}

// 3. Mainkan nada dering ting-tong
export const playNotificationSound = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx()
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume()
    }

    const now = sharedAudioCtx.currentTime

    // Nada pertama (E5)
    const osc1 = sharedAudioCtx.createOscillator()
    const gain1 = sharedAudioCtx.createGain()
    osc1.type = 'sine'
    osc1.frequency.setValueAtTime(659.25, now)
    gain1.gain.setValueAtTime(0.35, now)
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25)
    osc1.connect(gain1)
    gain1.connect(sharedAudioCtx.destination)
    osc1.start(now)
    osc1.stop(now + 0.25)

    // Nada kedua (C6)
    const osc2 = sharedAudioCtx.createOscillator()
    const gain2 = sharedAudioCtx.createGain()
    osc2.type = 'sine'
    osc2.frequency.setValueAtTime(1046.5, now + 0.14)
    gain2.gain.setValueAtTime(0.4, now + 0.14)
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55)
    osc2.connect(gain2)
    gain2.connect(sharedAudioCtx.destination)
    osc2.start(now + 0.14)
    osc2.stop(now + 0.55)
  } catch (err) {
    console.warn('Suara notifikasi menunggu interaksi layar:', err)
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

// 4. Tampilkan notifikasi sistem lewat Service Worker (wajib untuk HP)
export const showSystemNotification = async (title, body, targetUrl = '/daftar_pelanggan') => {
  if (!('Notification' in window) || Notification.permission !== 'granted') return

  const iconUrl = `${logoPald}${logoPald.includes('?') ? '&' : '?'}v=${Date.now()}`
  const options = {
    body,
    icon: iconUrl,
    badge: iconUrl,
    vibrate: [200, 100, 200],
    tag: `pengaduan-${Date.now()}`,
    data: { url: targetUrl }
  }

  if ('serviceWorker' in navigator) {
    const reg = (await navigator.serviceWorker.getRegistration('/sw.js')) || (await registerServiceWorker())
    if (reg && reg.showNotification) {
      reg.showNotification(title, options)
      return
    }
  }

  // Fallback desktop
  const notif = new Notification(title, options)
  notif.onclick = () => {
    window.focus()
    if (targetUrl) window.location.href = targetUrl
    notif.close()
  }
}

export const connectSocket = ({ onPengaduanCreated } = {}) => {
  const token = localStorage.getItem('token')
  if (!token) return null

  if (socket && socket.connected) {
    return socket
  }

  const isVercel = SOCKET_URL.includes('vercel.app')

  socket = io(SOCKET_URL, {
    auth: { token },
    transports: isVercel ? ['polling'] : ['websocket', 'polling'],
    reconnection: !isVercel,
    reconnectionAttempts: 3
  })

  socket.on('pengaduan:created', (notification) => {
    if (typeof onPengaduanCreated === 'function') {
      onPengaduanCreated(notification)
    }
  })

  socket.on('connect_error', () => {
    // Fallback ditangani interval polling di layout.vue
  })

  return socket
}

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect()
    socket = null
  }
}