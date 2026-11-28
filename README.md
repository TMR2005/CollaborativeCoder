# CollaborativeCoder

A real-time collaborative coding and GitHub Pull Request review platform. Built with **React + TypeScript + Monaco Editor**, **Node.js + Express + Socket.IO**, **Redis**, and **MongoDB**.

---

## Two Dedicated Workspaces

1. **CP & Pair Programming (`/cp` → `/editor/:roomId`)**
   - Distraction-free multiplayer Monaco editor (`JetBrains Mono`) for competitive programming, technical interviews, and algorithm pair sessions.
   - Supports **Python, JavaScript, TypeScript, C++, C, Java, Go, and Rust** with `stdin`/`stdout` and execution metrics.
   - Live collaborator avatars, colored remote cursors & text selections, and real-time room chat.

2. **GitHub Pair Debugging & PR Reviews (`/github` → `/review/:roomId`)**
   - Import any GitHub repository (`owner/repo`) or Pull Request URL directly into a shared review room.
   - **Folder-wise File Explorer** with modified/added indicators.
   - **Side-by-Side Diff View** (`Monaco DiffEditor`) and **Code View** toggle.
   - **Clickable Review Notes**: Add line-level comments (`file:line`), resolve/reopen them in real time, and click any note's `file:line` to jump straight to that file and line.
   - **Live Cursor & Hover Presence**: See each reviewer's colored cursor, selection, and active `file:line` in real time.
   - **Export Pipeline**: Download `.patch` bundles or `.md` review reports locally, or export directly to a **GitHub Gist** or **PR Comment**.
   - **1-Click Invite Links**: Share `/review/:roomId` or `/editor/:roomId` links (or paste a Room ID / link on `/cp` or `/github` to join).

---

## Architecture

```mermaid
graph TD
    Client[React + Monaco Client] -->|HTTP & Socket.IO| API[Node.js / Express API]
    API --> Mongo[(MongoDB)]
    API -->|Enqueue Job| Queue[(Redis Queue)]
    Worker[Execution Worker] -->|BLPOP| Queue
    Worker -->|executeCode adapter| Provider[OneCompiler / Judge0 CE / JDoodle / Self-Hosted Piston]
    Worker -->|Publish Result| PubSub[(Redis Pub/Sub)]
    PubSub --> API
    API -->|code_result| Client
```

### Pluggable Execution Adapter (`server/executors/index.js`)
Since the public Piston API became whitelist-only in February 2026, `server/worker.js` delegates execution through a unified `executeCode({ sourceCode, language, input })` abstraction supporting:

| Provider | Config (`EXECUTION_PROVIDER`) | Notes |
| --- | --- | --- |
| **OneCompiler API** | `onecompiler` | Drop-in hosted REST API (`ONECOMPILER_API_KEY`) |
| **Judge0 CE** | `judge0` | Self-hosted CE or hosted endpoint (`JUDGE0_API_URL`) |
| **JDoodle API** | `jdoodle` | Hosted REST API (`JDOODLE_CLIENT_ID`, `JDOODLE_CLIENT_SECRET`) |
| **Self-Hosted Piston** | `piston` | Your own Piston instance (`PISTON_API_URL`) |

Set `EXECUTION_PROVIDER=auto` (or explicitly pick one) in `server/.env`.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Monaco Editor (`@monaco-editor/react`), Socket.IO Client, Lucide Icons
- **Backend:** Node.js, Express 5, Socket.IO, Mongoose (MongoDB), ioredis (Redis Queue & Pub/Sub), Axios, JWT + bcryptjs

---

## Getting Started (Local Development)

### Prerequisites
- Node.js v18+
- MongoDB running locally (or MongoDB Atlas URI)
- Redis running locally

### 1. Install Dependencies
```bash
cd server && npm install
cd ../client && npm install
```

### 2. Configure Environment Variables
Copy the example env files and fill in your values:
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Key `server/.env` variables:
```env
PORT=5001
MONGO_URL=mongodb://localhost:27017/collab-editor
REDIS_URL=redis://localhost:6379
JWT_SECRET=your-secret

EXECUTION_PROVIDER=onecompiler
ONECOMPILER_API_KEY=your-onecompiler-api-key
```

Key `client/.env` variable:
```env
VITE_API_URL=http://localhost:5001
```

### 3. Run the Services
Start the API, Worker, and Frontend in separate terminals:
```bash
# Terminal 1: API + Socket.IO server
cd server && npm run dev

# Terminal 2: Code execution worker
cd server && npm run worker

# Terminal 3: React frontend
cd client && npm run dev
```

---

## Deploying on Render

The repository includes a [`render.yaml`](render.yaml) Blueprint that provisions:
1. **`collaborativecoder-api`** — Node.js Web Service (`rootDir: server`, `npm start`, `/health` check)
2. **`collaborativecoder-worker`** — Node.js Background Worker (`rootDir: server`, `npm run worker`)
3. **`collaborativecoder-redis`** — Managed Render Key Value (Redis)

Connect the repo in Render as a Blueprint and set `MONGO_URL` (MongoDB Atlas) and `ONECOMPILER_API_KEY` (plus optional `GITHUB_TOKEN`) in the Render Dashboard. For the frontend (`client/`), deploy on Vercel/Render Static Site with `VITE_API_URL` pointing to your Render API URL.

---

## License
Distributed under the MIT License.
