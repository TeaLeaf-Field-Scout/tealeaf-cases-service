# TeaLeaf Field Scout — Cases & Clinical Diagnosis Service

> **IN2901 Software Development Project — Group 09 · Member 4 Backend Microservice**

[![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-0.45-C5F74F?logo=drizzle&logoColor=black)](https://orm.drizzle.team/)
[![Jest](https://img.shields.io/badge/Jest-30-C21325?logo=jest&logoColor=white)](https://jestjs.io/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![Oxlint](https://img.shields.io/badge/Lint-Oxlint-0F172A)](https://oxc.rs/)

Backend microservice for the **Disease Expert** workflow of **TeaLeaf Field Scout**, responsible for expert case intake, official clinical diagnosis, immutable versioned disease catalog management, case history auditing, and the read-only **Advisory AI Diagnostic Assistant**.

---

## Table of Contents

- [Architecture & Service Ownership](#architecture--service-ownership)
- [Tech Stack](#tech-stack)
- [Database Schema (`cases_db`)](#database-schema-cases_db)
- [Getting Started](#getting-started)
- [Available Scripts](#available-scripts)
- [API Overview (`/api/v1`)](#api-overview-apiv1)
- [Security & Reliability Safeguards](#security--reliability-safeguards)
- [Project Structure](#project-structure)

---

## Architecture & Service Ownership

`tealeaf-cases-service` follows **Database-per-Service** isolation and **Clean Architecture** boundaries:

```mermaid
flowchart LR
  Web["TeaLeaf Web App<br/>(React 19 · Cases UI)"] -->|REST + JWT / Dev Headers| API["tealeaf-cases-service<br/>(NestJS 12 · :3004)"]
  API -->|Drizzle ORM · cases_runtime| DB[("PostgreSQL 17<br/>cases_db · :15435")]
  API -->|Read-only JWT forward| Capture["Capture Service<br/>(Signed Evidence URLs)"]
  API -->|Transactional Outbox| Bus["Cross-Service Events<br/>(Review · Analytics)"]
```

### Owned Boundaries
- **Exclusive Database:** `cases_db` (PostgreSQL 17) — zero cross-service SQL joins or foreign keys.
- **Owned Business IDs (Atomic PostgreSQL Sequences — never `MAX(id)+1`):**
  - `CASE-000xxx` (Expert Cases)
  - `DIAG-000xxx` (Official Diagnoses)
  - `DIS-000xxx` (Catalog Diseases)
  - `SYM-000xxx` (Standardized Symptoms)
- **External References Only:** `REF` (Review), `OBS` / `OBSR` / `IMG` (Capture), `USR` / `EST` / `DIV` (Identity).
- **Location Hierarchy:** Strictly **`Estate (EST)` → `Division (DIV)`**.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | NestJS 12 (`@nestjs/platform-express`, `@nestjs/swagger`, `@nestjs/config`) |
| **Language** | TypeScript (ESM, strict mode) |
| **Database** | PostgreSQL 17 (Docker Compose on port `15435`) |
| **ORM & Migrations** | Drizzle ORM + Drizzle Kit SQL migrations |
| **Validation** | `class-validator` + `class-transformer` |
| **Testing & Linting** | Jest 30 + Supertest, Oxlint, Prettier |

---

## Database Schema (`cases_db`)

Provisioned with **3 least-privilege PostgreSQL roles**:
- `cases_admin` — Docker container bootstrap
- `cases_migrator` — owns `cases_db` and executes Drizzle SQL migrations
- `cases_runtime` — used by NestJS at runtime (CRUD + sequence `USAGE` only; **zero DDL privileges**)

### 13 Tables & 4 Sequences
| Domain | Tables |
| :--- | :--- |
| **Disease Catalog** | `catalog_versions`, `diseases`, `symptoms`, `disease_symptoms`, `catalog_drafts` |
| **Cases & Clinical** | `pending_referrals`, `cases`, `diagnoses`, `follow_up_plans`, `case_timeline_events` |
| **Reliability & Integration** | `outbox_events`, `processed_events`, `idempotency_keys` |
| **Atomic Sequences** | `case_business_id_seq`, `diagnosis_business_id_seq`, `disease_business_id_seq`, `symptom_business_id_seq` |

---

## Getting Started

### Prerequisites
- Node.js 22+ (or 26)
- Docker Desktop (running)

### 1. Install Dependencies
```powershell
npm.cmd install
```

### 2. Configure Local Environment Files
Copy the example files and set local passwords privately (**never commit `.env*` secrets**):
```powershell
Copy-Item .env.example .env
Copy-Item .env.postgres.example .env.postgres
Copy-Item .env.migration.example .env.migration
```

### 3. Start PostgreSQL 17 & Provision Roles
```powershell
docker compose up -d
docker compose ps
```

### 4. Apply Migrations & Seed Development Data
```powershell
npm.cmd run db:migrate
npm.cmd run db:seed
```

### 5. Run the Service
```powershell
npm.cmd run start:dev
```

- **Base URL:** `http://127.0.0.1:3004/api/v1`
- **Health Check:** `GET http://127.0.0.1:3004/api/v1/health`
- **Database Health:** `GET http://127.0.0.1:3004/api/v1/health/database`

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm.cmd run start:dev` | Start NestJS in watch mode |
| `npm.cmd run build` | Compile TypeScript into `dist/` |
| `npm.cmd run lint` | Run Oxlint static analysis |
| `npm.cmd run test` | Run Jest unit test suites |
| `npm.cmd run test:e2e` | Run end-to-end tests |
| `npm.cmd run db:generate` | Generate Drizzle SQL migration from `schema.ts` |
| `npm.cmd run db:migrate` | Apply pending SQL migrations via `.env.migration` |
| `npm.cmd run db:seed` | Run repeatable development database seed |
| `npm.cmd run format` | Format source files with Prettier |

---

## API Overview (`/api/v1`)

| Group | Endpoints | Notes |
| :--- | :--- | :--- |
| **Health** | `GET /health`, `GET /health/database` | Liveness & PostgreSQL connectivity (`SELECT 1`) |
| **Disease Catalog** | `GET /catalog/active`, `GET /catalog/diseases`, `GET /catalog/diseases/:diseaseId`, `GET /catalog/versions`, `POST /catalog/drafts`, `POST /catalog/versions/publish`, `POST /catalog/diseases/:diseaseId/deactivate` | Versioned catalog; historical diagnoses remain pinned |
| **Cases & Diagnosis** | `GET /cases`, `GET /cases/:caseId`, `GET /cases/history`, `GET /cases/referrals/:referralId`, `POST /cases/referrals/:referralId/link`, `POST /cases/:caseId/diagnose`, `POST /cases/:caseId/close` | Estate-scoped, optimistic locking (`expectedVersion`), idempotent writes |
| **Advisory AI** | `POST /assistant/prompt` | Strictly read-only, catalog-grounded with deterministic offline fallback |

---

## Security & Reliability Safeguards

- **Authentication (`AuthGuard`):** Supports `dev_headers` (blocked in production) and `jwt` (fails closed until RS256 JWKS verification is enabled).
- **Authorization (`RolesGuard` & `assertEstateInScope`):** Enforces `@Roles(...)` (`403 auth.forbidden_role`) and estate scope (`403 auth.forbidden_scope` on out-of-scope estates such as `EST-003`).
- **Transactional Idempotency (`executeIdempotent`):** Uses PostgreSQL `pg_advisory_xact_lock` + `idempotency_keys` (24-hour TTL; replays matching retries and rejects conflicting payloads with `409 IDEMPOTENCY_CONFLICT`).
- **Structured Error Envelope (`HttpExceptionFilter`):** Returns `{ code, message, correlationId, details }`, validates `X-Correlation-Id`, and never leaks SQL errors or stack traces on `500`.

---

## Project Structure

```text
tealeaf-cases-backend/
├── drizzle/                        # Generated Drizzle SQL migrations & snapshots
├── scripts/
│   ├── provision-db.sql            # 3-role least-privilege PostgreSQL setup
│   └── seed.ts                     # Repeatable seed script
├── src/
│   ├── auth/                       # AuthGuard, RolesGuard, CurrentUser, estate-scope helper
│   ├── common/
│   │   ├── filters/                # Global HttpExceptionFilter
│   │   ├── middleware/             # CorrelationIdMiddleware
│   │   └── utils/                  # Transactional idempotency helper
│   ├── config/                     # Typed configuration & env validation
│   ├── infrastructure/
│   │   ├── database/               # Drizzle provider, pg pool & 13-table schema
│   │   └── health/                 # Liveness & DB readiness endpoints
│   ├── app.module.ts
│   └── main.ts
├── compose.yaml                    # PostgreSQL 17 local Docker Compose
├── drizzle.config.ts               # Drizzle Kit configuration (.env.migration)
└── package.json
```
