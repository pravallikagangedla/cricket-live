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
🔌 Main API and Realtime Contract
Method	Route	Purpose
GET	/api/health	API health check
POST	/api/auth/signup	Register a user
POST	/api/auth/login	Log in and receive a token
GET	/api/matches	List available matches
GET	/api/matches/:id/balls?since=0	Retrieve stored balls after a sequence number
GET	/api/matches/:id/score	Retrieve match score details
GET	/api/matches/:id/leaderboard	Retrieve prediction leaderboard
POST	/api/matches/:id/predictions	Submit an over prediction
GET	/api/matches/:id/chat	Retrieve recent chat messages
POST	/api/matches/:id/chat	Send a moderated chat message
POST	/api/matches/:id/ask	Ask a match-data question
POST	/api/matches/:id/simulate	Admin-only manual simulation action
WS	/ws?matchId=demo&since=0	Replay missed balls and stream new ball events
Prediction example
{
  "innings": 1,
  "over": 0,
  "bucket": "6-10"
}
Supported buckets are 0-5, 6-10, and 11+. The scoring rules are exact bucket: 10 points; adjacent bucket: 3 points; otherwise: 0 points.
✅ Feature Status and Verification
Update this table after testing the exact commit and deployment you submit.
Area	Implementation status	Verification to perform
Authentication and roles	Implemented in project source	Test signup, login and admin-only route
Stored, sequenced ball events	Implemented in project source	Confirm sequence order in SQLite/API
Score, overs and run rate	Implemented in project source	Check legal-ball and innings calculations
WebSocket live feed and replay	Implemented in project source	Disconnect/reconnect and verify missed events
Predictions and leaderboard	Implemented in project source	Test duplicate/late predictions and scoring
Chat moderation and rate limit	Implemented in project source	Test rate limit and rejected abusive content
AI commentary	Optional provider integration with fallback	Configure API key and verify generated commentary
Match Q&A	Limited deterministic database-backed questions	Test supported questions and unsupported-question refusal
Redis multi-instance fan-out	Not implemented	Requires Redis pub/sub and multi-instance testing
PWA, push notifications and voice Q&A	Not implemented	Future improvements
Test log
Record only tests you personally ran. Replace the placeholders before submission.
Test	Result	Notes
npm install	Not yet recorded	Add date and outcome
Production build	Not yet recorded	Run the root build script and record outcome
/api/health	Not yet recorded	Expected status: ok
Signup and login	Not yet recorded	Test with a new account
WebSocket live updates	Not yet recorded	Check increasing sequence values
WebSocket reconnect/replay	Not yet recorded	Disconnect, wait for balls, reconnect
Predictions and leaderboard	Not yet recorded	Test exact, adjacent and incorrect buckets
Chat moderation/rate limit	Not yet recorded	Test the configured limit and moderation response
Incognito deployment check	Not yet recorded	Verify the public URL without being logged in
🧠 AI Usage Log
AI tools were used as development support for explaining concepts, brainstorming implementation approaches, troubleshooting errors, and reviewing possible improvements. I reviewed the resulting code, integrated changes into the project, and am responsible for understanding and explaining the submitted implementation. AI-generated suggestions were not treated as proof that a feature works; features should be marked verified only after testing.
🏗️ Architecture
See [ARCHITECTURE.md](./ARCHITECTURE.md) for the system diagram, data model, event flow, and design trade-offs. Add that file to the repository before submission if it is not already present.
⚠️ Known Limitations
- The match is a simulated demo feed, not a licensed real-world live-score data provider.
- The simulator and SQLite database are designed for a single running backend instance.
- Redis-based multi-instance fan-out and a 100,000-client load test are not implemented by default.
- AI commentary depends on configuring a valid provider API key; fallback behavior is used when AI is unavailable.
- Match Q&A supports a limited set of questions and intentionally does not invent answers for unsupported queries.
👩‍💻 Developer
Pravallika Gangedla
Project: Krikbuzz Live
Repository: https://github.com/pravallikagangedla/cricket-live
Krikbuzz Live — Every Ball. Every Moment. 🏏
