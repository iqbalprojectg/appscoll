import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const FIREBASE_AUTH_PROVIDERS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
];

const provider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

// In-memory access token cache (never stored in localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthSessionOnly?: (user: User) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        // User has a persisted Firebase Auth session (email/password or reloaded Google session)
        // without an in-memory Google Sheets access token. Keep Firestore access active and
        // let the UI offer one-click Workspace reconnect when syncing Google Sheets.
        onAuthSessionOnly?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Tidak dapat memperoleh izin akses Google Sheets dari akun Google.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const emailSignIn = async (email: string, password: string): Promise<User> => {
  const result = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  return result.user;
};

export const emailSignUp = async (
  displayName: string,
  email: string,
  password: string
): Promise<User> => {
  const result = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  const cleanName = displayName.trim();
  if (cleanName) {
    await updateProfile(result.user, { displayName: cleanName });
  }
  await sendEmailVerification(result.user);
  return result.user;
};

export const resendVerificationEmail = async (): Promise<void> => {
  const current = auth.currentUser;
  if (!current) throw new Error('Tidak ada sesi akun aktif.');
  await sendEmailVerification(current);
};

export const reloadCurrentUser = async (): Promise<User | null> => {
  const current = auth.currentUser;
  if (!current) return null;
  await current.reload();
  await current.getIdToken(true);
  return auth.currentUser;
};

export const requestPasswordReset = async (email: string): Promise<void> => {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    throw new Error('Masukkan alamat email akun Anda.');
  }
  await sendPasswordResetEmail(auth, cleanEmail);
};

export const hasPasswordProvider = (user: User | null): boolean => {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'password');
};

export const changeCurrentPassword = async (
  currentPassword: string,
  newPassword: string
): Promise<void> => {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Tidak ada sesi akun aktif.');
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
};

export const setPasswordForGoogleAccount = async (newPassword: string): Promise<User> => {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Tidak ada sesi akun aktif.');
  }
  const credential = EmailAuthProvider.credential(user.email, newPassword);
  try {
    const res = await linkWithCredential(user, credential);
    return res.user;
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('requires-recent-login')) {
      const reauth = await reauthenticateWithPopup(user, provider);
      const googleCred = GoogleAuthProvider.credentialFromResult(reauth);
      if (googleCred?.accessToken) {
        cachedAccessToken = googleCred.accessToken;
      }
      const linked = await linkWithCredential(reauth.user, credential);
      return linked.user;
    }
    throw err;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
};

export const logout = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getReadableError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('Quota exceeded')) {
    return 'Batas kuota harian basis data tercapai. Silakan coba lagi besok.';
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('PERMISSION_DENIED')) {
    return 'Akses ditolak. Pastikan akun Anda terdaftar dengan peran yang sesuai di workspace ini.';
  }
  if (raw.includes('popup-closed-by-user')) {
    return 'Jendela login Google ditutup sebelum selesai.';
  }
  if (raw.includes('popup-blocked')) {
    return 'Pop-up login diblokir browser. Izinkan pop-up lalu coba kembali.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Email atau password tidak sesuai. Periksa kembali atau gunakan Lupa Password.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'Akun dengan email tersebut belum terdaftar.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'Email ini sudah terdaftar. Silakan masuk atau gunakan fitur Lupa Password.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password terlalu lemah. Gunakan minimal 8 karakter dengan kombinasi huruf dan angka.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Format alamat email tidak valid.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba kembali.';
  }
  if (raw.includes('auth/requires-recent-login')) {
    return 'Demi keamanan, silakan keluar dan masuk ulang sebelum mengubah password.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Metode login Email & Password belum diaktifkan di pengaturan Firebase Authentication.';
  }
  if (raw.includes('auth/provider-already-linked')) {
    return 'Password sudah terhubung ke akun ini. Silakan gunakan formulir ubah password.';
  }
  try {
    const parsed = JSON.parse(raw) as FirestoreErrorInfo;
    if (parsed.error?.includes('Missing or insufficient permissions')) {
      return 'Akses ditolak. Periksa peran akun atau status undangan tim Anda.';
    }
    if (parsed.error) return parsed.error;
  } catch {
    // Plain error string
  }
  return raw;
}
