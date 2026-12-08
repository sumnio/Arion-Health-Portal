import test from 'node:test';
import assert from 'node:assert/strict';
import { getAddressGeography, getAddressArea, validateStructuredAddress } from '../server/src/services/addressGeographyService.js';

test('PSGC geography exposes regions and independent NCR cities', () => {
  const geography = getAddressGeography();
  assert.equal(geography.regions.length, 18);
  assert.ok(geography.regions[0].independent.some(item => item.name.includes('Parañaque')));
});

test('structured address is normalized from PSGC codes', () => {
  const address = validateStructuredAddress({ region_code: '1300000000', city_municipality_code: '1381000000', barangay_code: '1381000001', address_line: '1 Main Street' });
  assert.equal(address.province_code, null);
  assert.equal(address.barangay_name, 'Baclaran');
});

test('area lookup returns dependent cities and barangays', () => {
  const area = getAddressArea('1381000000');
  assert.equal(area.cities[0].code, '1381000000');
  assert.ok(area.cities[0].barangays.length > 0);
});

test('provincial addresses require the matching province hierarchy', () => {
  const address = validateStructuredAddress({ region_code: '0100000000', province_code: '0102800000', city_municipality_code: '0102801000', barangay_code: '0102801001', address_line: '1 Main Street' });
  assert.equal(address.province_name, 'Ilocos Norte');
  assert.throws(() => validateStructuredAddress({ region_code: '0100000000', province_code: '0102900000', city_municipality_code: '0102801000', barangay_code: '0102801001', address_line: '1 Main Street' }), /selected area|city\/municipality/i);
});

