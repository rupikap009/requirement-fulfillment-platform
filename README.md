# Assemble

**Turn a complex requirement into a coordinated plan.**

Assemble is a requirement-first platform for individuals and organisations that need several businesses or service providers to work together. A user describes an outcome; Assemble helps structure the work, map dependencies, discover verified providers, collect quotations, create a shared collaboration and track delivery.

The initial product focus is event fulfilment for colleges and organisations in Hyderabad. The underlying workflow is designed to support other multi-provider requirements over time.

> **Product validation:** Assemble is a working MVP, not proof of product-market fit. Validate it with real organisers and local businesses. Do not treat AI suggestions as approved requirements, or provider profiles as real or verified unless the application explicitly records that status.

## Product workflow

```text
Requirement
    → AI understanding and clarification
    → Editable fulfilment plan
    → Dependencies
    → Verified provider discovery
    → Quote requests and comparison
    → Provider collaboration
    → Task execution
    → Completion and reviews
```

The core product is multi-provider fulfilment—not a directory, shopping cart, social feed, or general-purpose project manager. AI-generated plan components are suggestions and must be reviewed by the user. The system does not fabricate providers, quotations, availability, reviews, or provider verification.

## Public interactive demo

The sign-in screen includes **Explore the interactive demo**, which opens a self-contained walkthrough of a sample two-day college technology festival in Hyderabad. Visitors can try editing the sample plan, selecting sample providers and quotations, changing task states, adding a sample-only update and marking the scenario complete without creating an account.

All demo businesses, fit scores, prices, quotations and work updates are fictional examples. Demo interactions stay in temporary browser state; they do not call the API, create records, or contact providers. The demo is for understanding the product flow and is not evidence that the underlying AI or live provider network has completed those actions. Use an account and real participating businesses to validate the production workflow.

## What is implemented

- Account registration and login using secure, HTTP-only session cookies.
- Requirement creation, editing, AI analysis, editable components and dependency validation. Once any quotation request exists, the approved plan is locked to preserve quoted scope and history.
- Provider business profiles, categories, capability and capacity details, service areas, availability, pricing ranges, portfolio metadata, and administrator verification.
- Discovery restricted to verified businesses, with weighted capability, location, capacity, budget, availability and review matching. A provider whose declared maximum capacity is below the request is excluded; unknown capacity is scored conservatively.
- Requirement-specific quotation requests, provider responses, negotiation statuses, and quotation messages.
- Collaboration creation from submitted quotations, provider membership, assigned tasks, task dependencies, scoped workspace messages, and notifications.
- Completion confirmation and verified-completion reviews.
- Admin tools for provider verification, user status, reports and requirement review.
- SQLite for local development and PostgreSQL for deployment, managed through Alembic migrations.

AI analysis uses Google Gemini when configured. Without an API key, the endpoint returns a clear configuration error; it does not silently substitute generated data.

## Technology

| Area | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, custom responsive CSS |
| API | Python, FastAPI, Pydantic |
| Persistence | SQLAlchemy, SQLite locally, PostgreSQL in deployment |
| Migrations | Alembic |
| Authentication | Argon2 password hashing, signed session tokens in HTTP-only cookies |
| AI | Google Gemini API with schema-validated structured output |
| Hosting blueprint | Render static site, Python web service and PostgreSQL |

## Run locally

Requirements: Node.js 20+ (or a current supported LTS), npm, Python 3.11+, and pip.

### 1. Install frontend dependencies

```sh
npm ci
```

### 2. Configure and run the API

```sh
python -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
pip install -r backend/requirements-dev.txt  # needed only for backend tests
cp backend/.env.example backend/.env
cd backend
uvicorn app.main:app --reload
```

The API is available at `http://localhost:8000`; interactive API documentation is at `http://localhost:8000/docs` in development. Development startup creates the SQLite schema automatically. To use Gemini, set `GEMINI_API_KEY` in `backend/.env`. Without it, sign-up, requirements and other non-AI workflows remain available.

### 3. Run the frontend

In another terminal, from the repository root:

```sh
npm run dev
```

Vite starts at `http://localhost:5173` and uses `http://localhost:8000/api/v1` by default. Override the API base URL with `VITE_API_URL` in the frontend environment when needed. Do not put backend secrets in frontend variables; `VITE_*` values are exposed to the browser.

### 4. Run checks

```sh
npm run build
cd backend
pytest
```

The tests exercise API-backed requirement planning, ownership boundaries, provider verification and capacity matching, quotations, collaboration, task completion and reviews.

## Configuration

Copy `backend/.env.example` to `backend/.env` for local API development. Important settings:

| Variable | Purpose |
|---|---|
| `APP_ENV` | Set to `development` locally and `production` when deployed. |
| `SECRET_KEY` | Strong, private signing key. Production rejects the development default. |
| `DATABASE_URL` | SQLite URL locally; PostgreSQL is required in production. |
| `WEB_ORIGINS` | Allowed frontend origin(s), comma-separated. |
| `WEB_ORIGINS_EXTRA` | Additional allowed frontend origins, comma-separated. |
| `GEMINI_API_KEY` | Optional locally; required to enable Gemini analysis. Keep it server-side. |
| `GEMINI_MODEL` | Gemini model name; defaults to `gemini-2.5-flash`. |
| `ACCESS_TOKEN_MINUTES` | Session token lifetime in minutes. |

