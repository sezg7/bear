# Bear

A minimal, calm, and responsive social web application built as a single-file architecture (`index.html`) with real-time synchronization powered by Supabase, WebRTC screen sharing, an integrated lo-fi radio & music search bar, a built-in photo editor, and 18 playable mini-games.

---

## Features

- **Social Feed & Profiles**
  - Create text, photo, and video-link posts with category tags (`Genel`, `Müzik`, `Oyun`, `Video`) and bookmarks.
  - Instagram-style 3-column profile photo grid, `gönderi` / `takipçi` / `takip` counters, bio editing, and unique username validation.
  - Built-in **Photo Editor** supporting aspect-ratio cropping (`Orijinal`, `1:1`, `4:5`, `16:9`), zoom, rotation, brightness adjustment, and filters (`Warm`, `Cool`, `B&W`, `Vintage`).
  - Single-vote likes and tomato reactions (`🍅`), comment threads, and real-time notifications.

- **Real-Time Chat, Groups & Direct Messages**
  - Public common room (`# ortak-sohbet`) plus user-created **Public Groups** with join requests and admin approval.
  - Mutual **Friend Requests** and 1-on-1 **Direct Messages** with screenshot/image uploads (`Ctrl+V` paste supported), reply quotes, message editing/deletion, online/offline status indicators, and live typing indicators.

- **Watch Room (`İzle`)**
  - Live **WebRTC screen & audio sharing** (`getDisplayMedia`) with multi-viewer peer support.
  - Synchronized YouTube, embed, and direct video (`MP4`/`WebM`) playback across participants, complete with live floating emoji reactions, Watch Chat, and DM Watch Invites.

- **Music Radio & Search**
  - Built-in Web Audio API generative radio channels (`Gece Lo-Fi`, `Yağmurlu Kafe`, `Synthwave`, `Orman Ambiyansı`).
  - Integrated music search combining **iTunes** previews and **Audius** streams, with optional room sync during chat sessions.

- **18 Built-In Mini-Games**
  - **Arcade & Puzzle:** Yılan (Snake), 2048, Tuğla Kırma (Brick Breaker), Kelime Bul (5-letter Turkish Wordle), Hafıza Kartları (Memory), X-O-X, Mayın Tarlası (Minesweeper), Refleks Testi, Hızlı Sudoku (6x6), Ritim (Simon).
  - **Sports, Board & 3D:** MiniCraft 3D (Three.js), Otoban Yarışı, Araba Simülasyonu, Süper Futbol, Masa Tenisi (Pong), Satranç (Chess with legal move validation), Mini Golf, and Bilardo (Pool) — with room-code multiplayer support for Chess, Golf, Pool, and Soccer.

- **Responsive Design & Themes**
  - Dark and light themes with smooth mobile bottom navigation, tablet adaptation, and desktop layout.
  - Optional sound effects (Web Audio API) and Supabase Auth (`Sign Up`, `Sign In`, `Forgot Password`, `Update Password`).

---

## Tech Stack

- **Frontend:** Vanilla HTML5, CSS3, JavaScript (ES6+), [Tailwind CSS](https://www.google.com/search?q=https%3A%2F%2Ftailwindcss.com%2F) (CDN)
- **Icons & Typography:** [Lucide Icons](https://www.google.com/search?q=https%3A%2F%2Flucide.dev%2F), Google Fonts (`Inter`, `Outfit`, `Plus Jakarta Sans`, `Syne`, `JetBrains Mono`)
- **3D Engine:** [Three.js](https://www.google.com/search?q=https%3A%2F%2Fthreejs.org%2F) (`r128`)
- **Realtime & Auth Backend:** [Supabase](https://www.google.com/search?q=https%3A%2F%2Fsupabase.com%2F) (`@supabase/supabase-js@2`)
- **Media & Audio:** WebRTC (`RTCPeerConnection`), Web Audio API, HTML5 Canvas, Audius API, iTunes Search API

---

## Quick Start

1. **Clone or download** the repository containing `index.html`.
2. **Deploy** directly to GitHub Pages, Netlify, Vercel, or open via a local static server:
   ```bash
   npx serve .
   ```
3. **Supabase Setup (Optional for custom backend):**
   - Update `DEFAULT_SUPABASE_URL` and `DEFAULT_SUPABASE_ANON_KEY` in `index.html` if you want to connect your own Supabase project.
   - Ensure the following tables exist with appropriate RLS policies:
     - `bear_posts` (`id`, `data`, `ts`)
     - `bear_chats` (`id`, `room`, `data`, `ts`)
     - `bear_kv` (`key`, `value`, `updated_at`)

---

## Project Structure

```text
.
└── index.html   # Complete single-file application (UI, styles, games, WebRTC, and Supabase sync)
```

---

## License

MIT