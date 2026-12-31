# AI News Shorts

AI News Shorts turns news searches into a photo feed with short summaries and links to the original reporting. Search a topic, choose a category, or tap **Home** to check the latest headlines. Open **View Short** to read one story at a time, then swipe vertically or use the arrow keys to move between stories.

The feed uses a single column on phones and up to three columns on desktop. Shorts display still photos and text. The search pipeline does not generate images or videos.

## Run locally

Use Node.js 24 with npm and a running MongoDB instance or MongoDB Atlas cluster. The client and server have separate dependencies. Run the following commands from the repository root.

### 1. Install dependencies

```sh
npm ci --prefix server
npm ci --prefix client
```

### 2. Configure the server

Create `server/.env` with your own values. The example uses a local MongoDB database.

```dotenv
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/ai-news-shorts
GEMINI_API_KEY=your_gemini_api_key
UNSPLASH_ACCESS_KEY=your_unsplash_access_key
```

MongoDB stores stories and source links. Gemini generates summaries. Unsplash supplies stock photos when a publisher photo is unavailable. Keep API keys in the server environment. Variables prefixed with `VITE_` are exposed to the browser.

### 3. Start both services

In one terminal, start the API with automatic restarts on code changes.

```sh
npm run dev --prefix server
```

Check the terminal for a successful MongoDB connection. Open [the API health endpoint](http://localhost:5000/api/health) to confirm Express is responding.

In another terminal, start the web app.

```sh
npm run dev --prefix client
```

Open [localhost:5173](http://localhost:5173) or the URL Vite prints. Vite forwards `/api` requests to `http://127.0.0.1:5000`. If you change the server port, update the proxy in [client/vite.config.js](client/vite.config.js).

To test on a phone, run `npm run dev --prefix client -- --host` on a trusted network. Connect the phone to the same network and open the **Network** URL printed by Vite. Leave the API URL override unset so the phone uses the Vite proxy.

## How the feed loads

A search starts two requests in parallel. The first can display headlines while the second prepares summaries.

1. **Headline preview.** The server fetches Google News RSS using the English-language India edition and returns up to 20 recent matches. It checks for publisher photos and saved Unsplash photos. Topic-based substitutes are labelled as illustrative. The browser prioritizes the first three cards and requests smaller Unsplash thumbnails.
2. **Full stories.** The server combines Google News and Reddit RSS results, filters and deduplicates articles, groups related coverage, and checks MongoDB for existing stories. Up to 12 new stories per search are eligible for Gemini summaries of up to 60 words. Other stories use text from the source material. The client merges results by source URL and headline, then shows up to 20 stories, newest first.

Opening the app or tapping **Home** requests fresh news. The browser can show a saved Home feed less than an hour old while it waits. The active search refreshes every five minutes. Reddit results are cached for ten minutes, so a refresh may return the same stories.

Photos and summaries can arrive at different times. A new database has no saved photos to reuse, and some stories may remain text-only. Use the original article links to verify details and see the publisher's coverage.

## API reference

The local API runs at `http://localhost:5000`. Replace `India` with a URL-encoded search term.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Check that Express is responding |
| GET | `/api/stories/google-news?keyword=India&preview=1` | Fetch headline previews and available photos |
| GET | `/api/stories/google-news?keyword=India` | Fetch Google News articles |
| GET | `/api/stories/reddit?keyword=India` | Fetch Reddit posts |
| GET | `/api/stories/search?keyword=India` | Build, save, and return combined stories |
| GET | `/api/stories` | Return up to 20 recent saved stories |
| POST | `/api/stories` | Insert a predefined test story into MongoDB |

## Build and deployment

Run the client checks from the repository root.

```sh
npm run lint --prefix client
npm run build --prefix client
npm run preview --prefix client
```

Set the Vercel project root to `client` and use the Vite preset. Deploy the whole client directory so Vercel includes [the routing configuration](client/vercel.json) and [the headline function](client/api/headlines.js). Leave `VITE_API_BASE_URL` unset for same-origin requests. Remove any old direct Render override and rebuild.

Vercel forwards `/api/stories/*` to the Render API. If the preview fails or takes longer than five seconds, the browser requests `/api/headlines` from Vercel. This fallback reads Google News RSS independently. It provides headlines and links while photos and summaries depend on the full API.

Deploy the backend separately with the server environment variables above and run `npm start --prefix server` from the repository root. For a different backend, update the rewrite destination. For static hosting without Vercel routing, set `VITE_API_BASE_URL` to your accessible API URL ending in `/api` before building. Plain Vite preview serves `client/dist` without the Vercel function or rewrites.

## Code guide

| Location | Responsibility |
| --- | --- |
| [App.jsx](client/src/App.jsx) | Home navigation, search, categories, theme, and viewer state |
| [useNews.js](client/src/useNews.js) | Parallel requests, cancellation, refresh, and Home cache |
| [newsApi.js](client/src/services/newsApi.js) | API URL selection and merging previews with full stories |
| [Components](client/src/components/) | News cards and vertical Shorts viewer |
| [Story controller](server/src/controllers/storyController.js) | Search, relevance filtering, grouping, and database reuse |
| [Preview photos](server/src/services/previewPhotos.js) | In-memory lookup of saved photos by source URL and topic |
| [Story builder](server/src/services/storyBuilderService.js) | Summaries, fallback text, photos, and source attribution |
| [Story model](server/src/models/Story.js) | MongoDB schema for stories and their sources |
