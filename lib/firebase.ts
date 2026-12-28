import { getApp, getApps, initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  inMemoryPersistence,
  initializeAuth,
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

const isBrowser = typeof window !== "undefined";
const isTopLevelAdmin =
  isBrowser &&
  (() => {
    try {
      return (
        window.self === window.top &&
        window.location.pathname.startsWith("/lenka-ops-d27")
      );
    } catch {
      return false;
    }
  })();

// Use persistent localStorage ONLY in the top-level /lenka-ops-d27 window.
// Storefront routes and preview iframes use inMemoryPersistence so they never
// read, write, migrate, or fire cross-window storage events on the admin session.
function createAdminAuth() {
  if (!isBrowser) return getAuth(adminApp);
  try {
    return initializeAuth(adminApp, {
      persistence: isTopLevelAdmin
        ? [browserLocalPersistence, inMemoryPersistence]
        : inMemoryPersistence,
    });
  } catch {
    return getAuth(adminApp);
  }
}

export const adminDb = getFirestore(adminApp);
export const adminAuth = createAdminAuth();
