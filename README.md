# NexCart V2

**A Full-Stack Student Marketplace | React · Spring Boot · PostgreSQL**

NexCart V2 is a full-stack marketplace designed for students to buy and sell campus essentials. It connects buyers and sellers through product listings, order management, and real-time messaging.

The project focuses not only on functionality but also on backend engineering concepts such as transaction management, inventory concurrency, authentication, authorization, and data consistency.

---

<!-- Replace the placeholders below with your actual screenshot paths. -->

### Marketplace

<img width="2866" height="1482" alt="Screenshot 2026-11-29 183118" src="https://github.com/user-attachments/assets/88dd7cb1-6343-4dbc-a96c-dbca200a35e4" />


### Product Details

<img width="2852" height="1526" alt="Screenshot 2026-11-29 183248" src="https://github.com/user-attachments/assets/984b9b18-ee5c-432d-a319-fb01fa82f076" />


### Authentication

<img width="2844" height="1532" alt="Screenshot 2026-11-29 183049" src="https://github.com/user-attachments/assets/1d7f3f04-8be5-4eea-9a90-7f10a09cbe79" />

### Buyer Orders

<img width="2842" height="1530" alt="Screenshot 2026-11-29 183140" src="https://github.com/user-attachments/assets/644430b1-32a7-4877-8465-0d08b4f32312" />


### Product Management

<img width="2844" height="1530" alt="Screenshot 2026-11-29 183203" src="https://github.com/user-attachments/assets/a9eee1dd-0343-492d-a33e-58030ad3bb6d" />


### Real-Time Messaging

<img width="2848" height="1528" alt="Screenshot 2026-11-29 183316" src="https://github.com/user-attachments/assets/6815efa1-46c6-46aa-b0c1-a1d3bda6b65c" />


---

## Features

### Authentication and Authorization
- JWT-based registration and authentication.
- Persistent frontend sessions.
- Role-based access control for USER and ADMIN.
- Resource ownership validation.

### Product Marketplace
- Browse and search product listings.
- Category and price filtering.
- Sorting and pagination.
- Detailed product views.
- Cloudinary image upload, retrieval, and deletion.

### Shopping Cart and Orders
- Add, update, and remove cart items.
- Automatic merging of duplicate cart entries.
- Server-calculated order totals.
- Transactional checkout.
- Buyer order history and details.
- Seller order management and pagination.
- Order status transition validation.

### Seller Management
- Create, update, and delete product listings.
- Version-aware product updates.
- Product image management.
- View and manage incoming orders.

### Admin Management
- Category management.
- Product maintenance.
- Order management.
- Validated order status transitions.

### Real-Time Messaging
- Buyer-seller conversations.
- REST-based message history.
- WebSocket communication using STOMP.
- JWT-authenticated WebSocket connections.
- Conversation authorization.
- Message persistence and live delivery.

---

## Backend Engineering Highlights

NexCart V2 implements several important backend engineering concepts.

### Transaction Management
- Transactional checkout operations.
- Atomic inventory updates.
- Stock restoration during order cancellation.
- Rollback when validation or inventory operations fail.

### Concurrency Control
- Pessimistic locking for critical inventory operations.
- Deterministic product lock ordering during multi-product operations.
- Optimistic locking using JPA `@Version` for product updates.
- Buyer and order-level locking where required.

### Data Integrity
- Database-level unique constraint for cart-product combinations.
- Duplicate cart-item consolidation through a manual migration.
- Inventory validation before checkout and cancellation.
- DTO validation and centralized exception handling.

### Testing
- Unit and integration testing.
- PostgreSQL-backed concurrency tests.
- API contract and frontend route tests.
- Regression tests for important business workflows.

---

## Technology Stack

| Area | Technologies |
|---|---|
| Frontend | JavaScript, React 19, Vite 6 |
| Routing | React Router |
| UI | Lucide React, CSS |
| Real-Time Communication | STOMP.js, WebSocket |
| Backend | Java 21, Spring Boot 4 |
| Security | Spring Security, JWT |
| Persistence | Spring Data JPA, Hibernate |
| Database | PostgreSQL |
| Image Storage | Cloudinary |
| Backend Testing | JUnit, Mockito, MockMvc, H2, PostgreSQL |
| Frontend Testing | Node.js Test Runner |
| Build Tools | Maven, npm |

---

## Architecture

NexCart follows a feature-oriented layered architecture.

### Backend

Each major feature is organized into separate layers:

- **Controller:** Handles HTTP requests and responses.
- **Service:** Contains business logic and transaction boundaries.
- **Repository:** Handles database operations.
- **Entity:** Represents persistent database models.
- **DTO:** Defines request and response structures.

Major backend features include:

`auth` · `user` · `product` · `category` · `cart` · `order` · `messaging`

Shared components include security, configuration, exception handling, and WebSocket configuration.

### Frontend

The React application follows a feature-oriented structure with:

