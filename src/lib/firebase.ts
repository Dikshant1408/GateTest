import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
];

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

function buildProvider(includeDriveScopes: boolean): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  if (includeDriveScopes) {
    for (const scope of DRIVE_SCOPES) {
      provider.addScope(scope);
    }
  }
  return provider;
}

// Strict in-memory caching only — never stored in localStorage or sessionStorage
let cachedGoogleAccessToken: string | null = null;
let isSigningIn = false;

export function getGoogleAccessToken(): string | null {
  return cachedGoogleAccessToken;
}

export function clearGoogleAccessToken(): void {
  cachedGoogleAccessToken = null;
}

export async function signInWithGoogle(includeDriveScopes = true): Promise<{
  user: User;
  googleAccessToken: string | null;
}> {
  isSigningIn = true;
  try {
    const provider = buildProvider(includeDriveScopes);
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedGoogleAccessToken = credential.accessToken;
    }
    return {
      user: result.user,
      googleAccessToken: cachedGoogleAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function reconnectGoogleDrive(): Promise<string> {
  const res = await signInWithGoogle(true);
  if (!res.googleAccessToken) {
    throw new Error('Could not obtain Google Drive permission. Please allow Drive access and retry.');
  }
  return res.googleAccessToken;
}

export async function logOut(): Promise<void> {
  cachedGoogleAccessToken = null;
  await signOut(auth);
}

export function subscribeAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, (user) => {
    if (!user && !isSigningIn) {
      cachedGoogleAccessToken = null;
    }
    callback(user);
  });
}

export async function authFetch(
  input: string,
  init: RequestInit = {},
  includeDriveToken = false,
): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google to continue.');
  }
  const idToken = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${idToken}`);
  if (includeDriveToken && cachedGoogleAccessToken) {
    headers.set('X-Google-Access-Token', cachedGoogleAccessToken);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
