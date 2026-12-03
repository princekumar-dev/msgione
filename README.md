<div align="center">
  <img src="public/images/logo.svg" alt="MSGI ONE Logo" width="210" />
  <p><strong>The Verified Campus Network for MSEC Students, Faculty &amp; Global Alumni</strong></p>

  <p>
    <img src="https://img.shields.io/badge/React-18-387E89?style=for-the-badge&logo=react&logoColor=white" alt="React 18" />
    <img src="https://img.shields.io/badge/Vite-4-26363A?style=for-the-badge&logo=vite&logoColor=FFD62E" alt="Vite 4" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-3-387E89?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Express-5-26363A?style=for-the-badge&logo=express&logoColor=white" alt="Express 5" />
    <img src="https://img.shields.io/badge/MongoDB-Mongoose_8-2A636D?style=for-the-badge&logo=mongodb&logoColor=4ADE80" alt="MongoDB" />
    <img src="https://img.shields.io/badge/E2EE-AES--256--GCM-E88B6B?style=for-the-badge&logo=letsencrypt&logoColor=white" alt="E2EE AES-256-GCM" />
    <img src="https://img.shields.io/badge/MapTiler-Leaflet_Map-48B0A8?style=for-the-badge&logo=leaflet&logoColor=white" alt="MapTiler & Leaflet" />
  </p>
</div>

---

## Why MSGI ONE?

Unlike noisy public social networks, **MSGI ONE** is built exclusively for the **MSEC campus community** — connecting verified **Students**, **Faculty**, **Alumni**, and **Administrators** in one high-trust, mobile-first space:

- 🛡️ **Verified Campus Identity** — Every member carries a role badge (`Student`, `Faculty`, `Alumni`, `Admin`), department, and batch (`CSE · 2025`, `IT · 2021`), with role-specific onboarding (Faculty ID, Alumni Register Number, Department, and custom DOB picker).
- 🤝 **Role-Verified Funding, Mentorship & Projects** — Students apply for project or fee funding with chosen faculty verifiers, book Faculty & Alumni mentorship slots, and get project endorsements—all coordinated via integrated chats and post-chat feedback.
- 🌍 **Global Alumni & Campus Discovery** — Explore verified members across India and worldwide on the interactive **Community Map** with Snap-style teardrop avatar pins, MapTiler streets/satellite layers, and one-tap connect.
- 🔐 **Real-Time WhatsApp-Style E2EE Messaging** — Client-side **AES-256-GCM** encrypted 1:1 and group chats powered by **Server-Sent Events (SSE)** for instant delivery, S-gradient read ticks, live typing indicators, and message actions.
- ⚡ **Meta-Scale Media & Caching** — Dedicated `UserMedia` & `MediaAsset` collections keep `User`, `Post`, and `Story` documents lightweight; uploads are pre-compressed to WebP via `sharp`, pre-warmed on server startup, and served with `LRUCache`, responsive `?w=` sizing, `ETag` (`304`), `Cache-Control: immutable`, and Gzip compression.
- ✨ **Fluid Mobile-First Motion** — `React.lazy()` route code-splitting (`~41 kB` gzipped entry chunk), `MsgiSlidingTabs` gliding pills, `SmoothHeightContainer` modal height transitions, and tactile `MsgiSwipeButton` swipe-to-apply / swipe-to-RSVP controls.

---

## Core Features

