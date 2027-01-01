import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "My Account",
  description: "Manage your LENKA STORES orders, wishlist, and saved addresses.",
  alternates: {
    canonical: "/account",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
