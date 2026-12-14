"use client";

import { usePathname } from "next/navigation";
import { PushpinTearFooter } from "@/components/ui/pushpin-tear-footer";

const FOOTER_PATHS = ["/", "/about", "/contact", "/privacy", "/terms"];

export const ConditionalFooter = () => {
  const pathname = usePathname() || "/";
  if (!FOOTER_PATHS.includes(pathname)) return null;

  return (
    <PushpinTearFooter
      sheet="#101316"
      paper="#2E1A2E"
      sheetInk="#F8F6FA"
      paperInk="#F8F6FA"
    />
  );
};

export default ConditionalFooter;
