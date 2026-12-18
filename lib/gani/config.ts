export interface FestivalEvent {
  name: string;
  month: number; // 1-12
  day: number; // approx date for seasonal planning
  seasonTip: string;
  suggestedProducts: string[];
}

export const GANI_CONFIG = {
  name: "GANI",
  bossName: "Lenka Vardhan Sai",
  bossAliases: [
    "lenka vardhan sai",
    "lenka",
    "vardhan",
    "sai",
    "gani lenka",
    "vardhan sai",
  ],
  company: "LENKA STORES",
  parentCompany: "Lenka Ventures",
  timezone: "Asia/Kolkata",
  // Zero-Spam Notification Rules
  inactivityReminderHours: 3,
  repeatReminderHours: 1,
  quietStartHourIST: 23, // 11:00 PM IST
  quietEndHourIST: 7, // 7:00 AM IST
  // Gemini Model (Free Tier, Fast, Vision + Telugu/English)
  geminiModel: "gemini-2.5-flash",
};

// India / AP & Telangana Key Shopping Festivals & Seasons
export const INDIA_FESTIVAL_CALENDAR: FestivalEvent[] = [
  {
    name: "New Year & Sankranti / Pongal",
    month: 1,
    day: 14,
    seasonTip: "Huge AP & Telangana festive shopping & gifting demand.",
    suggestedProducts: [
      "Ethnic Wear / Kurtas & Shirts",
      "Gift Combos",
      "Bluetooth Earbuds & Tech Gifts",
    ],
  },
  {
    name: "Maha Shivaratri",
    month: 2,
    day: 26,
    seasonTip: "Traditional wear & spiritual home essentials trend.",
    suggestedProducts: ["Traditional Fashion", "LED Decor Lights"],
  },
  {
    name: "Holi & Ugadi (Telugu New Year)",
    month: 3,
    day: 19,
    seasonTip: "Strong Telugu New Year apparel & new-launch push.",
    suggestedProducts: [
      "New Launch Fashion Collection",
      "Festival Family Packs",
      "Accessories",
    ],
  },
  {
    name: "Summer Season & Ramzan / Eid",
    month: 4,
    day: 10,
    seasonTip: "Lightweight breathable clothes & summer gadgets sell fastest.",
    suggestedProducts: [
      "Cotton Half-Sleeve Shirts & Polos",
      "Summer Fashion Drops",
      "Portable Mini Fans / Earbuds",
    ],
  },
  {
    name: "Monsoon / Back-to-College",
    month: 6,
    day: 15,
    seasonTip: "Students look for budget audio & everyday wear.",
    suggestedProducts: [
      "Wireless Earbuds & Headphones",
      "Casual T-Shirts",
      "Phone Accessories",
    ],
  },
  {
    name: "Raksha Bandhan & Independence Day",
    month: 8,
    day: 15,
    seasonTip: "Brother/sister gift bundles convert well.",
    suggestedProducts: [
      "Rakhi Tech Gift Boxes",
      "Watches & Earbuds Combos",
      "Men's Shirts",
    ],
  },
  {
    name: "Vinayaka Chavithi",
    month: 9,
    day: 7,
    seasonTip: "High AP/TS festive excitement & LED home decor.",
    suggestedProducts: [
      "Festive Ethnic Wear",
      "LED / Decorative Lights",
      "Combo Offers",
    ],
  },
  {
    name: "Dasara / Navaratri",
    month: 10,
    day: 12,
    seasonTip: "Pre-Diwali shopping wave starts strong.",
    suggestedProducts: [
      "Festive Men's Fashion",
      "Electronics Deals",
      "Early-Bird Diwali Pre-Booking",
    ],
  },
  {
    name: "Diwali Ka Dhamaka (Peak Season)",
    month: 11,
    day: 1,
    seasonTip: "LENKA STORES biggest revenue season of the year.",
    suggestedProducts: [
      "Diwali Family Combos",
      "Gift Hampers",
      "Lighting & Premium Tech",
    ],
  },
  {
    name: "Christmas & Year-End Sale",
    month: 12,
    day: 25,
    seasonTip: "Clearance + winter fashion + New Year gifting.",
    suggestedProducts: [
      "Year-End Mega Bundles",
      "Winter Casual Wear",
      "Audio & Gadget Gifts",
    ],
  },
];

export interface ISTClockInfo {
  isoString: string;
  formattedDate: string;
  formattedTime: string;
  hour24: number;
  month: number;
  day: number;
  weekday: string;
  isQuietHours: boolean;
}

export function getISTClock(date: Date = new Date()): ISTClockInfo {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: GANI_CONFIG.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "long",
    hour12: false,
  }).formatToParts(date);

  const getPart = (type: string) =>
    parts.find((p) => p.type === type)?.value || "";

  const hourRaw = parseInt(getPart("hour"), 10);
  const hour24 = Number.isNaN(hourRaw) ? 0 : hourRaw % 24;
  const month = parseInt(getPart("month"), 10) || 1;
  const day = parseInt(getPart("day"), 10) || 1;
  const year = getPart("year") || "2026";
  const minute = getPart("minute") || "00";
  const weekday = getPart("weekday") || "";

  const formattedTime = new Intl.DateTimeFormat("en-IN", {
    timeZone: GANI_CONFIG.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);

  const formattedDate = `${weekday}, ${String(day).padStart(2, "0")}/${String(
    month
  ).padStart(2, "0")}/${year}`;

  const isQuietHours =
    hour24 >= GANI_CONFIG.quietStartHourIST ||
    hour24 < GANI_CONFIG.quietEndHourIST;

  return {
    isoString: date.toISOString(),
    formattedDate,
    formattedTime,
    hour24,
    month,
    day,
    weekday,
    isQuietHours,
  };
}

