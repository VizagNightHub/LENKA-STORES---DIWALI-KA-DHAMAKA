"use client";

import { addDoc, collection, doc, onSnapshot, serverTimestamp } from "firebase/firestore";
import { motion, useInView } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { db } from "@/lib/firebase";
import {
  FIREWORKS_BOOKING_ENABLED,
  isFireworksCategory,
} from "@/lib/storeGuards";

export type IconName =
  | "ig"
  | "youtube"
  | "facebook"
  | "copy"
  | "check"
  | "arrow"
  | "chat"
  | "pin";

const DEFAULT_SOCIAL_LINKS = {
  instagramUrl: "https://www.instagram.com/the_lenka_8116",
  instagramHandle: "@the_lenka_8116",
  youtubeUrl: "https://www.youtube.com/channel/UC0sC5Fil2UV9W24JKoafzpg",
  facebookUrl: "https://www.facebook.com",
};

const BRAND_LOGOS = [
  {
    name: "Lenka Ventures",
    src: "/images/lenka-ventures.png",
    href: "/brands/lenka-ventures",
    darkBg: false,
  },
  {
    name: "Lenka Design Studios",
    src: "/images/lenka-design-studios.png",
    href: "/brands/lenka-design-studios",
    darkBg: false,
  },
  {
    name: "Lenka Stores",
    src: "/images/lenka-stores.png",
    href: "/brands/lenka-stores",
    darkBg: true,
  },
  {
    name: "Lenka Capital",
    src: "/images/lenka-capital.png",
    href: "/brands/lenka-capital",
    darkBg: false,
  },
  {
    name: "Lenka Ascend",
    src: "/images/lenka-ascend.png",
    href: "/brands/lenka-ascend",
    darkBg: false,
  },
];

export function BrandSocialIcon({
  name,
  className = "h-4 w-4",
}: {
  name: IconName;
  className?: string;
}) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true,
  };

  switch (name) {
    case "ig":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.2" cy="6.8" r="0.8" fill="currentColor" />
        </svg>
      );
    case "youtube":
      return (
        <svg {...common}>
          <rect x="2.5" y="5" width="19" height="14" rx="4" />
          <polygon points="10,9 16,12 10,15" fill="currentColor" stroke="none" />
        </svg>
      );
    case "facebook":
      return (
        <svg {...common}>
          <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
        </svg>
      );
    case "copy":
      return (
        <svg {...common}>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path d="M5 13l4 4L19 7" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...common}>
          <path d="M5 12h14m-6-6 6 6-6 6" />
        </svg>
      );
    case "chat":
      return (
        <svg {...common}>
          <path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 20l1.1-5.2A8.5 8.5 0 1 1 21 11.5z" />
        </svg>
      );
    case "pin":
      return (
        <svg {...common}>
          <circle cx="12" cy="7" r="3.5" />
          <path d="M12 10.5V21" />
        </svg>
      );
  }
}

function FooterLink({
  href,
  children,
  className = "",
  style,
  ariaLabel,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
}) {
  if (href.startsWith("http")) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={ariaLabel}
        className={className}
        style={style}
      >
        {children}
      </a>
    );
  }
  if (href.startsWith("mailto:") || href.startsWith("tel:")) {
    return (
      <a href={href} aria-label={ariaLabel} className={className} style={style}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} aria-label={ariaLabel} className={className} style={style}>
      {children}
    </Link>
  );
}

