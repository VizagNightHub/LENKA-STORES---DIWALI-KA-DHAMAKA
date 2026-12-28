"use client";

import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  User,
} from "firebase/auth";
import {
  arrayRemove,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Heart,
  HelpCircle,
  Lock,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Save,
  ShieldCheck,
  Trash2,
  Truck,
  User as UserIcon,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CancellableOrder,
  CancelOrderModal,
} from "@/components/orders/CancelOrderModal";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { STORE_CONFIG } from "@/data/storeConfig";
import { auth, db } from "@/lib/firebase";

const phoneToEmail = (phone: string) => `${phone}@users.lenkastore.in`;

const isCustomerAccount = (u: User) =>
  Boolean(
    u.email?.endsWith("@users.lenkastore.in") ||
      u.providerData.some((p) => p.providerId === "google.com")
  );

const DELIVERY_STEPS = [
  { id: "CONFIRMED", label: "Order Confirmed" },
  { id: "DISPATCHED", label: "Dispatched from Warehouse" },
  { id: "IN_TRANSIT", label: "Out for Delivery" },
  { id: "COMPLETED", label: "Delivery Completed" },
];

const FAQS = [
  {
    q: "How do I pay for my order?",
    a: "All orders are prepaid via UPI (GPay, PhonePe, Paytm, BHIM). Enter your 12-digit UTR and upload the payment screenshot at checkout.",
  },
  {
    q: "Where do you deliver?",
    a: "Fashion Wear, Electronics, and New Launch ship Pan-India. Diwali Ka Dhamaka firework combos ship exclusively across Andhra Pradesh & Telangana.",
  },
  {
    q: "How do cancellations & refunds work?",
    a: "You can cancel any order before delivery directly from My Orders. Since orders are prepaid, share your UPI ID in the cancel note for a quick refund.",
  },
  {
    q: "How can I contact support?",
    a: "Message us anytime on WhatsApp (+91 8977627028) or email lenkaventures26@gmail.com with your Order ID.",
  },
];

function getStepIndex(status?: string) {
  if (status === "COMPLETED" || status === "DELIVERED") return 3;
  if (status === "IN_TRANSIT" || status === "OUT_FOR_DELIVERY") return 2;
  if (status === "DISPATCHED") return 1;
  if (status === "CONFIRMED") return 0;
  return -1;
}

type AccountSection = "ORDERS" | "WISHLIST" | "ADDRESS" | "SECURITY" | "FAQ";

interface CustomerProfile {
  uid: string;
  name: string;
  phone: string;
  email: string;
  dob: string;
  photo: string;
  pincode: string;
  state: string;
  district: string;
  city: string;
  streetRoad: string;
  landmark: string;
  address: string;
  wishlist?: string[];
  authProvider?: string;
}

interface WishlistProduct {
  id: string;
  name: string;
  price: number;
  category: string;
  images?: string[];
}

interface OrderSummary {
  id: string;
  orderId?: string;
  totalAmount?: number;
  status?: string;
  expectedDeliveryDate?: string;
  trackingId?: string;
  cancelReason?: string;
  cancelComment?: string;
  items?: {
    id?: string;
    name: string;
    variant?: string;
    quantity?: number;
    qty?: number;
  }[];
}

function compressAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 300;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas error"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.75));
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"login" | "signup">("login");

  const [loginPhone, setLoginPhone] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [showLoginPass, setShowLoginPass] = useState(false);

  const [signupName, setSignupName] = useState("");
  const [signupPhone, setSignupPhone] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupDob, setSignupDob] = useState("");
  const [signupPass, setSignupPass] = useState("");
  const [signupConfirm, setSignupConfirm] = useState("");
  const [showPass1, setShowPass1] = useState(false);
  const [showPass2, setShowPass2] = useState(false);

  const [authError, setAuthError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [wishlistItems, setWishlistItems] = useState<WishlistProduct[]>([]);
  const [activeSection, setActiveSection] = useState<AccountSection>("ORDERS");
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingAddress, setEditingAddress] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<CancellableOrder | null>(
    null
  );

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [securityMsg, setSecurityMsg] = useState("");
  const [securityErr, setSecurityErr] = useState("");

  useEffect(() => {
    let unsubOrders: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      if (unsubOrders) {
        unsubOrders();
        unsubOrders = null;
      }

      if (u && isCustomerAccount(u)) {
        setUser(u);
        const custRef = doc(db, "customers", u.uid);
        const snap = await getDoc(custRef);
        let data: CustomerProfile;

        if (snap.exists()) {
          data = snap.data() as CustomerProfile;
        } else {
          // Auto-create customer profile for first-time Google Sign-In
          data = {
            uid: u.uid,
            name: u.displayName || "LENKA Customer",
            phone: "",
            email: u.email || "",
            dob: "",
            photo: u.photoURL || "",
            pincode: "",
            state: STORE_CONFIG.supportedStates[0],
            district: "",
            city: "",
            streetRoad: "",
            landmark: "",
            address: "",
            wishlist: [],
            authProvider: "google",
          };
          await setDoc(custRef, {
            ...data,
            createdAt: serverTimestamp(),
          });
        }

        setProfile(data);

        if (Array.isArray(data.wishlist) && data.wishlist.length > 0) {
          const loaded: WishlistProduct[] = [];
          for (const pid of data.wishlist) {
            try {
              const psnap = await getDoc(doc(db, "products", pid));
              if (psnap.exists()) {
                loaded.push({
                  id: psnap.id,
                  ...(psnap.data() as Omit<WishlistProduct, "id">),
                });
              }
            } catch {
              // Ignore missing
            }
          }
          setWishlistItems(loaded);
        } else {
          setWishlistItems([]);
        }

        const phoneDigits =
          data.phone ||
          (u.email?.endsWith("@users.lenkastore.in")
            ? u.email.replace("@users.lenkastore.in", "")
            : "");
        if (phoneDigits) {
          const oq = query(
            collection(db, "orders"),
            where("phone", "==", phoneDigits),
            limit(20)
          );
          unsubOrders = onSnapshot(oq, (osnap) => {
            setOrders(
              osnap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<OrderSummary, "id">),
              }))
            );
          });
        } else {
          setOrders([]);
        }
      } else {
        setUser(null);
        setProfile(null);
        setOrders([]);
      }
      setLoading(false);
    });

    return () => {
      unsubAuth();
      if (unsubOrders) unsubOrders();
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthError("");
    setGoogleLoading(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      const cred = await signInWithPopup(auth, provider);
      const u = cred.user;
      const custRef = doc(db, "customers", u.uid);
      const snap = await getDoc(custRef);
      if (!snap.exists()) {
        const newProfile: CustomerProfile = {
          uid: u.uid,
          name: u.displayName || "LENKA Customer",
          phone: "",
          email: u.email || "",
          dob: "",
          photo: u.photoURL || "",
          pincode: "",
          state: STORE_CONFIG.supportedStates[0],
          district: "",
          city: "",
          streetRoad: "",
          landmark: "",
          address: "",
          wishlist: [],
          authProvider: "google",
        };
        await setDoc(custRef, {
          ...newProfile,
          createdAt: serverTimestamp(),
        });
        setProfile(newProfile);
      }
      router.push("/");
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || "";
      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        try {
          await signInWithRedirect(auth, provider);
          return;
        } catch {
          setAuthError("Could not start Google Sign-In. Please try again.");
        }
      } else if (code !== "auth/popup-closed-by-user") {
        setAuthError("Google Sign-In failed. Check connection and try again.");
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const cleanPhone = loginPhone.replace(/\D/g, "");
    if (!/^\d{10}$/.test(cleanPhone)) {
      setAuthError("Enter a valid 10-digit mobile number.");
      return;
    }
    if (loginPass.length < 6) {
      setAuthError("Password must be at least 6 characters.");
      return;
    }
    setSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, phoneToEmail(cleanPhone), loginPass);
      router.push("/");
    } catch {
      setAuthError("Incorrect mobile number or password.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const cleanPhone = signupPhone.replace(/\D/g, "");
    if (!signupName.trim()) {
      setAuthError("Please enter your full name.");
      return;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      setAuthError("Enter a valid 10-digit mobile number.");
      return;
    }
    if (signupPass.length < 6) {
      setAuthError("Password must be at least 6 characters.");
      return;
    }
    if (signupPass !== signupConfirm) {
      setAuthError(
        "Passwords do not match. Please enter the same password twice."
      );
      return;
    }

    setSubmitting(true);
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        phoneToEmail(cleanPhone),
        signupPass
      );
      const newProfile: CustomerProfile = {
        uid: cred.user.uid,
        name: signupName.trim(),
        phone: cleanPhone,
        email: signupEmail.trim(),
        dob: signupDob,
        photo: "",
        pincode: "",
        state: STORE_CONFIG.supportedStates[0],
        district: "",
        city: "",
        streetRoad: "",
        landmark: "",
        address: "",
        wishlist: [],
        authProvider: "phone",
      };
      await setDoc(doc(db, "customers", cred.user.uid), {
        ...newProfile,
        createdAt: serverTimestamp(),
      });
      setProfile(newProfile);
      router.push("/");
    } catch {
      setAuthError(
        "This mobile number is already registered, or connection failed."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveWishlist = async (productId: string) => {
    if (!user) return;
    setWishlistItems((prev) => prev.filter((item) => item.id !== productId));
    await updateDoc(doc(db, "customers", user.uid), {
      wishlist: arrayRemove(productId),
    });
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !profile || !user) return;
    const img = await compressAvatar(file);
    const updated = { ...profile, photo: img };
    setProfile(updated);
    await setDoc(
      doc(db, "customers", user.uid),
      { photo: img, updatedAt: serverTimestamp() },
      { merge: true }
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    setSavingProfile(true);
    setSaveMsg("");
    try {
      const cleanedPhone = profile.phone.replace(/\D/g, "").slice(0, 10);
      const nextProfile = { ...profile, phone: cleanedPhone };
      await setDoc(
        doc(db, "customers", user.uid),
        { ...nextProfile, updatedAt: serverTimestamp() },
        { merge: true }
      );
      setProfile(nextProfile);
      setSaveMsg("Saved!");
      setEditingProfile(false);
      setEditingAddress(false);
      setTimeout(() => setSaveMsg(""), 2500);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityErr("");
    setSecurityMsg("");
    if (!user) return;
    if (newPassword.length < 6) {
      setSecurityErr("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setSecurityErr("Passwords do not match.");
      return;
    }
    try {
      await updatePassword(user, newPassword);
      setSecurityMsg("Password updated successfully!");
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      setSecurityErr(
        "For security, please Sign Out and Log In again before changing your password."
      );
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#101316] text-sm text-[#C4B8CC]">
        Loading account...
      </main>
    );
  }

  if (!user || !profile) {
    return (
      <main className="min-h-screen bg-[#101316] px-4 py-10 text-[#F8F6FA] sm:px-8">
        <div className="mx-auto max-w-md">
          <div className="flex items-center justify-between">
            <LenkaLogo compact />
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#C4B8CC] hover:text-[#F8F6FA]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Store
            </Link>
          </div>

          <div className="mt-6 rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 shadow-md sm:p-8">
            <div className="mb-5 text-center">
              <h1 className="text-xl font-bold text-[#F8F6FA]">
                Sign In to LENKA STORES
              </h1>
              <p className="mt-1 text-xs text-[#C4B8CC]">
                No password or OTP needed — continue in 1 tap with Gmail.
              </p>
            </div>

            {/* Primary 1-Tap Google Sign-In */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || submitting}
              className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border border-white/20 bg-white py-3 text-sm font-bold text-[#111827] shadow transition hover:bg-zinc-100 disabled:opacity-60"
            >
              <GoogleIcon />
              {googleLoading ? "Connecting Google..." : "Continue with Google"}
            </button>

            <div className="my-5 flex items-center gap-3 text-[11px] text-[#C4B8CC]/80">
              <span className="h-px flex-1 bg-[#472847]" />
              <span>or use mobile &amp; password</span>
              <span className="h-px flex-1 bg-[#472847]" />
            </div>

            <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl border border-[#472847] bg-[#101316] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setAuthError("");
                }}
                className={`cursor-pointer rounded-xl py-2 text-xs font-bold transition ${
                  mode === "login"
                    ? "bg-[#2B0B3D] text-[#F8F6FA]"
                    : "text-[#C4B8CC]"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setAuthError("");
                }}
                className={`cursor-pointer rounded-xl py-2 text-xs font-bold transition ${
                  mode === "signup"
                    ? "bg-[#2B0B3D] text-[#F8F6FA]"
                    : "text-[#C4B8CC]"
                }`}
              >
                Create Account
              </button>
            </div>

            {mode === "login" ? (
              <form onSubmit={handleLogin} className="space-y-3.5">
                <input
                  type="tel"
                  maxLength={10}
                  placeholder="10-Digit Mobile Number"
                  value={loginPhone}
                  onChange={(e) =>
                    setLoginPhone(e.target.value.replace(/\D/g, ""))
                  }
                  required
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 font-mono text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
                <div className="relative">
                  <input
                    type={showLoginPass ? "text" : "password"}
                    placeholder="Password"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 pr-11 text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#C4B8CC]"
                  >
                    {showLoginPass ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {authError && (
                  <p className="text-xs font-medium text-rose-400">{authError}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full cursor-pointer rounded-full border border-[#472847] bg-[#2B0B3D] py-3 text-sm font-bold text-[#F8F6FA] hover:bg-[#3B1254] disabled:opacity-50"
                >
                  {submitting ? "Signing In..." : "Login"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignup} className="space-y-3.5">
                <input
                  type="text"
                  placeholder="Full Name *"
                  value={signupName}
                  onChange={(e) => setSignupName(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
                <input
                  type="tel"
                  maxLength={10}
                  placeholder="10-Digit Mobile Number *"
                  value={signupPhone}
                  onChange={(e) =>
                    setSignupPhone(e.target.value.replace(/\D/g, ""))
                  }
                  required
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 font-mono text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
                <input
                  type="email"
                  placeholder="Email Address (Optional)"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                />
                <div>
                  <label className="mb-1 block text-xs text-[#C4B8CC]">
                    Date of Birth (Optional)
                  </label>
                  <input
                    type="date"
                    value={signupDob}
                    onChange={(e) => setSignupDob(e.target.value)}
                    className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-2.5 text-sm text-[#F8F6FA] outline-none focus:border-[#C4B8CC]"
                  />
                </div>

                <div className="relative">
                  <input
                    type={showPass1 ? "text" : "password"}
                    placeholder="Enter Password (min 6 chars) *"
                    value={signupPass}
                    onChange={(e) => setSignupPass(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 pr-11 text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass1((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#C4B8CC]"
                  >
                    {showPass1 ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <div className="relative">
                  <input
                    type={showPass2 ? "text" : "password"}
                    placeholder="Confirm Password *"
                    value={signupConfirm}
                    onChange={(e) => setSignupConfirm(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-3 pr-11 text-sm text-[#F8F6FA] placeholder:text-[#C4B8CC]/60 outline-none focus:border-[#C4B8CC]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass2((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#C4B8CC]"
                  >
                    {showPass2 ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {authError && (
                  <p className="text-xs font-medium text-rose-400">{authError}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full cursor-pointer rounded-full border border-[#472847] bg-[#2B0B3D] py-3 text-sm font-bold text-[#F8F6FA] hover:bg-[#3B1254] disabled:opacity-50"
                >
                  {submitting ? "Creating Account..." : "Create Account"}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    );
  }

  const isGoogleUser = user.providerData.some(
    (p) => p.providerId === "google.com"
  );

  const formattedAddress = [
    profile.address,
    profile.streetRoad,
    profile.landmark,
    profile.city,
    profile.district,
    profile.state,
    profile.pincode,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <main className="min-h-screen bg-[#101316] px-3 py-6 pb-24 text-[#F8F6FA] sm:px-8 md:pb-12">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Top Bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <LenkaLogo compact />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C4B8CC] hover:text-[#F8F6FA] sm:text-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Store
            </Link>
          </div>
          {saveMsg && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#472847] bg-[#2B0B3D] px-3 py-1 text-xs font-bold text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> {saveMsg}
            </span>
          )}
        </div>

        {/* 1. Top Compact User Profile Header */}
        <section className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4 shadow-sm sm:rounded-3xl sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 sm:gap-4">
              <div className="relative">
                {profile.photo ? (
                  <img
                    src={profile.photo}
                    alt={profile.name}
                    className="h-16 w-16 rounded-full border-2 border-[#C4B8CC] object-cover sm:h-20 sm:w-20"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#472847] bg-[#101316] text-[#F8F6FA] sm:h-20 sm:w-20">
                    <UserIcon className="h-7 w-7 sm:h-8 sm:w-8" />
                  </div>
                )}
                <label
                  title="Edit Photo"
                  className="absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border-2 border-[#2E1A2E] bg-[#2B0B3D] text-[#F8F6FA] shadow hover:bg-[#3B1254]"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <h1 className="text-lg font-bold text-[#F8F6FA] sm:text-2xl">
                  {profile.name}
                </h1>
                <p className="font-mono text-xs text-[#C4B8CC]">
                  {profile.phone ? `+91 ${profile.phone}` : "Add mobile for delivery updates"}
                  {profile.email ? ` • ${profile.email}` : ""}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setEditingProfile((v) => !v)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#472847] bg-[#101316] px-3.5 py-1.5 text-xs font-bold text-[#F8F6FA] transition hover:border-[#C4B8CC]"
            >
              <Pencil className="h-3.5 w-3.5" />
              {editingProfile ? "Close" : "Edit Profile"}
            </button>
          </div>

          {/* Inline Edit Profile */}
          {editingProfile && (
            <form
              onSubmit={handleSaveProfile}
              className="mt-4 grid gap-3 border-t border-[#472847] pt-4 sm:grid-cols-4"
            >
              <input
                type="text"
                placeholder="Full Name"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2 text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
              />
              <input
                type="tel"
                maxLength={10}
                placeholder="10-Digit Mobile Number"
                value={profile.phone}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    phone: e.target.value.replace(/\D/g, ""),
                  })
                }
                className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2 font-mono text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
              />
              <input
                type="email"
                placeholder="Email"
                value={profile.email}
                onChange={(e) =>
                  setProfile({ ...profile, email: e.target.value })
                }
                className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2 text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
              />
              <div className="flex gap-2">
                <input
                  type="date"
                  value={profile.dob}
                  onChange={(e) =>
                    setProfile({ ...profile, dob: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3 py-2 text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
                />
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="shrink-0 cursor-pointer rounded-xl border border-[#472847] bg-[#2B0B3D] px-4 py-2 text-xs font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Compact 1-Line Address Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#472847] pt-3 text-xs">
            <div className="flex min-w-0 flex-1 items-center gap-2 text-[#C4B8CC]">
              <MapPin className="h-4 w-4 shrink-0 text-[#F8F6FA]" />
              <span className="truncate">
                {formattedAddress || "No saved delivery address yet."}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveSection("ADDRESS");
                setEditingAddress(true);
              }}
              className="shrink-0 cursor-pointer rounded-full border border-[#472847] bg-[#101316] px-3 py-1 text-[11px] font-bold text-[#F8F6FA] hover:border-[#C4B8CC]"
            >
              {formattedAddress ? "Change" : "Add Address"}
            </button>
          </div>
        </section>

        {/* 2. Quick 2x2 / 4-Column Shortcuts */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {[
            {
              id: "ORDERS" as AccountSection,
              label: `Orders (${orders.length})`,
              icon: Package,
            },
            {
              id: "WISHLIST" as AccountSection,
              label: `Wishlist (${wishlistItems.length})`,
              icon: Heart,
            },
            {
              id: "ADDRESS" as AccountSection,
              label: "Saved Address",
              icon: MapPin,
            },
            {
              id: "FAQ" as AccountSection,
              label: "Help & FAQs",
              icon: HelpCircle,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 p-3 text-xs font-bold transition sm:text-sm ${
                  active
                    ? "border-[#C4B8CC] bg-[#2B0B3D] text-[#F8F6FA] shadow-sm"
                    : "border-[#472847] bg-[#2E1A2E] text-[#C4B8CC] hover:border-[#C4B8CC] hover:text-[#F8F6FA]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* 3. Main Split: Left Menu + Right Active Content */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Account Menu */}
          <aside className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-2 shadow-sm lg:col-span-4 lg:h-fit">
            {[
              {
                id: "ORDERS" as AccountSection,
                label: "My Orders & Delivery Status",
                icon: Package,
              },
              {
                id: "WISHLIST" as AccountSection,
                label: "Saved Wishlist & Favorites",
                icon: Heart,
              },
              {
                id: "ADDRESS" as AccountSection,
                label: "Manage Delivery Address",
                icon: MapPin,
              },
              {
                id: "SECURITY" as AccountSection,
                label: isGoogleUser
                  ? "Account Security (Google)"
                  : "Account Security & Password",
                icon: ShieldCheck,
              },
              {
                id: "FAQ" as AccountSection,
                label: "FAQs & Customer Support",
                icon: HelpCircle,
              },
            ].map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-3 text-left text-xs font-semibold transition sm:text-sm ${
                    active
                      ? "bg-[#2B0B3D] text-[#F8F6FA]"
                      : "text-[#C4B8CC] hover:bg-[#101316]/60 hover:text-[#F8F6FA]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-[#F8F6FA]" />
                    {item.label}
                  </span>
                  <ChevronRight className="h-4 w-4 opacity-60" />
                </button>
              );
            })}

            <div className="my-1.5 border-t border-[#472847]" />

            <Link
              href="/privacy"
              className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#C4B8CC] hover:bg-[#101316]/60 hover:text-[#F8F6FA]"
            >
              <span className="flex items-center gap-2.5">
                <FileText className="h-4 w-4" /> Privacy Policy
              </span>
              <ChevronRight className="h-4 w-4 opacity-50" />
            </Link>
            <Link
              href="/terms"
              className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-medium text-[#C4B8CC] hover:bg-[#101316]/60 hover:text-[#F8F6FA]"
            >
              <span className="flex items-center gap-2.5">
                <FileText className="h-4 w-4" /> Terms &amp; Conditions
              </span>
              <ChevronRight className="h-4 w-4 opacity-50" />
            </Link>

            <button
              type="button"
              onClick={() => signOut(auth)}
              className="mt-1 flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-3 text-left text-xs font-bold text-rose-400 hover:bg-rose-950/40 sm:text-sm"
            >
              <span className="flex items-center gap-2.5">
                <LogOut className="h-4 w-4" /> Sign Out
              </span>
            </button>
          </aside>

          {/* Right Active Section Panel */}
          <section className="rounded-2xl border-2 border-[#472847] bg-[#2E1A2E] p-4 shadow-sm sm:rounded-3xl sm:p-6 lg:col-span-8">
            {activeSection === "ORDERS" && (
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#F8F6FA] sm:text-lg">
                  <Package className="h-4 w-4 text-[#C4B8CC]" /> My Orders (
                  {orders.length})
                </h2>
                {orders.length === 0 ? (
                  <p className="mt-3 text-xs text-[#C4B8CC]">
                    {profile.phone
                      ? "No orders placed yet."
                      : "Add your 10-digit mobile number in Edit Profile to sync all your orders automatically."}
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {orders.map((o) => {
                      const status = o.status || "PENDING_VERIFICATION";
                      const isCancelled = status === "CANCELLED";
                      const stepIdx = getStepIndex(status);
                      const canCancel =
                        !isCancelled &&
                        status !== "DELIVERED" &&
                        status !== "COMPLETED";

                      return (
                        <div
                          key={o.id}
                          className="rounded-2xl border border-[#472847] bg-[#101316] p-4 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 font-bold">
                            <span className="font-mono text-sm text-[#F8F6FA]">
                              {o.orderId || o.id}
                            </span>
                            <span className="text-sm text-[#F8F6FA]">
                              ₹
                              {Number(o.totalAmount || 0).toLocaleString(
                                "en-IN"
                              )}
                            </span>
                          </div>

                          {Array.isArray(o.items) && o.items.length > 0 && (
                            <p className="mt-1.5 text-[11px] font-medium text-[#C4B8CC]">
                              {o.items
                                .map(
                                  (i) =>
                                    `${i.name}${
                                      i.variant ? ` (${i.variant})` : ""
                                    } × ${i.quantity ?? i.qty ?? 1}`
                                )
                                .join(", ")}
                            </p>
                          )}

                          {isCancelled ? (
                            <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-950/30 p-2.5 text-[11px] text-rose-300">
                              <p className="flex items-center gap-1.5 font-bold">
                                <XCircle className="h-3.5 w-3.5 shrink-0" />
                                Order Cancelled
                              </p>
                              {o.cancelReason && (
                                <p className="mt-0.5 pl-5">
                                  Reason: {o.cancelReason}
                                </p>
                              )}
                              {o.cancelComment && (
                                <p className="mt-0.5 pl-5 text-rose-200">
                                  Note: {o.cancelComment}
                                </p>
                              )}
                            </div>
                          ) : stepIdx === -1 ? (
                            <div className="mt-3 flex items-center gap-2 rounded-xl border border-[#472847] bg-[#2B0B3D] p-2.5 text-[11px] font-semibold text-[#F8F6FA]">
                              <Package className="h-3.5 w-3.5 shrink-0" />
                              Payment received — waiting for team verification.
                            </div>
                          ) : (
                            <div className="mt-3 space-y-1.5 rounded-xl border border-[#472847] bg-[#2E1A2E]/60 p-3">
                              {DELIVERY_STEPS.map((st, idx) => {
                                const done = idx <= stepIdx;
                                return (
                                  <div
                                    key={st.id}
                                    className="flex items-center gap-2"
                                  >
                                    <CheckCircle2
                                      className={`h-4 w-4 shrink-0 ${
                                        done
                                          ? "text-emerald-400"
                                          : "text-[#472847]"
                                      }`}
                                    />
                                    <span
                                      className={`text-[11px] font-semibold ${
                                        done
                                          ? "text-[#F8F6FA]"
                                          : "text-[#C4B8CC]/45"
                                      }`}
                                    >
                                      {st.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {(o.expectedDeliveryDate || o.trackingId) && (
                            <div className="mt-2.5 space-y-1 rounded-xl border border-[#472847] bg-[#2E1A2E]/60 p-2.5 text-[11px]">
                              {o.expectedDeliveryDate && (
                                <p className="flex items-center gap-1.5 text-[#F8F6FA]">
                                  <Calendar className="h-3.5 w-3.5 text-[#C4B8CC]" />
                                  Expected Delivery:{" "}
                                  <strong>{o.expectedDeliveryDate}</strong>
                                </p>
                              )}
                              {o.trackingId && (
                                <p className="flex items-center gap-1.5 font-mono text-[#C4B8CC]">
                                  <Truck className="h-3.5 w-3.5" />
                                  Tracking ID: <strong>{o.trackingId}</strong>
                                </p>
                              )}
                            </div>
                          )}

                          {canCancel && (
                            <div className="mt-3 flex justify-end border-t border-[#472847] pt-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setCancelTarget({
                                    id: o.id,
                                    orderId: o.orderId,
                                    totalAmount: o.totalAmount,
                                    items: o.items,
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-rose-500/40 bg-[#2E1A2E] px-3 py-1 text-[11px] font-bold text-rose-300 transition hover:bg-rose-600 hover:text-white"
                              >
                                <XCircle className="h-3 w-3" /> Cancel Order
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeSection === "WISHLIST" && (
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#F8F6FA] sm:text-lg">
                  <Heart className="h-4 w-4 text-[#C4B8CC]" /> Saved Wishlist (
                  {wishlistItems.length})
                </h2>
                {wishlistItems.length === 0 ? (
                  <p className="mt-3 text-xs text-[#C4B8CC]">
                    Tap the heart icon on any product to save it here.
                  </p>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {wishlistItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#472847] bg-[#101316] p-3"
                      >
                        <Link
                          href={`/product/${item.id}`}
                          className="flex min-w-0 flex-1 items-center gap-3"
                        >
                          <img
                            src={item.images?.[0] || "/images/new-launch.png"}
                            alt={item.name}
                            className="h-12 w-12 shrink-0 rounded-lg border border-[#472847] object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#F8F6FA] hover:underline sm:text-sm">
                              {item.name}
                            </p>
                            <p className="text-xs font-semibold text-[#C4B8CC]">
                              ₹{Number(item.price || 0).toLocaleString("en-IN")}
                            </p>
                          </div>
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleRemoveWishlist(item.id)}
                          title="Remove from Wishlist"
                          className="cursor-pointer rounded-lg p-1.5 text-rose-400 hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeSection === "ADDRESS" && (
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#F8F6FA] sm:text-lg">
                    <MapPin className="h-4 w-4 text-[#C4B8CC]" /> Delivery
                    Address
                  </h2>
                  <button
                    type="button"
                    onClick={() => setEditingAddress((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#472847] bg-[#101316] px-3 py-1 text-xs font-bold text-[#F8F6FA] hover:border-[#C4B8CC]"
                  >
                    {editingAddress ? (
                      <>
                        <X className="h-3.5 w-3.5" /> Cancel
                      </>
                    ) : (
                      <>
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </>
                    )}
                  </button>
                </div>

                {!editingAddress ? (
                  <div className="mt-4 rounded-2xl border border-[#472847] bg-[#101316] p-4 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
                    <p className="font-bold text-[#F8F6FA]">{profile.name}</p>
                    <p className="mt-1">
                      {formattedAddress ||
                        "No saved address yet. Click Edit to add one."}
                    </p>
                    <p className="mt-1 font-mono text-xs text-[#F8F6FA]">
                      Mobile:{" "}
                      {profile.phone ? `+91 ${profile.phone}` : "Not added yet"}
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSaveProfile} className="mt-4 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        maxLength={6}
                        placeholder="6-Digit Pincode"
                        value={profile.pincode}
                        onChange={(e) =>
                          setProfile({
                            ...profile,
                            pincode: e.target.value.replace(/\D/g, ""),
                          })
                        }
                        className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2.5 font-mono text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
                      />
                      <select
                        value={profile.state}
                        onChange={(e) =>
                          setProfile({ ...profile, state: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2.5 text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
                      >
                        {STORE_CONFIG.supportedStates.map((st) => (
                          <option key={st} value={st} className="bg-[#101316]">
                            {st}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="District"
                        value={profile.district}
                        onChange={(e) =>
                          setProfile({ ...profile, district: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2.5 text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
                      />
                      <input
                        type="text"
                        placeholder="City / Town"
                        value={profile.city}
                        onChange={(e) =>
                          setProfile({ ...profile, city: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2.5 text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Street & Road No."
                        value={profile.streetRoad}
                        onChange={(e) =>
                          setProfile({ ...profile, streetRoad: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2.5 text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Landmark"
                        value={profile.landmark}
                        onChange={(e) =>
                          setProfile({ ...profile, landmark: e.target.value })
                        }
                        className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2.5 text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
                      />
                    </div>
                    <textarea
                      rows={2}
                      placeholder="House / Flat / Door No."
                      value={profile.address}
                      onChange={(e) =>
                        setProfile({ ...profile, address: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#472847] bg-[#101316] px-3.5 py-2.5 text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
                    />
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] py-2.5 text-xs font-bold text-[#F8F6FA] hover:bg-[#3B1254] sm:text-sm"
                    >
                      <Save className="h-4 w-4" />
                      {savingProfile ? "Saving..." : "Save Address"}
                    </button>
                  </form>
                )}
              </div>
            )}

            {activeSection === "SECURITY" && (
              <div className="space-y-4">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#F8F6FA] sm:text-lg">
                  <Lock className="h-4 w-4 text-[#C4B8CC]" /> Account Security
                </h2>

                {isGoogleUser ? (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
                    <p className="font-bold text-emerald-300">
                      Protected by Google Sign-In
                    </p>
                    <p className="mt-1">
                      You are signed in with{" "}
                      <strong className="font-mono">{profile.email}</strong>. No
                      separate password is needed.
                    </p>
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-[#C4B8CC]">
                      Logged in with mobile number{" "}
                      <strong className="font-mono text-[#F8F6FA]">
                        +91 {profile.phone}
                      </strong>
                      . Update your password below anytime.
                    </p>

                    <form
                      onSubmit={handleChangePassword}
                      className="max-w-sm space-y-3"
                    >
                      <input
                        type="password"
                        placeholder="New Password (min 6 chars)"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-2.5 text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
                      />
                      <input
                        type="password"
                        placeholder="Confirm New Password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full rounded-xl border border-[#472847] bg-[#101316] px-4 py-2.5 text-xs text-[#F8F6FA] outline-none focus:border-[#C4B8CC] sm:text-sm"
                      />
                      {securityErr && (
                        <p className="text-xs font-medium text-rose-400">
                          {securityErr}
                        </p>
                      )}
                      {securityMsg && (
                        <p className="text-xs font-semibold text-emerald-400">
                          {securityMsg}
                        </p>
                      )}
                      <button
                        type="submit"
                        className="cursor-pointer rounded-full border border-[#472847] bg-[#2B0B3D] px-6 py-2.5 text-xs font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
                      >
                        Update Password
                      </button>
                    </form>
                  </>
                )}
              </div>
            )}

            {activeSection === "FAQ" && (
              <div className="space-y-3">
                <h2 className="flex items-center gap-2 text-base font-bold text-[#F8F6FA] sm:text-lg">
                  <HelpCircle className="h-4 w-4 text-[#C4B8CC]" /> FAQs &amp;
                  Help
                </h2>
                <div className="space-y-2.5">
                  {FAQS.map((item) => (
                    <div
                      key={item.q}
                      className="rounded-2xl border border-[#472847] bg-[#101316] p-4"
                    >
                      <p className="text-xs font-bold text-[#F8F6FA] sm:text-sm">
                        {item.q}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#C4B8CC]">
                        {item.a}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {cancelTarget && (
        <CancelOrderModal
          order={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onCancelled={() => setCancelTarget(null)}
        />
      )}
    </main>
  );
}
