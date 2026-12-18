import { NextResponse } from "next/server";
import {
  GANI_CONFIG,
  getISTClock,
  getUpcomingFestivals,
} from "@/lib/gani/config";

interface HeartbeatStatus {
  lastAdminSeenAtMs: number;
  lastReminderSentAtMs: number;
  pendingUtrCount: number;
  lowStockCount: number;
}

async function sendBossAlert(title: string, message: string): Promise<boolean> {
  const topic = process.env.GANI_NTFY_TOPIC;
  if (!topic) return false;

  const clickUrl =
    process.env.NEXT_PUBLIC_SITE_URL
      ? `${process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/lenka-ops-d27`
      : "https://lenka-stores-diwali-ka-dhamaka.vercel.app/lenka-ops-d27";

  const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
    method: "POST",
    headers: {
      Title: title,
      Priority: "high",
      Tags: "robot,bell",
      Click: clickUrl,
    },
    body: message,
  });
  return res.ok;
}

// POST: Called hourly by cron-job.org or Admin client sync
export async function POST(req: Request) {
  try {
    const expectedSecret = process.env.GANI_CRON_SECRET;
    if (expectedSecret) {
      const provided = req.headers.get("x-gani-secret") || "";
      if (provided !== expectedSecret) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const ist = getISTClock();

    // Respect Boss sleep hours (11:00 PM - 7:00 AM IST)
    if (ist.isQuietHours) {
      return NextResponse.json({
        sent: false,
        reason: "quiet_hours_ist",
        istTime: ist.formattedTime,
      });
    }

    const body = (await req.json().catch(() => ({}))) as Partial<HeartbeatStatus>;
    const now = Date.now();
    const lastSeen = Number(body.lastAdminSeenAtMs || 0);
    const lastSent = Number(body.lastReminderSentAtMs || 0);
    const pendingUtr = Number(body.pendingUtrCount || 0);
    const lowStock = Number(body.lowStockCount || 0);

    const hoursSinceSeen = lastSeen > 0 ? (now - lastSeen) / (1000 * 60 * 60) : 0;
    const hoursSinceSent = lastSent > 0 ? (now - lastSent) / (1000 * 60 * 60) : 999;

    // Rule: Silent for first 3 hours; after 3h remind every 1 hour
    if (hoursSinceSeen < GANI_CONFIG.inactivityReminderHours) {
      return NextResponse.json({
        sent: false,
        reason: "within_3h_grace_window",
        hoursSinceSeen: Number(hoursSinceSeen.toFixed(2)),
      });
    }

    if (hoursSinceSent < GANI_CONFIG.repeatReminderHours) {
      return NextResponse.json({
        sent: false,
        reason: "cooldown_1h_active",
        hoursSinceSent: Number(hoursSinceSent.toFixed(2)),
      });
    }

    const upcoming = getUpcomingFestivals(new Date(), 35);
    const festLine =
      upcoming.length > 0
        ? `\nUpcoming (${upcoming[0].daysAway}d): ${upcoming[0].name}`
        : "";

    const msg =
      `Boss ${GANI_CONFIG.bossName}, last ${Math.floor(
        hoursSinceSeen
      )} hrs nunchi Admin Panel check cheyaledhu.\n` +
      `Pending UTRs: ${pendingUtr} | Low Stock (<3): ${lowStock}` +
      festLine +
      `\nTap chesi dashboard open cheyandi.`;

    const sent = await sendBossAlert(
      `GANI Check-In (${ist.formattedTime} IST)`,
      msg
    );

    return NextResponse.json({
      sent,
      istDate: ist.formattedDate,
      istTime: ist.formattedTime,
      hoursSinceSeen: Number(hoursSinceSeen.toFixed(2)),
      nextReminderInHours: GANI_CONFIG.repeatReminderHours,
    });
  } catch (err) {
    console.error("GANI heartbeat error:", err);
    return NextResponse.json(
      { error: "Heartbeat check failed." },
      { status: 500 }
    );
  }
}

// GET: Simple health check for live IST clock & upcoming festivals
export async function GET() {
  const ist = getISTClock();
  return NextResponse.json({
    agent: GANI_CONFIG.name,
    boss: GANI_CONFIG.bossName,
    istDate: ist.formattedDate,
    istTime: ist.formattedTime,
    isQuietHours: ist.isQuietHours,
    upcomingFestivals: getUpcomingFestivals(new Date(), 45),
  });
}
