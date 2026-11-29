import test from 'node:test';
import assert from 'node:assert/strict';
import { allPages, authApi, createApi, query, request } from '../src/api.js';

function simulate(t, responses) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, ...options });
    const [body, status = 200, type = 'application/json'] = responses.shift();
    return new Response(body, { status, headers: { 'Content-Type': type } });
  });
  return calls;
}

test('auth sends the declared JSON payload without a bearer token', async t => {
  const calls = simulate(t, [['{"token":"test-session"}']]);
  const body = { email: 'person@example.test', password: 'test-password' };
  assert.deepEqual(await authApi.login(body), { token: 'test-session' });
  assert.equal(calls[0].url, '/api/auth/login');
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(calls[0].body), body);
});

test('catalog encodes query parameters without dropping zero', () => {
  assert.equal(query({ page: 0, name: 'desk lamp', categoryId: '', maxPrice: null }), '?page=0&name=desk+lamp');
});

test('cart handles 404, empty 200, 204, and bodyless checkout', async t => {
  const calls = simulate(t, [[null, 404], [null], [null, 204], ['{"orderId":7}', 201]]);
  const api = createApi('test-session');
  assert.deepEqual(await api.cart.get(), { items: [], totalPrice: 0 });
  assert.equal(await api.cart.add(5, 2), undefined);
  assert.equal(await api.cart.remove(12), undefined);
  assert.deepEqual(await api.orders.checkout(), { orderId: 7 });
  assert.deepEqual(JSON.parse(calls[1].body), { productId: 5, quantity: 2 });
  assert.equal(calls[3].body, undefined);
  assert.equal(calls[3].headers.Authorization, 'Bearer test-session');
});

test('seller update sends the original version and upload leaves content type to fetch', async t => {
  const calls = simulate(t, [['{"version":4}'], ['{"imageUrl":"https://example.test/image"}', 201]]);
  const api = createApi('test-session');
  assert.deepEqual(await api.products.update(2, { stock: 3, version: 3 }), { version: 4 });
  assert.equal(JSON.parse(calls[0].body).version, 3);
  await api.products.upload(2, new File(['image'], 'test.png', { type: 'image/png' }));
  assert.equal(calls[1].headers['Content-Type'], undefined);
  assert.equal(calls[1].body.get('image').name, 'test.png');
});

test('API reports backend validation and non-JSON errors', async t => {
  simulate(t, [['{"message":"Insufficient stock"}', 400], ['Bad gateway', 502, 'text/plain']]);
  await assert.rejects(request('/orders'), { status: 400, message: 'Insufficient stock' });
  await assert.rejects(request('/products'), { status: 502, message: 'Request failed (502).' });
});

test('allPages walks Spring Page responses', async () => {
  const pages = await allPages(async ({ page }) => ({ content: [page], totalPages: 3 }));
  assert.deepEqual(pages, [0, 1, 2]);
});

test('fresh image reads fetch saved metadata and allow an empty gallery', async t => {
  const saved = { id: 7, productId: 2, imageUrl: 'https://example.test/image.jpg' };
  const requests = simulate(t, [[JSON.stringify([saved])], [JSON.stringify([saved])], ['[]']]);
  assert.deepEqual(await createApi('seller-token').products.images(2), [saved]);
  assert.deepEqual(await createApi('buyer-token').products.images(2), [saved]);
  assert.deepEqual(await createApi('buyer-token').products.images(3), []);
  assert.deepEqual(requests.map(call => call.url), ['/api/products/2/images', '/api/products/2/images', '/api/products/3/images']);
  assert.equal(requests[1].method, 'GET');
  assert.equal(requests[1].headers.Authorization, 'Bearer buyer-token');
});
