// Categories: an emoji and a colour each (the same colour rule as the website), and the opportunity signals.
export function categoryColors(n) {
  return Array.from({ length: n }, (_, i) => {
    if (i === n - 1) return '#9491aa';
    const h = (i * 137.508 + 250) % 360;
    return hsl(h, 72, 58);
  });
}
// hsl → hex (the native map wants plain colours)
function hsl(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return `#${[f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

const EMOJI = [
  [/cloth|fashion|wear|apparel|boutique|dress|shoe|garment/i, '👗'],
  [/beauty|cosmetic|skin|salon|makeup|hair/i, '💄'],
  [/food|restaurant|cafe|bakery|grocery|catering|cake|kitchen/i, '🍔'],
  [/electronic|mobile|phone|gadget|computer|tech/i, '📱'],
  [/health|medical|clinic|hospital|doctor|pharma|dental/i, '🩺'],
  [/educat|school|college|course|coaching|tutor|universit/i, '🎓'],
  [/travel|tour|agency|visa|ticket|hotel/i, '✈️'],
  [/furniture|interior|home decor|decor/i, '🛋️'],
  [/jewel|watch|gold/i, '💍'],
  [/real estate|property|apartment|land|developer/i, '🏠'],
  [/e-commerce|shopping|retail|store|shop/i, '🛍️'],
  [/car|auto|motor|bike|vehicle/i, '🚗'],
  [/sport|gym|fitness/i, '🏋️'],
  [/baby|kid|toy|child/i, '🧸'],
  [/book|publish/i, '📚'],
  [/software|it |digital|marketing|design|media/i, '💻'],
  [/product|service/i, '📦'],
];
export const emojiOf = (cat) => (EMOJI.find(([re]) => re.test(cat || '')) || [0, '🏪'])[1];

// opportunity signals (bits set by the server, geo/publicMap.js SIG) — what a business may need
export const SIGNALS = [
  [32, 'No website', '🌐', 'Pitch a website or online store'],
  [64, 'Messenger orders', '💬', 'Pitch a chatbot or auto-replies'],
  [128, 'WhatsApp orders', '🟢', 'Pitch WhatsApp automation'],
  [2048, 'Image ads only', '🎬', 'Pitch video ads and reels'],
  [256, 'WordPress / Woo', '🧩', 'Pitch speed, plugins and care plans'],
  [512, 'Shopify', '🛒', 'Pitch Shopify apps and design'],
  [16384, 'Advertising 6+ months', '📅', 'A steady ad budget'],
  [32768, 'New this week', '✨', 'Just started advertising'],
  [4096, 'Runs discounts', '🏷️', 'Price-led seller'],
];
