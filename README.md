# Personal Agent

> **A local-first AI copilot for your job search.** It drafts cold emails, reads your Gmail and tells you who to follow up with, tracks your applications, and quietly watches any company's careers page so you're the first to know when a role opens.

<p>
  <img alt="Python" src="https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white" />
  <img alt="React" src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white" />
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-3-003B57?logo=sqlite&logoColor=white" />
  <img alt="LLM" src="https://img.shields.io/badge/LLM-Perplexity-2E5BFF" />
  <img alt="License" src="https://img.shields.io/badge/license-MIT-blue" />
</p>

![Job watcher view](docs/screenshots/watcher.png)

---

## What it does

| | |
|---|---|
| **✉️  Cold Emails** | Point it at a recipient, state your goal, and the agent writes a tight, personalized outreach email. Review, edit, send through Gmail. |
| **📬  Inbox Analyzer** | Reads your recent mail and classifies threads: *needs reply*, *waiting on them*, *follow-up suggested*. Drafts the reply for you in one click. |
| **🗂️  Applications** | A tracker for the roles you've applied to — company, status, notes, links. Cards grouped by status with live stat strips. |
| **📡  Job Watcher** | Polls careers pages (currently Amazon + ServiceNow) every N minutes, filters by keyword/location/age, and emails you the moment a new role appears. |

---

## Preview

| Cold Emails | Inbox Analyzer |
|---|---|
| ![Cold Emails tab](docs/screenshots/cold.png) | ![Inbox tab](docs/screenshots/inbox.png) |

| Applications | Job Watcher |
|---|---|
| ![Applications tab](docs/screenshots/portal.png) | ![Watcher tab](docs/screenshots/watcher.png) |

---

## Tech stack

- **Backend** — FastAPI + SQLite (SQLAlchemy 2) + APScheduler for background polling
- **Frontend** — React 18 + Vite, hand-rolled dark UI, zero component libraries
- **LLM** — Perplexity (OpenAI-compatible); one swap point if you want Claude/OpenAI/Ollama
- **Email** — Gmail via IMAP + SMTP with an App Password (no Google Cloud project required)
- **Job sources** — Amazon Jobs public JSON + ServiceNow sitemap XML

---

## Quick start

### 1. Clone and install

```bash
git clone https://github.com/chandini2595/personal-agent.git
cd personal-agent

# Backend
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Frontend
cd ../frontend
npm install
```

### 2. Get your two keys

**Perplexity API key** — create one at https://www.perplexity.ai/settings/api. Free credits cover typical personal use.

