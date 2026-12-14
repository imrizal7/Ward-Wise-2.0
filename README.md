# 🏛️ WardWise 2.0

### AI-Powered Civic Engagement and Ward Management Platform

**WardWise 2.0** is an evolved version of the original WardWise project, designed to improve communication between citizens and local government through digital civic services, intelligent notice management, and AI-powered assistance.

The platform aims to make local governance more accessible, transparent, and efficient by bringing important ward information and citizen-facing services into one place.

---

## ✨ Key Features

### 📢 Digital Notice Management
- Centralized civic notice feed.
- Dedicated notice detail pages.
- Easier access to important ward announcements.
- Organized presentation of public information.

### 🤖 Gemini-Powered Civic Intelligence
- **Gemini 3.8 Flash Multimodal OCR:** Genuine Nepali government tender and notice OCR, 9-field structured extraction, Nepali-to-English translation, and one-click editable announcement drafting.
- **Image-to-Grievance AI Intelligence:** Citizens can upload a photo of road damage, waste, or broken public infrastructure; Gemini 3.8 Flash analyzes the image to suggest title, description, and municipal category with confidence scoring.
- **Hello Sarkar (Option A Internal Workflow):** Complete grievance lifecycle tracking from citizen submission, image attachments, official review, status updates, citizen notifications, to resolution audit logs.

### 🛡️ Enterprise Security & Citizen Authentication
- **8-Digit Secure Email OTP Verification:** Cryptographically secure self-registration with live 60-second cooldown protection and attempt limiting.
- **Password Reset Flow:** 8-digit email OTP password recovery with session revocation and token versioning.
- **Email Delivery Service Abstraction:** Real-time console and JSONL developer outbox capture for zero-config offline evaluation, alongside Resend API and SMTP support.
- **Accessible Lightbox Modal:** Full-resolution modal viewer with ESC key closing, dark blur backdrop, and direct attachment download for public documents and citizen grievance photos.

### 🏘️ Citizen Engagement
- Digital access to civic information.
- Improved communication between citizens and local authorities.
- A modern interface for accessing ward-related services.

### 🎨 Modern User Interface
- Responsive frontend architecture.
- Consistent design system.
- Dedicated pages for civic AI experiences.
- Clear navigation and accessible information presentation.

---

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React 19 |
| Language | TypeScript |
| Frontend tooling | Vite 6 |
| Styling | Tailwind CSS |
| Routing | React Router 7 |
| Backend | Python, FastAPI |
| Database | SQLite |
| ORM | SQLAlchemy |
| Database migrations | Alembic |
| Authentication | JWT, bcrypt |
| AI integration | Google Gemini |
| Background processing | Python worker |
| Containerization | Docker, Docker Compose |
| Testing | Pytest, Vitest |

---

## 🏗️ Project Architecture

WardWise 2.0 follows a modular full-stack architecture.

```text
Ward-Wise-2.0/
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   └── ...
│   ├── requirements.txt
│   └── ...
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── ...
│
├── shared/
│   └── contracts/
│
├── docs/
├── audits/
├── scripts/
│
├── .env.example
├── Dockerfile.worker
├── docker-compose.yml
├── LICENSE
└── README.md
```

### System Overview

```text
        Citizens / Users
               |
               v
       React Frontend
               |
               v
         FastAPI Backend
          /     |      \
         /      |       \
        v       v        v
    Database   AI      Background
   (SQLite)  Services    Worker
                |
                v
          Google Gemini
```

---

## 🚀 Getting Started

### Prerequisites

Make sure you have the following installed:

- Python 3.10+
- Node.js and npm
- Git
- Docker (optional)

### 1. Clone the repository

```bash
git clone https://github.com/sushantroy404/Ward-Wise-2.0.git

cd Ward-Wise-2.0
```

### 2. Configure environment variables

Create your environment file from the example:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Update the environment variables according to your local configuration. Change the default secret key before using the application outside local development.

### 3. Set up the backend

Create and activate a virtual environment:

```bash
python -m venv .venv
```

Windows:

```powershell
.venv\Scripts\Activate.ps1
```

Linux/macOS:

```bash
source .venv/bin/activate
```

Install backend dependencies:

```bash
pip install -r backend/requirements.txt
```

Start the FastAPI server from the repository root:

```bash
python -m uvicorn backend.app.main:app --reload --port 8000
```

Backend API:

`http://localhost:8000`

API documentation:

`http://localhost:8000/docs`

### 4. Set up the frontend

Open another terminal:

```bash
cd frontend
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL displayed by Vite in your terminal.

### 5. Run using Docker (optional)

From the repository root:

```bash
docker compose up --build
```

---

## 🧪 Testing

### Backend

From the repository root:

```bash
python -m pytest
```

### Frontend

From the frontend directory:

```bash
npm test
```

Type checking:

```bash
npm run typecheck
```

Production build:

```bash
npm run build
```

---

## 📁 Additional Documentation

Additional project documentation and implementation records are maintained in:

- `docs/` – Project documentation.
- `audits/` – Technical audit reports.
- `shared/contracts/` – Shared application contracts.
- `proposals/migrations/` – Migration proposals.

---

## 🔮 Future Improvements

Potential areas for further development include:

- Expanded AI-powered civic assistance.
- Improved multilingual accessibility.
- Enhanced citizen-government communication.
- Better notice discovery and information retrieval.
- Additional ward-level digital services.
- Further improvements to platform security and scalability.

---

## 🤝 Contributing

Contributions and suggestions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Implement your changes.
4. Run the relevant tests.
5. Submit a pull request describing your changes.

---

## 📄 License

This project is licensed under the **Apache License 2.0**. See the [LICENSE](LICENSE) file for details.

---

## 👥 Contributors

WardWise 2.0 is collaboratively developed by:

- **[Sushant Roy Yadav](https://github.com/sushantroy404)**
- **[Sakshyam Timsina](https://github.com/sakshyam-hola)**
- **[Sudarshan Rijal](https://github.com/imrizal7)**

### Original Project

Built upon the original [WardWise repository](https://github.com/sakshyam-hola/WardWise-).

---

*Building more accessible, transparent, and intelligent local governance through technology.*

*Building more accessible, transparent, and intelligent local governance through technology.*
