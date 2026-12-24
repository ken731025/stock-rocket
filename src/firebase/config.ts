import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';

export const ADMIN_EMAIL = 'cuculaba@gmail.com';

const firebaseConfig = {
  apiKey: 'AIzaSyCQci5pGWS__Vvuu5JhwPCjx0tvoK9xjgE',
  authDomain: 'stock-rocket-stats.firebaseapp.com',
  projectId: 'stock-rocket-stats',
  storageBucket: 'stock-rocket-stats.firebasestorage.app',
  messagingSenderId: '404037688176',
  appId: '1:404037688176:web:fd4dc8f48280916aa78db5',
};

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) return null;
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  return appInstance;
}

export function getDbInstance(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!dbInstance) {
    dbInstance = getFirestore(app);
  }
  return dbInstance;
}
