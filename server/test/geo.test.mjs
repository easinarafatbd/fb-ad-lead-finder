// Market Map: reading where in Bangladesh a Page is from its address (src/geo/locate.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, DISTRICTS, DIVISIONS, locate } from '../src/geo/locate.js';

const where = (addr) => {
  const g = locate(addr);
  return g ? { dist: DISTRICTS[g.dist].en, area: g.area != null ? AREAS[g.area].en : null, div: DIVISIONS[g.div].en, prec: g.prec } : null;
};

test('the place list is complete', () => {
  assert.equal(DIVISIONS.length, 8);
  assert.equal(DISTRICTS.length, 64);
  assert.ok(AREAS.length > 550);
  assert.ok(DISTRICTS.every((d) => d.bn && d.lat > 20 && d.lat < 27 && d.lng > 88 && d.lng < 93));
});

test('a district, a city area, an upazila', () => {
  assert.deepEqual(where('Dhaka, Bangladesh'), { dist: 'Dhaka', area: null, div: 'Dhaka', prec: 'district' });
  const banani = where('House 3, Road 7, Banani, Dhaka, Bangladesh');
  assert.equal(banani.dist, 'Dhaka');
  assert.equal(banani.area, 'Banani');
  assert.ok(['area', 'place'].includes(banani.prec)); // 'place' when OpenStreetMap has Banani's own spot
  assert.equal(where('Chandanaish, Chittagong, Bangladesh').area, 'Chandanaish');
  assert.equal(where('House#13, Road#3, Block-K, Halishahar, Chittagong, Bangladesh').area, 'Halishahar');
  assert.equal(where('Khan Plaza, Sonadanga, Khulna, Khulna, Bangladesh').area, 'Sonadanga');
});

test('other spellings and Bangla', () => {
  assert.equal(where('Chattogram, Bangladesh').dist, 'Chittagong');
  assert.equal(where('Bogura Sadar, Bangladesh').dist, 'Bogra');
  assert.equal(where('Narayangonj, Bangladesh').dist, 'Narayanganj');
  assert.equal(where('Uttora sector 11, road 4, Dhaka 1230').area, 'Uttara');
  assert.equal(where('চট্টগ্রাম, বাংলাদেশ').dist, 'Chittagong');
  assert.equal(where('মিরপুর, ঢাকা').area, 'Mirpur');
  assert.equal(where('ঢাকার মিরপুর').dist, 'Dhaka');
});

test('a smaller district wins over its division capital', () => {
  assert.equal(where('dhaka Narayanganj, Dhaka, Bangladesh').dist, 'Narayanganj');
  assert.equal(where('Keraniganj, Dhaka, Dhaka, Bangladesh').area, 'Keraniganj');
  assert.equal(where('খাগড়াছড়ি, চট্টগ্রাম , Khagrachari, Bangladesh').dist, 'Khagrachhari');
});

test('names that mean something else need their district', () => {
  // "tala" (floor) and "bandar" (port) alone are not places
  assert.equal(where('3rd tala, bandar road'), null);
  // Mirpur in Kushtia only when Kushtia is named
  assert.equal(where('Mirpur, Kushtia, Bangladesh').dist, 'Kushtia');
  assert.equal(where('Mirpur-10, Dhaka 1216').dist, 'Dhaka');
});

test('other countries and empty addresses are not placed', () => {
  assert.equal(where('68, Chowringhee Road Kolkata 700020, Kolkata, India, West Bengal'), null);
  assert.equal(where('320696 Cameron Cedar, Houston, TX, United States'), null);
  assert.equal(where(''), null);
  assert.equal(where(null), null);
  // Facebook sometimes adds the wrong country to a Bangladesh address
  assert.equal(where('HOUSE 14D, ROAD 2, BLOCK L, BANANI, DHAKA, Banani, Albania').area, 'Banani');
});

