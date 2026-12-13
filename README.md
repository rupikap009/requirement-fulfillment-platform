# Assemble

### Turn a complex requirement into a coordinated plan.

Assemble is a requirement-first business fulfilment platform. It helps people and organisations turn an outcome they want into an editable plan, find suitable providers for its parts, request and compare quotations, coordinate selected businesses, and track work through completion.

> **Live application:** [https://assemble-web.onrender.com](https://assemble-web.onrender.com)
>
> **Interactive walkthrough:** Open the site and choose **Explore the interactive demo** on the sign-in page.
> **Source:** [rupikap009/requirement-fulfillment-platform](https://github.com/rupikap009/requirement-fulfillment-platform)

The initial product domain is event fulfilment for colleges and organisations in Hyderabad. The system is intended to be reusable for other multi-provider requirements, but the wider market opportunity has **not** yet been validated.

---

## Contents

- [Project foundation](#project-foundation)
- [Market hypothesis and validation status](#market-hypothesis-and-validation-status)
- [Users, roles, and journeys](#users-roles-and-journeys)
- [Product scope and feature status](#product-scope-and-feature-status)
- [End-to-end workflows](#end-to-end-workflows)
- [AI and matching](#ai-and-matching)
- [Architecture](#architecture)
- [Data model](#data-model)
- [UI and interactive demo](#ui-and-interactive-demo)
- [Security, privacy, and trust](#security-privacy-and-trust)
- [Local development](#local-development)
- [Configuration](#configuration)
- [API reference](#api-reference)
- [Testing and current verification](#testing-and-current-verification)
- [Deployment](#deployment)
- [Roadmap, measures, and risks](#roadmap-measures-and-risks)
- [Repository structure](#repository-structure)

## Project foundation

### Abstract

Complex real-world work often requires multiple independent suppliers and service providers. Assemble models that work as a structured requirement rather than a loose search or social post: it captures the requested outcome, breaks it into components, records dependencies, finds candidate businesses, and supports quotations and coordinated execution. People retain control over the plan and provider choices.

### Problem statement

Organisers of events, business projects, and community initiatives often discover providers through personal contacts, web searches, referrals, and separate conversations. They must independently determine what services are needed, compare inconsistent offers, coordinate hand-offs, and track commitments. This can make a multi-provider project difficult to plan and manage, especially when suitable local businesses are outside the organiser's network.

### Proposed solution

Provide one requirement-centred workflow to:

1. Capture the intended outcome and constraints.
2. Suggest a structured, editable fulfilment plan.
3. Represent dependencies between components.
4. Discover businesses using category, capability, location, capacity, budget, availability, and recorded feedback.
5. Request and compare provider quotations.
6. Coordinate selected providers through scoped tasks and project updates.
7. Record completion and verified-work feedback.

### Vision and mission

- **Vision:** An accessible coordination layer connecting fragmented local business ecosystems.
- **Mission:** Help people and organisations assemble the providers and resources needed to get real work done, while giving capable local businesses a fair opportunity to be discovered.

### Objectives

- Make a complex need easier to describe and plan.
- Make each suggested component reviewable and editable.
- Help organisers compare actual provider offers rather than invented listings.
- Keep provider responsibilities, dependencies, and progress connected to the originating requirement.
- Test the end-to-end workflow with real organisers and providers before making market-fit claims.

### Boundaries

Assemble is not intended to be a shopping cart, social network, general recruitment portal, or paid-placement business directory. Recommendations support fulfilment; they do not make commitments or decisions on a user's behalf.

## Market hypothesis and validation status

### Initial target market hypothesis

- **Geography:** Hyderabad for the first pilot.
- **Initial domain:** College and organisational events.
- **Potential requirement creators:** College event organisers, NGOs, small businesses, startups, and organisations.
- **Potential providers:** Caterers, event infrastructure and equipment providers, sound and lighting teams, decorators, printers, photographers, transport providers, and event staff.

### Existing alternatives to investigate

Organisers may currently combine general web search, business directories, referrals, messaging groups, direct negotiation, service marketplaces, spreadsheets, and project-management tools. These are categories of alternatives—not the result of a completed competitor study. A sourced competitor comparison, market sizing, pricing analysis, and customer acquisition study remain future research.

### Validation ledger

| Statement | Status |
|---|---|
| The API implements core requirement, provider, quotation, collaboration, and completion flows | Technically exercised by automated workflow tests |
| The sign-in page offers a clickable sample walkthrough | Implemented and locally exercised |
| A real organiser can complete the workflow with the available live provider network | Not established; requires a real-world pilot |
| Local organisers will adopt Assemble instead of their current processes | Unvalidated assumption |
| Enough providers will register, verify, respond, and maintain accurate availability/capacity data | Unvalidated assumption |
| The matching weights improve outcomes for organisers and providers | Unvalidated assumption |
| The product has product-market fit or a measurable market gap | Not established |

No interviews, market-size estimates, paid conversion data, or production pilot results are claimed in this project documentation. Record research findings only after conducting and documenting the corresponding study.

## Users, roles, and journeys

### User categories

1. **Requirement creator:** An individual or organisation planning an outcome, such as a college festival or an office setup.
2. **Business/provider:** A business offering one or more services. The same account can create requirements and manage provider profiles.
3. **Platform administrator:** An operator who reviews provider verification, manages user access, and handles reports.

### Permissions overview

| Role | Main capabilities |
|---|---|
| Signed-in user | Manage their own requirements, create business profiles, request quotations, and access relevant collaborations |
| Provider account | Manage owned business profiles, answer quotation requests, and update assigned work |
| Requirement creator | Approve and revise their plan before quotation requests, select submitted offers, coordinate fulfilment, and confirm completion |
| Administrator | Review provider submissions, verify/reject businesses, manage user status, review requirements, and resolve reports |

Administrator access is provisioned out of band for an existing account; registering a particular email address does not grant administrator permissions.

### Example personas

- **College organiser:** Needs services for a multi-day event, has a fixed budget and deadline, and needs to coordinate vendors.
- **Local provider:** Wants to describe capabilities and service areas once, then respond to relevant enquiries.
- **Platform operator:** Needs to review submitted business information and maintain trust in the provider network.

These are product-design personas, not personas established through completed user research.

### Primary user journey

```mermaid
journey
  title Requirement creator journey
  section Plan
    Describe the desired outcome: 5: Creator
    Review understanding and clarifications: 4: Creator, Assemble
    Edit dependencies and approve the plan: 4: Creator
  section Fulfil
    Discover verified providers: 4: Creator, Assemble
    Request and compare quotations: 3: Creator, Provider
    Select providers and coordinate tasks: 4: Creator, Provider
    Confirm completion and leave feedback: 5: Creator, Provider
```

## Product scope and feature status

### Implemented MVP capabilities

- Account registration/login and cookie-based sessions.
- Requirement creation, editing, analysis, editable plan components, priorities, and dependency-cycle validation.
- Business profiles with capabilities, service areas, capacity, availability, price range, portfolio metadata, and verification-document metadata.
- Administrator review and verification of provider profiles.
- Discovery of verified businesses using weighted matching; providers whose declared maximum capacity is too small are excluded.
- Requirement-specific quote requests, provider responses, quotation messages, and structured offers.
- Collaboration creation from submitted offers; membership, tasks, dependencies, messages, and notifications.
- Completion confirmation and reviews tied to completed work.
- Admin review of businesses, requirements, reports, and account status.
- Public, interactive, explicitly illustrative product walkthrough.

### Partial, configured, or not yet available

| Capability | Current state |
|---|---|
| Gemini analysis | Implemented, but requires `GEMINI_API_KEY`; AI output is a suggestion and needs user review |
| Real provider discovery | Requires real businesses to register and an administrator to verify them; the sample demo is not provider inventory |
| Admin operations | UI and API exist; an operator must provision the first administrator using database/shell access |
| Provider documents | Metadata and links can be submitted; Assemble does not upload or privately store files |
| Quotation intelligence | Structured fields support comparison; automatic extraction from uploaded quotation files is not implemented |
| Execution intelligence | Task and dependency tracking exist; autonomous delay prediction and AI corrective-action recommendations are not implemented |
| Maps | Localities and optional coordinates are supported; no mapping/geocoding provider is integrated |

### Out of scope for this MVP

Online payments, e-signatures, autonomous negotiation, nationwide provider onboarding, predictive analytics, social feeds, product catalogues/carts, general recruitment, automated dispute resolution, and private file-upload/storage services.

## End-to-end workflows

### Requirement to completion

```mermaid
flowchart LR
  A[Describe outcome] --> B[Create requirement]
  B --> C[Request Gemini analysis]
  C --> D[Review clarifications and suggestions]
  D --> E[Edit components and dependencies]
  E --> F[Creator approves plan]
  F --> G[Match verified providers]
  G --> H[Send quote requests]
  H --> I[Providers submit offers]
  I --> J[Creator selects submitted quotations]
  J --> K[Create collaboration and assigned tasks]
  K --> L[Providers update tasks and workspace]
  L --> M[Creator confirms completion]
  M --> N[Verified-work review]
```

### Provider onboarding

1. A user registers or signs in.
2. The user submits a business profile and supporting document metadata/links.
3. The profile remains pending and is not included in provider matching.
4. An administrator reviews and verifies or rejects the profile.
5. Verified profiles may appear in matching if the category and hard capacity constraints are satisfied.

### Quotation and scope integrity

1. A requirement creator sends a request for a specific component to a verified provider.
2. The provider may submit an offer or request/decline through the quotation workflow.
3. The creator can compare actual submitted offers and select them to start a collaboration.
4. Once quote requests exist, the requirement's quoted scope and plan are locked. Create a separate requirement for changed scope; quote history is not silently rewritten.

### Workflow states

Requirement lifecycle includes draft, plan-approved, in-progress, completed, and cancelled. Provider verification includes pending, verified, and rejected. Tasks include not-started, awaiting-confirmation, in-progress, blocked, completed, and cancelled. Exact transitions and authorization rules are enforced by the API.

## AI and matching

### Requirement intelligence

The API sends the requirement title, description, location, budget, and deadline to Google Gemini when the user explicitly requests analysis. The response is expected to contain structured fields for the understood outcome, constraints, clarification questions, suggested components, and assumptions. Pydantic validation rejects malformed output. If Gemini is not configured or unavailable, the API reports an error instead of returning fabricated analysis.

### Human review and guardrails

- AI-suggested components are proposals—not approved, mandatory work.
- Users can edit the plan and must approve it before discovery.
- The model is instructed not to invent providers, prices, availability, reviews, verification, or facts.
- Structured validation reduces malformed output but does not guarantee factual correctness.
- Do not submit sensitive or confidential material without appropriate consent and safeguards.

### Provider matching

Matching considers:

| Signal | Initial weight |
|---|---:|
| Service category/capability | 0.30 |
| Location suitability | 0.20 |
| Capacity suitability | 0.15 |
| Budget compatibility | 0.15 |
| Availability | 0.10 |
| Verified-completion feedback | 0.10 |

Weights are initial heuristics, not empirically validated values. A provider with a declared capacity below the requested quantity is excluded. Unknown capacity is treated conservatively and shown as unknown. Results are limited to verified providers; a verification status is not a guarantee of service quality.

Quotation parsing, embedding/vector search, RAG, agentic workflows, AI model comparisons, and formal model-evaluation benchmarks are not implemented.

## Architecture

### System context

```mermaid
flowchart LR
  U[Requirement creators and providers] --> WEB[React + TypeScript web app]
  WEB -->|HTTPS JSON API, cookie credentials| API[FastAPI]
  API --> DB[(PostgreSQL in deployment<br/>SQLite locally)]
  API -->|Explicit analysis request| GEM[Google Gemini API]
  ADMIN[Platform administrator] --> WEB
```

### Technology stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, Lucide icons, responsive CSS |
| Backend | Python, FastAPI, Pydantic |
| Database access | SQLAlchemy |
| Local database | SQLite |
| Deployment database | PostgreSQL |
| Schema migrations | Alembic |
| Authentication | Argon2 password hashing and signed HTTP-only session cookies |
| AI integration | Google Gemini REST API; configured model defaults to `gemini-2.5-flash` |
| Hosting | Render static site, Python web service, and PostgreSQL Blueprint |

### Component responsibilities

- **Frontend:** Authentication views, requirement forms, plan editing, discovery, quotation UI, collaboration workspace, administration, and interactive sample demo.
- **API:** Authentication/authorization, business rules, requirement and provider operations, matching, quotation/collaboration lifecycles, validation, and notifications.
- **Database:** User, requirement, provider, quotation, collaboration, task, message, review, notification, and report persistence.
- **Gemini:** On-demand requirement analysis only; it is not an autonomous agent.

## Data model

The initial relational model is represented in SQLAlchemy models and migrations.

```mermaid
erDiagram
  USER ||--o{ REQUIREMENT : creates
  USER ||--o{ BUSINESS : owns
  REQUIREMENT ||--o{ REQUIREMENT_COMPONENT : contains
  REQUIREMENT_COMPONENT ||--o{ PROVIDER_MATCH : receives
  BUSINESS ||--o{ PROVIDER_MATCH : matched
  REQUIREMENT ||--o{ QUOTATION : requests
  REQUIREMENT_COMPONENT ||--o{ QUOTATION : quotes
  BUSINESS ||--o{ QUOTATION : responds
  QUOTATION ||--o{ QUOTATION_MESSAGE : discusses
  REQUIREMENT ||--o| COLLABORATION : coordinates
  COLLABORATION ||--o{ COLLABORATION_MEMBER : includes
  BUSINESS ||--o{ COLLABORATION_MEMBER : participates
  COLLABORATION ||--o{ TASK : tracks
  BUSINESS ||--o{ TASK : assigned
  COLLABORATION ||--o{ MESSAGE : updates
  REQUIREMENT ||--o{ REVIEW : receives
  BUSINESS ||--o{ REVIEW : reviewed
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ REPORT : submits
```

Business and requirement components use JSON columns for flexible attributes such as capability lists, locations, capacities, service areas, and dependency IDs. Database foreign keys and uniqueness constraints protect key ownership and workflow relationships. Future reporting or more complex cross-component queries may motivate more normalized relational structures.

### Data handling principles

- Collect provider and requirement information needed to support fulfilment.
- Do not present illustrative demo values as real records.
- Never store secrets in source control or frontend `VITE_*` variables.
- Plan backups, retention, access reviews, and recovery procedures before using the service for ongoing real-world operations.

## UI and interactive demo

### Main application areas

- Overview dashboard.
- Requirements and fulfilment plan.
- Provider discovery.
- Business profile/onboarding.
- Quotations and provider requests.
- Collaboration workspace.
- Administration (provisioned administrators only).

### Sample walkthrough

The sign-in page offers **Explore the interactive demo**. The walkthrough demonstrates a two-day college technology festival in Abids, Hyderabad:

1. Describe the event and constraints.
2. Edit a sample fulfilment plan and dependencies.
3. Select illustrative provider profiles.
4. Select sample quotations and see the illustrative total update.
5. Change sample task statuses and add a local-only message.
6. Mark the sample journey complete or replay it.

**All demo businesses, fit scores, prices, quotes, messages, and task updates are fictional.** Interactions are held in temporary browser state; they do not call the API, create records, or contact businesses. The walkthrough explains the product flow but does not prove that AI or a real provider network completed those steps.

## Security, privacy, and trust

- Passwords are hashed with Argon2. Signed session tokens are stored in HTTP-only cookies; production cookies use `Secure` and `SameSite=None` for the separate frontend/API origins.
- API routes enforce ownership checks and administrator checks for privileged operations.
- CORS is restricted to configured web origins. The API adds baseline security headers.
- Request bodies use Pydantic validation; dependency cycles are rejected.
- Production configuration requires a strong secret key and PostgreSQL.
- AI is called only for explicit requirement analysis; disclose the data sent to the configured provider and avoid sensitive inputs.
- Provider verification is a moderation state, not a quality or legal guarantee.
- Verification documents are metadata/links only; do not treat the current form as secure document storage.
- The demo has no persistence or connection to real providers.
- Review privacy, consent, data-retention, security, and applicable legal obligations before a real commercial pilot.

## Local development

### Requirements

- Node.js 20+ (or a current supported LTS) and npm.
- Python 3.11+ and pip.
- Optional: Google Gemini API key for AI analysis.

### Install frontend dependencies

```sh
npm ci
```

### Configure and start the API

```sh
python -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
cd backend
uvicorn app.main:app --reload
```

The local API is at `http://localhost:8000`; development API documentation is at `http://localhost:8000/docs`. Development startup creates the SQLite schema automatically. Non-AI workflows work without a Gemini key.

### Start the frontend

In another terminal, at the repository root:

```sh
npm run dev
```

Vite is available at `http://localhost:5173` and uses `http://localhost:8000/api/v1` by default. Override with `VITE_API_URL` if needed. Frontend environment variables are public in the built client: never place backend secrets in them.

## Configuration

Copy `backend/.env.example` to `backend/.env`.

| Variable | Purpose |
|---|---|
| `APP_ENV` | `development` locally; `production` on the hosted API |
| `SECRET_KEY` | Private signing key; production rejects known placeholders and weak keys |
| `DATABASE_URL` | SQLite locally; PostgreSQL required in production |
| `WEB_ORIGINS` | Allowed frontend origin(s), comma-separated |
| `WEB_ORIGINS_EXTRA` | Additional allowed frontend origins |
| `GEMINI_API_KEY` | Optional locally; required to enable Gemini analysis |
| `GEMINI_MODEL` | Gemini model name; default `gemini-2.5-flash` |
| `ACCESS_TOKEN_MINUTES` | Signed session-token lifetime |

Never commit `.env` files, API keys, database credentials, or production secrets.

### Provision an administrator

Registration does not automatically grant admin access, including for a configured email address. First register the account normally, then run the operator command in a trusted environment with the backend database configured:

```sh
cd backend
python -m app.cli provision-admin admin@example.com
```

This only promotes an existing account. Restrict shell and database access; never expose this command as a public endpoint.

## API reference

Application endpoints are under `/api/v1`. In development, FastAPI's `/docs` page provides the detailed schema.

| Area | Representative routes |
|---|---|
| Authentication | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| Requirements | `GET/POST /requirements`, `GET/PATCH /requirements/{id}`, `POST /requirements/{id}/analyze`, `PUT /requirements/{id}/plan` |
| Provider matching | `GET /requirements/{id}/matches` |
| Quotations | `POST /requirements/{id}/quote-requests`, `GET /quotes`, `POST /quotes/{id}/respond`, quote-message routes |
| Collaboration | `POST /requirements/{id}/collaboration`, `/collaborations`, task and message routes |
| Businesses | `/businesses`, `/businesses/me`, provider request routes |
| Notifications | `/notifications`, `PATCH /notifications/{id}/read` |
| Administration | `/admin/businesses`, `/admin/users`, `/admin/requirements`, `/admin/reports` |
| Health | `GET /health` |

The web client sends credentials with requests. Configure the exact frontend origin in API CORS settings.

## Testing and current verification

Run the frontend production build:

```sh
npm run build
```

Run the backend tests from `backend/` after installing the development requirements:

```sh
pip install -r requirements-dev.txt
pytest -q
```

Current automated backend coverage exercises admin privilege boundaries, owner access, editable and cycle-checked plans, AI-not-configured behavior, verified provider matching and capacity rules, quotations, collaboration, task completion, reviews, and production cookie attributes. The interactive walkthrough has also been manually exercised in a local browser for step navigation, editable selections, sample task changes, local messages, completion, and replay.

These checks do **not** constitute a full browser/device accessibility audit, security penetration test, load test, AI accuracy evaluation, or user acceptance study.

## Deployment

`render.yaml` defines:

- `assemble-web`: Render static frontend.
- `assemble-api`: FastAPI web service.
- `assemble-db`: PostgreSQL database.

The project owner's public site URL is **[https://assemble-web.onrender.com](https://assemble-web.onrender.com)**. The API health check is **[https://assemble-api.onrender.com/health](https://assemble-api.onrender.com/health)**.

The Blueprint is configured for automatic deploys from `main`. For a new environment:

1. Connect the GitHub repository to Render and create/sync the Blueprint.
2. Review generated services and environment values.
3. Configure `GEMINI_API_KEY` if AI analysis is required.
4. Deploy the API and frontend; the API build installs dependencies and applies Alembic migrations.
5. Confirm `/health`, sign in, and run a test requirement before inviting pilot users.
6. Provision an administrator out of band and verify a real provider profile.

The Blueprint currently requests Render free plans. **The free PostgreSQL database is temporary (30-day expiry according to the configured plan information) and must not be used for durable pilot or production records.** Select persistent hosting, arrange backups, and verify current Render pricing/retention terms before storing real user or business data. Free web instances may spin down after inactivity, delaying the first request.

## Roadmap, measures, and risks

### Proposed next milestones

1. Confirm production login, business submission persistence, CORS/session behaviour, and provider verification in the deployed environment.
2. Recruit consenting Hyderabad organisers and real providers; conduct interviews and observe the end-to-end workflow.
3. Improve onboarding and admin verification based on observed friction.
4. Measure matching quality and quotation response with real, consented data before tuning weights.
5. Add private document storage, auditability, backups, and operational procedures before handling sensitive pilot material.
6. Explore quotation extraction, dependency alerts, and broader requirement categories only after core workflow validation.

### Pilot success measures to collect

- Time to produce and approve a useful fulfilment plan.
- Fraction of components with at least one suitable, verified provider.
- Provider response and quotation turnaround rates.
- Time to select providers and start coordination.
- Completion rate, blocked/delayed work, and user satisfaction.
- AI suggestion usefulness and correction rate, evaluated with human review.

No baseline or success result is claimed until these measures are collected with real users.

### Key risks and mitigations

| Risk | Mitigation |
|---|---|
| Few or no verified providers make discovery appear empty | Recruit real providers and clearly explain verification/onboarding |
| Incorrect AI assumptions or decomposition | Show assumptions/questions, validate structure, require human approval |
| Stale or self-reported capacity/availability | Display unknown values honestly and ask users to confirm directly |
| Sample demo mistaken for live activity | Prominent illustrative labels; demo is isolated and non-persistent |
| Quoted scope changes create disputes | Lock scope after quote requests; use a separate requirement for changed scope |
| Temporary free database loses data | Upgrade to persistent database and establish tested backups before pilot use |
| Account or sensitive-data exposure | Minimise collected data, restrict privileges, review access and security before pilot |

## Repository structure

```text
backend/
  app/
    ai.py             Gemini integration and output validation
    api.py            API routes and fulfilment workflow logic
    cli.py            Operator-only administrator provisioning
    config.py         Environment settings and production checks
    db.py             SQLAlchemy database setup
    main.py           FastAPI app, middleware, health endpoint
    models.py         Persistent data models
    schemas.py        API request and response schemas
    security.py       Passwords, sessions, and access checks
  migrations/         Alembic configuration and schema history
  tests/              API workflow regression tests
src/
  AppNext.tsx         Main signed-in application and authentication
  DemoExperience.tsx  Isolated public interactive walkthrough
  api.ts              Credentialed API client
  main.tsx            Frontend entry point
  style.css           Main responsive visual system
  demo.css            Public walkthrough styling
render.yaml           Render Blueprint configuration
```

## Product principles

1. Requirement-first, not recommendation-first.
2. Multi-business fulfilment, not isolated vendor discovery.
3. Capability-based matching, not keyword matching alone.
4. Hyperlocal discovery without an arbitrary geographic cutoff.
5. Keep AI proposals and provider selection under human control.
6. Never fabricate providers, quotations, availability, reviews, or partnerships.
7. Do not privilege paid placement over suitability.
8. Treat the market gap as a hypothesis until validated with real organisers and providers.
