/*
From Uiverse.io by yeisonordonez - https://uiverse.io/yeisonordonez/short-owl-85
MIT License, Copyright (c) yeisonordonez (Yeison Ordoñez)
*/
"use client";

export function DeliveryTruckAnimation({ caption }: { caption?: string }) {
  return (
    <div className="flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-[#472847] bg-[#EAE6F0] px-3 py-2 shadow-inner">
      <div className="flex h-[180px] w-full items-center justify-center overflow-hidden sm:h-[220px]">
        <div className="origin-center scale-[0.55] sm:scale-[0.72]">
          <div className="lenka-delivery-car-container">
            <div className="lenka-delivery-car">
              <div className="lenka-delivery-window" />
              <div className="lenka-delivery-cargo-details" />
              <div className="lenka-delivery-door" />
              <div className="lenka-delivery-lights" />
            </div>
            <div className="lenka-delivery-wheels" />
            <div className="lenka-delivery-wheels lenka-delivery-wheels2" />
            <div className="lenka-delivery-street" />
            <div className="lenka-delivery-post" />
          </div>
        </div>
      </div>
      {caption && (
        <p className="pb-2 text-center text-xs font-bold tracking-wide text-[#2B0B3D]">
          {caption}
        </p>
      )}
    </div>
  );
}
