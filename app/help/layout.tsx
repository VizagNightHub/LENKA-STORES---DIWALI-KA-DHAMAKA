import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Help Center & Live Support",
  description:
    "Get order help, prepaid UPI UTR verification support, return/claim guidance, and live chat assistance at LENKA STORES.",
  alternates: {
    canonical: "/help",
  },
};

export default function HelpLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
