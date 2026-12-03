<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { Tv2, Users, History, UserCircle, UserCog, LogOut, ChevronRight, Menu, Bell, X } from 'lucide-vue-next' 
import logoPald from '@/assets/logo.png'
import authServices from '@/services/auth.js'
import superServices from '@/services/superServices.js'
import {
  connectSocket,
  disconnectSocket,
  requestBrowserNotificationPermission,
  showSystemNotification,
  playNotificationSound,
  registerServiceWorker,
  unlockNotificationAudio
} from '@/services/socketService.js'

const router = useRouter()
const isSidebarOpen = ref(false)
const isLogoutModalOpen = ref(false)
const isLoggingOut = ref(false)

// Deteksi Role User dari localStorage
const loggedUser = JSON.parse(localStorage.getItem('user') || '{}')
const userRole = computed(() => String(loggedUser.role || '').toUpperCase().trim())

// Menu Users hanya tampil untuk Super Admin
const isSuperAdmin = computed(() =>
  ['SUPERADMIN', 'SUPER_ADMIN', 'SUPER ADMIN'].includes(userRole.value)
)

// State Toast Notifikasi Realtime
const realtimeNotif = ref({
  show: false,
  title: '',
  message: '',
  idPengaduan: null
})

let toastTimer = null
let pollingTimer = null

const triggerNotif = ({ idPengaduan, nomorPengaduan, status }) => {
  const lastNotifiedId = localStorage.getItem('last_notified_pengaduan_id')
  if (idPengaduan && String(idPengaduan) === lastNotifiedId) {
    return
  }

  const title = nomorPengaduan
    ? `Pelanggan Baru Masuk`
    : 'Pengaduan Pelanggan Baru'
  const message = `Pengaduan baru masuk (${status || 'PENDING'}). Klik untuk melihat detail.`
  const targetRoute = idPengaduan ? `/detail_pelanggan/${idPengaduan}` : '/daftar_pelanggan'

  if (idPengaduan) {
    localStorage.setItem('last_notified_pengaduan_id', String(idPengaduan))
    localStorage.setItem('last_seen_pengaduan_id', String(idPengaduan))
  }

  // 1. Tampilkan Toast di dalam browser
  realtimeNotif.value = {
    show: true,
    title,
    message,
    idPengaduan
  }

  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    realtimeNotif.value.show = false
  }, 6000)

 //tampil kan suara notifikasi
  playNotificationSound()

  // 2. Tampilkan notifikasi sistem OS (muncul walau browser minimize / pindah tab)
  showSystemNotification(title, message, targetRoute)
}

// Cek pengaduan baru via API (berfungsi saat browser baru dibuka kembali & sebagai fallback di Vercel)
const checkNewPengaduan = async () => {
  if (!localStorage.getItem('token')) return
  try {
    const res = await superServices.getAll()
    const list = res.data?.data || res.data || []
    if (!Array.isArray(list) || list.length === 0) return

    const latest = list[0]
    const latestId = latest.idPengaduan || latest.id
    if (!latestId) return

    const lastSeenId = localStorage.getItem('last_seen_pengaduan_id')

    if (!lastSeenId) {
      localStorage.setItem('last_seen_pengaduan_id', String(latestId))
      return
    }

    if (String(latestId) !== lastSeenId && String(latest.status || '').toUpperCase() === 'PENDING') {
      triggerNotif({
        idPengaduan: latestId,
        nomorPengaduan: latest.nomorPengaduan || '',
        status: latest.status
      })
    } else {
      localStorage.setItem('last_seen_pengaduan_id', String(latestId))
    }
  } catch (error) {
    console.error('Gagal memeriksa pembaruan pengaduan:', error)
  }
}

const bukaDetailNotif = () => {
  const target = realtimeNotif.value.idPengaduan
    ? `/detail_pelanggan/${realtimeNotif.value.idPengaduan}`
    : '/daftar_pelanggan'
  realtimeNotif.value.show = false
  router.push(target)
}

onMounted(async () => {
  // Buka kunci audio HP pada sentuhan pertama
  window.addEventListener('touchstart', unlockNotificationAudio, { once: true })
  window.addEventListener('click', unlockNotificationAudio, { once: true })

  // Daftarkan Service Worker & minta izin notifikasi
  await registerServiceWorker()
  await requestBrowserNotificationPermission()
  await checkNewPengaduan()

  // Hubungkan Socket.IO
  connectSocket({
    onPengaduanCreated: (payload) => {
      triggerNotif(payload)
    }
  })

  // Polling ringan tiap 15 detik sebagai cadangan karena backend berjalan di Vercel serverless
  pollingTimer = setInterval(() => {
    checkNewPengaduan()
  }, 15000)
})

