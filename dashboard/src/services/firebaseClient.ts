/**
 * Modular Firebase Realtime Database listener ready for live hardware integration.
 * Remains safely inactive unless VITE_ENABLE_FIREBASE_CLIENT === "true" and
 * Firebase Web config environment variables are provided.
 *
 * NEVER place backend Admin SDK service-account keys or X-Device-Key here.
 */

import { initializeApp, getApps } from "firebase/app";
import { getDatabase, onValue, ref, type Database } from "firebase/database";

export function isFirebaseClientEnabled(): boolean {
  return (
    import.meta.env.VITE_ENABLE_FIREBASE_CLIENT === "true" &&
    Boolean(import.meta.env.VITE_FIREBASE_DATABASE_URL) &&
    Boolean(import.meta.env.VITE_FIREBASE_API_KEY)
  );
}

let cachedDb: Database | null = null;

export function getFirebaseRealtimeDb(): Database | null {
  if (!isFirebaseClientEnabled()) return null;
  if (cachedDb) return cachedDb;

  const app =
    getApps()[0] ||
    initializeApp({
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    });
  cachedDb = getDatabase(app);
  return cachedDb;
}

export function subscribeRealtimePath<T>(
  path: string,
  onData: (value: T | null) => void,
  onError?: (err: Error) => void
): () => void {
  const db = getFirebaseRealtimeDb();
  if (!db) return () => {};
  const dbRef = ref(db, path);
  return onValue(
    dbRef,
    (snapshot) => onData(snapshot.exists() ? (snapshot.val() as T) : null),
    (err) => onError?.(err)
  );
}
