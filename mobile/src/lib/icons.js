// One line-icon set everywhere (Lucide): a category's icon, and the opportunity signals' icons.
import {
  Baby, BookOpen, Calendar, Car, Clapperboard, Dumbbell, Gem, Globe, GraduationCap, House, Laptop, MessageCircle, Package, Phone, Plane,
  Puzzle, Shirt, ShoppingBag, Smartphone, Sofa, Sparkles, Stethoscope, Store, Tag, UtensilsCrossed,
} from 'lucide-react-native';

const CAT = [
  [/cloth|fashion|wear|apparel|boutique|dress|shoe|garment/i, Shirt],
  [/beauty|cosmetic|skin|salon|makeup|hair/i, Sparkles],
  [/food|restaurant|cafe|bakery|grocery|catering|cake|kitchen/i, UtensilsCrossed],
  [/electronic|mobile|phone|gadget|computer|tech/i, Smartphone],
  [/health|medical|clinic|hospital|doctor|pharma|dental/i, Stethoscope],
  [/educat|school|college|course|coaching|tutor|universit/i, GraduationCap],
  [/travel|tour|agency|visa|ticket|hotel/i, Plane],
  [/furniture|interior|decor/i, Sofa],
  [/jewel|watch|gold/i, Gem],
  [/real estate|property|apartment|land|developer/i, House],
  [/e-commerce|shopping|retail|store|shop/i, ShoppingBag],
  [/car|auto|motor|bike|vehicle/i, Car],
  [/sport|gym|fitness/i, Dumbbell],
  [/baby|kid|toy|child/i, Baby],
  [/book|publish/i, BookOpen],
  [/software|it |digital|marketing|design|media/i, Laptop],
  [/product|service/i, Package],
];
export const catIcon = (name) => (CAT.find(([re]) => re.test(name || '')) || [0, Store])[1];

// opportunity signals (bits from the server, geo/publicMap.js SIG)
export const SIGNALS = [
  [32, 'No website', Globe, 'Website or online store'],
  [64, 'Messenger orders', MessageCircle, 'Chatbot or auto-replies'],
  [128, 'WhatsApp orders', Phone, 'WhatsApp automation'],
  [2048, 'Image ads only', Clapperboard, 'Video ads and reels'],
  [256, 'WordPress', Puzzle, 'Speed, plugins, care'],
  [512, 'Shopify', ShoppingBag, 'Shopify apps and design'],
  [16384, '6+ months of ads', Calendar, 'A steady budget'],
  [32768, 'New this week', Sparkles, 'Just started'],
  [4096, 'Runs discounts', Tag, 'Price-led seller'],
];
