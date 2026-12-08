import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = file => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('shared address UI is used by registration, profile, and walk-in flows', () => {
  const component = read('src/components/address/StructuredAddressFields.jsx');
  assert.match(component, /Residential Address/);
  assert.match(component, /registration-address|city_municipality_code/);
  for (const file of ['src/pages/public/RegisterPage.jsx', 'src/pages/patient/PatientProfile.jsx', 'src/pages/staff/StaffRegisterWalkIn.jsx']) {
    assert.match(read(file), /StructuredAddressFields/);
  }
});

test('address UI keeps dependent fields visible and disabled until selection', () => {
  const component = read('src/components/address/StructuredAddressFields.jsx');
  assert.match(component, /isDisabled/);
  assert.match(component, /!current\.city_municipality_code \|\| !area/);
  assert.match(read('src/styles/public.css'), /address-geography-grid/);
});

