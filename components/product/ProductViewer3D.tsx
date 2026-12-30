"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";

interface ProductViewer3DProps {
  images: string[];
  alt: string;
  accent?: string;
  activeSlideIs3D?: boolean;
}

export const ProductViewer3D = ({
  images,
  alt,
  accent = "#FFD54A",
  activeSlideIs3D = false,
}: ProductViewer3DProps) => {
  const safeImages = images.length > 0 ? images : ["/images/diwali.png"];
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const thumbRowRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    startX: number;
    startScrollLeft: number;
  } | null>(null);

  const scrollToIndex = (index: number, behavior: ScrollBehavior = "smooth") => {
    const clamped = Math.max(0, Math.min(safeImages.length - 1, index));
    setActiveIndex(clamped);
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({
      left: clamped * el.clientWidth,
      behavior,
    });
  };

  useEffect(() => {
    if (activeIndex >= safeImages.length) {
      setActiveIndex(0);
      const el = scrollRef.current;
      if (el) {
        el.scrollTo({ left: 0, behavior: "auto" });
      }
    }
  }, [activeIndex, safeImages.length]);

  // Passive scroll listener throttled with requestAnimationFrame to keep 1/N badge and active thumbnail synced smoothly
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const handleScroll = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (!el || el.clientWidth <= 0) return;
        const nextIdx = Math.max(
          0,
          Math.min(
            safeImages.length - 1,
            Math.round(el.scrollLeft / el.clientWidth)
          )
        );
        setActiveIndex((prev) => (prev === nextIdx ? prev : nextIdx));
      });
    };

    el.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", handleScroll);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [safeImages.length]);

  // Gently keep the active gold-bordered thumbnail visible in the thumbnail strip
  useEffect(() => {
    const row = thumbRowRef.current;
    if (!row || row.scrollWidth <= row.clientWidth) return;
    const activeThumb = row.children[activeIndex] as HTMLElement | undefined;
    if (!activeThumb) return;
    const targetLeft =
      activeThumb.offsetLeft -
      row.clientWidth / 2 +
      activeThumb.offsetWidth / 2;
    row.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: "smooth",
    });
  }, [activeIndex]);

  const goPrev = () => {
    const prev = (activeIndex - 1 + safeImages.length) % safeImages.length;
    scrollToIndex(prev, "smooth");
  };

  const goNext = () => {
    const next = (activeIndex + 1) % safeImages.length;
    scrollToIndex(next, "smooth");
  };

  // Desktop mouse drag support (touch uses 100% native OS inertia scroll)
  const handleMousePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (
      e.pointerType === "touch" ||
      e.button !== 0 ||
      activeSlideIs3D ||
      safeImages.length <= 1
    ) {
      return;
    }
    const el = scrollRef.current;
    if (!el) return;
    dragStateRef.current = {
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
    setIsDragging(true);
  };

  const handleMousePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" || !dragStateRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    const dx = e.clientX - dragStateRef.current.startX;
    el.scrollLeft = dragStateRef.current.startScrollLeft - dx;
  };

  const finishMouseDrag = () => {
    if (!dragStateRef.current) return;
    const el = scrollRef.current;
    dragStateRef.current = null;
    setIsDragging(false);
    if (!el || el.clientWidth <= 0) return;
    const nearest = Math.max(
      0,
      Math.min(
        safeImages.length - 1,
        Math.round(el.scrollLeft / el.clientWidth)
      )
    );
    scrollToIndex(nearest, "smooth");
  };

  return (
    <div className="w-full">
      {/* Native Horizontal Swipe Carousel (real finger tracking, vertical scroll preserved) */}
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-white/10 bg-[#101316] sm:aspect-[4/3]">
        <div
          ref={scrollRef}
          onPointerDown={handleMousePointerDown}
          onPointerMove={handleMousePointerMove}
          onPointerUp={(e) => {
            if (e.pointerType === "touch") return;
            finishMouseDrag();
          }}
          onPointerCancel={(e) => {
            if (e.pointerType === "touch") return;
            finishMouseDrag();
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "touch") return;
            finishMouseDrag();
          }}
          className={`flex h-full w-full select-none overscroll-x-contain [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden ${
            activeSlideIs3D
              ? "overflow-x-hidden snap-none"
              : "overflow-x-auto snap-x snap-mandatory scroll-smooth touch-pan-x"
          } ${
            !activeSlideIs3D && safeImages.length > 1
              ? isDragging
                ? "cursor-grabbing"
                : "cursor-grab"
              : ""
          }`}
          style={{
            WebkitOverflowScrolling: "touch",
            touchAction: activeSlideIs3D ? "none" : "pan-y pan-x",
            ...(isDragging
              ? { scrollSnapType: "none", scrollBehavior: "auto" }
              : {}),
          }}
        >
          {safeImages.map((src, i) => (
            <div
              key={`${src}-${i}`}
              className="flex h-full w-full shrink-0 snap-center snap-always items-center justify-center p-2"
            >
              <img
                src={src}
                alt={`${alt} ${i + 1}`}
                draggable={false}
                loading={i === 0 ? "eager" : "lazy"}
                decoding="async"
                className="max-h-full max-w-full select-none rounded-lg object-contain"
              />
            </div>
          ))}
        </div>

        {/* Left / Right Controls (shown when 2+ images exist) */}
        {safeImages.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label="Previous image"
              className="absolute left-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-sm transition hover:bg-black/80"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label="Next image"
              className="absolute right-2.5 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-sm transition hover:bg-black/80"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <span
              className="pointer-events-none absolute bottom-2.5 left-2.5 z-10 rounded-full border border-white/15 bg-black/65 px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-sm"
              style={{ color: accent }}
            >
              {activeIndex + 1} / {safeImages.length}
            </span>
          </>
        )}
      </div>

      {/* Angle / Photo Thumbnails (click any image directly or swipe smoothly) */}
      {safeImages.length > 1 && (
        <div
          ref={thumbRowRef}
          className="mt-2.5 flex snap-x snap-proximity gap-2 overflow-x-auto scroll-smooth overscroll-x-contain pb-1 touch-pan-x [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          {safeImages.map((src, i) => (
            <button
              key={`${src}-${i}`}
              type="button"
              onClick={() => scrollToIndex(i, "smooth")}
              aria-label={`View image ${i + 1}`}
              aria-current={activeIndex === i ? "true" : undefined}
              className={`h-12 w-12 shrink-0 snap-start cursor-pointer overflow-hidden rounded-lg border bg-[#101316] p-0.5 transition-all ${
                activeIndex === i
                  ? "border-[#FFD54A] ring-1 ring-[#FFD54A]"
                  : "border-white/15 opacity-65 hover:opacity-100"
              }`}
            >
              <img
                src={src}
                alt={`${alt} view ${i + 1}`}
                draggable={false}
                className="h-full w-full rounded object-contain"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
