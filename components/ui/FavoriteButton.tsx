/*
From Uiverse.io by barisdogansutcu - https://uiverse.io/barisdogansutcu/smart-panda-14
MIT License, Copyright (c) barisdogansutcu (Barış Doğan Sütçü)
*/
"use client";

import { useEffect, useId, useState } from "react";
import {
  readWishlist,
  toggleWishlistStorage,
} from "@/components/product/ProductQuickViewModal";

export function FavoriteButton({
  productId,
  compact = false,
}: {
  productId: string;
  compact?: boolean;
}) {
  const inputId = useId();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const sync = () => setChecked(readWishlist().includes(productId));
    sync();
    window.addEventListener("lenka-wishlist-updated", sync);
    return () => window.removeEventListener("lenka-wishlist-updated", sync);
  }, [productId]);

  const handleChange = () => {
    const next = toggleWishlistStorage(productId);
    setChecked(next.includes(productId));
  };

  return (
    <div className="inline-block">
      <input
        type="checkbox"
        id={inputId}
        name={`favorite-${productId}`}
        value="favorite-button"
        checked={checked}
        onChange={handleChange}
        className="lenka-fav-input"
      />
      <label
        htmlFor={inputId}
        className={`lenka-fav-label ${compact ? "!gap-1.5 !px-2.5 !py-1.5 !text-[11px]" : ""}`}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width={compact ? 16 : 20}
          height={compact ? 16 : 20}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0"
        >
          <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
        </svg>
        <div className="lenka-fav-action">
          <span className="lenka-fav-option-1">
            {compact ? "Save" : "Add to Favorites"}
          </span>
          <span className="lenka-fav-option-2">
            {compact ? "Saved" : "Added to Favorites"}
          </span>
        </div>
      </label>
    </div>
  );
}
