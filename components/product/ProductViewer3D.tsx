"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface ProductViewer3DProps {
  images: string[];
  alt: string;
  accent?: string;
}

export const ProductViewer3D = ({
  images,
  alt,
  accent = "#FFD54A",
}: ProductViewer3DProps) => {
  const safeImages = images.length > 0 ? images : ["/images/diwali.png"];
  const [activeIndex, setActiveIndex] = useState(0);
  const startXRef = useRef<number | null>(null);
  const [dragOffset, setDragOffset] = useState(0);

  useEffect(() => {
    if (activeIndex >= safeImages.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, safeImages.length]);

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + safeImages.length) % safeImages.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % safeImages.length);
  };

  const handleStart = (clientX: number) => {
    if (safeImages.length <= 1) return;
    startXRef.current = clientX;
    setDragOffset(0);
  };

  const handleMove = (clientX: number) => {
    if (startXRef.current === null || safeImages.length <= 1) return;
    const dx = clientX - startXRef.current;
    // Soft bounded visual follow while swiping
    setDragOffset(Math.max(-90, Math.min(90, dx * 0.45)));
  };

  const handleEnd = (clientX: number) => {
    if (startXRef.current === null || safeImages.length <= 1) return;
    const dx = clientX - startXRef.current;
    startXRef.current = null;
    setDragOffset(0);
    if (dx <= -45) {
      goNext();
    } else if (dx >= 45) {
      goPrev();
    }
  };

  return (
    <div className="w-full">
      {/* Clean Full-Frame Swipeable Image Gallery (no cropping, no fake 3D tilt) */}
      <div
        onTouchStart={(e) => handleStart(e.touches[0].clientX)}
        onTouchMove={(e) => handleMove(e.touches[0].clientX)}
        onTouchEnd={(e) => handleEnd(e.changedTouches[0].clientX)}
        onPointerDown={(e) => {
          if (e.pointerType === "touch") return;
          handleStart(e.clientX);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "touch") return;
          handleMove(e.clientX);
        }}
        onPointerUp={(e) => {
          if (e.pointerType === "touch") return;
          handleEnd(e.clientX);
        }}
        onPointerLeave={() => {
          startXRef.current = null;
          setDragOffset(0);
        }}
        className={`relative aspect-square w-full touch-pan-y select-none overflow-hidden rounded-2xl border border-white/10 bg-[#101316] sm:aspect-[4/3] ${
          safeImages.length > 1 ? "cursor-grab active:cursor-grabbing" : ""
        }`}
      >
        <div
          className="flex h-full w-full items-center justify-center p-2 transition-transform ease-out"
          style={{
            transform: `translateX(${dragOffset}px)`,
            transitionDuration: dragOffset === 0 ? "260ms" : "0ms",
          }}
        >
          <img
            src={safeImages[activeIndex]}
            alt={`${alt} ${activeIndex + 1}`}
            draggable={false}
            className="max-h-full max-w-full rounded-lg object-contain"
          />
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
              className="absolute left-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-sm transition hover:bg-black/80"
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
              className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-sm transition hover:bg-black/80"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <span
              className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full border border-white/15 bg-black/65 px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-sm"
              style={{ color: accent }}
            >
              {activeIndex + 1} / {safeImages.length}
            </span>
          </>
        )}
      </div>

      {/* Angle / Photo Thumbnails (click any image directly) */}
      {safeImages.length > 1 && (
        <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1">
          {safeImages.map((src, i) => (
            <button
              key={`${src}-${i}`}
              type="button"
              onClick={() => setActiveIndex(i)}
              className={`h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-lg border bg-[#101316] p-0.5 transition-all ${
                activeIndex === i
                  ? "border-[#FFD54A] ring-1 ring-[#FFD54A]"
                  : "border-white/15 opacity-65 hover:opacity-100"
              }`}
            >
              <img
                src={src}
                alt={`${alt} view ${i + 1}`}
                className="h-full w-full rounded object-contain"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
