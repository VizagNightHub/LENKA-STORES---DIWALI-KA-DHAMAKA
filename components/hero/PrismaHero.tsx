"use client";

import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AdLink,
  AdPicture,
  useStorefrontAds,
} from "@/components/ads/StorefrontAdsProvider";
import { GlobalSearchBar } from "@/components/search/GlobalSearchBar";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { ShareMenuButton } from "@/components/ui/ShareMenuButton";
import { resolveAdHref, trackAdViewOncePerSession } from "@/lib/ads";
import { auth, db } from "@/lib/firebase";
import { WordsPullUp } from "./WordsPullUp";

export const PrismaHero = () => {
  const { mounted, liveAds, copiedId, copyCoupon } = useStorefrontAds();
  const [slideIdx, setSlideIdx] = useState(0);
  const [profilePhoto, setProfilePhoto] = useState<string>("");
  const [profileName, setProfileName] = useState<string>("");
  const [loadVideo, setLoadVideo] = useState(false);

  const banners = useMemo(
    () => liveAds.filter((a) => a.format === "HERO_BANNER"),
    [liveAds]
  );

  useEffect(() => {
    const videoTimer = setTimeout(() => setLoadVideo(true), 900);

    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      if (u && u.email?.endsWith("@users.lenkastore.in")) {
        const snap = await getDoc(doc(db, "customers", u.uid));
        if (snap.exists()) {
          setProfilePhoto(snap.data().photo || "");
          setProfileName(snap.data().name || "Profile");
        }
      } else {
        setProfilePhoto("");
        setProfileName("");
      }
    });

    return () => {
      clearTimeout(videoTimer);
      unsubAuth();
    };
  }, []);

  useEffect(() => {
    if (banners.length <= 1) return;
    const t = setInterval(
      () => setSlideIdx((i) => (i + 1) % banners.length),
      4500
    );
    return () => clearInterval(t);
  }, [banners.length]);

  const currentBanner = banners[slideIdx % Math.max(1, banners.length)];

  useEffect(() => {
    if (!mounted || !currentBanner) return;
    trackAdViewOncePerSession(currentBanner.id);
  }, [mounted, currentBanner]);

  const scrollToCategories = () => {
    const el = document.getElementById("categories");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <section className="w-full bg-[#101316] p-2 sm:p-3">
      {/* Top Bar: ABOVE the Video */}
      <header className="relative z-40 flex items-center justify-between gap-2 px-1 py-2 sm:px-3">
        <LenkaLogo compact />

        <div className="relative z-40 flex items-center gap-2">
          <GlobalSearchBar />
          <Link
            href="/account"
            aria-label={profileName ? `${profileName} (My Account)` : "Login or My Account"}
            title={profileName ? `${profileName} (My Account)` : "Login / My Account"}
            className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[#472847] bg-[#101316] text-[#F8F6FA] shadow-md transition hover:scale-105 hover:border-[#C4B8CC] sm:h-11 sm:w-11"
          >
            {profilePhoto ? (
              <img
                src={profilePhoto}
                alt={profileName || "Profile"}
                className="h-full w-full object-cover"
              />
            ) : (
              <UserIcon className="h-5 w-5" />
            )}
          </Link>
          <ShareMenuButton />
        </div>
      </header>

      {/* P1: Clean Video Hero (Deferred 900ms so LCP paints fast) */}
      <div className="relative z-10 mt-1.5 aspect-video max-h-[58vh] w-full overflow-hidden rounded-2xl border border-[#2E1A2E] bg-gradient-to-br from-[#101316] via-[#1C1222] to-[#101316] shadow-[0_10px_32px_rgba(0,0,0,0.45)] md:rounded-[2rem]">
        {loadVideo && (
          <video
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover"
          >
            <source src="/hero.mp4.mp4" type="video/mp4" />
          </video>
        )}
      </div>

      {/* Brand Title & CTA: BELOW the Video */}
      <div className="relative z-10 px-2 pb-2 pt-3 sm:px-4 md:pt-4">
        <div className="grid grid-cols-12 items-center gap-3 sm:gap-4">
          <div className="col-span-12 lg:col-span-8">
            <h1
              className="font-medium leading-[0.9] tracking-[-0.06em] text-[10vw] sm:text-[8vw] md:text-[6.2vw] lg:text-[5vw]"
              style={{ color: "#F8F6FA" }}
            >
              <WordsPullUp text="LENKA STORES" />
            </h1>
          </div>

          <div className="col-span-12 flex items-center justify-end lg:col-span-4">
            <motion.button
              type="button"
              onClick={scrollToCategories}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              className="group inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] py-1 pl-4 pr-1 text-xs font-bold tracking-wide text-[#F8F6FA] shadow-lg transition-all hover:bg-[#3B1254] sm:py-1.5 sm:pl-5 sm:pr-1.5 sm:text-sm"
            >
              GO AND GRAB IT
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F8F6FA] text-[#2B0B3D] sm:h-9 sm:w-9">
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  className="h-3.5 w-3.5"
                  aria-hidden="true"
                >
                  <path
                    d="M8 2.5v10m0 0-4-4m4 4 4-4"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="square"
                  />
                </svg>
              </span>
            </motion.button>
          </div>
        </div>
      </div>

      {/* P2: Front-End Main Hero Banners */}
      {currentBanner && (
        <div className="relative mt-2.5 overflow-hidden rounded-2xl border border-[#472847] bg-[#241624] shadow-[0_12px_32px_rgba(0,0,0,0.45)] md:mt-3 md:rounded-3xl">
          <div className="grid items-center md:grid-cols-12">
            {currentBanner.image && (
              <div className="relative h-44 w-full overflow-hidden bg-[#101316] sm:h-56 md:col-span-5 md:h-64">
                <AdPicture
                  desktopSrc={currentBanner.image}
                  mobileSrc={currentBanner.mobileImage}
                  alt={currentBanner.title || "Featured Banner"}
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            <div
              className={`flex flex-col justify-between gap-3 p-4 sm:p-6 ${
                currentBanner.image ? "md:col-span-7" : "md:col-span-12"
              }`}
            >
              <div>
                {currentBanner.badge && (
                  <span className="mb-2 inline-flex items-center gap-1 rounded-full border border-[#F5B731]/40 bg-[#F5B731]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F5B731]">
                    <Sparkles className="h-2.5 w-2.5" />
                    {currentBanner.badge}
                  </span>
                )}
                {currentBanner.title && (
                  <h2 className="text-lg font-bold text-[#F8F6FA] sm:text-2xl">
                    {currentBanner.title}
                  </h2>
                )}
                {currentBanner.subtitle && (
                  <p className="mt-1 text-xs leading-relaxed text-[#C4B8CC] sm:text-sm">
                    {currentBanner.subtitle}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {(() => {
                    const href = resolveAdHref(currentBanner);
                    if (!href) {
                      return (
                        <span className="text-[11px] font-semibold uppercase tracking-widest text-[#C4B8CC]">
                          LENKA STORES FEATURED
                        </span>
                      );
                    }
                    return (
                      <AdLink
                        ad={currentBanner}
                        href={href}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#F5B731] px-5 py-2 text-xs font-bold text-[#101316] transition hover:brightness-110"
                      >
                        {currentBanner.ctaLabel || "Explore Offer"}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </AdLink>
                    );
                  })()}

                  {currentBanner.couponCode && (
                    <button
                      type="button"
                      onClick={() =>
                        copyCoupon(currentBanner.id, currentBanner.couponCode!)
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#F5B731]/50 bg-[#101316] px-3.5 py-2 font-mono text-xs font-bold text-[#F5B731] transition hover:bg-[#2E1A2E]"
                    >
                      {copiedId === currentBanner.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#10B981]" />
                          <span className="text-[#10B981]">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          {currentBanner.couponCode}
                        </>
                      )}
                    </button>
                  )}
                </div>

                {banners.length > 1 && (
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1.5">
                      {banners.map((b, i) => (
                        <button
                          key={b.id}
                          type="button"
                          aria-label={`View banner ${i + 1}`}
                          onClick={() => setSlideIdx(i)}
                          className={`h-1.5 cursor-pointer rounded-full transition-all ${
                            i === slideIdx % banners.length
                              ? "w-5 bg-[#F5B731]"
                              : "w-1.5 bg-[#101316]/80"
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Previous banner"
                      onClick={() =>
                        setSlideIdx(
                          (i) => (i - 1 + banners.length) % banners.length
                        )
                      }
                      className="cursor-pointer rounded-full border border-[#472847] bg-[#101316]/80 p-1 text-[#C4B8CC] transition hover:border-[#F5B731] hover:text-[#F8F6FA]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next banner"
                      onClick={() =>
                        setSlideIdx((i) => (i + 1) % banners.length)
                      }
                      className="cursor-pointer rounded-full border border-[#472847] bg-[#101316]/80 p-1 text-[#C4B8CC] transition hover:border-[#F5B731] hover:text-[#F8F6FA]"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
