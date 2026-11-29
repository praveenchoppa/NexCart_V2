# NexCart V2

NexCart V2 is a full-stack student marketplace for buying and selling campus essentials. Buyers can browse listings, place orders, and message sellers. Sellers can manage listings and photos. Administrators can manage categories and order fulfilment.

The project runs locally and has not been publicly deployed.

## Features

- JWT registration and sign-in, persistent frontend sessions, and role- and ownership-based access.
- Product search, category and price filters, sorting, pagination, and product details.
- Seller listings with version-aware updates and Cloudinary photo upload, retrieval, and deletion. Saved photos appear in the editor and on product detail pages.
- Cart quantity management, server-calculated totals, atomic checkout, and buyer and seller order views.
- Admin category management, catalog maintenance, and order status transitions, including stock restoration on cancellation.
- Persisted one-to-one chats with REST history, authenticated STOMP subscriptions, and live message delivery.
- Transactional inventory updates with buyer, product, and order row locks. Product versions prevent a stale seller edit from overwriting an inventory change.

## Stack and structure

| Area | Stack |
|---|---|
| Frontend | JavaScript, React 19, Vite 6, React Router, STOMP.js, Lucide React |
| Backend | Java 21, Spring Boot 4.0.7, Spring MVC, Spring Security, Spring Data JPA, Hibernate, JJWT, Spring WebSocket/STOMP |
| Persistence and media | PostgreSQL and Cloudinary |
| Build and tests | Maven, JUnit, Mockito, MockMvc, H2, PostgreSQL integration tests, Node.js test runner |

The repository has two applications. [Backend](backend/) packages controllers, services, repositories, entities, and DTOs by feature. [Frontend](frontend/) separates feature screens from the shared HTTP client, authentication session, and STOMP connection. The Vite development server proxies REST requests under `/api` and WebSocket upgrades at `/ws` to Spring Boot.

## Local setup

Use Git, JDK 21, Node.js 22 with npm, and PostgreSQL. The commands below use PowerShell from the repository root unless indicated otherwise.

### Configure and run the backend

1. Create a local PostgreSQL database. The checked-in datasource targets `localhost:5432/nexcart` with the `postgres` role. Set runtime configuration if your local setup differs.
2. Supply the following variables in the backend process environment. Keep secret values out of Git and out of frontend environment files.

   | Variable | Purpose |
   |---|---|
   | `DB_PASSWORD` | Password for the configured PostgreSQL role |
   | `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME` | Optional overrides for the default datasource |
   | `JWT_SECRET` | Backend signing key. Use a strong random value of at least 32 bytes. |
   | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Configure the Cloudinary client and image writes |
   | `NEXCART_WEBSOCKET_ALLOWED_ORIGIN` | Optional exact WebSocket origin. The default is `http://127.0.0.1:5500`. |

3. On an existing development database, follow the [inventory migration guide](backend/inventory-concurrency.md) before starting the updated backend. On an empty local database, let the backend create the base schema on first startup, then apply the manual migration before using the application. The migration backfills product versions and enforces cart-line uniqueness.
4. Start Spring Boot, normally at `http://127.0.0.1:8080`.

   ```powershell
   cd backend
   .\mvnw.cmd spring-boot:run
   ```

   On macOS or Linux, use `./mvnw spring-boot:run`. If the wrapper is unavailable, use an installed Maven with `mvn spring-boot:run`.

### Run the frontend

In a separate terminal:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Open **http://127.0.0.1:5500**. Use this exact host and port with the default WebSocket allowlist. If the backend runs elsewhere, set `NEXCART_BACKEND_URL` in `frontend/.env`. See the [frontend guide](frontend/README.md) for proxy and static build details.

Register and sign in to browse the catalog. Registration creates a regular user. Admin screens require a separately provisioned `ADMIN` account. A new database starts without marketplace listings. Create a category with an admin account before creating a listing.

## Tests and build

Run backend tests from `backend/`:

```powershell
.\mvnw.cmd test
```

The default backend suite uses H2 and mocks. PostgreSQL tests are enabled when `NEXCART_TEST_POSTGRES_URL` points to a disposable PostgreSQL database and `NEXCART_TEST_POSTGRES_USER` is set. Set `NEXCART_TEST_POSTGRES_PASSWORD` when required. The suite creates and drops a dedicated test schema. Use the [PostgreSQL test instructions](backend/inventory-concurrency.md#postgresql-tests) and keep the development database separate.

Run frontend checks from `frontend/`:

```powershell
npm ci
npm test
npm run build
```

Frontend tests cover API contracts and route rendering. The production build writes `frontend/dist/`.

For manual chat verification, use two signed-in participants in a conversation. The browser connects to `/ws` with bearer authentication in the STOMP `CONNECT` frame, publishes to `/app/chat.send`, and subscribes to `/topic/conversations/{conversationId}`. The [standalone WebSocket tester](backend/websocket-test/index.html) is also available.

## Author

Praveen Choppa ([@praveenchoppa](https://github.com/praveenchoppa))
