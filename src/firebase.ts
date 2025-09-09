// src/firebase.ts
import { initializeApp } from "firebase/app";
import { getFirestore, enableIndexedDbPersistence } from "firebase/firestore";
import { getAuth, signInAnonymously, onAuthStateChanged } from "firebase/auth";

// ⛳ Paste YOUR config here from Firebase > Project settings > Your apps > Web > Config
const firebaseConfig = {
  apiKey: "AIzaSyBDV7WvVM7d-TwRpPqqHBHhRRuhnMIQt-4",
  authDomain: "louder-82d14.firebaseapp.com",
  projectId: "louder-82d14",
  appId: "1:151412283010:web:34670df5419f18c42c869b",
  // Optional but OK to include if you have them:
  // storageBucket: "louder-82d14.firebasestorage.app",
  // messagingSenderId: "151412283010",
};

const app = initializeApp(firebaseConfig);

// Firestore
export const db = getFirestore(app);

// Auth (anonymous)
export const auth = getAuth(app);
signInAnonymously(auth).catch((err) => {
  console.error("Anonymous sign-in failed", err);
});

// Offline cache (best-effort; safe to ignore failures)
enableIndexedDbPersistence(db).catch(() => {});

// Handy helper to wait until auth is ready and return the UID
export function onAuthReady(): Promise<string> {
  return new Promise((resolve) => {
    const off = onAuthStateChanged(auth, (u) => {
      if (u) {
        resolve(u.uid);
        off();
      }
    });
  });
}
