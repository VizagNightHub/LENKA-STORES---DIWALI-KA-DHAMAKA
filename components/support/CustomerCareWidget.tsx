"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare } from "lucide-react";

const ALLOWED_PREFIXES = [
  "/checkout",
  "/about",
  "/contact",
  "/track-order",
  "/terms",
  "/privacy",
];

export function CustomerCareWidget() {
  const pathname = usePathname() || "";
  const shouldShow = ALLOWED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  if (!shouldShow) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40">
      <Link
        href="/help"
        className="inline-flex items-center gap-2 rounded-full bg-[#2E1A2E]/95 border border-amber-400/50 text-[#F8F6FA] px-3.5 py-2 text-xs font-semibold shadow-xl hover:bg-[#3B1254] hover:border-amber-300 transition backdrop-blur-md"
      >
        <MessageSquare className="w-3.5 h-3.5 text-amber-300" />
        <span>Help &amp; Live Chat</span>
      </Link>
    </div>
  );
}
