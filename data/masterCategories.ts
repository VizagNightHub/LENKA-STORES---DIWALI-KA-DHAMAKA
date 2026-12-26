export interface SubCategoryItem {
  name: string;
  slug: string;
}

export interface MasterCategory {
  name: string;
  slug: string;
  icon: string;
  subcategories: SubCategoryItem[];
}

export function slugifyCategory(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const sub = (name: string): SubCategoryItem => ({
  name,
  slug: slugifyCategory(name),
});

export const MASTER_CATEGORIES: MasterCategory[] = [
  {
    name: "Fashion",
    slug: "fashion",
    icon: "👕",
    subcategories: [
      sub("T-Shirts"),
      sub("Shirts"),
      sub("Pants & Trousers"),
      sub("Jeans"),
      sub("Hoodies & Sweatshirts"),
      sub("Jackets & Winterwear"),
      sub("Shorts & Track Pants"),
      sub("Activewear & Gym Wear"),
      sub("Kurtas & Ethnic Wear"),
      sub("Sarees"),
      sub("Dresses & Tops"),
      sub("Innerwear & Sleepwear"),
      sub("Footwear & Sneakers"),
      sub("Watches"),
      sub("Sunglasses"),
      sub("Jewellery & Accessories"),
      sub("Kids Wear"),
    ],
  },
  {
    name: "Electronics & Gadgets",
    slug: "electronics",
    icon: "⚡",
    subcategories: [
      sub("Trending Gadgets"),
      sub("Earbuds & Headphones"),
      sub("Smartwatches"),
      sub("Bluetooth Speakers"),
      sub("Keyboards & Mouse"),
      sub("Computer Accessories"),
      sub("Webcams & Microphones"),
      sub("Gaming Gear"),
      sub("Smart Home Devices"),
      sub("Mini Fans & Coolers"),
      sub("LED Lights & Strips"),
      sub("Cameras & Tripods"),
      sub("Storage & Pen Drives"),
      sub("Cables & Adapters"),
    ],
  },
  {
    name: "Home & Kitchen",
    slug: "home-kitchen",
    icon: "🏠",
    subcategories: [
      sub("Kitchen Tools & Choppers"),
      sub("Cookware & Pans"),
      sub("Bottles & Flasks"),
      sub("Storage Containers"),
      sub("Dining & Serveware"),
      sub("Cups & Mugs"),
      sub("Organizers & Racks"),
      sub("Cleaning Supplies"),
      sub("Home Decor & Showpieces"),
      sub("Wall Clocks & Frames"),
      sub("Bedsheets & Pillows"),
      sub("Curtains & Mats"),
      sub("Bathroom Accessories"),
      sub("Lamps & Night Lights"),
      sub("Pooja & Festive Items"),
    ],
  },
  {
    name: "Mobile & Accessories",
    slug: "mobile-accessories",
    icon: "📱",
    subcategories: [
      sub("Mobile Covers & Cases"),
      sub("Tempered Glass & Screen Guards"),
      sub("Fast Chargers"),
      sub("USB Cables"),
      sub("Power Banks"),
      sub("TWS Earbuds"),
      sub("Neckbands"),
      sub("Car Mobile Holders"),
      sub("Ring Lights"),
      sub("Selfie Sticks & Gimbals"),
      sub("Pop Sockets & Grips"),
      sub("Smart Tags & Gadgets"),
    ],
  },
  {
    name: "Beauty & Personal Care",
    slug: "beauty-personal-care",
    icon: "✨",
    subcategories: [
      sub("Skincare & Face Wash"),
      sub("Serums & Moisturizers"),
      sub("Sunscreen"),
      sub("Hair Care & Shampoos"),
      sub("Hair Styling Tools"),
      sub("Trimmers & Shavers"),
      sub("Makeup & Cosmetics"),
      sub("Fragrances & Perfumes"),
      sub("Lip Care"),
      sub("Bath & Body"),
      sub("Grooming Kits"),
      sub("Oral Care"),
      sub("Wellness & Massagers"),
    ],
  },
  {
    name: "Health & Fitness",
    slug: "health-fitness",
    icon: "💪",
    subcategories: [
      sub("Gym Equipment"),
      sub("Resistance Bands"),
      sub("Yoga Mats"),
      sub("Water Bottles & Shakers"),
      sub("Posture Correctors"),
      sub("Pain Relief & Braces"),
      sub("Body Massagers"),
      sub("Weighing Scales"),
      sub("Sports Supports"),
      sub("Fitness Trackers"),
    ],
  },
  {
    name: "Bags, Luggage & Travel",
    slug: "bags-travel",
    icon: "🎒",
    subcategories: [
      sub("Backpacks"),
      sub("Laptop Bags"),
      sub("Travel Duffle Bags"),
      sub("Sling Bags"),
      sub("Handbags"),
      sub("Wallets & Card Holders"),
      sub("Packing Organizers"),
      sub("Neck Pillows"),
      sub("Travel Accessories"),
      sub("Rain Covers"),
    ],
  },
  {
    name: "Toys, Baby & Kids",
    slug: "toys-baby-kids",
    icon: "🧸",
    subcategories: [
      sub("Educational Toys"),
      sub("RC Toys & Drones"),
      sub("Soft Toys"),
      sub("Games & Puzzles"),
      sub("Baby Care & Hygiene"),
      sub("Baby Clothing"),
      sub("Kids Bags & Bottles"),
      sub("Art & Craft Kits"),
    ],
  },
  {
    name: "Automotive & Bike",
    slug: "automotive",
    icon: "🚗",
    subcategories: [
      sub("Car Accessories"),
      sub("Bike Accessories"),
      sub("Car Mobile Mounts"),
      sub("Car Chargers"),
      sub("Cleaning Cloths & Kits"),
      sub("Helmets & Gloves"),
      sub("LED Fog & Ambient Lights"),
      sub("Air Fresheners"),
      sub("Tyre Inflators & Tools"),
    ],
  },
  {
    name: "Stationery & Office",
    slug: "stationery-office",
    icon: "📚",
    subcategories: [
      sub("Notebooks & Diaries"),
      sub("Pens & Markers"),
      sub("Desk Organizers"),
      sub("Study Lamps"),
      sub("Art Supplies"),
      sub("Calculators & Tools"),
      sub("Sticky Notes & Planners"),
      sub("Office Gadgets"),
    ],
  },
  {
    name: "Festive & Gifts",
    slug: "festive-gifts",
    icon: "🎁",
    subcategories: [
      sub("Diwali Combos"),
      sub("Gift Hampers"),
      sub("Decorative Lights"),
      sub("Candles & Diyas"),
      sub("Party Supplies"),
      sub("Personalized Gifts"),
      sub("Greeting Cards"),
      sub("Return Gifts"),
    ],
  },
  {
    name: "Pet Supplies",
    slug: "pet-supplies",
    icon: "🐾",
    subcategories: [
      sub("Dog Accessories"),
      sub("Cat Accessories"),
      sub("Pet Toys"),
      sub("Grooming Tools"),
      sub("Bowls & Feeders"),
      sub("Beds & Collars"),
    ],
  },
];

export function findMainCategory(nameOrSlug?: string | null): MasterCategory | undefined {
  if (!nameOrSlug) return undefined;
  const target = slugifyCategory(nameOrSlug);
  return MASTER_CATEGORIES.find(
    (c) =>
      c.slug === target ||
      slugifyCategory(c.name) === target ||
      c.subcategories.some((s) => s.slug === target || slugifyCategory(s.name) === target)
  );
}

export function getSubcategoriesFor(nameOrSlug?: string | null): SubCategoryItem[] {
  if (!nameOrSlug) return [];
  const target = slugifyCategory(nameOrSlug);
  const direct = MASTER_CATEGORIES.find(
    (c) => c.slug === target || slugifyCategory(c.name) === target
  );
  return direct ? direct.subcategories : [];
}

export function formatCategoryLabel(slugOrName?: string | null): string {
  if (!slugOrName) return "";
  const direct = MASTER_CATEGORIES.find(
    (c) => c.slug === slugOrName || slugifyCategory(c.name) === slugifyCategory(slugOrName)
  );
  if (direct) return direct.name;
  for (const cat of MASTER_CATEGORIES) {
    const matchedSub = cat.subcategories.find(
      (s) => s.slug === slugOrName || slugifyCategory(s.name) === slugifyCategory(slugOrName)
    );
    if (matchedSub) return matchedSub.name;
  }
  return slugOrName
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}
