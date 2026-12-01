# Anime Tracker

<p align="center"><img src="design/logo-512.png" alt="Anime Tracker logo" width="160" /></p>

A calm, local-first anime tracker for the browser. Search the MyAnimeList catalog (via [Tenrai](https://tenrai.org) — the free, no-key, Jikan v4-compatible API that succeeded the discontinued api.jikan.moe — no account, no API key), add titles to your library, log episodes, rate what you finish, and see statistics computed from your own data.

All tracking data lives in **this browser's local storage**. There is no backend, no account and no analytics.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
```

Other commands:

```bash
npm run build      # type-check (tsc --noEmit) + production build to dist/
npm run preview    # serve the production build on 0.0.0.0:4173
npm test           # vitest run (jsdom, network mocked)
npm run lint       # eslint
```

Developed and verified with Node 22 / npm 10. No environment variables or secrets are required.

## What you can do

- **Discover** — debounced catalog search with loading / empty / error / retry states, poster, format, year and community score, plus quick-add to your library.
- **Manual add** — add anything the catalog can't find (or when it's unavailable) with a local-only `local:<uuid>` id that can never collide with catalog ids.
- **Anime detail** — synopsis, format, episode count, airing status, genres, studios, score, season/year, MyAnimeList source link, and a provider-labeled broadcast slot (clearly marked as a weekly slot in the provider's timezone, **not** a confirmed next-episode date).
- **Tracking** — Plan to Watch / Watching / Completed / On Hold / Dropped, episode progress (stepper + free number input, even beyond catalog totals), 1–10 personal rating, notes, tags, favorites, start/completion dates (auto-set on first Watching/Completed), rewatch count.
- **My Anime** — search, filter by status or favorites, sort by recently updated / title / rating / progress / date added, grid/list toggle, quick episode updates on cards.
- **Dashboard** — status tiles, continue-watching shelf, recently updated, currently-airing tracked titles (provider slots, honestly labeled), and basic recommendations from MAL members' lists seeded by your highest-rated entries (labeled as non-AI, hides on failure).
- **Statistics** — tracked/completed/episodes/ratings/favorites/rewatches, status and genre breakdowns, completions per month, rating distribution — all computed from saved data only.
- **Backup** — versioned JSON export/import (schema v1) with validation, an import preview (new / duplicates / invalid counts) and a skip-or-replace duplicate strategy; invalid backups never touch existing data. CSV export included.
- **Appearance** — light / dark / system theme, persisted, with readable contrast and pre-paint theme application (no flash).

## Android app (Flutter)

A native **Flutter** port lives in [`flutter/`](#): local-first (your library, notes, ratings and
progress stored on the device — SharedPreferences, no account, no analytics), the same domain rules
as this web app, and JSON backups that round-trip between web and Android (shared `anitracker`
schema v1).

**Download the APK:** every push to the working branch builds and publishes an installable release
APK to the rolling [**android-latest** release](https://github.com/smaaqib/anitracker/releases/tag/android-latest)
(`anime-tracker-latest.apk`). The build runs on GitHub Actions
([workflow](.github/workflows/android-apk.yml)), not on your machine — open the link, download, copy
to your phone, allow "install unknown apps". Requires Android 8.0 (API 26)+.

Notes:

- The APK is signed with the **debug key** (no Play signing keystore is configured), so Play Protect
  may warn during install. Uninstalling deletes your data — export a backup first.
- Catalog search uses MyAnimeList via the free Tenrai API and needs a network connection; everything
  already in your library works fully offline.
- The Flutter project's `android/` scaffold is generated in CI (`flutter create`) and is intentionally
  not committed. To hack on it locally: install Flutter, `cd flutter`, `flutter create --platforms android
  --org com.anitracker --project-name anime_tracker .`, then `flutter run` / `flutter build apk`.

## Project layout

```
flutter/                The Android app (Dart/Flutter): lib/src/{models,library_logic,transfer,jikan,...}.dart
.github/workflows/      android-apk.yml — CI that builds and publishes the release APK
src/
  types.ts              Shared domain types (AnimeMetadata vs LibraryEntry — provider vs user data)
  domain/               Pure, unit-tested logic: library ops, stats, sanitize/migrate, JSON/CSV transfer
  catalog/jikan.ts      Tenrai (Jikan v4-compatible) adapter: timeout, short-lived cache, normalization, typed errors
  persistence/storage.ts  localStorage repository (corrupt/future-version data set aside, never crashed on)
  state/AppContext.tsx  App state + persistence effect + toasts
  components/           Shell, modal, poster, stepper, tracking panel, …
  pages/                Dashboard, Discover, AnimeDetail, My Anime, Statistics, Settings, 404
  test/                 Vitest suites (unit + jsdom integration with mocked network)
```

## Design decisions & assumptions

- **Local-first, no accounts, no sync.** Clearing browser storage loses data — export a backup from Settings → Library backup.
- **Provider honesty.** Unknown metadata is omitted, never faked. Episode totals/scores belong to MyAnimeList via Tenrai and may be incomplete. Broadcast info is shown as the provider's weekly slot with its timezone, never as a confirmed release date or countdown. Watch time is deliberately not estimated.
- **One entry per stable id.** Re-adding a tracked title never creates duplicates; re-adding refreshes cached catalog metadata only.
- **Completion rule.** Moving an entry to Completed raises saved progress to a known catalog total (never lowers it), sets the completion date, and toasts what happened. Progress may exceed a shrunken catalog total; it is preserved with an explicit warning chip, per the "don't silently discard user data" rule.
- **Import rule.** Imports are validated record-by-record and summarized (new / duplicates / invalid) before anything is written. Duplicates can skip (your entry wins) or replace (backup wins). An unreadable or all-invalid file changes nothing.
- **Roadmap notes (not implemented):** calendar reminders (needs reliable per-episode dates; the provider supplies weekly slots, not confirmed dates) and CSV *import* (format zoo; JSON is the round-trip format). Recommendations are intentionally basic and labeled as such.

## Data & privacy

Stored: your library, preferences — under the `anitracker.data.v1` localStorage key. Network: search/detail/recommendation calls to `api.tenrai.org` only, which never include your library. The app works fully offline once your library is loaded; catalog features degrade to a retryable error state.

Unofficial fan project; not affiliated with MyAnimeList. Other trademarks belong to their owners.
