# Tempo on Supabase + GitHub Pages
Your full Tempo (Stockfish, analysis, puzzles, openings, game UI) — only the server was replaced.

1. **Supabase**: SQL Editor -> paste `schema.sql` -> Run. It is safe to re-run on an existing project: players, ratings and games are kept.
   Optional: Database -> Extensions -> enable `pg_cron`, then run `schema.sql` once more so abandoned games settle even when nobody is online.
2. **Google sign-in**: Google Cloud Console -> Credentials -> OAuth client (Web). Authorized redirect URI:
   `https://YOUR-PROJECT.supabase.co/auth/v1/callback`. Paste client ID/secret in Supabase -> Authentication -> Providers -> Google.
3. **URLs**: Supabase -> Authentication -> URL Configuration: set Site URL to `https://YOUR-USERNAME.github.io/` and add it as a redirect URL.
4. **Keys**: edit the top of `js/net.js`: `SUPABASE_URL` and `SUPABASE_ANON_KEY` (Project Settings -> API; the anon key is meant to be public).
5. **GitHub**: create a repo named exactly `YOUR-USERNAME.github.io`, upload everything in this folder to its root
   (create `.github/workflows/keepalive.yml` via "Create new file" so the hidden folder is kept), then Settings -> Pages -> Deploy from `main` / root.
   For the keep-alive job add repo secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY`.

## Connection handling
Players send a heartbeat every 3 s. If a player closes the page, loses signal or switches away on a phone, the opponent sees a
30-second countdown; if they are not back in time the server ends the game (abort before move 2, otherwise a win, or a draw when the
remaining player cannot mate). If both players drop, nobody wins by default and the window restarts when one returns. Moves sent
during a blip are retried safely and never applied twice.
