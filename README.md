<div align="center">
  <img src="public/images/msgi-logo.png" alt="MSGI ONE Logo" width="110" />
  <h1>MSGI ONE</h1>
  <p><strong>The Verified Campus Network for MSEC Students, Faculty &amp; Global Alumni</strong></p>

  <p>
    <img src="https://img.shields.io/badge/React-18-0c2342?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 18" />
    <img src="https://img.shields.io/badge/Vite-4-1e3a6d?style=for-the-badge&logo=vite&logoColor=FFD62E" alt="Vite 4" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-3-0f172a?style=for-the-badge&logo=tailwind-css&logoColor=38BDF8" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Express-5-0c2342?style=for-the-badge&logo=express&logoColor=white" alt="Express 5" />
    <img src="https://img.shields.io/badge/MongoDB-Mongoose_8-14532d?style=for-the-badge&logo=mongodb&logoColor=4ADE80" alt="MongoDB" />
    <img src="https://img.shields.io/badge/Leaflet-Campus_Map-b58b30?style=for-the-badge&logo=leaflet&logoColor=white" alt="Leaflet Map" />
  </p>
</div>

---

## Why MSGI ONE?

Unlike noisy public social networks, **MSGI ONE** is built exclusively for the **MSEC campus community** — connecting verified **Students**, **Faculty**, **Alumni**, and **Administrators** in one high-trust space:

- **Verified Campus Identity** — Every member carries a role badge, department, and batch (`CSE · 2026`, `IT · 2021`, `Faculty`), eliminating spam and cold-DM friction.
- **Direct Alumni & Senior Access** — Discover alumni across India and worldwide on the interactive **Community Map**, filter by batch/department, and message directly in one tap.
- **Mobile-First Campus Experience** — Translucent frosted-glass header, single-tap bottom navigation with live unread badges, and smooth native-feeling modals.

---

## Core Features

| Module | Highlights |
| :--- | :--- |
| **Campus Wall & Updates** | Share updates, events, opportunities, and achievements with role/category filters, likes, comments, and shares. |
| **MSGI Pulse (24h)** | Share 24-hour campus highlights with photo/video upload, color filters, draggable text captions, likes, and direct pulse replies to chat. |
| **Community Map (World & India)** | Interactive Leaflet canvas map with **World** and **India** views, live GPS locating, geodesic alumni arcs, and quick member popups. |
| **Role-Themed Messaging** | Real-time polling 1:1 & group chat with **role-colored chat backdrops** (Gold for Alumni, Sky for Students, Indigo for Faculty), clickable profile headers, media attachments, icebreakers, and live `readBy` unread badges. |
| **Actionable Notifications** | Sized notification center with **All / Requests** tabs and inline **Cancel**, **Approve**, and **Connect Back** actions for connection requests. |
| **Birthdays & Wishes** | Automatic daily campus birthday spotlight with one-tap celebration wishes and live bottom-nav badges. |

---

## Tech Stack

- **Frontend:** React 18, React Router 6, Tailwind CSS 3, Lucide Icons, Leaflet, Lenis
- **Backend:** Node.js, Express 5, Mongoose 8 (MongoDB Atlas), JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `express-rate-limit`
- **Build & Tooling:** Vite 4, `sharp`, `concurrently`, Vitest

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Set MONGODB_URI and JWT_SECRET in .env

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
| **Student** | `student@msec.edu.in` | `Student123!` |
| **Faculty** | `faculty@msec.edu.in` | `Faculty123!` |
| **Alumni** | `alumni@msec.edu.in` | `Alumni123!` |
| **Admin** | `admin@msec.edu.in` | `Admin123!` |

---

## Project Structure

```text
msgione/
├── server.js                  # Express API server with rate limiting & security headers
├── models.js                  # Mongoose schemas (User, Post, Story, Connection, Conversation, Message, Notification, Birthday)
├── seed-users.js              # Campus demo data seeder
├── lib/
│   ├── mongo.js               # Cached MongoDB connection helper
│   └── auth.js                # JWT sign/verify & auth middleware
├── api/
│   ├── auth.js                # Login, signup, token verification, logout
│   ├── users.js               # Profile, member search, user updates, birthdays
│   ├── posts.js               # Campus Wall feed, create, like, comment, delete
│   ├── stories.js             # 24h MSGI Pulse create, view, like, reply, delete
│   ├── connections.js         # Send, approve/reject, pending & accepted connections
│   ├── messages.js            # Conversations, unread-count badges, readBy tracking, send
│   ├── notifications.js       # Notification list, unread count, mark read
│   └── birthday.js            # Today's birthdays & wish tracking
└── src/
    ├── components/            # Header, BottomNav, WorldNetworkMap, NotificationsPopover, CreateComposerModal, StoryViewerModal, PostCard
    ├── pages/                 # Dashboard, Connections, Messages, Birthday, Profile, Settings, Login, Signup
    └── utils/                 # apiClient, auth helpers
```

---

## Deployment

- **Backend:** Ready for **Render** (`render.yaml`)
- **Frontend:** Ready for **Vercel** (`vercel.json`)
