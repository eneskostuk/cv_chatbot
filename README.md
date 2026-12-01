# CV page with AI chatbot (Gemini API)

## How it works
Browser -> `/api/chat` (our server code) -> Gemini API -> answer.
The CV text is sent as the system instruction, so the bot answers from it.
The API key stays on the server.

## Files
- `public/index.html` - CV page and chat window
- `api/chat.js` - server function that calls the API
- `server.js` - local test server

## 1. Get a key
Create an API key at https://aistudio.google.com (you must be 18+).

## 2. Run on your computer (Node.js 20.6 or newer)
1. Copy `.env.example` to `.env` and paste your key.
2. Run `node --env-file=.env server.js`
3. Open http://localhost:3000

## 3. Put it online (Vercel)
1. Upload this folder to a GitHub repository. Do NOT upload `.env`.
2. On https://vercel.com, import the repository.
3. Add the environment variable `GEMINI_API_KEY`, then deploy.

GitHub Pages will not work: it cannot run the server function.

## Notes
- Model: `gemini-3.1-flash-lite`. Google lists May 7, 2027 as its earliest shutdown date.
  To change it, set the `GEMINI_MODEL` environment variable.
- On the free tier, Google may use and human-review what is sent. Do not add private data.
- The rate limit is basic (kept in memory), not full abuse protection.
- To update the CV, edit both `api/chat.js` and `public/index.html`.
