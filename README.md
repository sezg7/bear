# Bear — Sakin Sosyal Alan

Bear is a separate, responsive social-space prototype built with Vite and plain JavaScript modules. It does not depend on the İTÜ 2027 site or its Supabase project.

## Run locally

Requires Node.js 18+ and npm.

```sh
npm install
npm run dev
```

Run focused tests with `npm test`. Run tests and the production build with `npm run smoke`. Preview the production build with `npm run preview`; build output is written to `dist/`.

## Features

- Nickname-only local demo registration and login, profile and avatar
- Text/image feed with likes, comments, bookmarks, tags and search
- Local public rooms and direct-message drafts
- YouTube URL validation, Shorts/playlist rejection and privacy-enhanced video-only embed
- Watch-room state synchronization between same-origin tabs
- Browser screen capture preview, 2048 and memory games
- Browser-generated ad-free ambient audio and light/dark themes

## Prototype limits and safety

Accounts and social data live only in this browser's `localStorage`; nickname login is a demo flow, not real authentication. Same-origin tabs can share room and watch state, but remote users need a backend with authentication and authorization. Screen capture is previewed only on the sharing device; sending it to remote participants needs WebRTC signaling and a media connection.

The YouTube player uses `youtube-nocookie.com` and excludes Shorts and playlists. YouTube can still show controls or other in-player elements. Music is generated in the browser with Web Audio, not a Spotify embed or copyrighted recording. Use sources with clear license and attribution if adding a music catalog later; never put private API credentials in browser code.

Images are limited to 1 MB and saved locally. Replace the local API adapter with a backend/media-storage implementation before using this as a multi-user production service.
