"use client";

import { collection, onSnapshot } from "firebase/firestore";
import { Eye, ShoppingBag, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";

interface ActiveSession {
  id: string;
  page?: string;
  device?: string;
  lastSeenMs?: number;
}

interface AdminStatsProps {
  showOrderStats: boolean;
  totalOrders: number;
  paidCount: number;
  completedCount: number;
  collectedCash: number;
  pendingCash: number;
}

export const AdminStats = ({
  showOrderStats,
  totalOrders,
  paidCount,
  completedCount,
  collectedCash,
  pendingCash,
}: AdminStatsProps) => {
  const [visitors, setVisitors] = useState(0);
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [showLiveList, setShowLiveList] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsubStats = onSnapshot(collection(db, "stats"), (snap) => {
      let total = 0;
      snap.docs.forEach((d) => {
        if (d.id === "visitors" || d.id.startsWith("visitors_shard_")) {
          const data = d.data();
          if (typeof data.count === "number") total += data.count;
        }
      });
      setVisitors(total);
    });

    const unsubSessions = onSnapshot(
      collection(db, "active_sessions"),
      (snap) => {
        setActiveSessions(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ActiveSession, "id">),
          }))
        );
      }
    );

    return () => {
      unsubStats();
      unsubSessions();
    };
  }, []);

  const liveNow = activeSessions
    .filter((s) => s.lastSeenMs && nowMs - s.lastSeenMs <= 120_000)
    .sort((a, b) => (b.lastSeenMs || 0) - (a.lastSeenMs || 0));

  const paddedLive = String(liveNow.length).padStart(3, "0").split("");

  return (
    <>
      <div
        className={`mt-4 grid gap-3 sm:mt-6 sm:gap-4 ${
          showOrderStats ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4" : "max-w-sm"
        }`}
      >
        <button
          type="button"
          onClick={() => setShowLiveList((v) => !v)}
          className="cursor-pointer rounded-2xl border border-emerald-500/40 bg-[var(--admin-surface)] p-4 text-left transition hover:border-emerald-400 sm:p-5"
        >
          <div className="flex items-center justify-between text-xs text-[var(--admin-muted)]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
              <span className="h-2 w-2 animate-ping rounded-full bg-emerald-500" />
              Live Users Now
            </span>
            <Users className="h-4 w-4 text-emerald-500" />
          </div>

          <div className="mt-3 flex items-center gap-1.5">
            {paddedLive.map((digit, i) => (
              <span
                key={i}
                className="flex h-10 w-8 items-center justify-center rounded-lg border border-emerald-500/35 bg-[var(--admin-surface-2)] font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400"
              >
                {digit}
              </span>
            ))}
            <span className="ml-2 text-[11px] font-medium text-[var(--admin-muted)]">
              online
            </span>
          </div>

          <p className="mt-2 text-[11px] text-[var(--admin-muted)]">
            {showLiveList
              ? "Click to hide live list"
              : "Click to view active users"}
          </p>
        </button>

        {showOrderStats && (
          <>
            <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs text-[var(--admin-muted)]">
                <span>Total Website Visitors</span>
                <Eye className="h-4 w-4 text-sky-500" />
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-[var(--admin-text)]">
                {visitors.toLocaleString("en-IN")}
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)] p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs text-[var(--admin-muted)]">
                <span>Total Ordered Members</span>
                <ShoppingBag className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-[var(--admin-text)]">
                {totalOrders}
              </p>
              <p className="mt-1 text-xs text-[var(--admin-muted)]">
                {paidCount} Confirmed • {completedCount} Completed
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-500/30 bg-[var(--admin-surface)] p-4 sm:p-5">
              <div className="flex items-center justify-between text-xs text-[var(--admin-muted)]">
                <span>Total Collected Cash</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  ₹
                </span>
              </div>
              <p className="mt-3 font-mono text-3xl font-bold text-emerald-600 dark:text-emerald-400">
                ₹{collectedCash.toLocaleString("en-IN")}
              </p>
              <p className="mt-1 text-xs text-[var(--admin-muted)]">
                Pending Verification: ₹{pendingCash.toLocaleString("en-IN")}
              </p>
            </div>
          </>
        )}
      </div>

      {showLiveList && (
        <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-[var(--admin-surface)] p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--admin-text)]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              Active Live Users ({liveNow.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowLiveList(false)}
              className="cursor-pointer text-xs text-[var(--admin-muted)] hover:text-[var(--admin-text)]"
            >
              Close
            </button>
          </div>
          {liveNow.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--admin-muted)]">
              No customers currently browsing right this second.
            </p>
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {liveNow.map((s, idx) => {
                const secAgo = Math.max(
                  0,
                  Math.round((nowMs - (s.lastSeenMs || nowMs)) / 1000)
                );
                return (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--admin-border)] bg-[var(--admin-surface-2)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--admin-text)]">
                        Client #{idx + 1} • {s.device || "Web"}
                      </p>
                      <p className="truncate font-mono text-[11px] text-[var(--admin-muted)]">
                        {s.page || "/"}
                      </p>
                    </div>
                    <span className="ml-2 shrink-0 text-[11px] text-emerald-600 dark:text-emerald-400">
                      {secAgo < 10 ? "Active now" : `${secAgo}s ago`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default AdminStats;