function buildTearPath(seed: number, segments = 36): string {
  const pts: string[] = ["M 0 28"];
  for (let i = 0; i <= segments; i++) {
    const x = (i / segments) * 1440;
    const wave = Math.sin(i * 1.7 + seed) * 6 + Math.cos(i * 3.1 + seed * 2) * 4;
    const y = Math.max(4, Math.min(26, 15 + wave));
    pts.push(`L ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  pts.push("L 1440 32 L 0 32 Z");
  return pts.join(" ");
}

export interface PushpinTearFooterProps {
  brand?: string;
  name?: string;
  credit?: string;
  copyright?: string;
  sheet?: string;
  sheetInk?: string;
  paper?: string;
  paperInk?: string;
  email?: string;
  seed?: number;
  mark?: string;
  timeZone?: string;
  timeLabel?: string;
}

export function PushpinTearFooter({
  brand = "lenka.",
  name = "LENKA STORES",
  credit = "Designed & Developed by LENKA DESIGN STUDIO · Powered by LENKA VENTURES",
  copyright = "© 2026 LENKA STORES · Operated by LENKA VENTURES. All rights reserved.",
  sheet = "#101316",
  sheetInk = "#F8F6FA",
  paper = "#2E1A2E",
  paperInk = "#F8F6FA",
  email = "lenkaventures26@gmail.com",
  seed = 23,
  mark = "LENKA STORES",
  timeZone = "Asia/Kolkata",
  timeLabel = "IST",
}: PushpinTearFooterProps) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.15 });

  const [copied, setCopied] = useState(false);
  const [subEmail, setSubEmail] = useState("");
  const [feedback, setFeedback] = useState("");
  const [subState, setSubState] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [clock, setClock] = useState("");
  const [hiddenSlugs, setHiddenSlugs] = useState<Set<string>>(new Set());
  const [socialLinks, setSocialLinks] = useState(DEFAULT_SOCIAL_LINKS);

  useEffect(() => {
    const unsubCats = onSnapshot(
      doc(db, "stats", "categories"),
      (snap) => {
        if (!snap.exists()) return;
        const items = (snap.data()?.items || {}) as Record<
          string,
          { slug?: string; active?: boolean }
        >;
        const hidden = new Set<string>();
        for (const [key, row] of Object.entries(items)) {
          if (row.active === false) {
            hidden.add((row.slug || key).replace(/^\//, ""));
          }
        }
        setHiddenSlugs(hidden);
      },
      () => {
        // Ignore
      }
    );

    const unsubSocial = onSnapshot(
      doc(db, "stats", "social_links"),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Partial<typeof DEFAULT_SOCIAL_LINKS>;
        setSocialLinks({
          instagramUrl:
            typeof data.instagramUrl === "string" && data.instagramUrl.trim()
              ? data.instagramUrl.trim()
              : DEFAULT_SOCIAL_LINKS.instagramUrl,
          instagramHandle:
            typeof data.instagramHandle === "string" && data.instagramHandle.trim()
              ? data.instagramHandle.trim()
              : DEFAULT_SOCIAL_LINKS.instagramHandle,
          youtubeUrl:
            typeof data.youtubeUrl === "string" && data.youtubeUrl.trim()
              ? data.youtubeUrl.trim()
              : DEFAULT_SOCIAL_LINKS.youtubeUrl,
          facebookUrl:
            typeof data.facebookUrl === "string" && data.facebookUrl.trim()
              ? data.facebookUrl.trim()
              : DEFAULT_SOCIAL_LINKS.facebookUrl,
        });
      },
      () => {
        // Ignore and keep fallback defaults
      }
    );

    return () => {
      unsubCats();
      unsubSocial();
    };
  }, []);

  useEffect(() => {
    const updateClock = () => {
      try {
        const formatted = new Intl.DateTimeFormat("en-IN", {
          timeZone,
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        }).format(new Date());
        setClock(formatted);
      } catch {
        setClock("");
      }
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, [timeZone]);

  const tearPath = useMemo(() => buildTearPath(seed), [seed]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(email).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = subEmail.trim();
    if (!clean || !clean.includes("@")) return;
    setSubState("saving");
    try {
      await addDoc(collection(db, "subscribers"), {
        email: clean,
        feedback: feedback.trim() || null,
        createdAt: serverTimestamp(),
      });
      setSubEmail("");
      setFeedback("");
      setSubState("done");
    } catch {
      setSubState("error");
    }
  };

  const shopLinks = [
    { slug: "diwali-ka-dhamaka", label: "Diwali Ka Dhamaka", href: "/diwali-ka-dhamaka" },
    { slug: "fashion-wear", label: "Fashion Wear", href: "/fashion-wear" },
    { slug: "electronics", label: "Electronics", href: "/electronics" },
    { slug: "new-launch", label: "New Launch", href: "/new-launch" },
  ].filter(
    (item) =>
      !hiddenSlugs.has(item.slug) &&
      (FIREWORKS_BOOKING_ENABLED || !isFireworksCategory(item.slug))
  );

  const followLinks = [
    { label: "Help Center", href: "/help" },
    { label: "Contact", href: "/contact" },
    { label: "About", href: "/about" },
  ];

  const showFeedbackBox = subEmail.trim().length > 0;
  const marqueeItems = [...BRAND_LOGOS, ...BRAND_LOGOS, ...BRAND_LOGOS, ...BRAND_LOGOS];

  return (
    <footer
      ref={ref}
      className="relative w-full overflow-x-clip"
      style={{ backgroundColor: sheet, color: sheetInk }}
    >
      <div className="relative flex min-h-[620px] w-full flex-col justify-between">
        {/* Top Pushpin Row */}
        <div className="relative flex w-full items-center justify-center px-5 pt-6 sm:px-10 md:px-14">

          <motion.div
            initial={{ y: -28, opacity: 0 }}
            animate={inView ? { y: 0, opacity: 1 } : {}}
            transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.1 }}
            className="flex flex-col items-center"
          >
            <svg
              viewBox="0 0 40 48"
              fill="none"
              className="h-10 w-9"
              aria-hidden="true"
            >
              <motion.circle
                cx="20"
                cy="9"
                r="5"
                stroke="currentColor"
                strokeWidth="2"
                strokeDasharray="34"
                initial={{ strokeDashoffset: 34 }}
                animate={inView ? { strokeDashoffset: 0 } : {}}
                transition={{ duration: 0.6, delay: 0.25 }}
              />
              <motion.path
                d="M14 17v22h14"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="40"
                initial={{ strokeDashoffset: 40 }}
                animate={inView ? { strokeDashoffset: 0 } : {}}
                transition={{ duration: 0.8, delay: 0.35 }}
              />
            </svg>
          </motion.div>

          <div className="hidden items-center gap-2 rounded-full border border-current/20 px-3.5 py-1.5 text-[11px] font-semibold tracking-wide sm:inline-flex sm:absolute sm:right-10 md:right-14">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>shipping across India · AP &amp; Telangana</span>
          </div>
        </div>

        {/* Middle Contact, Feedback & Links Grid */}
        <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-8 px-5 py-8 sm:px-10 md:grid-cols-12 md:items-center md:px-14">
          <div className="space-y-6 md:col-span-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-80">
                {mark}
              </p>
              <button
                type="button"
                onClick={handleCopy}
                className="mt-2 inline-flex cursor-pointer items-center gap-2.5 text-left text-lg font-bold tracking-tight underline decoration-current/30 underline-offset-4 hover:decoration-current sm:text-xl"
              >
                <span>{email}</span>
                <BrandSocialIcon
                  name={copied ? "check" : "copy"}
                  className="h-4 w-4 shrink-0"
                />
              </button>
              {copied && (
                <p className="mt-1 text-xs font-semibold">Copied to clipboard</p>
              )}
              <div className="mt-2.5 space-y-1 text-xs opacity-85">
                <p>
                  <a
                    href="tel:+918977627028"
                    className="font-semibold hover:underline"
                  >
                    +91 8977627028
                  </a>{" "}
                  · Customer Care
                </p>
                <p>
                  Operated by <strong>LENKA VENTURES</strong> · Proprietor: Lenka
                  Vardhan Sai
                </p>
                <p>
                  Operating Base: Visakhapatnam, Andhra Pradesh &amp; Hyderabad,
                  Telangana, India
                </p>
              </div>
            </div>

            <form onSubmit={handleSubscribe} className="max-w-sm space-y-2.5">
              <label className="block text-xs font-semibold tracking-wide opacity-85">
                share your email &amp; website feedback
              </label>
              <div className="flex items-center gap-2 rounded-full border border-[#472847] bg-[#2E1A2E]/60 p-1">
                <input
                  type="email"
                  required
                  value={subEmail}
                  onChange={(e) => {
                    setSubEmail(e.target.value);
                    if (subState !== "idle") setSubState("idle");
                  }}
                  placeholder="your@email"
                  className="w-full bg-transparent px-4 py-2 text-xs font-medium placeholder:text-current/60 focus:outline-none"
                />
                {!showFeedbackBox && (
                  <button
                    type="submit"
                    disabled={subState === "saving"}
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#472847] bg-[#2B0B3D] text-[#F8F6FA] transition-transform hover:scale-105"
                    aria-label="Send"
                  >
                    <BrandSocialIcon
                      name={subState === "done" ? "check" : "arrow"}
                      className="h-3.5 w-3.5"
                    />
                  </button>
                )}
              </div>

              {showFeedbackBox && (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Write your feedback or website experience (optional)..."
                    className="w-full rounded-2xl border border-[#472847] bg-[#2E1A2E]/60 px-4 py-2.5 text-xs font-medium placeholder:text-current/60 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={subState === "saving"}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] px-5 py-2 text-xs font-bold text-[#F8F6FA] transition hover:bg-[#3B1254] disabled:opacity-50"
                  >
                    <span>{subState === "saving" ? "Sending..." : "Send Feedback"}</span>
                    <BrandSocialIcon name="arrow" className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {subState === "done" && (
                <p className="text-[11px] font-semibold">
                  Thank you! Your email &amp; feedback have been sent.
                </p>
              )}
              {subState === "error" && (
                <p className="text-[11px] font-semibold">
                  Could not send right now. Please try again.
                </p>
              )}
            </form>
          </div>

          <div className="grid grid-cols-2 gap-8 md:col-span-7 md:pl-8">
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.2em] opacity-75">
                shop
              </p>
              <ul className="space-y-2 text-sm font-semibold">
                {shopLinks.map((item, idx) => (
                  <li
                    key={item.label}
                    className={idx >= 2 ? "hidden sm:block" : "block"}
                  >
                    <FooterLink href={item.href} className="hover:underline">
                      {item.label}
                    </FooterLink>
                  </li>
                ))}
              </ul>
              <FooterLink
                href="/shop"
                className="inline-flex items-center gap-1 pt-2 text-base font-extrabold tracking-tight hover:underline"
              >
                shop. <BrandSocialIcon name="arrow" className="h-3.5 w-3.5" />
              </FooterLink>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.2em] opacity-75">
                follow
              </p>
              <ul className="space-y-2 text-sm font-semibold">
                {followLinks.map((item) => (
                  <li key={item.label}>
                    <FooterLink href={item.href} className="hover:underline">
                      {item.label}
                    </FooterLink>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold">
                <FooterLink
                  href={socialLinks.instagramUrl}
                  ariaLabel="Instagram"
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <BrandSocialIcon name="ig" className="h-3.5 w-3.5" />
                  <span>Instagram</span>
                </FooterLink>
                <FooterLink
                  href={socialLinks.youtubeUrl}
                  ariaLabel="YouTube"
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <BrandSocialIcon name="youtube" className="h-3.5 w-3.5" />
                  <span>YouTube</span>
                </FooterLink>
                <FooterLink
                  href={socialLinks.facebookUrl}
                  ariaLabel="Facebook"
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <BrandSocialIcon name="facebook" className="h-3.5 w-3.5" />
                  <span>Facebook</span>
                </FooterLink>
              </div>

              <FooterLink
                href={`mailto:${email}`}
                className="inline-flex items-center gap-1 pt-1 text-base font-extrabold tracking-tight hover:underline"
              >
                talk. <BrandSocialIcon name="arrow" className="h-3.5 w-3.5" />
              </FooterLink>
            </div>
          </div>
        </div>

        {/* Torn Paper Card + 3D Brand Ecosystem Marquee + Credits */}
        <motion.div
          initial={{ y: 24, opacity: 0 }}
          animate={inView ? { y: 0, opacity: 1 } : {}}
          transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full"
        >
          <div
            className="pointer-events-none absolute -top-3 left-4 h-4 w-10 -rotate-3 opacity-35"
            style={{ backgroundColor: sheetInk }}
          />
          <div
            className="pointer-events-none absolute -top-3 right-4 h-4 w-10 rotate-3 opacity-35"
            style={{ backgroundColor: sheetInk }}
          />

          <svg
            viewBox="0 0 1440 32"
            preserveAspectRatio="none"
            className="block h-6 w-full sm:h-8"
            aria-hidden="true"
          >
            <path d={tearPath} fill={paper} />
          </svg>

          <div
            className="pb-20 pt-3 md:pb-8"
            style={{ backgroundColor: paper, color: paperInk }}
          >
            <div className="mx-auto max-w-7xl px-5 sm:px-10 md:px-14">
              <div className="flex flex-col justify-between gap-4 border-b border-current/15 pb-5 md:flex-row md:items-end">
                <div>
                  <p className="text-xs font-bold tracking-wide sm:text-sm">
                    {name}
                  </p>
                  <p className="mt-1 text-5xl font-black leading-none tracking-[-0.05em] sm:text-7xl md:text-8xl">
                    {brand}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                  {clock && (
                    <span className="rounded-full border border-current/20 px-3 py-1 font-mono">
                      {clock} {timeLabel}
                    </span>
                  )}
                  <FooterLink
                    href={socialLinks.instagramUrl}
                    className="rounded-full border border-current/20 px-3 py-1 hover:bg-black/15"
                  >
                    {socialLinks.instagramHandle}
                  </FooterLink>
                  <FooterLink
                    href="/help"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#472847] bg-[#2B0B3D] px-3.5 py-1 font-bold text-[#F8F6FA] hover:bg-[#3B1254]"
                  >
                    <BrandSocialIcon name="chat" className="h-3.5 w-3.5" />
                    help &amp; live chat
                  </FooterLink>
                </div>
              </div>
            </div>

            {/* 3D Auto-Moving Brand Ecosystem Strip (Clickable Logos) */}
            <div className="relative mt-6 w-full overflow-hidden py-3">
              <p className="mb-3 text-center text-[10px] font-bold uppercase tracking-[0.28em] opacity-80">
                LENKA VENTURES ECOSYSTEM · TAP ANY LOGO FOR DETAILS
              </p>

              <div
                className="pointer-events-none absolute inset-y-0 left-0 z-10 w-14 sm:w-28"
                style={{
                  background: `linear-gradient(to right, ${paper} 15%, transparent)`,
                }}
              />
              <div
                className="pointer-events-none absolute inset-y-0 right-0 z-10 w-14 sm:w-28"
                style={{
                  background: `linear-gradient(to left, ${paper} 15%, transparent)`,
                }}
              />

              <div style={{ perspective: "1000px" }}>
                <motion.div
                  className="flex w-max items-center gap-5 py-2 sm:gap-7"
                  animate={{ x: ["0%", "-50%"] }}
                  transition={{
                    repeat: Infinity,
                    ease: "linear",
                    duration: 24,
                  }}
                >
                  {marqueeItems.map((logo, idx) => (
                    <Link
                      key={`${logo.name}-${idx}`}
                      href={logo.href}
                      aria-label={`Explore ${logo.name}`}
                      className="shrink-0 cursor-pointer"
                    >
                      <motion.div
                        whileHover={{
                          rotateY: 0,
                          rotateX: 0,
                          scale: 1.07,
                          y: -4,
                        }}
                        whileTap={{ scale: 0.96 }}
                        style={{
                          transform: "rotateY(-10deg) rotateX(4deg)",
                          transformStyle: "preserve-3d",
                        }}
                        className={`group flex h-16 w-40 items-center justify-center rounded-2xl border-2 border-[#472847] p-2.5 shadow-[0_12px_28px_rgba(16,19,22,0.55)] transition-shadow hover:border-[#C4B8CC] hover:shadow-[0_14px_34px_rgba(43,11,61,0.65)] sm:h-20 sm:w-48 ${
                          logo.darkBg ? "bg-[#101316]" : "bg-[#F8F6FA]"
                        }`}
                      >
                        <img
                          src={logo.src}
                          alt={logo.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                        />
                      </motion.div>
                    </Link>
                  ))}
                </motion.div>
              </div>
            </div>

            {/* Grievance Officer Notice */}
            <div className="mx-auto mt-4 max-w-7xl border-t border-current/15 px-5 pt-3 text-[11px] leading-relaxed opacity-85 sm:px-10 md:px-14">
              <p>
                <strong>Grievance Officer:</strong> Lenka Vardhan Sai (Founder
                &amp; Grievance Officer) ·{" "}
                <a
                  href="mailto:lenkaventures26@gmail.com"
                  className="hover:underline"
                >
                  lenkaventures26@gmail.com
                </a>{" "}
                ·{" "}
                <a href="tel:+918977627028" className="hover:underline">
                  +91 8977627028
                </a>{" "}
                · Complaints acknowledged within 48 hours and resolved within 1
                month (under the Consumer Protection (E-Commerce) Rules, 2020).
              </p>
            </div>

            {/* Bottom Credits & Legal */}
            <div className="mx-auto mt-3 flex max-w-7xl flex-col items-start justify-between gap-2 px-5 text-[11px] font-medium opacity-90 sm:flex-row sm:items-center sm:px-10 md:px-14">
              <span>{copyright}</span>
              <div className="flex flex-col sm:items-center">
                <span className="font-bold tracking-wide">
                  Designed &amp; Developed by LENKA DESIGN STUDIO
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] opacity-80">
                  Powered by LENKA VENTURES
                </span>
              </div>
              <div className="flex items-center gap-4">
                <Link href="/privacy" className="hover:underline">
                  privacy
                </Link>
                <Link href="/terms" className="hover:underline">
                  terms
                </Link>
                <Link href="/help" className="hover:underline">
                  help
                </Link>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </footer>
  );
}
