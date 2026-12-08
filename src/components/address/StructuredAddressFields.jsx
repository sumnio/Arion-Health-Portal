import { useEffect, useMemo, useState } from 'react';
import { apiClient } from '../../services/apiClient.js';

const empty = { region_code: '', province_code: '', city_municipality_code: '', barangay_code: '', address_line: '' };

export default function StructuredAddressFields({ value = empty, onChange, disabled = false, required = true, idPrefix = 'address' }) {
  const [geography, setGeography] = useState(null);
  const [area, setArea] = useState(null);
  const [loading, setLoading] = useState(false);
  const current = { ...empty, ...(value && typeof value === 'object' ? value : {}) };
  const region = geography?.regions?.find(item => item.code === current.region_code);
  const areaOptions = useMemo(() => region ? [...(region.provinces ?? []).map(item => ({ ...item, kind: 'province' })), ...(region.independent ?? []).map(item => ({ ...item, kind: 'independent' }))] : [], [region]);
  const selectedAreaCode = current.province_code || (region?.independent?.some(item => item.code === current.city_municipality_code) ? current.city_municipality_code : '');
  const areaSelectValue = current.province_code ? current.province_code : (selectedAreaCode ? `ind:${selectedAreaCode}` : '');
  useEffect(() => { apiClient.request('/api/address/geography').then(setGeography).catch(() => setGeography({ regions: [] })); }, []);
  useEffect(() => {
    if (!selectedAreaCode) { setArea(null); return; }
    let active = true; setLoading(true);
    apiClient.request(`/api/address/areas/${selectedAreaCode}`).then(data => active && setArea(data)).catch(() => active && setArea(null)).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [selectedAreaCode]);
  const update = next => onChange?.({ ...current, ...next });
  const select = (label, key, options, isDisabled = false) => <label htmlFor={`${idPrefix}-${key}`}>{label}{required ? ' *' : ''}<select id={`${idPrefix}-${key}`} value={current[key] ?? ''} disabled={disabled || loading || isDisabled} required={required} onChange={event => update({ [key]: event.target.value })}><option value="">Select {label.toLowerCase()}</option>{options.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>;
  function changeRegion(event) { update({ region_code: event.target.value, province_code: '', city_municipality_code: '', barangay_code: '' }); }
  function changeArea(event) {
    const raw = event.target.value; const code = raw.startsWith('ind:') ? raw.slice(4) : raw; const independent = region?.independent?.some(item => item.code === code);
    update({ province_code: independent ? '' : code, city_municipality_code: independent ? code : '', barangay_code: '' });
  }
  const cities = area?.cities ?? [];
  const barangays = cities.find(item => item.code === current.city_municipality_code)?.barangays?.map(([code, name]) => ({ code, name })) ?? [];
  const regionHasProvinces = Boolean(region?.provinces?.length);
  return <fieldset className="structured-address" disabled={disabled}><legend>Residential Address</legend>
    <div className="address-geography-grid">
      <label htmlFor={`${idPrefix}-region`}>Region{required ? ' *' : ''}<select id={`${idPrefix}-region`} value={current.region_code} required={required} onChange={changeRegion}><option value="">Select region</option>{(geography?.regions ?? []).map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
      {regionHasProvinces && <label htmlFor={`${idPrefix}-area`}>Province{required ? ' *' : ''}<select id={`${idPrefix}-area`} value={areaSelectValue} required={required} onChange={changeArea}><option value="">Select province</option>{areaOptions.map(item => <option key={item.code} value={item.kind === 'independent' ? `ind:${item.code}` : item.code}>{item.name}</option>)}</select></label>}
      {!regionHasProvinces && <label htmlFor={`${idPrefix}-area`}>City / Municipality{required ? ' *' : ''}<select id={`${idPrefix}-area`} value={areaSelectValue} required={required} onChange={changeArea}><option value="">Select city or municipality</option>{areaOptions.map(item => <option key={item.code} value={`ind:${item.code}`}>{item.name}</option>)}</select></label>}
      {regionHasProvinces && select('City / Municipality', 'city_municipality_code', cities, !area)}
      {select('Barangay', 'barangay_code', barangays, !current.city_municipality_code || !area)}
    </div>
    <label htmlFor={`${idPrefix}-line`}>House / Unit No., Street, Subdivision{required ? ' *' : ''}<input id={`${idPrefix}-line`} placeholder="Enter your complete street address" value={current.address_line ?? ''} required={required} maxLength={200} onChange={event => update({ address_line: event.target.value })} /></label>
  </fieldset>;
}

