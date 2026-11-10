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
  assert.deepEqual(where('House 3, Road 7, Banani, Dhaka, Bangladesh'), { dist: 'Dhaka', area: 'Banani', div: 'Dhaka', prec: 'area' });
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
