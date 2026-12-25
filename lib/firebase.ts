import { getApp, getApps, initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyCmfoJOtH3WZdCLWhw9PXlJQqxJT3CqBhU",
  authDomain: "lenka-store-diwali.firebaseapp.com",
  projectId: "lenka-store-diwali",
  storageBucket: "lenka-store-diwali.firebasestorage.app",
  messagingSenderId: "42221075191",
  appId: "1:42221075191:web:ca555726f192c3469171f2",
  measurementId: "G-DZCM25T6B3",
};

// Storefront (Customer) Firebase Instance
const app = getApps().some((a) => a.name === "[DEFAULT]")
  ? getApp()
  : initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);

// Isolated Admin Panel Firebase Instance (prevents customer/admin auto-logout conflict)
const adminApp = getApps().some((a) => a.name === "lenka-admin-ops")
  ? getApp("lenka-admin-ops")
  : initializeApp(firebaseConfig, "lenka-admin-ops");

export const adminDb = getFirestore(adminApp);
export const adminAuth = getAuth(adminApp);

// Lock both sessions to persistent browser storage
if (typeof window !== "undefined") {
  setPersistence(auth, browserLocalPersistence).catch(() => {});
  setPersistence(adminAuth, browserLocalPersistence).catch(() => {});
}