test('OpenStreetMap places make an address precise, only inside its district', () => {
  const g = locate('Zebun Index Trade Centre, Level 5, Bijoy Nagar, Dhaka, Bangladesh');
  assert.equal(g.prec, 'place');
  assert.equal(DISTRICTS[g.dist].en, 'Dhaka');
  // Bijoy Nagar is in the middle of Dhaka city, not the middle of Dhaka district
  assert.ok(Math.abs(g.lat - 23.735) < 0.03 && Math.abs(g.lng - 90.41) < 0.03, `${g.lat},${g.lng}`);
  // a district alone: its own town, not the middle of its map shape
  const t = locate('Tangail, Bangladesh');
  assert.equal(DISTRICTS[t.dist].en, 'Tangail');
  assert.ok(t.town === true || t.prec === 'district');
  // generic words are never places
  assert.equal(locate('House 3, Road 7, Block A, Market'), null);
});

test('the land grid: land is land, rivers, the sea and India are not', async () => {
  const { onLand, placeOnLand, nearestLand } = await import('../src/geo/land.js');
  assert.equal(onLand(90.4125, 23.7925), true, 'Gulshan, Dhaka');
  assert.equal(onLand(91.0, 21.3), false, 'Bay of Bengal');
  assert.equal(onLand(88.36, 22.57), false, 'Kolkata (India)');
  assert.equal(onLand(89.787, 24.398), false, 'Jamuna at the Bangabandhu bridge');
  const p = nearestLand(89.787, 24.398);
  assert.ok(p && onLand(p[0], p[1]));
  // every spread point lands on land, the same point every time
  for (let k = 0; k < 300; k++) {
    const q = placeOnLand(`page${k}`, 89.787, 24.398, 0.03);
    assert.ok(onLand(q[0], q[1]), `page${k}`);
  }
  assert.deepEqual(placeOnLand('x1', 90.4, 23.75, 0.01), placeOnLand('x1', 90.4, 23.75, 0.01));
});

test('place search: Bangla and English, districts and neighbourhoods', async () => {
  const { searchPlaces } = await import('../src/geo/placeSearch.js');
  assert.equal(searchPlaces('dhaka')[0].name, 'Dhaka');
  assert.equal(searchPlaces('ঢাকা')[0].name, 'Dhaka');
  assert.ok(searchPlaces('banani').some((r) => r.name === 'Banani'));
  // English names shown when OpenStreetMap has them; the busier district's Mirpur first
  assert.ok(searchPlaces('bijoynagar').every((r) => /^[\x20-\x7E]+$/.test(r.name) || !/[a-z]/i.test(r.name)));
  const dhaka = DISTRICTS.findIndex((d) => d.en === 'Dhaka');
  assert.equal(searchPlaces('mirpur', 8, (d) => (d === dhaka ? 30000 : 50))[0].sub, 'Dhaka');
  assert.ok(searchPlaces('dhanm').some((r) => /Dhanmondi/.test(r.name)));
  assert.deepEqual(searchPlaces('x'), []);
  assert.ok(searchPlaces('a').length === 0 && searchPlaces('mirpur').length > 0);
});

test('the public map masks contacts on the server', async () => {
  const { maskPhone, maskEmail, maskSite } = await import('../src/geo/publicMap.js');
  assert.equal(maskPhone('+8801712345678'), '+880 17•• ••• •••');
  assert.ok(!maskPhone('+8801712345678').includes('345678'));
  assert.equal(maskPhone(''), '');
  assert.equal(maskEmail('hello@shop.com'), 'h••••@s•••.com');
  assert.equal(maskEmail('not an email'), '');
  assert.equal(maskSite('https://www.shop-bd.com/x'), 's•••••.com');
});

test('business links are stable, readable and unique', async () => {
  const { slugOf } = await import('../src/geo/publicMap.js');
  assert.equal(slugOf('Rupkotha Fashion House', '123'), slugOf('Rupkotha Fashion House', '123'));
  assert.match(slugOf('Rupkotha Fashion House', '123'), /^rupkotha-fashion-house-[a-z0-9]{1,5}$/);
  assert.notEqual(slugOf('Same Name', '1'), slugOf('Same Name', '2'));
  assert.match(slugOf('রূপকথা ফ্যাশন', '9'), /^business-[a-z0-9]{1,5}$/);
});