| Module | Highlights |
| :--- | :--- |
| 🏛️ **Campus Wall, Launchpad & Saved Posts** | Ranked feed with role/category filters (`Updates`, `Events`, `Opportunities`, `Achievements`), fast multi-token **Launchpad search** with **MSGI ONE S-gradient text highlighting**, and **Saved Posts** bookmarking. |
| 💼 **Staff Opportunity & Poster OCR** | Dedicated composer (`StaffOpportunityModal`) with top-placed **Poster Upload & Tesseract OCR Auto-Fill** (extracts title, date, venue, link & skills), live card preview, and one-toggle **Also post as a Campus Wall update**. |
| 🎯 **Student / Faculty / Alumni Hub** | Role-tailored 3-tab workflow modal (**Funding**, **Mentors**, **Projects**) with S-gradient featured cards and guided stepped forms (details below). |
| 💬 **Real-Time E2EE Chats (SSE)** | Instant local store + `localStorage` chat sync, skeleton loading states, cursor pagination (`before` / Load older messages), `/api/messages/stream` SSE for live messages, **S-gradient double-check read ticks** in bubbles & chat list, live gradient typing indicator, desktop frosted-glass menu + mobile long-press actions (**React**, **Reply**, **Copy**, **Pin/Unpin**, **15-min Edit**, **Delete**), and **Direct Chat / Group Channel** creation. |
| ⚡ **MSGI Pulse (24h Stories)** | Share 24-hour campus highlights with pre-compressed WebP photos or videos, next-story preloading, filters, draggable text overlays, likes, and direct pulse replies to chat. |
| 📍 **Community Directory & Map** | Evenly spaced role filter pills, sliding `Discover / Requests / Network` tabs, compact mobile search bar, collapsible filters, and an interactive **MapTiler + Leaflet** map with **World / India** quick views, **Map / Satellite** layers, live GPS locator, geodesic connection arcs, and **Snap-style teardrop pins**. |
| 🎂 **Pearly Pink Birthday Experience** | Custom **pearly-pink & rose-gold avatar rim** and dedicated birthday profile theme, automatic first-open-of-day **MSGI ONE Family Birthday Letter**, dedicated **Birthdays** tab in Notifications with **Acknowledge**, and one-tap wishes delivered to both **Notifications** and **Chats**. |
| 🔔 **Actionable Notifications** | Tabbed notification center (**All / Requests / Birthdays**) with gradient-highlighted member names, inline **Approve / Accept & Chat / Decline** pills for requests, and inline **Send Wish / Acknowledge / View in Chat** for birthdays. |
| 🧩 **Mobile-First UX & Controls** | **`MsgiSwipeButton`** (curved swipe-to-RSVP / swipe-to-apply), **`MsgiSlidingTabs`** + **`SmoothHeightContainer`** (gliding tab pills & fluid modal height resizing), **`MsgiSelect`** (portal + auto-flip), **Global Modal Scroll-Lock**, and unified **Photo Action Modal** for DP & cover uploads. |

---

## Role-Specific Hub Workflows (`CampusWorkspaces`)

| Role | Hub Title | Key Capabilities |
| :--- | :--- | :--- |
| 🎓 **Student Hub** | **Funding & Mentorship** | • **3-Step Funding Request:** Apply for Project/Prototype, Tuition Fee, or Exam Fee support with eligibility criteria, timeline, team details & **chosen Faculty Verifier**.<br>• **2-Step Mentor Booking:** Browse **Faculty & Alumni** mentors by role, check live weekly/daily slot availability, pick a topic (`Internship Guidance`, `Project Mentoring`, `Resume Review`, `Research`), and start a 1:1 chat.<br>• **2-Step Project & Endorsement:** Set up a project, event, or competition and pick a Faculty/Alumni mentor; express interest (`I am interested`) and message faculty on **Department & Campus Projects**. |
| 👨‍🏫 **Faculty Hub** | **Review & Mentorship** | • **Funding Verification Queue:** Review student funding/fee criteria, chat directly with the student, and **Verify & Forward to Alumni** (or decline with a note).<br>• **Mentoring Capacity & Slots:** Toggle availability (`Live` / `Paused`), pick quick topics, and set **Weekly (1–20)** & **Daily (1–10)** slot limits with live progress meters.<br>• **Projects & Endorsements:** Manage Department & Campus Project applicants (`Shortlist` / `Message`) and review student endorsement requests. |
| 🌐 **Alumni Hub** | **Sponsor & Mentor** | • **Verified Funding Sponsorship:** Browse **Faculty-Verified** student requests with verifier badges, chat with the Student or Verifying Faculty, and **Sponsor & Chat** (`Cash Pledge`, `Direct Fee Pay`, `Grant / Voucher`).<br>• **Mentoring Capacity & Slots:** Set **Weekly & Daily** mentoring limits, manage incoming student sessions, and record post-chat feedback.<br>• **Endorsements & Referrals:** Guide/endorse student projects and review **Job & Referral Applications** (`Mark referred`). |
| 🛡️ **Admin Hub** | **Campus Oversight** | • Monitor campus-wide funding verifications, alumni sponsorships, mentorship slot usage, and project endorsements. |

