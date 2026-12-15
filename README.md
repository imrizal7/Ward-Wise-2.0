# 🏛️ WardWise 2.0 (वार्ड-वाइज)

> **Next-Generation AI-Powered Municipal Governance & Civic Engagement Platform for Nepal**

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com/imrizal7/Ward-Wise-2.0)
[![Python Version](https://img.shields.io/badge/python-3.11%2B-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/backend-FastAPI-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/frontend-React%2019-61DAFB.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/language-TypeScript%205.7-3178C6.svg)](https://www.typescriptlang.org/)
[![AI Engine](https://img.shields.io/badge/AI-Google%20Gemini%203.8%20Flash-orange.svg)](https://ai.google.dev/)
[![Email Provider](https://img.shields.io/badge/Email-Resend%20API-black.svg)](https://resend.com/)
[![Tests](https://img.shields.io/badge/tests-195%20passed%20(pytest)%20%7C%2082%20passed%20(vitest)-success.svg)](https://github.com/imrizal7/Ward-Wise-2.0)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)

---

## 🇳🇵 The Problem & The Vision

Across Nepal’s **753 municipal local governments and 6,743 ward committees**, official announcements and tender notices are traditionally printed on paper or published as dense, scanned Nepali PDFs. Citizens frequently miss vital deadlines, non-native readers face language barriers, and grievances lodged at ward offices vanish into bureaucratic black holes.

**WardWise 2.0** solves this with an enterprise-grade civic portal fusing **Google Gemini 3.8 Flash Multimodal AI** with Nepal's **Hello Sarkar** standard. It digitizes scanned documents into structured bilingual notices, empowers citizens to report civic infrastructure issues with AI photo diagnosis, and enforces verified identity with 8-digit OTP security.

---

## ✨ Core Pillars

### 1. 📄 Gemini 3.8 Flash Notice OCR & Translation
- **Document to Data:** Upload physical paper scans or PDFs; Gemini Vision extracts 9 structured fields (`ward_number`, `issuing_authority`, `subject`, `venue`, `dates`, `description`, `reference_number`, `requirements`, `contact_info`).
- **Instant Bilingual Translation:** Translates formal administrative Nepali into modern English and vice versa without losing legal precision.
- **Staged Approval Workflow:** Officials review, edit, and approve AI-extracted drafts before public municipal broadcast.

### 2. 🚨 Hello Sarkar Citizen Grievance Redressal
- **AI Visual Incident Diagnosis:** Citizens upload photos of infrastructure hazards (potholes, pipe leaks, trash accumulation); Gemini diagnoses the problem and auto-suggests category, title, and priority.
- **Lifecycle Tracking:** Full transparent state progression: `submitted` ➔ `acknowledged` ➔ `in_progress` ➔ `resolved` with administrative notes.
- **Real-Time Notification Loop:** Status updates trigger instant notifications to citizens with privacy protection.

### 3. 🔐 Enterprise 8-Digit OTP & RBAC Security
- **Strict 8-Digit OTP (`^[0-9]{8}$`):** Enforced across both backend Pydantic schemas and frontend inputs.
- **Cryptographic Purpose Isolation:** Registration codes cannot authorize password resets, and vice versa.
- **Resend Email Integration:** Reliable HTTPS email delivery via Resend API with automatic local SMTP sink fallback for offline developer testing.
- **Anti-Enumeration Protection:** Generic HTTP responses prevent account harvesting on password recovery requests.

### 4. 🏛️ Digital Ward Notice Board & Community Hub
- **Ward-Filtered Feeds:** Citizens receive updates specifically curated for their local municipality and ward number.
- **Town Hall Events & RSVPs:** Community meetings and vaccination drives with capacity tracking and attendee management.
- **Civic Forums:** Neighborhood discussions, cleanup drives, and community-led initiatives without mock data.

---

## 🏗️ Architecture

```mermaid
flowchart TD
    subgraph Client ["Frontend Layer (React 19 + TypeScript + Vite 6 + Tailwind)"]
        CitizenPortal["Citizen Portal\n(Feed, Grievances, Events, Forum)"]
        AdminPortal["Admin & Official Portal\n(OCR Studio, Drafts, Hello Sarkar CRM)"]
    end

    subgraph API ["Gateway & Services (FastAPI + Pydantic v2 + PyJWT)"]
        AuthService["Auth & 8-Digit OTP Engine"]
        NoticeEngine["Notice Service & Staged Drafts"]
        GrievanceService["Hello Sarkar Service"]
        EmailService["Resend Transactional Dispatcher"]
    end

    subgraph Storage ["Data Layer"]
        DB[(SQLite Database\nSQLAlchemy 2.0 Async)]
        FileStore["Signed Media & Document Store"]
    end

    subgraph Cloud ["External AI & Cloud Services"]
        Gemini["Google Gemini 3.8 Flash\n(Multimodal OCR & Grievance Vision)"]
        Resend["Resend REST API\n(Transactional Email)"]
        Mailpit["Local Mailpit Sink (Dev)"]
    end

    Client -->|REST / JSON| API
    AuthService --> DB
    NoticeEngine --> DB
    GrievanceService --> DB
    GrievanceService --> FileStore

    NoticeEngine -->|Multimodal Extraction| Gemini
    GrievanceService -->|Photo Analysis| Gemini
    AuthService --> EmailService
    EmailService -->|Live HTTPS| Resend
    EmailService -.->|Local Fallback| Mailpit
```

---

## ⚡ Quick Start (3-Minute Setup)

### Prerequisites
- **Python 3.11+**
- **Node.js 18+ and npm**
- **Git**

### 1. Clone & Setup Environment
```bash
git clone https://github.com/imrizal7/Ward-Wise-2.0.git
cd Ward-Wise-2.0

# Copy environment templates
# Linux / macOS:
cp .env.example .env; cp backend/.env.example backend/.env
# Windows (PowerShell):
Copy-Item .env.example .env; Copy-Item backend\.env.example backend\.env
```

> **Note on API Keys:** Set `GEMINI_API_KEY` and `EMAIL_API_KEY` (Resend) in `backend/.env` for live cloud services. If omitted, the platform automatically routes emails to the local sink and uses deterministic fallback handlers for offline evaluations.

### 2. Start Backend (FastAPI)
From the repository root (`Ward-Wise-2.0`):
```bash
# Windows (PowerShell) / Linux / macOS:
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```
*(Or if using a virtual environment: `python -m venv venv`, activate it, `pip install -r backend/requirements.txt`, then run the uvicorn command above).*
- **Backend API:** `http://localhost:8000`
- **Interactive Swagger Docs:** `http://localhost:8000/docs`

### 3. Start Frontend (React 19 + Vite)
In a new terminal window:
```bash
cd frontend
npm install
npm run dev
```
- **Frontend App:** `http://localhost:5173`

---

## 🔑 Evaluator Test Credentials

| Role | Username | Email | Password | Primary Workflow |
|---|---|---|---|---|
| **Super Admin** | `superadmin` | `admin@wardwise.gov.np` | `AdminPass123!` | Cross-ward oversight, analytics, role management |
| **Ward Official** | `ward_official_dhulikhel4` | `ward4@dhulikhel.gov.np` | `WardPass123!` | Upload tender notices, run Gemini OCR, resolve Hello Sarkar issues |
| **Verified Citizen** | `sudarshan_rijal` | `rijalsudarshan7@gmail.com` | `Password123!` | Browse notices, submit grievances with photo analysis, RSVP to events |

---

## 🧪 Testing & Verification

The platform maintains full automated test coverage across frontend and backend:

```bash
# Backend Test Suite (195 passed, 0 failed)
pytest backend/tests/ -q

# Targeted Authentication & Security Suite
pytest backend/tests/test_p0_master_regression.py -q

# Frontend Test Suite (82 passed, 0 failed)
npm test --prefix frontend

# Frontend Production Build (Exit code 0)
npm run build --prefix frontend
```

---

## 👥 Meet the Team

WardWise 2.0 was developed for Nepal's digital governance transformation by:

| Team Member | GitHub Profile | Engineering Focus |
|---|---|---|
| **Sudarshan Rijal** | [@imrizal7](https://github.com/imrizal7) | System Architecture, Enterprise Auth, 8-Digit OTP & Purpose Isolation, Resend Email Integration, Data Safety & QA |
| **Sushant Roy Yadav** | [@sushantroy404](https://github.com/sushantroy404) | Full-Stack Engineering, Modern React 19 UI/UX, Component Architecture, Feed & Community Workflows |
| **Sakshyam Timsina** | [@sakshyam-hola](https://github.com/sakshyam-hola) | AI Integration & Gemini Multimodal Pipeline, Hello Sarkar Grievance System, Original Project Conception |

### 🏛️ Project Heritage
Updated from the original [WardWise project](https://github.com/sakshyam-hola/WardWise-).

---

## 📄 License

Licensed under the **Apache License 2.0**. See [LICENSE](LICENSE) for details.

<p align="center">
  <em>Building transparent, accountable, and intelligent local governance for every citizen of Nepal. 🇳🇵</em>
</p>
