import { NewtonsCradleLoader } from "@/components/ui/NewtonsCradleLoader";

export default function GlobalLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#101316] px-4 text-[#F8F6FA]">
      <NewtonsCradleLoader label="Loading LENKA STORES..." />
    </main>
  );
}
