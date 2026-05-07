# AGENTS.md

## Commands
- `npm start` — Start server on port 3000 (also `npm run dev`, identical)
- `npm install` — Install dependencies (only `express`)

## Architecture
- **Server**: `server.js` — Express static file server, serves `public/`
- **Client**: `public/index.html` + `public/app.js` — single-page 3D mesh alignment tool
- **Three.js r128 loaded from CDN** (not an npm dependency) — do not try to `require('three')` in server code
- No build step, no bundler, no transpiler, no framework — everything is vanilla JS
- No test suite, no linter, no CI

## Key facts
- Three.js version is pinned to r128 (CDN URLs in `index.html`)
- PLY support is custom-parsed inline in `app.js:295-313` (vertex-only, no face parsing for PLY)
- Supported upload formats: OBJ, STL, PLY
- All alignment logic (plane fitting, Kabsch-like rotation, export) lives in `public/app.js`
- `.gitignore` excludes `node_modules/` and `package-lock.json`
