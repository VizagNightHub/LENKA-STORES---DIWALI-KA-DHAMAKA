/*
From Uiverse.io by barisdogansutcu - https://uiverse.io/barisdogansutcu/smart-panda-14
MIT License, Copyright (c) barisdogansutcu (Barış Doğan Sütçü)
*/
"use client";

import { onAuthStateChanged } from "firebase/auth";
import { arrayRemove, arrayUnion, doc, updateDoc } from "firebase/firestore";
import { useEffect, useId, useState } from "react";
import { auth, db } from "@/lib/firebase";

function readCombinedWishlist(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const a = JSON.parse(localStorage.getItem("lenka_wishlist") || "[]");
    const b = JSON.parse(localStorage.getItem("lenka_wishlist_ids") || "[]");
    return Array.from(
      new Set([
        ...(Array.isArray(a) ? a : []),
        ...(Array.isArray(b) ? b : []),
      ])
    );
  } catch {
    return [];
  }
}

export function FavoriteButton({
  productId,
  compact = false,
}: {
  productId: string;
  compact?: boolean;
}) {
  const inputId = useId();
  const [checked, setChecked] = useState(false);
  const [customerUid, setCustomerUid] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setChecked(readCombinedWishlist().includes(productId));
    sync();
    window.addEventListener("lenka-wishlist-updated", sync);

    const unsub = onAuthStateChanged(auth, (u) => {
      if (u && u.email?.endsWith("@users.lenkastore.in")) {
        setCustomerUid(u.uid);
      } else {
        setCustomerUid(null);
      }
    });

    return () => {
      window.removeEventListener("lenka-wishlist-updated", sync);
      unsub();
    };
  }, [productId]);

  const handleChange = async () => {
    const current = readCombinedWishlist();
    const exists = current.includes(productId);
    const next = exists
      ? current.filter((id) => id !== productId)
      : [...current, productId];

    setChecked(!exists);

    try {
      localStorage.setItem("lenka_wishlist", JSON.stringify(next));
      localStorage.setItem("lenka_wishlist_ids", JSON.stringify(next));
      window.dispatchEvent(new Event("lenka-wishlist-updated"));
    } catch {
      // Ignore storage quota
    }

    if (customerUid) {
      try {
        await updateDoc(doc(db, "customers", customerUid), {
          wishlist: exists ? arrayRemove(productId) : arrayUnion(productId),
        });
      } catch {
        // Ignore network error
      }
    }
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
        className={`lenka-fav-label ${
          compact ? "!w-full !justify-center !gap-1.5 !px-2.5 !py-1.5 !text-[11px]" : ""
        }`}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width={compact ? 15 : 20}
          height={compact ? 15 : 20}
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
            {compact ? "Add to Favorites" : "Add to Favorites"}
          </span>
          <span className="lenka-fav-option-2">
            {compact ? "Added to Favorites" : "Added to Favorites"}
          </span>
        </div>
      </label>
    </div>
  );
}
