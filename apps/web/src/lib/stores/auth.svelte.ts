import { browser } from '$app/environment';
import type { User } from 'firebase/auth';
import {
  getFirebaseServicesAsync,
  isFirebaseConfigured,
  useEmulators
} from '$lib/firebase/client';

export interface RiffmeshUserProfile {
  uid: string;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
  wikimediaUsername: string | null;
  role: 'user' | 'moderator';
}

const EMAIL_LINK_STORAGE_KEY = 'riffmesh-email-signin';
const DEMO_USER_STORAGE_KEY = 'riffmesh-demo-user';

function createAuthStore() {
  let user = $state<User | null>(null);
  let profile = $state<RiffmeshUserProfile | null>(null);
  let loading = $state(true);
  let authError = $state<string | null>(null);
  let emailLinkSent = $state(false);
  let initialized = false;

  async function ensureProfileDoc(u: User) {
    const { db } = await getFirebaseServicesAsync();
    if (!db) return;
    const { doc, getDoc, serverTimestamp, setDoc } = await import('firebase/firestore');
    const ref = doc(db, 'users', u.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      profile = snap.data() as RiffmeshUserProfile;
      return;
    }

    const baseHandle = (u.displayName || u.email?.split('@')[0] || 'creator')
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 20);

    const newProfile: RiffmeshUserProfile = {
      uid: u.uid,
      displayName: u.displayName || 'Riffmesh Creator',
      handle: `${baseHandle || 'creator'}_${u.uid.slice(0, 4)}`,
      avatarUrl: u.photoURL ?? null,
      wikimediaUsername: null,
      role: 'user'
    };

    await setDoc(ref, { ...newProfile, createdAt: serverTimestamp() });
    profile = newProfile;
  }

  async function init() {
    if (!browser || initialized) return;
    initialized = true;

    if (!isFirebaseConfigured) {
      try {
        const raw = localStorage.getItem(DEMO_USER_STORAGE_KEY);
        if (raw) {
          profile = JSON.parse(raw) as RiffmeshUserProfile;
        }
      } catch {
        // ignore
      }
      loading = false;
      return;
    }

    const { auth } = await getFirebaseServicesAsync();
    if (!auth) {
      loading = false;
      return;
    }

    const {
      isSignInWithEmailLink,
      onAuthStateChanged,
      signInWithCustomToken,
      signInWithEmailLink
    } = await import('firebase/auth');

    if (isSignInWithEmailLink(auth, window.location.href)) {
      const savedEmail = localStorage.getItem(EMAIL_LINK_STORAGE_KEY) || '';
      if (savedEmail) {
        signInWithEmailLink(auth, savedEmail, window.location.href)
          .then(() => localStorage.removeItem(EMAIL_LINK_STORAGE_KEY))
          .catch((e) => {
            authError = e instanceof Error ? e.message : 'Email link sign-in failed.';
          });
      }
    }

    const url = new URL(window.location.href);
    const customToken = url.searchParams.get('wikimediaToken');
    if (customToken) {
      url.searchParams.delete('wikimediaToken');
      window.history.replaceState({}, '', url.toString());
      signInWithCustomToken(auth, customToken).catch((e) => {
        authError = e instanceof Error ? e.message : 'Wikimedia sign-in failed.';
      });
    }

    onAuthStateChanged(auth, async (u) => {
      user = u;
      if (u) {
        try {
          await ensureProfileDoc(u);
        } catch {
          // ignore
        }
      } else {
        profile = null;
      }
      loading = false;
    });
  }

  return {
    get user() {
      return user;
    },
    get profile() {
      return profile;
    },
    get loading() {
      return loading;
    },
    get authError() {
      return authError;
    },
    get emailLinkSent() {
      return emailLinkSent;
    },
    get isSignedIn() {
      return Boolean(user || profile);
    },
    init,
    async signInWithGoogle() {
      authError = null;
      if (!isFirebaseConfigured) {
        profile = {
          uid: 'demo-local-uid',
          displayName: 'Local Creator',
          handle: 'local_creator',
          avatarUrl: null,
          wikimediaUsername: null,
          role: 'user'
        };
        localStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(profile));
        return;
      }
      const { auth } = await getFirebaseServicesAsync();
      if (!auth) return;
      const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
      try {
        await signInWithPopup(auth, new GoogleAuthProvider());
      } catch (e) {
        authError = e instanceof Error ? e.message : 'Google sign-in failed.';
      }
    },
    async sendEmailLink(email: string) {
      authError = null;
      emailLinkSent = false;
      if (!isFirebaseConfigured) {
        profile = {
          uid: 'demo-email-uid',
          displayName: email.split('@')[0] || 'Creator',
          handle: email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '') || 'creator',
          avatarUrl: null,
          wikimediaUsername: null,
          role: 'user'
        };
        localStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(profile));
        emailLinkSent = true;
        return;
      }
      const { auth } = await getFirebaseServicesAsync();
      if (!auth) return;
      const { sendSignInLinkToEmail } = await import('firebase/auth');
      try {
        await sendSignInLinkToEmail(auth, email.trim(), {
          url: window.location.origin,
          handleCodeInApp: true
        });
        localStorage.setItem(EMAIL_LINK_STORAGE_KEY, email.trim());
        emailLinkSent = true;
      } catch (e) {
        authError = e instanceof Error ? e.message : 'Could not send sign-in email link.';
      }
    },
    async signInWithWikimedia() {
      authError = null;
      if (!isFirebaseConfigured || useEmulators) {
        const { functions, auth } = await getFirebaseServicesAsync();
        if (functions && auth) {
          try {
            const { httpsCallable } = await import('firebase/functions');
            const { signInWithCustomToken } = await import('firebase/auth');
            const exchange = httpsCallable<{ demoUsername: string }, { customToken: string }>(
              functions,
              'wikimediaEmulatorLogin'
            );
            const res = await exchange({ demoUsername: 'WikimediaAudioCreator' });
            await signInWithCustomToken(auth, res.data.customToken);
            return;
          } catch {
            // fall through to demo
          }
        }
        profile = {
          uid: 'demo-wikimedia-uid',
          displayName: 'Wikimedia Creator',
          handle: 'wikimedia_creator',
          avatarUrl: null,
          wikimediaUsername: 'WikimediaAudioCreator',
          role: 'user'
        };
        localStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(profile));
        return;
      }

      const projectId = (import.meta.env.PUBLIC_FIREBASE_PROJECT_ID as string) || 'riffmesh-dev';
      window.location.href = `https://us-central1-${projectId}.cloudfunctions.net/wikimediaOAuthStart?redirect=${encodeURIComponent(window.location.href)}`;
    },
    async signOutUser() {
      const { auth } = await getFirebaseServicesAsync();
      if (auth) {
        const { signOut } = await import('firebase/auth');
        await signOut(auth);
      }
      user = null;
      profile = null;
      if (browser) {
        localStorage.removeItem(DEMO_USER_STORAGE_KEY);
      }
    }
  };
}

export const authStore = createAuthStore();