---

## Performance & Latency Benchmarks

Measured end-to-end against MongoDB Atlas with separated media collections (`UserMedia`, `MediaAsset`), `sharp` WebP pre-compression, startup cache pre-warming, compound indexes, and `LRUCache`:

| Endpoint | Cold Hit | Warm Hit | Key Optimization |
| :--- | :--- | :--- | :--- |
| `POST /api/auth/login` | `183–433 ms` | `183–196 ms` | Aggregation projection excluding raw base64 media; `UserMedia` offloading |
| `GET /api/auth/verify` | `95.2 ms` | `43.5 ms` | Projected auth payload + `authUserCache` (`30 s` TTL) |
| `GET /api/posts/feed?limit=25` | `152.6 ms` | `6.5 ms` | Compound index + `feedCache` (`15 s` TTL) + cursor pagination |
| `GET /api/stories` | `39.5 ms` | `4.1 ms` | `storiesCache` (`15 s` TTL) + `MediaAsset` signed URLs |
| `GET /api/campus/aid` | `76.8 ms` | `3.9 ms` | `aidCache` (`20 s` TTL) invalidated on mutations |
| `GET /api/birthday/calendar?month=12` | `91.8 ms` | `2.8 ms` | `birthdayCalendarCache` (`5 min` TTL) |
| `GET /api/messages/conversations` | `80.4 ms` | `4.4 ms` | `conversationsCache` (`15 s` TTL) + lightweight last-message projection |
| `GET /api/notifications/count` | `40.6 ms` | `3.8 ms` | `notifCountCache` (`8 s` TTL) |
| `GET /api/users/avatar/:id?w=120` | `92.6 ms` | `2.5 ms` | Pre-compressed WebP in `UserMedia` + `sharp` `?w=` sizing + `ETag` (`304`) |

- **Frontend Bundle Splitting:** `React.lazy()` route splitting reduced the main entry chunk from `1,093.90 kB` (`206.87 kB` gzip) to **`207.28 kB` (`41.69 kB` gzip)**.

---

## Tech Stack

- **Frontend:** React 18, React Router 6, Tailwind CSS 3, Lucide Icons, Leaflet + MapTiler, Tesseract.js (OCR), Web Crypto API (`AES-256-GCM`), Lenis
- **Backend:** Node.js, Express 5, Mongoose 8 (MongoDB), Server-Sent Events (`SSE`), `compression`, `lru-cache`, JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `express-rate-limit`
- **Build & Tooling:** Vite 4, `sharp`, `concurrently`, Vitest

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Set MONGODB_URI, JWT_SECRET, and optional VITE_MAP_API_KEY (MapTiler) in .env

# 3. Seed demo campus users, posts, pulses, and conversations
npm run seed-users

# 4. Start backend + frontend together
npm run dev:full
```

- **Frontend:** `http://localhost:3000` (with `/api` proxy & WebSocket/SSE support for local and port-forwarded tunnels)
- **Backend API:** `http://localhost:3001`

### Demo Credentials (after seeding)

| Role | Email | Password |
| :--- | :--- | :--- |
| 🎓 **Student** | `student@msec.edu.in` | `Student123!` |
| 👨‍🏫 **Faculty** | `faculty@msec.edu.in` | `Faculty123!` |
| 🌐 **Alumni** | `alumni@msec.edu.in` | `Alumni123!` |
| 🛡️ **Admin** | `admin@msec.edu.in` | `Admin123!` |

### Temporary Presentation Demo Data

