export interface BrandProfile {
  slug: string;
  name: string;
  tagline: string;
  logo: string;
  darkLogoBg?: boolean;
  category: string;
  overview: string;
  highlights: string[];
  location: string;
  ctaLabel: string;
  ctaHref: string;
}

export const BRAND_PROFILES: BrandProfile[] = [
  {
    slug: "lenka-ventures",
    name: "LENKA VENTURES",
    tagline: "Main Branch · Multi-Sector Holding & Innovation Group",
    logo: "/images/lenka-ventures.png",
    darkLogoBg: false,
    category: "Parent Group & Holding Company",
    overview:
      "Lenka Ventures is the umbrella parent organization founded by Lenka Vardhan Sai, uniting five specialized ventures across e-commerce & retail, capital markets, engineering & digital design, growth marketing, and solar energy.",
    highlights: [
      "Lenka Stores — E-commerce, Festive Combos, Fashion & Electronics",
      "Lenka Design Studios — 2D/3D Electrical & Civil Drafting + Web Engineering",
      "Lenka Capital — Equity Investments & Disciplined Trading",
      "Lenka Ascend — Digital Marketing, SEO & Brand Growth",
      "Lenka Solar Energy — Clean Solar Installation Projects",
    ],
    location: "Hyderabad & Visakhapatnam, India",
    ctaLabel: "Visit LENKA STORES",
    ctaHref: "/",
  },
  {
    slug: "lenka-design-studios",
    name: "LENKA DESIGN STUDIOS",
    tagline: "Engineering Drafting, 2D/3D Layouts & Digital Web Architecture",
    logo: "/images/lenka-design-studios.png",
    darkLogoBg: false,
    category: "Engineering & Digital Design",
    overview:
      "Lenka Design Studios delivers precision 2D/3D electrical and civil layouts, HT/LT Single Line Diagrams (SLDs), and CEIG/TSCEIG compliance drafting alongside modern full-stack web applications, custom e-commerce storefronts, and billing software.",
    highlights: [
      "Official Designer & Developer of the LENKA STORES Platform",
      "2D AutoCAD Electrical & Civil Layouts, SLDs & Load Schedules",
      "Custom Next.js Websites, E-Commerce Stores & Billing Software",
      "End-to-End Brand Identity & Interactive 3D Web Experiences",
    ],
    location: "Hyderabad & Visakhapatnam, AP & Telangana",
    ctaLabel: "Contact Design Studio",
    ctaHref: "/contact",
  },
  {
    slug: "lenka-stores",
    name: "LENKA STORES",
    tagline: "Direct-to-Consumer E-Commerce, Festive Combos & Lifestyle Drops",
    logo: "/images/lenka-stores.png",
    darkLogoBg: true,
    category: "E-Commerce & Wholesale",
    overview:
      "Lenka Stores is the flagship retail arm of Lenka Ventures, offering Sivakasi-direct Diwali Ka Dhamaka firecracker combo packs across Andhra Pradesh & Telangana, plus Pan-India heavyweight streetwear, ANC audio electronics, and limited-edition D-27 drops.",
    highlights: [
      "Sivakasi-Direct Diwali Cracker Combos (AP & Telangana)",
      "Curated Streetwear Fashion & Limited-Edition Drops",
      "ANC Audio Gear & Everyday Electronics",
      "Verified UPI Prepaid Checkout & Live Order Tracking",
    ],
    location: "Hyderabad & Visakhapatnam (Pan-India Shipping)",
    ctaLabel: "Shop LENKA STORES",
    ctaHref: "/",
  },
  {
    slug: "lenka-capital",
    name: "LENKA CAPITAL",
    tagline: "Shares & Trading Company · Trade Smart · Grow Wealth",
    logo: "/images/lenka-capital.png",
    darkLogoBg: false,
    category: "Capital Markets & Investments",
    overview:
      "Lenka Capital focuses on disciplined share market participation—combining long-term fundamental equity investing with structured short-term trading strategies aimed at consistent wealth creation.",
    highlights: [
      "Long-Term Equity Portfolio Research & Allocation",
      "Structured Short-Term Market Trading & Risk Management",
      "Data-Driven Technical & Fundamental Market Analysis",
    ],
    location: "Hyderabad, Telangana",
    ctaLabel: "Connect With Us",
    ctaHref: "/contact",
  },
  {
    slug: "lenka-ascend",
    name: "LENKA ASCEND",
    tagline: "Your Growth Is Our Business · Digital Marketing & Brand Scaling",
    logo: "/images/lenka-ascend.png",
    darkLogoBg: false,
    category: "Digital Marketing & Growth",
    overview:
      "Lenka Ascend helps businesses build strong online visibility and convert local and national traffic into real customers through SEO, Google Business Profile optimization, social media strategy, and performance campaigns.",
    highlights: [
      "Search Engine Optimization (SEO) & Google Business Growth",
      "Social Media Brand Positioning & Content Campaigns",
      "Conversion-Focused Funnels for Local & E-Commerce Brands",
    ],
    location: "Hyderabad & Visakhapatnam, India",
    ctaLabel: "Grow With Lenka Ascend",
    ctaHref: "/contact",
  },
];

export const FOUNDER_INFO = {
  name: "Lenka Vardhan Sai",
  role: "Founder & Managing Director — Lenka Ventures",
  bio: "Electrical Design Engineer, 2D AutoCAD Specialist, and Full-Stack Web Builder operating across Hyderabad and Visakhapatnam. Leads Lenka Ventures across e-commerce, engineering & web design, capital markets, and digital growth.",
  email: "lenkaventures26@gmail.com",
  whatsapp: "918977627028",
  phoneDisplay: "+91 89776 27028",
  instagram: "https://www.instagram.com/the_lenka_8116",
};
