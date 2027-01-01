import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Diwali Ka Dhamaka — Unavailable",
  description:
    "Fireworks and Diwali Ka Dhamaka bookings are currently unavailable pending legal clearance.",
  alternates: {
    canonical: "/diwali-ka-dhamaka",
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function DiwaliKaDhamakaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