- Feature-specific screens.
- Centralized API communication.
- Authentication and session management.
- Shared UI components.
- Real-time messaging integration.

### High-Level System Architecture

```text
                 BUYERS / SELLERS / ADMIN
                           |
                           v
                  REACT + VITE FRONTEND
                           |
                    HTTP / WebSocket
                           |
                           v
                 SPRING BOOT BACKEND
                           |
           +---------------+---------------+
           |               |               |
           v               v               v
      Controllers      Services       Security
                           |
                           v
                      Repositories
                           |
                           v
                       PostgreSQL

                  Spring Boot Backend
                           |
                           v
                       Cloudinary
                    Product Images
```

---

## Local Setup

### Prerequisites

Install the following:

- Git
- Java JDK 21
- Node.js 22 and npm
- PostgreSQL

### 1. Clone the Repository

```bash
git clone https://github.com/praveenchoppa/NexCart_V2.git
cd NexCart_V2
```

### 2. Configure PostgreSQL

Create a PostgreSQL database named:

```sql
CREATE DATABASE nexcart;
```

The default local datasource targets:

```text
localhost:5432/nexcart
```

Configure the database credentials through environment variables.

### 3. Configure Backend Environment Variables

The backend requires the following environment variables:

| Variable | Purpose |
|---|---|
| `DB_PASSWORD` | PostgreSQL password |
| `SPRING_DATASOURCE_URL` | Optional database URL override |
| `SPRING_DATASOURCE_USERNAME` | Optional database username override |
| `JWT_SECRET` | JWT signing secret (use a strong key of at least 32 bytes) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `NEXCART_WEBSOCKET_ALLOWED_ORIGIN` | Optional allowed WebSocket browser origin |

Never commit actual credentials or secret values to GitHub.

### 4. Apply the Inventory Migration

For an existing database, follow:

[Inventory Concurrency Migration Guide](backend/inventory-concurrency.md)

For a new database:

1. Start the backend once to create the base schema.
2. Stop the backend.
3. Apply the manual inventory migration.
4. Start the backend again.

The migration adds product versioning and enforces cart-line uniqueness.

### 5. Run the Backend

Open a terminal:

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

Backend default address:

```text
http://127.0.0.1:8080
```

On macOS/Linux:

```bash
./mvnw spring-boot:run
```

### 6. Run the Frontend

Open another terminal:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Open:

[http://127.0.0.1:5500](http://127.0.0.1:5500)

If your backend runs at a different address, configure `NEXCART_BACKEND_URL` in `frontend/.env`.

The Vite development server proxies REST requests under `/api` and WebSocket connections under `/ws`.

### 7. Initial Application Setup

- Register a regular user account to explore the marketplace.
- An ADMIN account must be provisioned separately.
- Create a category through the admin interface before creating product listings.
- Configure Cloudinary credentials to use product image uploads.

---

## Testing

### Backend Tests

Run from the `backend` directory:

```powershell
.\mvnw.cmd test
```

The standard suite uses H2 and mocked dependencies.

PostgreSQL integration tests can be enabled using:

| Variable | Purpose |
|---|---|
| `NEXCART_TEST_POSTGRES_URL` | Disposable PostgreSQL test database URL |
| `NEXCART_TEST_POSTGRES_USER` | PostgreSQL test username |
| `NEXCART_TEST_POSTGRES_PASSWORD` | PostgreSQL test password, if required |

These tests create and drop a dedicated test schema. Always use a disposable test database, separate from your development database.

Refer to the [PostgreSQL testing guide](backend/inventory-concurrency.md#postgresql-tests).

### Frontend Tests and Build

Run from the `frontend` directory:

```bash
npm ci
npm test
npm run build
```

The production build is generated inside:

```text
frontend/dist/
```

---

## Real-Time Messaging

The application uses WebSocket communication with STOMP.

- WebSocket endpoint: `/ws`
- Application destination: `/app/chat.send`
- Conversation subscription: `/topic/conversations/{conversationId}`

The STOMP connection uses bearer authentication, and conversation access is authorized before messages are delivered.

A standalone WebSocket tester is also available:

[WebSocket Tester](backend/websocket-test/index.html)

---

## Project Goals

NexCart V2 was built as a practical engineering project to explore:

- Full-stack application development.
- Feature-oriented backend architecture.
- REST API design.
- Authentication and authorization.
- Relational database modeling.
- Transaction management.
- Concurrency and consistency.
- Real-time communication.
- Automated testing.

The goal was to build an application that demonstrates not only frontend and backend functionality but also the engineering decisions behind reliable business workflows.

---

## Author

**Praveen Choppa**

GitHub: [@praveenchoppa](https://github.com/praveenchoppa)

Project Repository: [NexCart V2](https://github.com/praveenchoppa/NexCart_V2)

---

*Built with Java, Spring Boot, React, and a focus on understanding real-world backend engineering.*