Never commit `.env` files, API keys, database credentials, or production secrets.

### Provision administrator access

Registration never grants administrator privileges based on an email address or deployment setting. First create and verify the intended account through the normal registration flow, then use an operator-controlled shell with the backend environment and database access:

```sh
cd backend
python -m app.cli provision-admin admin@example.com
```

The command only promotes an existing account. Restrict access to the shell/database; do not expose this command through a public API.

## API overview

All application endpoints are under `/api/v1`. The FastAPI docs list request and response schemas in development.

| Area | Representative endpoints |
|---|---|
| Authentication | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| Requirements | `GET/POST /requirements`, `GET/PATCH /requirements/{id}`, `POST /requirements/{id}/analyze`, `PUT /requirements/{id}/plan` |
| Provider matching | `GET /requirements/{id}/matches` |
| Quotations | `POST /requirements/{id}/quote-requests`, `GET /quotes`, `POST /quotes/{id}/respond` |
| Collaboration | `POST /requirements/{id}/collaboration`, `GET /collaborations`, task and message endpoints |
| Businesses | Business profile and provider request endpoints |
| Administration | Business verification, user management, requirement review and reports |
| Operations | `GET /health` |

Authentication is cookie-based. The browser API client includes credentials; frontend origins must be allowed by the API CORS configuration.

## Database migrations

For production and migration testing, run Alembic from `backend/` with `DATABASE_URL` configured:

```sh
cd backend
alembic upgrade head
```

Create future migrations after model changes with:

```sh
alembic revision --autogenerate -m "describe the schema change"
```

Review generated migrations before applying them. Local development uses automatic table creation for convenience; production uses migrations.

## Deploy to Render

`render.yaml` defines a Render Blueprint containing the API, static frontend and PostgreSQL database.

1. Push this repository to GitHub.
2. In Render, create a new **Blueprint Instance** and connect the repository.
3. Set `GEMINI_API_KEY` if AI analysis should be enabled.
4. Review the generated service configuration and deploy. Render builds the frontend and applies Alembic migrations as part of the API build.
5. Open the URL Render assigns to `assemble-web`. The API health check is at `/health`.
6. Register the intended administrator account normally, then provision it from an operator-controlled shell as documented above.

The Blueprint uses Render's free plans to avoid assuming paid spend. **Render free PostgreSQL databases expire after 30 days and are not appropriate for persistent pilot or production data.** Before storing real user or business data, use a paid/persistent database plan, establish backups and retention, and review the deployment's security and privacy requirements. Hosting requires access to the Render account and GitHub repository; this repository alone does not create a live deployment or public URL.

## Trust, privacy and limitations

- AI receives the requirement title, description, location, budget and deadline when the user requests analysis. Do not submit sensitive personal or confidential information unless appropriate consent and safeguards are in place.
- AI output is schema-validated, but can still be incomplete or wrong. Users must review and approve plans and provider selections.
- Only administrator-verified businesses are returned by matching. Verification is a platform status, not a guarantee of service quality.
- Provider capacity and location data are self-reported profile data; confirm scope, availability, price and delivery directly through the quotation workflow.
- Matching weights are initial heuristics, not scientifically validated rankings. Ranking never replaces organizer judgment.
- The MVP does not include online payments, e-signatures, automated negotiation, file upload/storage, a map provider, or automated dispute resolution.
- Verification documents are submitted as metadata and optional links, not uploaded or privately stored files. Only administrators can see submitted document metadata in the verification queue; the admin UI links only to HTTP(S) URLs and shows other values as text.
- Quotation requests lock the requirement plan and quoted requirement scope. Start a separate requirement to quote changed scope; quotation records are not deleted or rewritten to accommodate edits.
- The application has not been market-validated. Run the pilot with consenting organisers and real providers, and label any development-only sample records clearly.

## Repository layout

```text
backend/
  app/
    ai.py             Gemini integration and output validation
    api.py            API routes and workflow logic
    config.py         Environment settings and production checks
    db.py             SQLAlchemy database setup
    main.py           FastAPI application and middleware
    models.py         Persistent data models
    schemas.py        API input and output schemas
    security.py       Passwords, session tokens and access checks
  migrations/         Alembic configuration and schema history
  tests/              API workflow tests
src/
  AppNext.tsx         Main application interface
  api.ts              Credentialed API client
  main.tsx            Frontend entry point
  style.css           Responsive visual system
render.yaml           Render Blueprint configuration
```

## Product principles

1. Start with the outcome a user needs to accomplish.
2. Assemble providers around a requirement and its dependencies.
3. Use capability, capacity and location—not keywords alone—to inform discovery.
4. Keep AI proposals reviewable and keep important decisions with users.
5. Never invent business facts, provider relationships, quotes or reviews.
6. Make discovery useful to smaller local businesses without paid placement.
7. Validate the product with real organisers and businesses before claiming market fit.
