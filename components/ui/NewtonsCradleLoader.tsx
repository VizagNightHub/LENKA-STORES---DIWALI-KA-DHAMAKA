/*
From Uiverse.io by dovatgabriel - https://uiverse.io/dovatgabriel/jolly-kangaroo-36
MIT License, Copyright (c) dovatgabriel (Gabriel)
*/
"use client";

export function NewtonsCradleLoader({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-8">
      <div className="lenka-cradle" role="status" aria-label={label || "Loading"}>
        <div className="lenka-cradle__dot" />
        <div className="lenka-cradle__dot" />
        <div className="lenka-cradle__dot" />
        <div className="lenka-cradle__dot" />
      </div>
      {label && (
        <p className="text-xs font-semibold tracking-wider text-[#C4B8CC]">
          {label}
        </p>
      )}
    </div>
  );
}
