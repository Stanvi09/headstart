import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'

const env = import.meta.env
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

export const isConfigured = Boolean(config.apiKey && config.projectId && !String(config.apiKey).includes('YOUR'))
export const DEMO_MODE = env.VITE_DEMO_MODE !== 'false'

export const app = isConfigured ? initializeApp(config) : null
export const auth = app ? getAuth(app) : null
// Offline cache: the app keeps working on flaky hostel Wi-Fi and syncs when back online.
export const db = app
  ? (() => {
      try { return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }) }
      catch { return initializeFirestore(app, {}) }
    })()
  : null
