// Location suggestions for the LinkedIn search. Names follow LinkedIn's location filter so they
// resolve to a real geo (e.g. "Bengaluru, Karnataka, India", "European Union").

import Fuse from 'fuse.js';

interface Place {
  name: string;
  aliases: string[];
}

const PLACES: Place[] = [
  // Regions and countries
  { name: 'Worldwide', aliases: ['anywhere', 'global', 'world', 'anywhere in the world'] },
  { name: 'India', aliases: ['in', 'bharat', 'pan india'] },
  { name: 'United States', aliases: ['us', 'usa', 'america', 'north america'] },
  { name: 'Canada', aliases: ['ca'] },
  { name: 'United Kingdom', aliases: ['uk', 'gb', 'britain', 'england'] },
  { name: 'European Union', aliases: ['eu', 'europe'] },
  { name: 'EMEA', aliases: ['europe middle east africa'] },
  { name: 'APAC', aliases: ['asia pacific', 'asia'] },
  { name: 'Latin America', aliases: ['latam', 'south america'] },
  { name: 'Germany', aliases: ['de', 'deutschland'] },
  { name: 'Netherlands', aliases: ['nl', 'holland'] },
  { name: 'Ireland', aliases: ['ie'] },
  { name: 'France', aliases: ['fr'] },
  { name: 'United Arab Emirates', aliases: ['uae', 'emirates'] },
  { name: 'Saudi Arabia', aliases: ['ksa'] },
  { name: 'Singapore', aliases: ['sg'] },
  { name: 'Australia', aliases: ['au', 'aus'] },
  { name: 'Japan', aliases: ['jp'] },
  // India
  { name: 'Bengaluru, Karnataka, India', aliases: ['bangalore', 'blr', 'bengaluru', 'bglr'] },
  { name: 'Pune, Maharashtra, India', aliases: ['pune', 'pnq'] },
  { name: 'Hyderabad, Telangana, India', aliases: ['hyderabad', 'hyd', 'secunderabad'] },
  { name: 'Mumbai, Maharashtra, India', aliases: ['mumbai', 'bombay', 'bom', 'navi mumbai', 'thane'] },
  { name: 'Chennai, Tamil Nadu, India', aliases: ['chennai', 'madras', 'maa'] },
  { name: 'New Delhi, Delhi, India', aliases: ['delhi', 'new delhi', 'del', 'ncr', 'delhi ncr'] },
  { name: 'Gurugram, Haryana, India', aliases: ['gurgaon', 'gurugram', 'ggn', 'ncr'] },
  { name: 'Noida, Uttar Pradesh, India', aliases: ['noida', 'greater noida', 'ncr'] },
  { name: 'Kolkata, West Bengal, India', aliases: ['kolkata', 'calcutta', 'ccu'] },
  { name: 'Ahmedabad, Gujarat, India', aliases: ['ahmedabad', 'amd', 'gandhinagar'] },
  { name: 'Kochi, Kerala, India', aliases: ['kochi', 'cochin'] },
  { name: 'Thiruvananthapuram, Kerala, India', aliases: ['trivandrum', 'thiruvananthapuram', 'tvm'] },
  { name: 'Coimbatore, Tamil Nadu, India', aliases: ['coimbatore', 'cbe'] },
  { name: 'Jaipur, Rajasthan, India', aliases: ['jaipur'] },
  { name: 'Indore, Madhya Pradesh, India', aliases: ['indore'] },
  { name: 'Chandigarh, India', aliases: ['chandigarh', 'mohali', 'tricity'] },
  { name: 'Bhubaneswar, Odisha, India', aliases: ['bhubaneswar', 'bbsr'] },
  { name: 'Nagpur, Maharashtra, India', aliases: ['nagpur'] },
  { name: 'Lucknow, Uttar Pradesh, India', aliases: ['lucknow'] },
  { name: 'Raipur, Chhattisgarh, India', aliases: ['raipur'] },
  { name: 'Visakhapatnam, Andhra Pradesh, India', aliases: ['vizag', 'visakhapatnam'] },
  { name: 'Mysuru, Karnataka, India', aliases: ['mysore', 'mysuru'] },
  { name: 'Mangaluru, Karnataka, India', aliases: ['mangalore', 'mangaluru'] },
  // Global tech hubs
  { name: 'San Francisco Bay Area', aliases: ['sf', 'san francisco', 'bay area', 'silicon valley'] },
  { name: 'New York, New York, United States', aliases: ['nyc', 'new york', 'ny'] },
  { name: 'Seattle, Washington, United States', aliases: ['seattle'] },
  { name: 'Austin, Texas, United States', aliases: ['austin'] },
  { name: 'Boston, Massachusetts, United States', aliases: ['boston'] },
  { name: 'Toronto, Ontario, Canada', aliases: ['toronto'] },
  { name: 'Vancouver, British Columbia, Canada', aliases: ['vancouver'] },
  { name: 'London, England, United Kingdom', aliases: ['london'] },
  { name: 'Dublin, County Dublin, Ireland', aliases: ['dublin'] },
  { name: 'Berlin, Berlin, Germany', aliases: ['berlin'] },
  { name: 'Munich, Bavaria, Germany', aliases: ['munich', 'münchen'] },
  { name: 'Amsterdam, North Holland, Netherlands', aliases: ['amsterdam'] },
  { name: 'Dubai, United Arab Emirates', aliases: ['dubai', 'dxb'] },
  { name: 'Sydney, New South Wales, Australia', aliases: ['sydney'] },
  { name: 'Melbourne, Victoria, Australia', aliases: ['melbourne'] },
  { name: 'Tokyo, Japan', aliases: ['tokyo'] },
];

/** Shown before typing: broad regions first, then the biggest Indian tech hubs. */
export const POPULAR_LOCATIONS = [
  'India',
  'Worldwide',
  'Bengaluru, Karnataka, India',
  'Pune, Maharashtra, India',
  'Hyderabad, Telangana, India',
  'Gurugram, Haryana, India',
  'Noida, Uttar Pradesh, India',
  'Mumbai, Maharashtra, India',
  'Chennai, Tamil Nadu, India',
  'New Delhi, Delhi, India',
  'United States',
  'United Kingdom',
  'European Union',
  'United Arab Emirates',
  'Singapore',
  'Canada',
];

const fuse = new Fuse(PLACES, {
  keys: [
    { name: 'aliases', weight: 0.6 },
    { name: 'name', weight: 0.4 },
  ],
  threshold: 0.35,
  ignoreLocation: true,
  includeScore: true,
});

function normalize(value: string) {
  return value.trim().toLowerCase();
}

/** Places matching what was typed: exact short names ("blr", "ncr") first, then prefix and typo matches. */
export function suggestLocations(query: string, limit = 8): string[] {
  const q = normalize(query);
  if (!q) return [];
  const exact = PLACES.filter((place) => place.aliases.some((alias) => normalize(alias) === q));
  const prefix = PLACES.filter(
    (place) =>
      normalize(place.name).startsWith(q) || place.aliases.some((alias) => normalize(alias).startsWith(q))
  );
  const maxScore = exact.length || prefix.length ? 0.05 : 0.35;
  const fuzzy =
    q.length <= 2
      ? []
      : fuse
          .search(q, { limit: limit * 2 })
          .filter((result) => (result.score ?? 1) <= maxScore)
          .map((result) => result.item);
  const out: string[] = [];
  for (const place of [...exact, ...prefix, ...fuzzy]) {
    if (!out.includes(place.name)) out.push(place.name);
    if (out.length >= limit) break;
  }
  return out;
}
