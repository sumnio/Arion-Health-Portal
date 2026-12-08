import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createAuthModule } from '../src/services/authModule.js';
import { createEmailModule } from '../src/services/emailModule.js';

function captureApp(nodeEnv, key) {
  const deliveries = [];
  const emailModule = createEmailModule({ emailProvider: 'fake' }, { capture: deliveries });
  const authModule = createAuthModule({
    authSecret: 'uat-capture-auth-secret-1234567890',
    mfaEncryptionKey: Buffer.alloc(32, 8).toString('base64'),
    accountTokenHmacSecret: 'uat-capture-token-secret-1234567890',
    nodeEnv,
    emailModule,
  });
  return { app: createApp({ nodeEnv, authSecret: 'uat-capture-auth-secret-1234567890', uatEmailCaptureKey: key }, { authModule }), deliveries };
}

async function withServer(app, callback) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try { await callback(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise((resolve) => server.close(resolve)); }
}

test('development fake-email capture requires the local key and returns only captured test messages', async () => {
  const key = 'uat-local-capture-key';
  const context = captureApp('development', key);
  context.deliveries.push({ to: 'uat@example.invalid', type: 'registration_verification', text: 'Your code is 123456.' });
  await withServer(context.app, async (base) => {
    const denied = await fetch(`${base}/api/e2e/email-capture/latest?recipient=uat%40example.invalid`, { headers: { 'x-e2e-capture-key': 'wrong' } });
    assert.equal(denied.status, 404);
    const response = await fetch(`${base}/api/e2e/email-capture/latest?recipient=uat%40example.invalid`, { headers: { 'x-e2e-capture-key': key } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { code: '123456' });
  });
});

test('production never mounts the UAT email capture route even when a key is supplied', async () => {
  const context = captureApp('production', 'uat-local-capture-key');
  await withServer(context.app, async (base) => {
    const response = await fetch(`${base}/api/e2e/email-capture/latest?recipient=uat%40example.invalid`, { headers: { 'x-e2e-capture-key': 'uat-local-capture-key' } });
    assert.equal(response.status, 404);
  });
});