The presentation seeder creates 12 clearly labeled fictional student, faculty, and alumni accounts plus connected campus activity. It is designed for the production `msgione` Atlas database, expires automatically after 24 hours, and can be removed early with the cleanup command. Do not use it to create permanent accounts.

First validate the generated records without connecting to MongoDB:

```bash
npm run seed:demo -- --dry-run
```

In PowerShell, explicitly enable production seeding only for the operation:

```powershell
$env:DEMO_SEED_ALLOW_PRODUCTION = 'true'
npm run seed:demo
Remove-Item Env:DEMO_SEED_ALLOW_PRODUCTION
```

The seeder prints the temporary shared login password once. Save it for the presentation; it is not recoverable later.
To remove the data before its expiry, run this separately:

```powershell
$env:DEMO_SEED_ALLOW_PRODUCTION = 'true'
npm run cleanup:demo
Remove-Item Env:DEMO_SEED_ALLOW_PRODUCTION
```

---

## Project Structure

```text
msgione/
├── server.js                      # Express API server (compression, helmet, CORS/tunnel support, rate limiting, JWT auth)
├── vite.config.js                 # Vite 4 config with /api proxy & WS/SSE forwarding
├── models.js                      # Mongoose schemas (Users, UserMedia, MediaAsset, AidRequests, Mentorship, Endorsements, Messages, Pulses, Demo lifecycle)
├── seed-users.js                  # Campus demo data seeder
├── lib/
│   ├── mongo.js                   # Cached MongoDB connection helper
│   ├── demoDataLifecycle.js       # Expiry indexes and demo-batch cleanup
│   └── auth.js                    # JWT sign/verify, authUserCache, SSE token query support & auth middleware
├── scripts/
│   ├── migrate-user-media.js      # Offload & WebP-compress UserMedia and MediaAsset blobs
│   ├── seed-presentation-demo.js  # Expiring end-to-end presentation data
│   └── cleanup-presentation-demo.js # Early presentation data removal
├── api/
│   ├── auth.js                    # Login, signup (role-specific fields), token verification, logout
│   ├── users.js                   # Profile, UserMedia pre-compressed /avatar & /cover (?w=), startup cache warmer, directory search
│   ├── media.js                   # Signed /api/media/:kind/:id/:idx (?w=) WebP delivery from MediaAsset + ETag/304
│   ├── mediaHelper.js             # Shared sharp WebP compressor, signed media URLs & sanitization
│   ├── posts.js                   # Ranked Campus Wall & Launchpad feed (cached + cursor), create, like, comment, delete
│   ├── campus.js                  # Role-specific Funding/Fees (cached), Faculty & Alumni Mentorship slots, Projects, Endorsements & Feedback
│   ├── stories.js                 # 24h MSGI Pulse create (MediaAsset), cached feed, view, like, reply, delete
│   ├── connections.js             # Send, approve/reject, pending & accepted connections
│   ├── messages.js                # Real-time SSE stream, cached conversations, cursor pagination, E2EE, readBy ticks, typing, reactions, pin, edit & delete
│   ├── notifications.js           # Notification list, cached unread count, mark read
│   └── birthday.js                # Daily birthdays, cached calendar, MSGI ONE letter triggers, wish-to-chat & acknowledge
└── src/
    ├── components/                # Header, BottomNav, CampusWorkspaces, MsgiSwipeButton, MsgiSlidingTabs, SmoothHeightContainer, StaffOpportunityModal, WorldNetworkMap, NotificationsPopover, BirthdayLetterModal, BirthdayAlertPopup, CreateComposerModal, StoryViewerModal, PostCard, MsgiSelect, MsgiLoader
    ├── pages/                     # Lazy-loaded routes: Dashboard, Feed, Connections, Messages, Jobs, Saved, Birthday, Profile, Settings, Login, Signup
    └── utils/                     # apiClient, auth helpers, e2ee (AES-256-GCM), imageCompress, posterOcr
```

---

## Deployment

- **Backend:** Ready for **Render** (`render.yaml`)
- **Frontend:** Ready for **Vercel** (`vercel.json`)
