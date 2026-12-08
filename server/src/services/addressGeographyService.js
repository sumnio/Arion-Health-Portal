import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { httpError } from '../utils/httpError.js';

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/psgc');
const indexPath = path.join(dataDirectory, 'index.json');
let indexCache;
const areaCache = new Map();

function loadIndex() {
  if (!indexCache) indexCache = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
  return indexCache;
}

function loadArea(code) {
  if (!/^\d{10}$/.test(String(code))) return null;
  if (!areaCache.has(code)) {
    const file = path.join(dataDirectory, 'areas', `${code}.json`);
    if (!fs.existsSync(file)) return null;
    areaCache.set(code, JSON.parse(fs.readFileSync(file, 'utf8')));
  }
  return areaCache.get(code);
}

function region(code) { return loadIndex().regions.find((item) => item.code === code) ?? null; }

export function getAddressGeography() {
  return {
    source: loadIndex().source,
    published: loadIndex().published,
    regions: loadIndex().regions.map(({ code, name, provinces, independent }) => ({ code, name, provinces, independent })),
  };
}

export function getAddressArea(code) {
  const area = loadArea(String(code));
  if (!area) throw httpError(404, 'ADDRESS_AREA_NOT_FOUND', 'The selected address area was not found.');
  return { code: area.code, name: area.name, kind: area.kind, cities: area.cities };
}

function required(value, field) {
  if (typeof value !== 'string' || !value.trim()) throw httpError(400, 'INVALID_ADDRESS', `${field} is required.`);
  return value.trim();
}

export function validateStructuredAddress(value, { requiredAddress = true } = {}) {
  if (value == null && !requiredAddress) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw httpError(400, 'INVALID_ADDRESS', 'Provide a complete structured Philippine address.');
  const regionCode = required(value.region_code, 'region_code');
  const cityCode = required(value.city_municipality_code, 'city_municipality_code');
  const barangayCode = required(value.barangay_code, 'barangay_code');
  const addressLine = required(value.address_line, 'address_line');
  if (addressLine.length > 200) throw httpError(400, 'INVALID_ADDRESS', 'address_line must not exceed 200 characters.');
  const selectedRegion = region(regionCode);
  if (!selectedRegion) throw httpError(400, 'INVALID_ADDRESS', 'The selected region is invalid.');

  const provinceCode = value.province_code == null || value.province_code === '' ? null : String(value.province_code);
  const isIndependent = selectedRegion.independent.some((item) => item.code === cityCode);
  let areaCode = provinceCode;
  if (isIndependent) {
    if (provinceCode) throw httpError(400, 'INVALID_ADDRESS', 'Independent cities must not include a province.');
    areaCode = cityCode;
  } else {
    if (!provinceCode || !selectedRegion.provinces.some((item) => item.code === provinceCode)) throw httpError(400, 'INVALID_ADDRESS', 'Select a valid province for this region.');
  }
  const area = loadArea(areaCode);
  const city = area?.cities?.find((item) => item.code === cityCode);
  const barangay = city?.barangays?.find(([code]) => code === barangayCode);
  if (!city || !barangay) throw httpError(400, 'INVALID_ADDRESS', 'The city/municipality and barangay must belong to the selected area.');
  const province = provinceCode ? selectedRegion.provinces.find((item) => item.code === provinceCode) : null;
  return {
    region_code: selectedRegion.code,
    region_name: selectedRegion.name,
    province_code: province?.code ?? null,
    province_name: province?.name ?? null,
    city_municipality_code: city.code,
    city_municipality_name: city.name,
    barangay_code: barangay[0],
    barangay_name: barangay[1],
    address_line: addressLine,
  };
}

