# NexCart frontend

React and Vite client for the Spring Boot marketplace.

## Local development

Start PostgreSQL and the existing backend with its datasource, JWT and
Cloudinary environment configuration. With Java 21 installed, run from
`backend/` in PowerShell:

```powershell
.\mvnw.cmd spring-boot:run
```

The backend inventory rollout guide covers the manual database migration.
Use an installed Maven with `mvn spring-boot:run` if the wrapper is unavailable.

From `frontend/`:

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Open `http://127.0.0.1:5500`. This exact browser origin is allowed by the
current Spring WebSocket configuration. Set `NEXCART_BACKEND_URL` in the
frontend environment if the backend is listening elsewhere. Vite proxies
`/api` and WebSocket upgrades to the configured server. No frontend environment
variable should contain credentials.

Use `npm test` for the transport contract checks and `npm run build` for a
production bundle. Serve `dist/` with SPA fallback, forwarding `/api` and
`/ws` upgrades to the backend before the fallback. Set the backend environment
variable `NEXCART_WEBSOCKET_ALLOWED_ORIGIN` to the exact deployed browser
origin, including the scheme and any non-default port.

## Structure

`src/App.jsx` defines navigation and protected routes. `src/session.jsx`
owns the browser session; `src/api.js` groups HTTP operations by backend
feature. The catalog, seller, orders, admin, auth and messaging modules own
their screens. `src/ui.jsx` and `src/style.css` provide shared UI.

The catalog hides non-active records client-side, so a server page can have
fewer visible cards than its configured page size. The seller editor and product detail page fetch saved images from the product image endpoint. Seller order pages contain each order once, with totals for the seller?s own lines.


## Verified backend limitations

Image upload and deletion require configured Cloudinary credentials. The
frontend does not cache image metadata across sessions or simulate uploads.
