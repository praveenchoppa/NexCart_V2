import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'vite';
import { createRequire } from 'node:module';

test('all marketplace routes render and protect seller, buyer, and admin views', async () => {
  const bundle = await build({
    logLevel: 'error',
    build: {
      ssr: 'test/fixtures/routes.jsx',
      write: false,
      rollupOptions: { output: { format: 'cjs' } },
    },
  });
  const cjs = { exports: {} };
  new Function('require', 'module', 'exports', bundle.output[0].code)(
    createRequire(import.meta.url), cjs, cjs.exports,
  );
  const { App, SessionProvider, decodeToken } = cjs.exports;
  const { MemoryRouter } = createRequire(import.meta.url)('react-router-dom');
  let token;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => token, removeItem() {}, setItem() {} },
  });
  try {
    function setRole(role, expiresIn = 60) {
      token = 'test.' + Buffer.from(JSON.stringify({ sub: 'tester@example.test', role, exp: Math.floor(Date.now() / 1000) + expiresIn })).toString('base64url') + '.test';
    }
    function render(path) {
      return renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, h(SessionProvider, null, h(App))));
    }

    assert.match(render('/'), /Find what you need/);
    assert.match(render('/login'), /Welcome back/);
    assert.match(render('/register'), /Create your account/);
    assert.doesNotMatch(render('/cart'), /Your cart/);
    assert.doesNotMatch(render('/admin'), /Admin dashboard/);
    setRole('USER', -10);
    assert.equal(decodeToken(token), null);
    setRole('USER');
    for (const [path, heading] of [
      ['/catalog', 'Browse listings'], ['/products/3', 'Loading'], ['/cart', 'Your cart'],
      ['/orders', 'My orders'], ['/orders/5', 'Order details'], ['/orders/5/placed', 'Order placed'],
      ['/seller', 'Seller dashboard'], ['/seller/listings', 'My listings'],
      ['/seller/listings/new', 'Create a listing'], ['/seller/listings/3/edit', 'Edit listing'],
      ['/seller/orders', 'Seller orders'], ['/messages', 'Choose a conversation'],
      ['/messages/3', 'Conversation #3'], ['/admin', 'Administrator access required'],
      ['/unknown', 'Page not found'],
    ]) assert.ok(render(path).includes(heading), path + ' should render ' + heading);

    setRole('ADMIN');
    for (const [path, heading] of [
      ['/admin', 'Admin dashboard'], ['/admin/products', 'Manage products'],
      ['/admin/products/4/edit', 'Edit listing'], ['/admin/orders', 'All orders'], ['/admin/categories', 'Categories'],
    ]) assert.ok(render(path).includes(heading), path + ' should render ' + heading);
  } finally {
    delete globalThis.localStorage;
  }
});
