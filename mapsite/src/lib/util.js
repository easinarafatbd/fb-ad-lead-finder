// Small helpers for the map site.

export async function api(path, opts = {}) {
  const res = await fetch(`/api${path}`, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'content-type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || `Error ${res.status}`), { status: res.status, verify: json.verify });
  return json;
}

const bnNum = new Intl.NumberFormat('bn-BD');
/** 53129 → "৫৩,১২৯" */
export const bn = (n) => bnNum.format(Math.round(Number(n) || 0));
/** 1250 → "১.৩ হাজার", 125000 → "১.৩ লাখ" */
export function bnShort(n) {
  n = Number(n) || 0;
  if (n >= 1e5) return `${bnNum.format(Math.round(n / 1e4) / 10)} লাখ`;
  if (n >= 1e3) return `${bnNum.format(Math.round(n / 100) / 10)} হাজার`;
  return bn(n);
}
export function bnAgo(iso) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'এইমাত্র';
  if (min < 60) return `${bn(min)} মিনিট আগে`;
  if (min < 48 * 60) return `${bn(Math.round(min / 60))} ঘণ্টা আগে`;
  return `${bn(Math.round(min / 1440))} দিন আগে`;
}

/** One colour per category (the last one, "Other", is grey) — the same rule as the admin map. */
export function categoryColors(n) {
  return Array.from({ length: n }, (_, i) => {
    if (i === n - 1) return '#9491aa';
    const h = (i * 137.508 + 250) % 360;
    return `hsl(${h.toFixed(0)} 80% 66%)`;
  });
}

export const cn = (...a) => a.filter(Boolean).join(' ');

// Bangla names for the most common Facebook categories (the rest stay in English)
const CAT_BN = {
  'Clothing (Brand)': 'পোশাক ব্র্যান্ড',
  'Product/service': 'পণ্য/সেবা',
  'Local business': 'লোকাল ব্যবসা',
  'Shopping & retail': 'শপিং ও রিটেইল',
  'Health/beauty': 'স্বাস্থ্য/সৌন্দর্য',
  'Beauty, cosmetic & personal care': 'বিউটি ও কসমেটিকস',
  "Women's clothing store": 'মেয়েদের পোশাক',
  'E-commerce website': 'ই-কমার্স',
  Education: 'শিক্ষা',
  'Medical & health': 'চিকিৎসা ও স্বাস্থ্য',
  Restaurant: 'রেস্টুরেন্ট',
  'Real estate': 'রিয়েল এস্টেট',
  Electronics: 'ইলেকট্রনিক্স',
  Furniture: 'ফার্নিচার',
  'Travel company': 'ট্রাভেল এজেন্সি',
  'Jewelry/watches': 'জুয়েলারি/ঘড়ি',
  Bakery: 'বেকারি',
  'Digital creator': 'ডিজিটাল ক্রিয়েটর',
  'Educational Consultant': 'শিক্ষা পরামর্শক',
  Movie: 'সিনেমা',
  'Gym/Physical fitness centre': 'জিম/ফিটনেস',
  'Software company': 'সফটওয়্যার কোম্পানি',
  'Car dealership': 'গাড়ির ডিলার',
  Other: 'অন্যান্য',
  Uncategorised: 'অন্যান্য',
};
export const catBn = (c) => CAT_BN[c] || c;
