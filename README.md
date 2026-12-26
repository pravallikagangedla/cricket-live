🏏 Krikbuzz Live — The Home of Live Cricket
Krikbuzz Live is an individual full-stack cricket match-centre project. It brings together a responsive cricket dashboard, a continuously running demo match, ball-by-ball updates, fan predictions, a leaderboard, live chat, and match questions grounded in stored match data.
Project status: This README describes the intended project implementation. Complete the verification checklist and update the status table with the results from your own deployed version before submitting.

✨ Features
- Responsive cricket match-centre interface with a midnight-blue and electric-cyan theme.
- Demo match (demo) with simulated ball-by-ball updates.
- Sequenced ball events stored in SQLite and delivered over WebSockets.
- Reconnection support that requests missed events using the last received sequence number.
- User signup/login with token-based authentication and fan/admin roles.
- Over-run predictions and a points leaderboard.
- Live fan chat with rate limiting and message moderation.
- Ball commentary with an AI-provider integration and a deterministic fallback.
- “Ask the match” answers supported questions using stored match statistics and refuses unsupported questions.
🧰 Technology Stack
- Frontend: React, JavaScript, Vite, HTML, CSS
- Backend: Node.js, Express
- Realtime: WebSocket
- Database: SQLite using Node's built-in node:sqlite
- Authentication: JSON Web Tokens (JWT)
- AI integration: Groq API (optional; configured through an environment variable)
📁 Project Structure
krikbuzz-live/
├── client/                 # React + Vite frontend
│   ├── src/
│   └── .env.example
├── server/                 # Express API, WebSocket server and simulator
│   └── .env.example
├── package.json            # Root workspace scripts
├── README.md
└── ARCHITECTURE.md
⚙️ Requirements
- Node.js 22.13+ (or a compatible newer release with node:sqlite support)
- npm 10+
🚀 Run Locally (Windows / VS Code)
1. Clone the repository:
   git clone https://github.com/pravallikagangedla/cricket-live.git
2. Open the repository folder in VS Code and install dependencies from the root folder (the folder containing the root package.json):
   npm install
3. Copy server/.env.example to server/.env and set a private JWT secret and admin credentials. Copy client/.env.example to client/.env if required.
4. Start the development servers:
   npm run dev
5. Open the frontend URL printed by Vite (normally http://localhost:5173). The API health endpoint should be available at http://localhost:4000/api/health and return:
   { "status": "ok" }
Install from the root workspace, not separately from client or server.
🔐 Environment Variables
Use the supplied .env.example files as templates. Common server settings include:
Variable	Purpose
PORT	API server port
JWT_SECRET	Secret used to sign authentication tokens; replace the example value
CLIENT_ORIGIN	Allowed frontend origin
BALL_INTERVAL_MS	Demo simulator delivery interval
GROQ_API_KEY	Optional API key for AI commentary/moderation
GROQ_MODEL	AI model identifier
ADMIN_EMAIL	Initial admin account email
ADMIN_PASSWORD	Initial admin account password; change it before use
Never commit .env files, passwords, JWT secrets, or API keys. Keep only .env.example files with placeholder values in the public repository.
🧪 Demo Accounts
No public demo credentials are included in this repository. For local testing, configure the admin email and password in your private server/.env, then create the matching account through the app. Other registered accounts should use the fan role. Do not publish real passwords or tokens here.

👩‍💻 Developer
Pravallika Gangedla
Project: Krikbuzz Live
Repository: https://github.com/pravallikagangedla/cricket-live
Krikbuzz Live — Every Ball. Every Moment. 🏏
