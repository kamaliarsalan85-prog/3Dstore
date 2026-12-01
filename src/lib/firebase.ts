import { getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  isPermissionDeniedError,
  isValidFirebaseConfig,
} from '../utils/firebaseConnection';

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

function createFirestoreClient(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreClient();
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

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
  path: string | null,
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
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let networkDisabledByGuard = false;

export async function runWithFirestoreTimeout<T>(
  operation: () => Promise<T>,
  timeoutMs = 7500,
): Promise<{ ok: true; value: T } | { ok: false; reason: 'timeout' }> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<{ ok: false; reason: 'timeout' }>((resolve) => {
    timer = setTimeout(async () => {
      networkDisabledByGuard = true;
      try {
        await disableNetwork(db);
      } catch {
        // Ignore disableNetwork error
      }
      resolve({ ok: false, reason: 'timeout' });
    }, timeoutMs);
  });

  try {
    const value = await Promise.race([
      operation().then((res) => ({ ok: true as const, value: res })),
      timeoutPromise,
    ]);
    return value;
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

export async function ensureFirestoreNetwork(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  if (networkDisabledByGuard) {
    try {
      await enableNetwork(db);
      networkDisabledByGuard = false;
    } catch {
      return false;
    }
  }
  return true;
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  if (!isValidFirebaseConfig(firebaseConfig)) {
    console.error('Firebase Firestore configuration is incomplete. Please verify firebase-applet-config.json.');
    return false;
  }

  if (networkDisabledByGuard) {
    try {
      await enableNetwork(db);
      networkDisabledByGuard = false;
    } catch {
      return false;
    }
  }

  try {
    const result = await runWithFirestoreTimeout(
      () => getDocFromServer(doc(db, 'test', 'connection')),
      7500,
    );
    return result.ok;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      // Permission denied means network/Firestore connection succeeded.
      return true;
    }
    return false;
  }
}
