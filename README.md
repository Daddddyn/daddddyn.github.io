# Tempo on Supabase + GitHub Pages
Your full Tempo (Stockfish, analysis, puzzles, openings, game UI) — only the server was replaced.

1. **Supabase**: new project -> SQL Editor -> paste `schema.sql` -> Run.
2. **Google sign-in**: Google Cloud Console -> Credentials -> OAuth client (Web). Authorized redirect URI:
   `https://YOUR-PROJECT.supabase.co/auth/v1/callback`. Paste client ID/secret in Supabase -> Authentication -> Providers -> Google.
3. **URLs**: Supabase -> Authentication -> URL Configuration: set Site URL to `https://YOUR-USERNAME.github.io/` and add it as a redirect URL.
4. **Keys**: edit the top of `js/net.js`: `SUPABASE_URL` and `SUPABASE_ANON_KEY` (Project Settings -> API; the anon key is meant to be public).
5. **GitHub**: create a repo named exactly `YOUR-USERNAME.github.io`, upload everything in this folder to its root
   (create `.github/workflows/keepalive.yml` via "Create new file" so the hidden folder is kept), then Settings -> Pages -> Deploy from `main` / root.
   For the keep-alive job add repo secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY`.
