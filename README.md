# 🚀 ReEntry AI – Skill-First Job Matching & Career Return Platform

### Your skills define your future, not your gap.

ReEntry AI is a full-stack web application and **Chrome extension** that helps women returning to work after a career break evaluate job compatibility by **actual competencies**, not employment gaps. It extracts a skill profile from a CV, helps users discover skills gained during their break, scores jobs with a transparent weighted formula, and recommends practical projects to close skill gaps.

**Live demo:** [untitled-5361.ai.studio](https://untitled-5361.ai.studio/)
**Aligned with:** UN SDG 5 (Gender Equality) and SDG 8 (Decent Work and Economic Growth)

![Dashboard](screenshots/dashboard.png)

---

## 📌 Table of Contents

1. [The Problem](#-the-problem)
2. [Key Features](#-key-features)
3. [How It Works](#-how-it-works)
4. [How Scoring Works](#-how-scoring-works)
5. [Chrome Extension](#-chrome-extension)
6. [Screenshots](#-screenshots)
7. [Technology Stack](#-technology-stack)
8. [Project Structure](#-project-structure)
9. [Getting Started](#-getting-started)
10. [API Overview](#-api-overview)
11. [Responsible AI, Privacy and Fairness](#-responsible-ai-privacy-and-fairness)
12. [Limitations](#-limitations)
13. [Roadmap](#-roadmap)
14. [Disclaimer](#-disclaimer)

---

## 🎯 The Problem

Many women step away from work for caregiving, family, health, or relocation. When they return, they face:

- Resume screening that penalises employment gaps.
- Difficulty turning unpaid or informal experience into professional skills.
- Black-box job-match scores and generic course advice.
- Uncertainty about which skills are still relevant after a break.

ReEntry AI shifts the question from *"How long were you away?"* to *"What can you do?"*

---

## ✨ Key Features

| Module | What it does |
| --- | --- |
| **Dashboard** | Profile completion, unified skills by origin (CV / career break / project), jobs analysed, high matches, top skill gaps, recommended projects. |
| **My Profile** | Upload a CV (PDF, DOCX or TXT, up to 5 MB). Gemini extracts skills, education, experience, certifications and projects into an editable profile that you review and approve. |
| **Career Gap** | Detects career breaks (3 months or more) from your dated timeline, then uses a guided questionnaire and AI follow-up questions to surface skills gained during the break. You approve each skill before it counts. |
| **Job Analysis** | Paste a job description or test sample LinkedIn, Naukri and Indeed listings. Get a match score, five-dimension breakdown and skill classification. Includes adjustable weights, re-analysis and an application tracker. |
| **My Projects** | A curated database of **18 practical projects** across **13 categories**, with instructions, resources and expected outcomes. Track progress, add evidence, import custom projects. |
| **Chrome Extension** | Evaluate listings directly on LinkedIn, Naukri and Indeed, only when you click. |

---

## 🔄 How It Works

1. **Upload your CV.** Gemini extracts a structured skill profile, grounded only in the CV text.
2. **Review and approve** the profile. Every skill shows its source, evidence, verification type (demonstrated / learning-based / potential) and confidence.
3. **Explore your career break.** The timeline analyser detects the break; a questionnaire and follow-up questions uncover skills you gained. Approve the ones that apply.
4. **Analyse a job.** Paste a description or use the extension. Gemini classifies every requirement as **matched**, **related**, **partial** or **not demonstrated**.
5. **Read your result.** See the score, status, and the reasons behind it.
6. **Close the gaps.** Below 75%? Up to four projects are recommended from the curated database.
7. **Re-analyse.** Complete a project with evidence, add the skills to your profile, and re-run the job to see the new score.

---

## 📊 How Scoring Works

```
Match score = Σ (dimension score × weight) ÷ Σ weights
```

| Dimension | Default weight |
| --- | --- |
| Technical skills | 40% |
| Domain knowledge | 20% |
| Experience | 20% |
| Education | 10% |
| Soft skills | 10% |

Weights are adjustable but must total 100%.

| Score | Status | Action |
| --- | --- | --- |
| Above 75% | High compatibility | Apply now |
| 50% – 75% | Moderate compatibility | Bridge gaps with projects |
| Below 50% | Building readiness | Bridge gaps with projects |

**Career-break length is never an input to the matching engine**, and every result carries a gap-equity notice. Project recommendations come from the curated database using deterministic synonym matching, not from AI generation.

---

## 🧩 Chrome Extension

A Manifest V3 extension (v1.0.4) for **LinkedIn Jobs, Naukri and Indeed**.

- Reads a listing **only when you click** the match button. No scraping, crawling or auto-applying.
- Sends the job text to the ReEntry AI app and shows the result in an overlay and popup.
- Download it from the app's **Chrome Extension** tab, or use the `chrome-extension/` folder in this repo.

**Install (developer mode):**

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the `chrome-extension` folder.
4. Open the ReEntry AI app, then visit a supported job page.

---

## 🖼️ Screenshots

| | |
| --- | --- |
| ![Profile](screenshots/profile.png) **My Profile** | ![Unified skills](screenshots/unified-skills.png) **Unified skill profile** |
| ![Career gap](screenshots/career-gap-timeline.png) **Career-gap timeline** | ![Questionnaire](screenshots/career-gap-questionnaire.png) **Career-break questionnaire** |
| ![Result](screenshots/job-match-result.png) **Job match result** | ![Skills](screenshots/skill-classification.png) **Skill classification** |
| ![Projects](screenshots/projects.png) **Curated projects** | ![Extension](screenshots/chrome-extension.png) **Chrome extension** |

**Data flow:** ![DFD level 1](screenshots/dfd-level-1.png)

---

## 🛠️ Technology Stack

| Layer | Technology |
| --- | --- |
| Front end | React 19, TypeScript, Vite, Tailwind CSS 4, Lucide icons, Motion |
| Back end | Node.js, Express, Multer |
| AI | Google Gemini API via `@google/genai` (server-side only) |
| Database | SQLite via `better-sqlite3` |
| Document parsing | `unpdf` (PDF), `mammoth` (DOCX) |
| Extension | Chrome Manifest V3 |
| Tooling | Google AI Studio, Git, GitHub |

---

## 📁 Project Structure

```
ReEntry--AI/
├── chrome-extension/     # Manifest V3 extension (content, background, bridge, popup)
├── data/                 # Local SQLite database (created at run time)
├── public/assets/aistudio/
├── server/
│   ├── db/               # Database setup and curated project catalogue
│   └── services/         # AI service, career-gap analyser, project recommender, CV parser
├── src/
│   ├── components/       # Dashboard, profile, career gap, job analysis, projects, extension
│   ├── data/             # Sample job listings (LinkedIn, Naukri, Indeed)
│   └── types/            # Shared TypeScript types
├── server.ts             # Express server and API routes
├── index.html
├── vite.config.ts
├── tsconfig.json
├── package.json
├── metadata.json
├── .env.example
└── README.md
```

---

## 💻 Getting Started

### Prerequisites

- Node.js 20 or higher and npm
- A [Google Gemini API key](https://aistudio.google.com/apikey)
- Google Chrome (for the extension)

### 1. Clone

```bash
git clone https://github.com/arunimaojha7/ReEntry--AI.git
cd ReEntry--AI
```

### 2. Install dependencies

```bash
npm install --legacy-peer-deps
```

The `--legacy-peer-deps` flag avoids a peer-dependency conflict with the current Vite plugin versions.

### 3. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and set:

```
GEMINI_API_KEY="your-key-here"
```

> ⚠️ Never commit `.env` or your API key. The key is used on the server only and never sent to the browser.

### 4. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The database is created automatically and seeded with the 18 curated projects.

### Other scripts

| Command | Purpose |
| --- | --- |
| `npm run build` | Production build with Vite |
| `npm run lint` | Type-check with TypeScript |

> The AI features need a Gemini API key and an internet connection. Without a key the interface loads, but CV extraction and job matching will not work.

---

## 🔌 API Overview

The server exposes 25 REST endpoints, grouped as:

- **Profile:** get, update, approve, upload CV, extract text
- **Career gap:** summary, follow-up questions, extract skills, merge approved skills
- **Scoring:** get and update weights
- **Jobs:** analyse, re-analyse, list, get, update tracker status, delete
- **Projects:** list, import custom, update progress
- **Extension:** file list and ZIP download
- **Dashboard** and **health**

---

## 🛡️ Responsible AI, Privacy and Fairness

- **Human in the loop:** AI only proposes. You review, edit and approve the profile and each career-break skill.
- **Fairness by design:** career-break duration is computed separately and never passed to the job-matching engine, which is instructed never to penalise gaps.
- **Grounded extraction:** skills are not inferred from titles alone, dates are never invented, and phone numbers, addresses and IDs are not extracted.
- **Evidence-gated progress:** project skills are added to your profile only after you provide completion evidence.
- **Local data:** the profile, analyses and progress are stored in a local SQLite file. CV text is sent to the Gemini API only to extract skills or evaluate matches.
- **Safe uploads:** 5 MB limit and file-signature checks for PDF and DOCX.

---

## ⚠️ Limitations

- Match scores combine a language model's judgement with user-set weights. The 75% and 50% thresholds and default weights are design choices, not validated values, and results can vary between runs.
- The curated project database is small and technology-focused; some roles (for example sales) may have no matching project, in which case you can import custom projects.
- Extraction and matching accuracy have not been measured against human-labelled data.
- Single local user profile: no accounts or authentication.
- The extension supports only LinkedIn, Naukri and Indeed and may break if those sites change.
- AI features require internet access and a Gemini API key.

---

## 🚀 Roadmap

- Evaluate the app with real, consenting candidates and labelled data.
- User accounts and cloud database.
- A larger project catalogue covering more roles and industries.
- Multilingual interface.
- Resume builder and mock-interview practice.
- Verified job listings and returnship partnerships.

---

## 📌 Disclaimer

ReEntry AI is an educational project built for the AICW Fellowship. It provides AI-generated guidance and is **not a recruitment service, career counselling service, or guarantee of employment**. AI output may be inaccurate and should be reviewed by the user.

---

**ReEntry AI – Your skills define your future, not your gap.**
