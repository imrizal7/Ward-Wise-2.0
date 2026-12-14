# 🏛️ WardWise 2.0 (वार्ड-वाइज)

### *Next-Generation AI-Powered Municipal Governance & Civic Engagement Platform for Nepal*

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com/imrizal7/Ward-Wise-2.0)
[![Python Version](https://img.shields.io/badge/python-3.11%2B-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/backend-FastAPI-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/frontend-React%2019-61DAFB.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/language-TypeScript%205.7-3178C6.svg)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/tooling-Vite%206-646CFF.svg)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/styling-Tailwind%20CSS-38B2AC.svg)](https://tailwindcss.com/)
[![AI Engine](https://img.shields.io/badge/AI-Google%20Gemini%203.8%20Flash-orange.svg)](https://ai.google.dev/)
[![Email Provider](https://img.shields.io/badge/Email-Resend%20API-black.svg)](https://resend.com/)
[![Tests](https://img.shields.io/badge/tests-174%20passed%20(pytest)%20%7C%2080%20passed%20(vitest)-success.svg)](https://github.com/imrizal7/Ward-Wise-2.0)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)

---

## 📌 Table of Contents

- [Overview & Civic Mission](#-overview--civic-mission)
- [Key Innovations & Features](#-key-innovations--features)
  - [1. Gemini 3.8 Flash Multimodal Notice OCR & Translation Engine](#1-gemini-38-flash-multimodal-notice-ocr--translation-engine)
  - [2. Internal Hello Sarkar Grievance Redressal (Option A)](#2-internal-hello-sarkar-grievance-redressal-option-a)
  - [3. Enterprise Authentication & 8-Digit OTP Security](#3-enterprise-authentication--8-digit-otp-security)
  - [4. Resend Transactional Email Delivery System](#4-resend-transactional-email-delivery-system)
  - [5. Role-Based Access Control (RBAC)](#5-role-based-access-control-rbac)
  - [6. Digital Notice Board, Community Forums & Events](#6-digital-notice-board-community-forums--events)
- [System Architecture & Data Flow](#-system-architecture--data-flow)
- [Technology Stack](#-technology-stack)
- [Getting Started & Local Setup](#-getting-started--local-setup)
  - [Prerequisites](#prerequisites)
  - [Step 1: Clone the Repository](#step-1-clone-the-repository)
  - [Step 2: Environment Configuration](#step-2-environment-configuration)
  - [Step 3: Backend Setup & Database Migrations](#step-3-backend-setup--database-migrations)
  - [Step 4: Seed Default Accounts](#step-4-seed-default-accounts)
  - [Step 5: Frontend Setup](#step-5-frontend-setup)
  - [Step 6: Optional Mailpit Setup (Local Email Sink)](#step-6-optional-mailpit-setup-local-email-sink)
  - [Docker Setup (Alternative)](#docker-setup-alternative)
- [Evaluator Test Credentials](#-evaluator-test-credentials)
- [Testing & Quality Assurance](#-testing--quality-assurance)
- [API Documentation & Endpoints](#-api-documentation--endpoints)
- [Repository Structure](#-repository-structure)
- [Meet the Team](#-meet-the-team)
- [License](#-license)

---

## 🇳🇵 Overview & Civic Mission

Across Nepal’s **753 local municipal governments and 6,743 ward committees**, public announcements, local government procurement tenders, and civic notices are traditionally pinned onto physical notice boards or published as scanned PDF/JPEG documents written in formal administrative Nepali. 

This creates severe systemic barriers:
- **Information Asymmetry:** Citizens miss urgent municipal updates, scholarship deadlines, and ward committee gatherings.
- **Language & Accessibility Gaps:** Non-native readers, youth, and foreign stakeholders cannot parse dense bureaucratic administrative Nepali.
- **Lost Grievance Accountability:** Complaints lodged at municipal ward offices frequently vanish into bureaucratic black holes with no digital tracking, escalation paths, or audit trails.

**WardWise 2.0** solves this with an enterprise-grade, privacy-centric civic portal. By fusing **Google Gemini 3.8 Flash Multimodal Intelligence** with strict role-based local governance workflows, WardWise 2.0 transforms raw paper scans into structured, searchable, bilingual municipal announcements, provides citizen grievance redressal integrated with Nepal's **Hello Sarkar** standard, and enforces verified citizen identity with 8-digit OTP security.

---

## ⚡ Key Innovations & Features

### 1. Gemini 3.8 Flash Multimodal Notice OCR & Translation Engine
- **Native Developer API Integration:** Direct multimodal extraction utilizing Google's `gemini-3.8-flash` model via the sanctioned `x-goog-api-key` header protocol.
- **9-Field Structured Extraction:** Automatically parses unstructured, low-quality Nepali document scans and extracts:
  1. **Ward Number** (`ward_number`)
  2. **Who / Issuing Authority** (`issuing_authority`)
  3. **What / Subject Matter** (`subject`)
  4. **Where / Venue or Jurisdiction** (`venue`)
  5. **When / Relevant Dates & Deadlines** (`dates`)
  6. **Comprehensive Executive Description** (`description`)
  7. **Official Reference / Tender Number** (`reference_number`)
  8. **Citizen Eligibility & Document Requirements** (`requirements`)
  9. **Official Contact Information** (`contact_info`)
- **Bilingual Translation & Synthesis:** Flawlessly translates formal Nepali administrative prose into clean, modern English without losing legal terminology.
- **Staged Draft Composer:** Extracted notices are staged into an interactive post composer where ward officials can review, edit, attach documents, and route through approval before public release.
- **Zero Hallucination Safety:** Includes local fallback adapters and confidence validation to ensure unverified AI artifacts are never published without municipal sign-off.

### 2. Internal Hello Sarkar Grievance Redressal (Option A)
- **Comprehensive Incident Lifecycle:** Citizens report civic infrastructure failures (potholes, garbage accumulation, water pipe bursts, faulty streetlights) tagged with ward location.
- **Multimodal AI Image Analysis:** Citizens can upload incident photographs; Gemini 3.8 Flash analyzes the visual evidence to automatically suggest an incident title, category, and severity score.
- **Secure File Attachments & Lightbox:** Uploaded evidence is stored securely with signed URL downloads and an accessible modal viewer (with dark blur backdrop and ESC navigation).
- **Official Review & Resolution:** Ward officials update grievances through lifecycle stages (`submitted` ➔ `acknowledged` ➔ `in_progress` ➔ `resolved` ➔ `rejected`) with administrative audit notes.
- **Citizen Privacy & Real-Time Alerts:** Status transitions automatically generate citizen notifications without leaking PII or internal notes across wards.

### 3. Enterprise Authentication & 8-Digit OTP Security
- **Strict Demographic Onboarding:** New citizen registration enforces full civic profiling: Full Name, Email, Username, Password, Province, District, Municipality, and Ward Number (strictly 1–35).
- **Strict 8-Digit ASCII Numeric OTP (`^[0-9]{8}$`):** Registration and password resets require an exact 8-digit code. Enforced simultaneously in backend Pydantic schemas and frontend input validation.
- **Complete Purpose Isolation:** `registration` OTPs can only activate accounts; `password_reset` OTPs can only authorize password updates. Cross-usage and unauthorized account activation via reset codes are strictly blocked.
- **Anti-Enumeration & Replay Protection:**
  - Password recovery requests return generic HTTP 200 responses to prevent account harvesting.
  - Unverified accounts are strictly barred from password recovery.
  - 10-minute expiry, 60-second cooldown, 5-attempt brute-force lockout, single-use invalidation, and SHA-256 hashed storage.
  - Password reset automatically invalidates all active sessions and refresh tokens (`token_version` incrementation).

### 4. Resend Transactional Email Delivery System
- **Resend REST Integration:** Direct asynchronous HTTPS integration with `https://api.resend.com/emails` with Bearer token authorization.
- **4 Branded Government Templates:** Designed with Nepal municipal identity (`#1E3D33` deep forest green, `#FCFAF2` warm parchment):
  1. *Registration Verification:* 8-digit activation code.
  2. *Password Reset Recovery:* 8-digit security authorization code.
  3. *Welcome Onboarding:* Account activation confirmation with service directory.
  4. *Password Changed Alert:* Instant security notification with timestamp and unauthorized access guidance.
- **Zero-Config Developer Fallback:** Automatically falls back to local SMTP / Mailpit (`localhost:1025`) or in-memory queues in development, ensuring tests and evaluations run offline without API credit exhaustion.

### 5. Role-Based Access Control (RBAC)
| Role | Capabilities |
| :--- | :--- |
| **Citizen** (`CITIZEN`) | View published ward notices, submit grievances, track resolution status, RSVP to community events, participate in ward discussions, update profile. |
| **Ward Official** (`WARD_OFFICIAL`) | Upload municipal notices, run Gemini OCR extraction, stage and edit drafts, publish ward notices, review and resolve ward grievances, post emergency alerts. |
| **Super Admin** (`SUPER_ADMIN`) | Full municipal oversight, cross-ward grievance analytics, user role administration, notice review approvals, audit log inspection. |

### 6. Digital Notice Board, Community Forums & Events
- **Ward-Filtered Notice Feed:** Citizens receive updates specifically curated for their local municipality and ward number.
- **Civic Communities:** Dedicated topical forums for local civic discussions, community cleanup drives, and neighborhood security.
- **Ward Events & RSVPs:** Municipal town halls, health campaigns, and committee meetings with capacity limits, real-time waitlists, and attendee tracking.

---

## 🏗️ System Architecture & Data Flow

```mermaid
flowchart TD
    subgraph ClientLayer ["Client Layer (React 19 + TypeScript + Vite 6)"]
        CitizenUI["Citizen Portal\n(Feed, Grievances, Events, Forum)"]
        AdminUI["Admin & Official Portal\n(OCR Studio, Drafts, Hello Sarkar CRM)"]
    end

    subgraph Gateway ["API Gateway & Security Layer"]
        FastAPI["FastAPI Application Server (Uvicorn)"]
        AuthMiddleware["JWT Auth + RBAC Guard + Rate Limiter"]
        OTPValidator["8-Digit OTP & Purpose Engine"]
    end

    subgraph CoreServices ["Backend Application Services"]
        NoticeEngine["Notice Service & Review Workflow"]
        GrievanceService["Hello Sarkar Grievance Service"]
        UserService["User Demographics & Identity Service"]
        EmailService["Multi-Provider Email Dispatcher"]
    end

    subgraph DataStore ["Data & Storage Layer"]
        SQLiteDB[("SQLite Database\n(SQLAlchemy 2.0 Async + Alembic)")]
        StorageDisk["Local Media & Signed Document Store"]
    end

    subgraph ExternalProviders ["External Cloud & AI Integrations"]
        GeminiAPI["Google Gemini 3.8 Flash\n(Multimodal OCR, Translation & Severity Scoring)"]
        ResendAPI["Resend REST API\n(Transactional Email Delivery)"]
        Mailpit["Local Mailpit Daemon\n(SMTP :1025 / Web :8025)"]
    end

    CitizenUI -->|REST / JSON| FastAPI
    AdminUI -->|REST / Multipart Form| FastAPI
    FastAPI --> AuthMiddleware
    AuthMiddleware --> OTPValidator

    OTPValidator --> UserService
    FastAPI --> NoticeEngine
    FastAPI --> GrievanceService

    NoticeEngine --> SQLiteDB
    GrievanceService --> SQLiteDB
    UserService --> SQLiteDB
    GrievanceService --> StorageDisk

    NoticeEngine -->|x-goog-api-key| GeminiAPI
    GrievanceService -->|Multimodal Analysis| GeminiAPI

    EmailService -->|HTTPS Bearer| ResendAPI
    EmailService -.->|SMTP Fallback| Mailpit
    UserService --> EmailService
```

---

## 🛠️ Technology Stack

| Layer | Component | Version / Library | Purpose |
| :--- | :--- | :--- | :--- |
| **Frontend** | Framework | React 19.0.0 | Component architecture & reactive UI |
| | Language | TypeScript 5.7.2 | Strict static typing across all modules |
| | Build Tooling | Vite 6.2.0 | Lightning-fast HMR and optimized production bundles |
| | Routing | React Router 7.4.0 | Declarative client-side routing & deep linking |
| | Styling | Tailwind CSS 3.4.17 | Modern civic design system with responsive utility classes |
| | Testing | Vitest 3.0.9 + Testing Library | Component & integration test runner |
| **Backend** | Framework | FastAPI 0.115+ | Asynchronous high-performance REST API |
| | Language | Python 3.11+ / 3.14+ | Core backend logic and async execution |
| | ORM | SQLAlchemy 2.0 (AsyncIO) | Type-safe asynchronous database modeling |
| | Migrations | Alembic | Version-controlled database schema migrations |
| | Validation | Pydantic v2 | Strict request/response serialization & regex enforcement |
| | Security | PyJWT, bcrypt, passlib | Cryptographic hashing, token versioning & JWT handling |
| | HTTP Client | HTTPX 0.28+ | Asynchronous REST communication for Gemini & Resend |
| | Testing | Pytest 9.2 + Pytest-AsyncIO | Comprehensive backend unit, integration & E2E suite |
| **AI / Cloud** | Multimodal OCR | Google Gemini 3.8 Flash | Government document OCR, translation & entity extraction |
| | Transactional Email | Resend API | Reliable notification and OTP email delivery |
| | Local Email | Mailpit | Zero-config developer email inspection (SMTP & Web UI) |

---

## 🚀 Getting Started & Local Setup

### Prerequisites
- **Python 3.11+**
- **Node.js 18+ and npm**
- **Git**

---

### Step 1: Clone the Repository
```bash
git clone https://github.com/imrizal7/Ward-Wise-2.0.git
cd Ward-Wise-2.0
git checkout submission/wardwise-final
```

---

### Step 2: Environment Configuration
Create the environment files from the provided templates:

**Root & Backend Environment:**
```bash
# On Linux / macOS
cp .env.example .env
cp backend/.env.example backend/.env

# On Windows PowerShell
Copy-Item .env.example .env
Copy-Item backend\.env.example backend\.env
```

Open `backend/.env` and supply your API keys if you wish to run live cloud integrations:
```env
# Google Gemini Multimodal OCR
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_MODEL_NAME="gemini-3.8-flash"

# Resend Transactional Email
EMAIL_PROVIDER="resend"
EMAIL_API_KEY="re_your_resend_api_key"
EMAIL_FROM="onboarding@resend.dev"
EMAIL_FROM_NAME="WardWise"
```
*(Note: If no keys are supplied, the platform automatically routes emails to local Mailpit and uses deterministic local fallbacks for AI services).*

---

### Step 3: Backend Setup & Database Migrations
Create and activate a Python virtual environment:

```bash
cd backend
python -m venv venv

# On Windows (PowerShell):
.\venv\Scripts\activate

# On Linux / macOS:
source venv/bin/activate

# Install dependencies:
pip install -r requirements.txt

# Run database migrations:
alembic upgrade head
```

---

### Step 4: Seed Default Accounts
Populate the database with default administrative accounts, sample wards, and demo civic data:

```bash
python -m app.initial_data
```

Start the backend server:
```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```
- **Backend Base URL:** `http://localhost:8000`
- **Interactive Swagger Docs:** `http://localhost:8000/docs`
- **ReDoc Specifications:** `http://localhost:8000/redoc`

---

### Step 5: Frontend Setup
In a new terminal window:

```bash
cd frontend
npm install
npm run dev
```
- **Frontend Application URL:** `http://localhost:5173`

---

### Step 6: Optional Mailpit Setup (Local Email Sink)
If you wish to view verification emails locally without a Resend API key:

```bash
# Install Mailpit (via Winget on Windows or Homebrew on macOS)
winget install axllent.mailpit
# Run daemon:
mailpit
```
- **SMTP Port:** `localhost:1025`
- **Mailpit Web Inbox:** `http://localhost:8025`

---

### Docker Setup (Alternative)
To spin up the entire application stack in containers:
```bash
docker compose up --build
```

---

## 🔑 Evaluator Test Credentials

The database is pre-seeded with standardized accounts for evaluation:

| Portal / Role | Username / Email | Password | Access Scope |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `admin@wardwise.gov.np` | `Admin@123` | Full Municipal Access, Review Approvals, Cross-Ward CRM |
| **Ward 1 Official** | `ward1.officer@wardwise.gov.np` | `Officer@123` | Ward 1 Notice OCR, Draft Staging, Ward 1 Grievance Resolution |
| **Verified Citizen** | `citizen.verified@wardwise.gov.np` | `Citizen@123` | Verified Citizen Feed, Grievance Reporting, Forum Discussions |

*New citizens can also register directly via the signup form using any valid email and entering the 8-digit OTP delivered via Resend or Mailpit.*

---

## 🧪 Testing & Quality Assurance

WardWise 2.0 maintains rigorous testing across backend security boundaries, cryptographic auth policies, and frontend rendering flows.

### Backend Test Suite (174 Tests Passed)
```bash
# Run complete pytest suite from repository root
pytest backend/tests/ -v

# Run authentication and 8-digit OTP security tests specifically
pytest backend/tests/test_auth.py -v

# Run Gemini notice extraction and lifecycle tests
pytest backend/tests/test_admin_backend_phase2_ocr_integration.py -v
pytest backend/tests/test_admin_backend_phase4_lifecycle.py -v
```

### Frontend Test Suite (80 Tests Passed)
```bash
cd frontend

# Run all Vitest integration tests
npm run test

# Run TypeScript strict type-checking
npm run typecheck

# Run ESLint analysis
npm run lint

# Build production bundle
npm run build
```

---

## 📡 API Documentation & Endpoints

| Endpoint Group | Route Prefix | Primary Operations |
| :--- | :--- | :--- |
| **Authentication** | `/api/v1/auth` | `POST /register`, `POST /login`, `POST /verify-otp`, `POST /resend-otp`, `POST /forgot-password`, `POST /reset-password`, `GET /me` |
| **Notices & OCR** | `/api/v1/notices` | `GET /`, `GET /{id}`, `POST /upload`, `POST /{id}/extract`, `GET /drafts`, `PUT /drafts/{id}`, `POST /drafts/{id}/publish` |
| **Grievances** | `/api/v1/grievances` | `GET /`, `POST /`, `GET /{id}`, `PATCH /{id}/status`, `POST /{id}/attachments`, `POST /analyze-image` |
| **Communities** | `/api/v1/communities` | `GET /`, `POST /`, `GET /{id}`, `POST /{id}/posts`, `POST /{id}/members` |
| **Events** | `/api/v1/events` | `GET /`, `POST /`, `GET /{id}`, `POST /{id}/rsvp` |
| **Notifications** | `/api/v1/notifications` | `GET /`, `PATCH /{id}/read`, `POST /mark-all-read` |

Full interactive schemas, request payloads, and response models are accessible at `http://localhost:8000/docs`.

---

## 📁 Repository Structure

```text
Ward-Wise-2.0/
├── .env.example                     # Root environment configuration template
├── Dockerfile.worker                # Container definition for background tasks
├── docker-compose.yml               # Multi-container orchestration
├── LICENSE                          # Apache License 2.0
├── README.md                        # Project documentation (this file)
│
├── backend/                         # FastAPI Application Root
│   ├── alembic.ini                  # Alembic migration configuration
│   ├── requirements.txt             # Python dependencies
│   ├── .env.example                 # Backend environment template
│   ├── alembic/                     # Versioned migration revisions
│   ├── app/
│   │   ├── main.py                  # FastAPI initialization & route mounting
│   │   ├── initial_data.py          # Database seeder (Super Admin, Officers, Citizens)
│   │   ├── core/                    # Security, JWT, hashing, and Pydantic settings
│   │   ├── db/                      # Async database session and declarative base
│   │   ├── models/                  # SQLAlchemy ORM models (User, Grievance, Notice, OTP)
│   │   ├── schemas/                 # Pydantic request & response validation schemas
│   │   ├── services/                # Business logic (EmailService, UserService, Storage)
│   │   ├── modules/
│   │   │   └── notices/             # Gemini OCR adapter, extraction, translation, drafts
│   │   └── api/
│   │       └── v1/endpoints/        # REST routes (auth, notices, grievances, communities)
│   └── tests/                       # 174 automated Pytest regression tests
│
├── frontend/                        # React 19 + TypeScript + Vite 6 Application
│   ├── package.json                 # Frontend dependencies and scripts
│   ├── tsconfig.json                # TypeScript compiler configuration
│   ├── vite.config.ts               # Vite bundler and test configuration
│   ├── tailwind.config.js           # Tailwind CSS theme & civic color system
│   ├── src/
│   │   ├── main.tsx                 # Client entry point
│   │   ├── App.tsx                  # Application layout and router
│   │   ├── components/              # Shared UI (Navbar, Modals, Lightbox, Badges)
│   │   ├── features/                # Domain features (Auth, Feed, Admin, Grievances)
│   │   ├── services/                # Axios API clients and token interceptors
│   │   └── test/                    # 80 Vitest integration and component tests
│
├── docs/                            # Deep-dive architecture and design specs
└── shared/                          # Cross-stack schemas and OpenAPI contracts
```

---

## 👥 Meet the Team

WardWise 2.0 was engineered with dedication for Nepal's digital governance transformation by:

| Team Member | GitHub Profile | Key Engineering Contributions |
| :--- | :--- | :--- |
| **Sudarshan Rijal** | [@imrizal7](https://github.com/imrizal7) | System Architecture, Enterprise Authentication Security, 8-Digit OTP & Purpose Isolation, Resend Email Integration, Release Verification & QA |
| **Sushant Roy Yadav** | [@sushantroy404](https://github.com/sushantroy404) | Full-Stack Engineering, Modern React 19 UI/UX, Component Architecture, Feed & Community Workflows, State Management |
| **Sakshyam Timsina** | [@sakshyam-hola](https://github.com/sakshyam-hola) | AI Integration & Gemini Multimodal Engineering, Notice OCR Pipeline, Hello Sarkar Grievance System, Original Project Conception |

### 🏛️ Original Project Heritage
Built upon the foundational civic vision of the original [WardWise repository](https://github.com/sakshyam-hola/WardWise-).

---

## 📄 License

This project is licensed under the **Apache License 2.0**. See the [LICENSE](LICENSE) file for complete details.

---

<p align="center">
  <em>Building transparent, accountable, and intelligent local governance for every citizen of Nepal. 🇳🇵</em>
</p>
