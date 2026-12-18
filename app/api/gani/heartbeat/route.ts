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

async function sendTelegramMessage(text: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_BOSS_CHAT_ID;
  if (!token || !chatId) return false;

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
    }),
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
        ? `\n🎉 <b>Upcoming (${upcoming[0].daysAway}d):</b> ${upcoming[0].name}`
        : "";

    const msg =
      `🤖 <b>GANI Check-In (${ist.formattedTime} IST)</b>\n\n` +
      `Boss ${GANI_CONFIG.bossName}, meeru last <b>${Math.floor(
        hoursSinceSeen
      )} hrs</b> nunchi Admin Panel check cheyaledhu.\n` +
      `• Pending UTRs: <b>${pendingUtr}</b>\n` +
      `• Low Stock (&lt;3): <b>${lowStock}</b>` +
      festLine +
      `\n\nFree ga unnappudu oka sari open cheyandi Boss!`;

    const sent = await sendTelegramMessage(msg);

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