onUnmounted(() => {
  clearTimeout(toastTimer)
  clearInterval(pollingTimer)
})

const toggleSidebar = () => {
  isSidebarOpen.value = !isSidebarOpen.value
}

// Fungsi menutup sidebar jika menu diklik
const closeSidebar = () => {
  isSidebarOpen.value = false
}

// Buka popup konfirmasi logout
const openLogoutModal = () => {
  closeSidebar()
  isLogoutModalOpen.value = true
}

// Tutup popup konfirmasi logout
const closeLogoutModal = () => {
  if (isLoggingOut.value) return
  isLogoutModalOpen.value = false
}

// Fungsi Logout terhubung dengan auth.js
const confirmLogout = async () => {
  if (isLoggingOut.value) return
  isLoggingOut.value = true
  try {
    if (typeof authServices.logout === 'function') {
      await authServices.logout()
    }
  } catch (error) {
    console.error('Logout error:', error)
  } finally {
    disconnectSocket()
    clearInterval(pollingTimer)
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    isLoggingOut.value = false
    isLogoutModalOpen.value = false
    router.push('/')
  }
}
</script>

<template>
  <div class="h-screen w-screen bg-app-bg flex flex-col font-sans overflow-hidden">
    
    <header class="bg-app-primary2 text-white px-6 py-3.5 flex items-center justify-between shadow-md shrink-0 z-20 relative">
      
      <!-- Logo + Teks di Sebelah Kiri khusus Mobile (md:hidden) -->
      <div class="flex items-center gap-2 md:hidden">
        <img :src="logoPald" alt="PERUMDA PALD" class="h-8 w-auto object-contain" />
        <div class="flex flex-col leading-tight">
          <span class="font-bold text-xs ">PERUMDA PALD</span>
          <span class="font-bold text-xs">BANJARMASIN</span>
        </div>
      </div>

      <!-- Tombol Hamburger Menu -->
      <button 
        @click="toggleSidebar" 
        class="text-white hover:bg-black/20 p-1.5 rounded-lg transition focus:outline-none cursor-pointer ml-auto md:ml-0"
        aria-label="Toggle Navigation"
      >
        <Menu class="w-6 h-6" />
      </button>

      <!-- Logo + Teks di Sebelah Kanan khusus Laptop/Desktop (hidden md:flex) -->
      <div class="hidden md:flex items-center gap-2.5 ml-auto">
        <img :src="logoPald" alt="PERUMDA PALD" class="h-9 w-auto object-contain" />
        <div class="flex flex-col leading-tight">
          <span class="font-bold text-sm ">PERUMDA PALD</span>
          <span class="font-bold text-xs">BANJARMASIN</span>
        </div>
      </div>

      <!-- Navigasi Atas khusus Mobile (Dropdown saat tombol Menu ditekan) -->
      <transition
        enter-active-class="transition-all duration-300 ease-in-out"
        leave-active-class="transition-all duration-200 ease-in-out"
        enter-from-class="-translate-y-full opacity-0"
        enter-to-class="translate-y-0 opacity-100"
        leave-from-class="translate-y-0 opacity-100"
        leave-to-class="-translate-y-full opacity-0"
      >
        <div 
          v-if="isSidebarOpen" 
          class="md:hidden absolute top-full left-0 w-full bg-white text-gray-900 shadow-xl border-b border-gray-200 py-4 px-6 z-20"
        >
          <nav class="space-y-1">
            <router-link 
              to="/dashboard" 
              @click="closeSidebar"
              active-class="bg-app-bg text-gray-900 font-semibold rounded-xl"
              class="flex items-center justify-between px-4 py-3 text-xs transition-all"
            >
              <div class="flex items-center gap-3">
                <Tv2 class="w-4 h-4" />
                <span>Dashboard</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </router-link>

            <router-link 
              to="/daftar_pelanggan" 
              @click="closeSidebar"
              active-class="bg-app-bg text-gray-900 font-semibold rounded-xl"
              class="flex items-center justify-between px-4 py-3 text-xs transition-all"
            >
              <div class="flex items-center gap-3">
                <Users class="w-4 h-4" />
                <span>Daftar Pelanggan</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </router-link>

            <router-link 
              to="/history" 
              @click="closeSidebar"
              active-class="bg-app-bg text-gray-900 font-semibold rounded-xl"
              class="flex items-center justify-between px-4 py-3 text-xs transition-all"
            >
              <div class="flex items-center gap-3">
                <History class="w-4 h-4" />
                <span>History</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </router-link>

            <router-link 
              v-if="isSuperAdmin"
              to="/users" 
              @click="closeSidebar"
              active-class="bg-app-bg text-gray-900 font-semibold rounded-xl"
              class="flex items-center justify-between px-4 py-3 text-xs transition-all"
            >
              <div class="flex items-center gap-3">
                <UserCog class="w-4 h-4" />
                <span>Users</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </router-link>

            <router-link 
              to="/profile" 
              @click="closeSidebar"
              active-class="bg-app-bg text-gray-900 font-semibold rounded-xl"
              class="flex items-center justify-between px-4 py-3 text-xs transition-all"
            >
              <div class="flex items-center gap-3">
                <UserCircle class="w-4 h-4" />
                <span>Profil</span>
              </div>
              <ChevronRight class="w-4 h-4 text-gray-400" />
            </router-link>
          </nav>

          <div class="pt-3 mt-2 border-t border-gray-100 px-4">
            <button @click="openLogoutModal" type="button" class="flex items-center justify-end gap-2.5 text-red-500 font-normal text-xs w-full cursor-pointer">
              <LogOut class="w-4 h-4" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </transition>
    </header>

    <!-- Main Container Bawah Header -->
    <div class="flex-1 flex overflow-hidden relative">
      
      <!-- Overlay latar belakang hitam khusus mobile saat menu terbuka -->
      <div 
        v-if="isSidebarOpen" 
        @click="closeSidebar" 
        class="md:hidden fixed inset-0 bg-black/30 z-10"
      ></div>

      <!-- Sidebar Navigasi (Hanya muncul di Laptop / Layar md ke atas) -->
      <transition 
        enter-active-class="transition-all duration-300 ease-in-out"
        leave-active-class="transition-all duration-200 ease-in-out"
        enter-from-class="-ml-55 opacity-0"
        enter-to-class="ml-0 opacity-100"
        leave-from-class="ml-0 opacity-100"
        leave-to-class="-ml-55 opacity-0"
      >
        <aside 
          v-if="isSidebarOpen" 
          class="hidden md:flex w-55 bg-white border-r border-gray-300 pt-6 pb-6 flex-col justify-between shrink-0 overflow-y-auto"
        >
          <!-- Top Menu Items -->
          <nav class="space-y-2 pr-0 pl-3">
            
            <!-- Dashboard -->
            <router-link 
              to="/dashboard" 
              active-class="bg-app-bg text-gray-900 shadow-sm rounded-l-full font-normal"
              class="flex items-center justify-between px-4 py-3 transition-all group"
            >
              <div class="flex items-center gap-3">
                <Tv2 class="w-4 h-4" />
                <span class="text-xs font-normal">Dashboard</span>
              </div>
              <ChevronRight class="w-4 h-4" />
            </router-link>

            <!-- Daftar Pelanggan -->
            <router-link 
              to="/daftar_pelanggan" 
              active-class="bg-app-bg text-gray-900 shadow-sm rounded-l-full font-normal"
              class="flex items-center justify-between px-4 py-3 transition-all group"
            >
              <div class="flex items-center gap-3">
                <Users class="w-4 h-4" />
                <span class="text-xs font-normal">Daftar Pelanggan</span>
              </div>
              <ChevronRight class="w-4 h-4" />
            </router-link>

            <!-- History -->
            <router-link 
              to="/history" 
              active-class="bg-app-bg text-gray-900 shadow-sm rounded-l-full font-normal"
              class="flex items-center justify-between px-4 py-3 transition-all group"
            >
              <div class="flex items-center gap-3">
                <History class="w-4 h-4" />
                <span class="text-xs font-normal">History</span>
              </div>
              <ChevronRight class="w-4 h-4" />
            </router-link>

            <!-- Users -->
            <router-link 
              v-if="isSuperAdmin"
              to="/users" 
              active-class="bg-app-bg text-gray-900 shadow-sm rounded-l-full font-normal"
              class="flex items-center justify-between px-4 py-3 transition-all group"
            >
              <div class="flex items-center gap-3">
                <UserCog class="w-4 h-4" />
                <span class="text-xs font-normal">Users</span>
              </div>
              <ChevronRight class="w-4 h-4" />
            </router-link>

            <!-- Profil -->
            <router-link 
              to="/profile" 
              active-class="bg-app-bg text-gray-900 shadow-sm rounded-l-full font-normal"
              class="flex items-center justify-between px-4 py-3 transition-all group"
            >
              <div class="flex items-center gap-3">
                <UserCircle class="w-4 h-4" />
                <span class="text-xs font-normal">Profil</span>
              </div>
              <ChevronRight class="w-4 h-4" />
            </router-link>

          </nav>

          <!-- Bottom Menu: Log Out -->
          <div class="px-2">
            <button @click="openLogoutModal" type="button" class="flex items-center justify-end gap-2.5 text-red-500 font-normal text-sm hover:opacity-80 transition w-full cursor-pointer">
              <LogOut class="w-4 h-4" />
              <span>Log Out</span>
            </button>
          </div>

        </aside>
      </transition>

      <main class="flex-1 p-4 md:p-8 overflow-y-auto">
        <slot></slot>
      </main>
    </div>

    <!-- Popup Konfirmasi Logout -->
    <Teleport to="body">
      <div 
        v-if="isLogoutModalOpen" 
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      >
        <div class="bg-white rounded-2xl shadow-2xl w-full max-w-xs sm:max-w-sm overflow-hidden">
          <div class="bg-app-primary2 px-5 py-3">
            <h3 class="text-white font-semibold text-sm">Konfirmasi Keluar</h3>
          </div>

          <div class="p-5 space-y-4">
            <p class="text-xs sm:text-sm text-gray-700 leading-relaxed">
              Apakah Anda yakin ingin keluar dari akun ini?
            </p>

            <div class="flex items-center justify-end gap-2 pt-1">
              <button 
                type="button" 
                @click="closeLogoutModal" 
                :disabled="isLoggingOut"
                class="px-4 py-2 rounded-xl text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 transition disabled:opacity-50 cursor-pointer"
              >
                Batal
              </button>
              <button 
                type="button" 
                @click="confirmLogout" 
                :disabled="isLoggingOut"
                class="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-red-600 hover:bg-red-700 transition disabled:opacity-50 cursor-pointer"
              >
                {{ isLoggingOut ? 'Keluar...' : 'Ya, Keluar' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Toast Notifikasi Realtime -->
    <Teleport to="body">
      <transition
        enter-active-class="transform transition duration-300 ease-out"
        enter-from-class="-translate-y-4 opacity-0 scale-95"
        enter-to-class="translate-y-0 opacity-100 scale-100"
        leave-active-class="transform transition duration-200 ease-in"
        leave-from-class="translate-y-0 opacity-100 scale-100"
        leave-to-class="-translate-y-4 opacity-0 scale-95"
      >
        <div
          v-if="realtimeNotif.show"
          class="fixed top-18 left-3 right-3 sm:left-auto sm:right-5 z-50 sm:w-auto sm:max-w-lg rounded-2xl bg-white p-1 shadow-[0_10px_30px_-5px_rgba(0,71,137,0.28)]"
        >
          <!-- Bingkai Dalam Biru Lembut + Border Biru Utama -->
          <div class="flex items-center justify-between gap-3 rounded-xl border border-[#004789]/45 bg-[#eef5fc] px-3.5 py-2.5">
            
            <!-- Bagian Kiri: Ikon + Teks -->
            <div class="flex items-center gap-3 min-w-0">
              <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-app-primary2 text-white shadow-xs">
                <Bell class="h-4 w-4 animate-bounce" />
              </div>

              <div class="min-w-0">
                <p class="text-xs sm:text-sm font-bold text-gray-900 truncate">
                  {{ realtimeNotif.title }}.
                </p>
                <p class="text-[11px] sm:text-xs text-gray-600 truncate mt-0.5">
                  {{ realtimeNotif.message }}
                </p>
              </div>
            </div>

            <!-- Bagian Kanan: Tombol Biru Utama + Tombol Tutup -->
            <div class="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                @click="bukaDetailNotif"
                class="rounded-xl bg-app-primary2 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-90 active:scale-95 transition cursor-pointer whitespace-nowrap"
              >
                Lihat Detail
              </button>

              <button
                type="button"
                @click.stop="realtimeNotif.show = false"
                class="rounded-lg p-1.5 text-gray-400 hover:bg-blue-100/70 hover:text-gray-700 transition cursor-pointer"
                aria-label="Tutup notifikasi"
              >
                <X class="h-3.5 w-3.5" />
              </button>
            </div>

          </div>
        </div>
      </transition>
    </Teleport>

  </div>
</template>