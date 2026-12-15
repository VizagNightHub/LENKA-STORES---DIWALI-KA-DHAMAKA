import { ArrowLeft, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { LenkaLogo } from "@/components/ui/LenkaLogo";
import { NotFoundFace } from "@/components/ui/NotFoundFace";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#101316] px-4 py-12 text-[#F8F6FA]">
      <div className="mb-8">
        <Link href="/" aria-label="LENKA STORES Home">
          <LenkaLogo />
        </Link>
      </div>

      <div className="w-full max-w-md rounded-3xl border-2 border-[#472847] bg-[#2E1A2E] p-6 text-center shadow-2xl sm:p-10">
        <NotFoundFace />

        <p className="mt-4 text-xs font-bold tracking-[0.25em] text-[#C4B8CC] uppercase">
          Error 404
        </p>
        <h1 className="mt-2 text-2xl font-extrabold text-[#F8F6FA] sm:text-3xl">
          Page Not Found
        </h1>
        <p className="mt-2 text-sm text-[#D8CEE0]">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#2B0B3D] px-6 py-3 text-sm font-bold text-[#F8F6FA] shadow-lg transition hover:bg-[#3B1254]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <Link
            href="/shop"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#472847] bg-[#101316] px-6 py-3 text-sm font-semibold text-[#F8F6FA] transition hover:border-[#C4B8CC]"
          >
            <ShoppingBag className="h-4 w-4" />
            Browse Shop
          </Link>
        </div>
      </div>
    </main>
  );
}