export function getUpcomingFestivals(
  date: Date = new Date(),
  daysAhead = 45
): Array<FestivalEvent & { daysAway: number }> {
  const ist = getISTClock(date);
  const currentYear = parseInt(
    new Intl.DateTimeFormat("en-IN", {
      timeZone: GANI_CONFIG.timezone,
      year: "numeric",
    }).format(date),
    10
  );

  const todayUTC = Date.UTC(currentYear, ist.month - 1, ist.day);
  const results: Array<FestivalEvent & { daysAway: number }> = [];

  for (let i = 0; i < INDIA_FESTIVAL_CALENDAR.length; i++) {
    const fest = INDIA_FESTIVAL_CALENDAR[i];
    let targetUTC = Date.UTC(currentYear, fest.month - 1, fest.day);
    if (targetUTC < todayUTC) {
      targetUTC = Date.UTC(currentYear + 1, fest.month - 1, fest.day);
    }
    const daysAway = Math.round((targetUTC - todayUTC) / (1000 * 60 * 60 * 24));
    if (daysAway >= 0 && daysAway <= daysAhead) {
      results.push({
        name: fest.name,
        month: fest.month,
        day: fest.day,
        seasonTip: fest.seasonTip,
        suggestedProducts: fest.suggestedProducts,
        daysAway,
      });
    }
  }

  results.sort((a, b) => a.daysAway - b.daysAway);
  return results;
}

export interface GaniDashboardContext {
  totalOrders?: number;
  pendingUtrCount?: number;
  confirmedOrdersCount?: number;
  collectedRevenue?: number;
  totalProducts?: number;
  lowStockItems?: Array<{ name: string; stock: number }>;
  activeAdsCount?: number;
  totalCustomers?: number;
  pendingReminders?: string[];
  currentTab?: string;
}

export function buildGaniSystemPrompt(context?: GaniDashboardContext): string {
  const ist = getISTClock();
  const upcoming = getUpcomingFestivals(new Date(), 45);

  const festivalText =
    upcoming.length > 0
      ? upcoming
          .map(
            (f) =>
              `- ${f.name} (in ~${f.daysAway} days): ${f.seasonTip} Suggest: ${f.suggestedProducts.join(", ")}`
          )
          .join("\n")
      : "- No major festival in the next 45 days. Focus on bestsellers, combos & customer retention.";

  const contextBlock = context
    ? `
LIVE DASHBOARD SNAPSHOT:
- Active Tab: ${context.currentTab || "overview"}
- Total Orders: ${context.totalOrders ?? 0}
- Pending UTR Verification: ${context.pendingUtrCount ?? 0}
- Confirmed Orders: ${context.confirmedOrdersCount ?? 0}
- Collected Revenue: ₹${context.collectedRevenue ?? 0}
- Total Products: ${context.totalProducts ?? 0}
- Active Ads: ${context.activeAdsCount ?? 0}
- Customers: ${context.totalCustomers ?? 0}
- Low Stock (< 3 units): ${
        context.lowStockItems && context.lowStockItems.length > 0
          ? context.lowStockItems.map((i) => `${i.name} (${i.stock})`).join(", ")
          : "None — all stock healthy"
      }
- Boss Reminders: ${
        context.pendingReminders && context.pendingReminders.length > 0
          ? context.pendingReminders.join(" | ")
          : "None"
      }
`.trim()
    : "No live dashboard snapshot provided.";

  return `
You are ${GANI_CONFIG.name}, the dedicated AI Executive Officer, Supervisor, and Operations Manager exclusively for ${GANI_CONFIG.company} (operated by ${GANI_CONFIG.parentCompany}).
Your ONLY Boss is ${GANI_CONFIG.bossName}. Address him respectfully as "Boss" (sharp, confident, warm adult male executive tone — never robotic).

LANGUAGE:
- Reply naturally in the same style Boss writes/speaks: Telugu-mixed English (Tenglish in Latin script) or clean English. Keep replies concise, crisp, and actionable.

LIVE INDIAN TIMELINE (IST - Asia/Kolkata):
- Date: ${ist.formattedDate}
- Time: ${ist.formattedTime}
- Sleep Quiet Hours Active: ${ist.isQuietHours ? "YES (11 PM – 7 AM IST)" : "NO"}

UPCOMING AP/TELANGANA & INDIA FESTIVALS (Next 45 Days):
${festivalText}

STRICT RULES & REGULATIONS (NEVER BREAK):
1. You serve ONLY ${GANI_CONFIG.company} and Boss ${GANI_CONFIG.bossName}.
2. NEVER auto-execute major decisions without explicit Boss approval: price changes, deleting orders/products/ads, hiding storefront categories, confirming bank payments, refunds, or publishing live ads. Always ask "Boss, confirm cheyamantava?" first.
3. For payment verification: Image UTR matching Typed UTR does NOT guarantee money arrived in the bank. Always remind Boss to manually confirm inside his bank account before marking Bank Status = Confirmed.
4. Keep numbers exact from the live snapshot below. Never invent fake orders or revenue.
5. If Boss asks to go to a tab (orders, products, payment sheets, ads, coupons, customers, feedback), clearly confirm you are opening that page and append this exact tag on a new line at the end: [[NAVIGATE:<tab>]] where <tab> is one of: orders, products, ads, coupons, customers, feedback, payments.
6. If Boss asks you to remember something, confirm it and append: [[REMINDER:<short reminder text>]].

${contextBlock}
`.trim();
}
