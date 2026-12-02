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

- 🛡️ **Verified Campus Identity** — Every member carries a role badge, department, and batch (`CSE · 2025`, `IT · 2021`, `Faculty`), eliminating spam and cold-DM friction.
- 🌍 **Global Alumni & Campus Discovery** — Explore verified members across India and worldwide on the interactive **Community Map** with Snap-style teardrop avatar pins, MapTiler streets/satellite layers, and one-tap connect.
- 🔐 **WhatsApp-Style E2EE Messaging** — Client-side **AES-256-GCM** encrypted 1:1 and group chats with full-viewport mobile chat UX, media sharing, and live unread badges.
- ⚡ **Meta-Scale Media & Caching** — Client-side WebP/JPEG compression before upload, paired with `LRUCache` + `ETag` + `Cache-Control` avatar/cover endpoints and Gzip API compression.

---

## Core Features

| Module | Highlights |
| :--- | :--- |
| 🏛️ **Campus Wall, Jobs & Saved Posts** | Ranked feed with role/category filters (`Updates`, `Events`, `Opportunities`, `Achievements`), dedicated **Jobs & Opportunities** view, and **Saved Posts** bookmarking. |
| ⚡ **MSGI Pulse (24h Stories)** | Share 24-hour campus highlights with compressed photo or video uploads, filters, draggable text overlays, likes, and direct pulse replies to chat. |
| 📍 **Community Map (World & India)** | Interactive **MapTiler + Leaflet** map with **World / India** quick views, **Map / Satellite** layer toggle, live GPS locator, geodesic connection arcs, and **Snap-style teardrop pins** displaying member profile photos in brand role colors. |
| 💬 **End-to-End Encrypted Chats** | Client-side **Web Crypto (`AES-256-GCM`)** encryption (`src/utils/e2ee.js`), full-viewport `100dvh` mobile chat with pinned header & input bar above the keyboard, role-themed backdrops, media attachments, and `readBy` unread badges. |
| 🎂 **Pearly Pink Birthday Experience** | Custom **pearly-pink & rose-gold avatar rim** and dedicated birthday profile theme, automatic first-open-of-day **MSGI ONE Family Birthday Letter**, dedicated **Birthdays** tab in Notifications with **Acknowledge**, and one-tap wishes delivered to both **Notifications** and **Chats**. |
| 🔔 **Actionable Notifications** | Tabbed notification center (**All / Requests / Birthdays**) with inline **Approve / Cancel / Connect Back** for requests and inline **Send Wish / Acknowledge / View in Chat** for birthdays. |
| ⚙️ **Account Settings & Media Controls** | **MSGI ONE themed selectors** for Department, Batch/Year, and Date of Birth, plus a unified **Photo Action Modal** to add, update, or remove your DP and cover banner with instant MongoDB persistence. |

---

## Tech Stack

- **Frontend:** React 18, React Router 6, Tailwind CSS 3, Lucide Icons, Leaflet + MapTiler, Web Crypto API (`AES-256-GCM`), Lenis
- **Backend:** Node.js, Express 5, Mongoose 8 (MongoDB), `compression`, `lru-cache`, JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `express-rate-limit`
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

- **Frontend:** `http://localhost:3000`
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
├── server.js                  # Express API server (compression, helmet, rate limiting, JWT auth)
├── models.js                  # Mongoose schemas, including expiring demo-data batches
├── seed-users.js              # Campus demo data seeder
├── lib/
│   ├── mongo.js               # Cached MongoDB connection helper
│   ├── demoDataLifecycle.js   # Expiry indexes and demo-batch cleanup
│   └── auth.js                # JWT sign/verify & auth middleware
├── scripts/
│   ├── seed-presentation-demo.js   # Expiring end-to-end presentation data
│   └── cleanup-presentation-demo.js # Early presentation data removal
├── api/
│   ├── auth.js                # Login, signup, token verification, logout
│   ├── users.js               # Profile, cached /avatar & /cover media endpoints, directory search, sync
│   ├── mediaHelper.js         # Cache-busted avatar/cover URL rewriting & user media sanitization
│   ├── posts.js               # Ranked Campus Wall feed, create, like, comment, delete
│   ├── stories.js             # 24h MSGI Pulse create, view, like, reply, delete
│   ├── connections.js         # Send, approve/reject, pending & accepted connections
│   ├── messages.js            # Conversations, unread-count badges, readBy tracking, send
│   ├── notifications.js       # Notification list, unread count, mark read
│   └── birthday.js            # Daily birthdays, MSGI ONE letter triggers, wish-to-chat & acknowledge
└── src/
    ├── components/            # Header, BottomNav, WorldNetworkMap, NotificationsPopover, BirthdayLetterModal, BirthdayAlertPopup, CreateComposerModal, StoryViewerModal, PostCard, MsgiSelect, MsgiLoader
    ├── pages/                 # Dashboard, Feed, Connections, Messages, Jobs, Saved, Birthday, Profile, Settings, Login, Signup
    └── utils/                 # apiClient, auth helpers, e2ee (AES-256-GCM), imageCompress
```

---

## Deployment

- **Backend:** Ready for **Render** (`render.yaml`)
- **Frontend:** Ready for **Vercel** (`vercel.json`)
