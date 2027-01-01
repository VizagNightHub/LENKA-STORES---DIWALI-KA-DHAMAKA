import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Operations Console",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminOpsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
