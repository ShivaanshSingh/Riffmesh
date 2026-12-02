import { browser } from '$app/environment';
import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import type { Functions } from 'firebase/functions';
import type { FirebaseStorage } from 'firebase/storage';

const env = import.meta.env as Record<string, string | undefined>;

const firebaseConfig = {
  apiKey: env.PUBLIC_FIREBASE_API_KEY,
  authDomain: env.PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: env.PUBLIC_FIREBASE_PROJECT_ID || 'riffmesh-dev',
  storageBucket: env.PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.PUBLIC_FIREBASE_APP_ID
};

export const useEmulators = env.PUBLIC_USE_FIREBASE_EMULATORS === 'true';
export const contributeToCommonsEnabled = env.PUBLIC_ENABLE_CONTRIBUTE_TO_COMMONS === 'true';

export const isFirebaseConfigured = Boolean(
  useEmulators || (firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId)
);

export interface FirebaseServices {
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Firestore | null;
  storage: FirebaseStorage | null;
  functions: Functions | null;
}

let cachedServices: FirebaseServices | null = null;
let initPromise: Promise<FirebaseServices> | null = null;

export async function getFirebaseServicesAsync(): Promise<FirebaseServices> {
  if (!browser || !isFirebaseConfigured) {
    return { app: null, auth: null, db: null, storage: null, functions: null };
  }
  if (cachedServices) return cachedServices;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const [
      { getApp, getApps, initializeApp },
      { connectAuthEmulator, getAuth },
      { connectFirestoreEmulator, getFirestore },
      { connectFunctionsEmulator, getFunctions },
      { connectStorageEmulator, getStorage }
    ] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore'),
      import('firebase/functions'),
      import('firebase/storage')
    ]);

    const config =
      useEmulators && !firebaseConfig.apiKey
        ? {
            apiKey: 'demo-emulator-key',
            authDomain: 'localhost',
            projectId: firebaseConfig.projectId,
            storageBucket: `${firebaseConfig.projectId}.appspot.com`,
            appId: '1:000000000000:web:riffmesh-emulator'
          }
        : firebaseConfig;

    const app = getApps().length > 0 ? getApp() : initializeApp(config);
    const auth = getAuth(app);
    const db = getFirestore(app);
    const storage = getStorage(app);
    const functions = getFunctions(app);

    if (env.PUBLIC_FIREBASE_APPCHECK_SITE_KEY && !useEmulators) {
      const { initializeAppCheck, ReCaptchaV3Provider } = await import('firebase/app-check');
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(env.PUBLIC_FIREBASE_APPCHECK_SITE_KEY),
        isTokenAutoRefreshEnabled: true
      });
    }

    if (useEmulators) {
      try {
        connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
        connectFirestoreEmulator(db, '127.0.0.1', 8080);
        connectStorageEmulator(storage, '127.0.0.1', 9199);
        connectFunctionsEmulator(functions, '127.0.0.1', 5001);
      } catch {
        // already connected
      }
    }

    cachedServices = { app, auth, db, storage, functions };
    return cachedServices;
  })();

  return initPromise;
}
