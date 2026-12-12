# Deploying YuzuCode on Render (Free Plan)

## Architecture Notes
- **Browser-side storage**: All projects, source files, layouts, widget settings, test cases, and execution history are stored locally in the user's browser via IndexedDB. Nothing depends on Render's ephemeral local filesystem.
- **Server-side OnlineCompiler.io proxy**: The Express server (`server.ts`) serves the built Vite frontend and proxies `/api/compiler/*` requests to OnlineCompiler.io (`/api/run-code-sync/` with `ONLINECOMPILER_API_KEY`, or `/api/guest/run-code/` when no API key is configured) so API keys are never exposed to the client.

## Environment Variables
Configure these in the Render Dashboard (**Environment** tab):
- `NODE_ENV`: `production`
- `ONLINECOMPILER_API_URL`: `https://api.onlinecompiler.io`
- `ONLINECOMPILER_API_KEY`: Your OnlineCompiler.io API key (optional; without a key, the backend automatically uses the rate-limited guest endpoint `/api/guest/run-code/` with 20 runs/hour)
- `GEMINI_API_KEY`: Your Gemini API key (optional; required for the AI Assistant widget)

## Build & Start Commands
- **Build Command**: `npm install --include=dev && npm run build`
- **Start Command**: `npm start`
- **Health Check Path**: `/api/health`

## Render Free Tier Considerations
- Free Render web services sleep after 15 minutes of inactivity; the first request after sleep may take 30–50 seconds.
- Execution timeouts are bounded on the backend to keep requests responsive.