**Gmail App Password** — enable [2-Step Verification](https://myaccount.google.com/signinoptions/twosv), then generate a [16-character App Password](https://myaccount.google.com/apppasswords) named "Personal Agent". No Google Cloud project, no OAuth consent screen.

### 3. Configure

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env`:

```bash
# LLM
PERPLEXITY_API_KEY=pplx-…
PERPLEXITY_MODEL=sonar

# Gmail
GMAIL_ADDRESS=you@gmail.com
GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx

# Your profile (used by the cold-email writer)
USER_NAME=Your Name
USER_HEADLINE=Backend engineer, N years, areas you focus on
USER_LINKEDIN=https://www.linkedin.com/in/your-handle
USER_RESUME_SUMMARY=One short paragraph pitching yourself.

# Job watcher
JOB_KEYWORDS=software engineer,software dev,sde,backend,full stack
JOB_LOCATIONS=usa,united states      # substring match, blank = any
JOB_MAX_AGE_DAYS=1                   # 1 = today only, 0 = no limit
ALERT_EMAIL_TO=you@gmail.com
JOB_POLL_MINUTES=20
```

### 4. Run

Two terminals:

```bash
# Terminal A — backend
cd backend && source .venv/bin/activate
uvicorn app.main:app --reload --port 8000

# Terminal B — frontend
cd frontend && npm run dev
```

Open http://localhost:5173.

The Gmail chip in the top-right should flip to green on load. If it doesn't, click it — the authorize endpoint will tell you exactly what's wrong.

---

## How it works

```mermaid
flowchart LR
    U[You] <--> UI["React UI<br/>(4 tabs)"]
    UI <-->|/api| API[FastAPI]
    API <--> DB[(SQLite)]
    API --> LLM[Perplexity API]
    API <-->|IMAP/SMTP| GMAIL[Gmail]
    SCHED[APScheduler<br/>every N min] --> WATCHER[Job Watcher]
    WATCHER -->|HTTP| AMZ[amazon.jobs JSON]
    WATCHER -->|HTTP| SNW[careers.servicenow.com<br/>sitemap.xml]
    WATCHER --> DB
    WATCHER -->|new matches| GMAIL
```

### The four agents, briefly

- **Cold-email writer** — one Perplexity call per draft. The system prompt enforces length (<130 words), one clear ask, no filler openers. Your `.env` profile is injected as sender context.
- **Inbox analyzer** — one Perplexity call per analyze. Fetches threads via IMAP, sends headers + bodies to the model, asks for JSON with `category`, `priority`, `reason`, `suggested_action`. The "Draft reply" button is a second LLM call that pulls the full thread via `X-GM-THRID` and generates a context-aware reply with proper `In-Reply-To` headers.
- **Applications** — no LLM; pure CRUD backed by SQLite with inline status edits.
- **Job watcher** — on an APScheduler interval: hits Amazon's public search JSON for each keyword, pulls ServiceNow's sitemap once (bypasses Cloudflare — see design notes below), dedupes against `seen_jobs`, filters by keyword/location/age, and emails a digest of truly new matches.

---

## Configuration reference

| Key | Default | Purpose |
|---|---|---|
| `PERPLEXITY_API_KEY` | — | Required for Cold Emails + Inbox |
| `PERPLEXITY_MODEL` | `sonar` | Any Perplexity model id |
| `GMAIL_ADDRESS` | — | Your Gmail used for IMAP/SMTP |
| `GMAIL_APP_PASSWORD` | — | 16-char app password (spaces OK) |
| `USER_NAME` / `USER_HEADLINE` / `USER_LINKEDIN` / `USER_RESUME_SUMMARY` | — | Injected into cold-email prompts |
| `JOB_KEYWORDS` | `software engineer` | Comma-separated. Title substring match. |
| `JOB_LOCATIONS` | *(empty)* | Comma-separated. Blank = any location. Jobs with no location data are not filtered out. |
| `JOB_MAX_AGE_DAYS` | `1` | `1` = today only, `0` = unlimited |
| `ALERT_EMAIL_TO` | — | Where digest emails go |
| `JOB_POLL_MINUTES` | `20` | Scheduler interval |

---

## Project structure

```
personal-agent/
├── backend/
│   ├── app/
│   │   ├── main.py              FastAPI entry + lifespan (starts scheduler)
│   │   ├── config.py            .env loader (pydantic-settings)
│   │   ├── db.py                SQLite via SQLAlchemy 2
│   │   ├── models.py            Contact, ColdEmail, JobApplication, SeenJob
│   │   ├── schemas.py           Pydantic request/response types
│   │   ├── scheduler.py         APScheduler setup
│   │   ├── routers/             auth · emails · inbox · jobs · watcher
│   │   └── services/
│   │       ├── llm.py           Perplexity client (OpenAI-compatible)
│   │       ├── gmail.py         IMAP read + SMTP send, X-GM-THRID threading
│   │       ├── cold_email.py    Drafting prompt + JSON schema
│   │       ├── inbox_analyzer.py analyze() + draft_reply()
│   │       └── job_watcher.py   Amazon JSON + ServiceNow sitemap, dedup, alerts
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.jsx              shell · tabs · Gmail status chip
│   │   ├── api.js               fetch wrappers
│   │   ├── utils.jsx            inline SVG icon set + relative time
│   │   ├── styles.css           design tokens, cards, pills, forms
│   │   └── components/          one file per tab
│   ├── vite.config.js
│   └── package.json
└── docs/screenshots/            README images
```

---

## Design notes

A few decisions worth calling out, because they're the ones you'd second-guess.

**App Password over OAuth.** Gmail's OAuth consent screen requires a Google Cloud project, a test-user allowlist for "External" apps, and a dance you'll pay for every time you touch it. For personal, local-only use, an App Password + `imaplib` + `smtplib` does the same job in two minutes. Threading works via `X-GM-THRID` and `In-Reply-To`.

**ServiceNow via sitemap.** `careers.servicenow.com` is behind Cloudflare Turnstile — every API endpoint returns a 403 JS challenge. But `/sitemap.xml` isn't gated. It lists every live posting with a URL slug that encodes the job title and a `<lastmod>` timestamp. Parse the XML, derive the title from the slug, filter by keyword and date — done. No headless browser, no scraping of job detail pages.

**Substring matching beats fuzzy for titles.** I spent twenty minutes trying to be clever with embeddings for role matching before noticing that `"software dev"` as a substring catches every variant Amazon posts (Software Dev Engineer I/II/III, Sr Software Dev Engineer, Software Development Engineer, …). Case-insensitive `in` is boring and correct.

**APScheduler inside FastAPI's lifespan.** No separate worker process, no Celery, no Redis. One `BackgroundScheduler` started on app startup, shut down on app stop. If your laptop sleeps, the scheduler sleeps with it — fine for a personal tool. For always-on, wrap it with `launchd` (macOS) or `systemd` (Linux).

---

## Known limits

- **Sources are Amazon + ServiceNow** right now. The scraper layer is a pair of functions in `backend/app/services/job_watcher.py` — adding a third source is ~30 lines.
- **Keyword matching is substring, not semantic.** This is a feature for job titles (fewer false negatives) but it means you own the keyword list.
- **Scheduler stops with the backend.** If your Mac sleeps, polling pauses.
- **No deliverability warming for cold emails.** Gmail happily sends 30–50/day from a warmed personal address; going higher is on you.
- **Perplexity Sonar models always do a web search** (even for drafting tasks). Minor latency cost, no functional impact.

---

## Roadmap

- [ ] Generic "point it at any careers URL" watcher (pluggable adapters)
- [ ] `launchd` plist so the backend auto-starts on login
- [ ] Draft-reply suggestions in the Inbox summary line (not just one-click behind a button)
- [ ] Keyword editor in the UI (currently requires `.env` edit + restart)
- [ ] Export applications to CSV

---

## License

MIT. Use it, fork it, ship your version.

---

Built as a weekend project to do the parts of a job search that don't need a human. If you build something on top of it — or point it at your own data sources — I'd love to hear about it.
