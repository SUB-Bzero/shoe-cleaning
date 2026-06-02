import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  type Auth,
  GoogleAuthProvider,
  browserLocalPersistence,
  setPersistence,
} from "firebase/auth";
import {
  getFirestore,
  type Firestore,
  enableIndexedDbPersistence,
} from "firebase/firestore";

function env(key: string) {
  return (import.meta as any).env?.[key] as string | undefined;
}

type RuntimeFirebaseConfig = {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
};

function runtimeConfig(): RuntimeFirebaseConfig | null {
  try {
    const w = window as any;
    return (w?.__FIREBASE_CONFIG__ ?? null) as RuntimeFirebaseConfig | null;
  } catch {
    return null;
  }
}

const rc = runtimeConfig();

// Prefer runtime config (public/firebase-config.js) so hosting project can be switched without rebuilding.
const firebaseConfig = {
  apiKey: rc?.apiKey ?? env("VITE_FIREBASE_API_KEY"),
  authDomain: rc?.authDomain ?? env("VITE_FIREBASE_AUTH_DOMAIN"),
  projectId: rc?.projectId ?? env("VITE_FIREBASE_PROJECT_ID"),
  storageBucket: rc?.storageBucket ?? env("VITE_FIREBASE_STORAGE_BUCKET"),
  messagingSenderId:
    rc?.messagingSenderId ?? env("VITE_FIREBASE_MESSAGING_SENDER_ID"),
  appId: rc?.appId ?? env("VITE_FIREBASE_APP_ID"),
};

export const firebaseEnabled = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

export const firebaseApp: FirebaseApp | null = firebaseEnabled
  ? initializeApp(firebaseConfig)
  : null;

// App Check removed (no App Check tokens are requested by this app)

export const auth: Auth | null = firebaseApp ? getAuth(firebaseApp) : null;
export const db: Firestore | null = firebaseApp ? getFirestore(firebaseApp) : null;

// Persist Auth sessions across refreshes
if (auth) {
  void setPersistence(auth, browserLocalPersistence).catch(() => undefined);
}

// Enable Firestore local persistence (helps perceived speed and supports offline)
if (db) {
  void enableIndexedDbPersistence(db).catch(() => undefined);
}

export const googleProvider = new GoogleAuthProvider();
