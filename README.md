# Personal Agent

A local-only agent that does four things for you:

1. **Cold Emails** — Perplexity drafts personalized outreach, you review, sends via Gmail.
2. **Inbox Analyzer** — Perplexity scans recent mail and recommends who to reply to or follow up with.
3. **Job Portal** — tracks your applications (company, role, status, notes).
4. **Amazon / ServiceNow Watcher** — polls both careers sites in the background and emails you the moment a matching role is posted.

Stack: FastAPI + SQLite + React (Vite) + Perplexity + Gmail API. Runs entirely on your Mac.

---

## 1. One-time setup

### 1a. Get a Perplexity API key
Create one at https://www.perplexity.ai/settings/api and copy it (starts with `pplx-`).

### 1b. Generate a Gmail App Password
1. Make sure **2-Step Verification** is enabled: https://myaccount.google.com/signinoptions/twosv
2. Create an App Password: https://myaccount.google.com/apppasswords
   - App name: `Personal Agent` (anything works)
   - Generate → copy the 16-character password
3. Add to `backend/.env`:
   ```
   GMAIL_ADDRESS=you@gmail.com
   GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
   ```
   (Spaces in the password are fine; they get stripped.)

### 1c. Configure the backend
```bash
cd backend
cp .env.example .env
# edit .env: set PERPLEXITY_API_KEY, USER_*, JOB_KEYWORDS, ALERT_EMAIL_TO
```

---

## 2. Install

```bash
# Backend
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Frontend
cd ../frontend
npm install
```

---

## 3. Run (two terminals)

```bash
# Terminal A
cd backend
source .venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

```bash
# Terminal B
cd frontend
npm run dev
```

Open http://localhost:5173 and click **Connect Gmail**. A browser window opens for the OAuth consent; approve it. A `backend/token.json` is written and you won't need to approve again.

---

## 4. How each tab works

### Cold Emails
Fill the form (recipient, company, role, goal) → **Generate draft** (the model writes it) → edit if needed → **Send via Gmail**. Saved contacts show up below and can be re-used.

### Inbox Analyzer
Set a Gmail search query (default is "last 14 days, no promotions/social") → **Analyze**. The model classifies threads as `needs_reply`, `waiting_on_them`, or `followup_suggested`, with priority and a draft opener.

### Job Portal
Plain tracker. Add rows for each application, change status inline, delete when done.

### Amazon / ServiceNow Watcher
On backend startup a scheduler runs every `JOB_POLL_MINUTES` minutes. It hits both careers endpoints, filters by `JOB_KEYWORDS` and (optionally) `JOB_LOCATIONS`, dedups against previously seen postings, and emails new matches to `ALERT_EMAIL_TO`. Click **Check now** to run immediately.

---

## 5. Notes & limits

- **Gmail scopes**: `gmail.readonly` + `gmail.send`. Nothing modifies or deletes mail.
- **Deliverability**: keep cold emails under ~30/day from a warmed-up personal address. The app will happily send more, Gmail may not.
- **ServiceNow endpoint**: their public jobs API changes shape occasionally. If the watcher stops returning ServiceNow results, check `backend/app/services/job_watcher.py` and adjust the field names in `fetch_servicenow`.
- **Keep it running**: when you close the backend terminal, the scheduler stops. For "always on", add a launchd plist (ask and I'll generate one).

---

## 6. Project layout

```
backend/
  app/
    main.py              FastAPI entry + lifespan (starts scheduler)
    config.py            .env loader
    db.py, models.py     SQLite via SQLAlchemy
    scheduler.py         APScheduler for the watcher
    routers/             auth, emails, inbox, jobs, watcher
    services/            llm, gmail, cold_email, inbox_analyzer, job_watcher
  .env.example
  requirements.txt
frontend/
  src/
    App.jsx              tabs shell + Gmail auth button
    api.js               fetch wrappers
    components/          one file per tab
```
