# Annual Sports Meet 2026–2027

A clean, minimal, high-concurrency sports management portal built with **React 19 + TypeScript + Vite + Tailwind CSS + Supabase**.

## Features
- **Plain white, minimal, professional UI** focused on speed and clarity.
- **Dynamic Sports Manager** — add/edit/delete sports, Men/Women/Mixed categories, min/max players, substitutes, max teams, format (Knockout / League / Groups + Knockout), and scoring points.
- **Captain Registration Portal** — dynamic roster validation per sport, duplicate roll-number prevention, and atomic registration RPC for heavy concurrent traffic.
- **Excel Drop-Zone Analyzer & Bulk Importer** — drag & drop `.xlsx` / `.csv` files to automatically detect columns, validate rows, spot duplicates, preview, and bulk import.
- **Styled Excel Exports** — multi-filter export for Teams, Players, Fixtures, and Leaderboard, plus full JSON backup export.
- **Random Matchmaking Engine** — Fisher–Yates shuffle with optional seed, optional "avoid same department in Round 1", automatic BYEs for odd team counts, manual swap before locking, and automatic winner advancement in knockouts.
- **Live Leaderboard & Scores** — real-time standings updated via Supabase Realtime, plus optional manual bonus marks.
- **Admin-Only AI Universal Search (`Ctrl+K`)** — search across the entire app (teams, players, roll numbers, matches, venues, leaderboard, sports). Plug in any free/open-source LLM key (Groq, OpenRouter, Hugging Face, Ollama, or custom OpenAI-compatible endpoint). Works immediately with a local structured query engine even before a key is added.

## Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Run locally (works out of the box in **Local Preview Mode** with seeded data):
   ```bash
   npm run dev
   ```
3. Connect your **new Supabase project**:
   - Create a brand-new project on Supabase (separate from Code Storm).
   - Run `supabase/schema.sql` in the SQL Editor.
   - Insert your Super Admin email into `public.admins`.
   - Copy `.env.example` to `.env` and fill `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. (Optional) Configure free/open-source AI key in `.env` or directly inside **Admin → AI Settings**:
   - `VITE_AI_API_KEY` (e.g. Groq free tier key, OpenRouter free model key, Hugging Face token, or local Ollama URL).
