# Anime Tracker — Android

Native Android port of the [Anime Tracker web app](../README.md), built with
**Kotlin + Jetpack Compose (Material 3)** and **Room**. Local-first: no account,
no analytics, no sync — your library lives entirely in a Room database on the
device. The only network traffic is catalog lookups (MyAnimeList via the free
[Jikan API v4](https://jikan.moe), no key required) and poster images.

> **Honest status: this source tree has never been compiled.** It was written in
> a sandbox with no Android SDK, no Google/Maven repository access, and no
> runnable Kotlin toolchain. All syntax was machine-checked (tree-sitter-kotlin),
> and every cross-file reference was manually audited, but **no APK exists yet
> and nothing here is verified to build or run.** Build it on a machine with the
> Android SDK (steps below) and expect to fix a small number of issues.

## What works (design intent)

Feature parity with the web app, one screen for each web route:

| Web route     | Android screen (`ui/screens/`) | Notes |
|---------------|--------------------------------|-------|
| Dashboard     | `DashboardScreen.kt`           | Continue-watching rail, status tiles, currently-airing list (provider broadcast slots, honestly labeled), recently updated, basic recommendations (MAL lists via Jikan — **not AI**) |
| Discover      | `DiscoverScreen.kt`            | Debounced catalog search, rate-limit-aware error states, manual add fallback |
| Anime detail  | `DetailScreen.kt`              | Tracking editor: status, progress stepper, 1–10 rating, favorite, tags, notes, started/completed dates, rewatch count; catalog metadata refresh that never touches user data |
| My Anime      | `LibraryScreen.kt`             | Grid/list toggle, status filter chips, text filter, six sort orders |
| Statistics    | `StatisticsScreen.kt`          | Status breakdown, rating distribution, monthly completions, genre breakdown — computed on-device from Room |
| Settings      | `SettingsScreen.kt`            | Theme (system/light/dark), **JSON export/import** (schema compatible with the web backup), **CSV export**, clear-everything reset |

Domain rules are identical to the web app (`data/LibraryLogic.kt` is a 1:1 port
of `src/domain/library.ts`):

- Stable id per title: `jikan:<mal_id>` for catalog entries, `local:<uuid>` for manual.
- Episodes are a non-negative integer; rating is 1–10 or empty; progress may
  exceed a known catalog total and the UI says so instead of silently clamping.
- First transition to **Watching** stamps `startedOn`; first transition to
  **Completed** stamps `completedOn`; setting Completed raises progress to the
  known catalog total; status changes never erase notes/tags/rating/dates.
- User tracking data is stored separately from provider metadata in the Room row,
  so refreshing catalog metadata never overwrites what **you** entered.
- Import is lenient: invalid records are dropped and counted, unknown fields are
  ignored, entries without catalog metadata are skipped, duplicate ids last-win,
  and duplicates against your library are skipped or replaced by your choice.

The JSON backup schema is **the same `anitracker` schema v1 the web app reads and
writes** (identical keys and semantics — not byte-identical formatting), so a
backup exported here imports into the web app and vice versa.

## What is NOT here yet (roadmap)

- No APK, no CI build, no instrumented UI tests, no release signing config.
- `app/src/test/.../LibraryLogicTest.kt` mirrors the web domain tests but has
  **not been executed** (web suite passes 65/65).
- No predictive-back / edge-to-edge polish beyond `enableEdgeToEdge()`, no
  TalkBack audit, no tablet-specific layout tuning, no baseline profiles.
- Poster images use a bundled vector placeholder; no image prefetching.
- The "currently airing" list shows provider-supplied weekly broadcast slots as
  reported by MyAnimeList — never confirmed next-episode dates.

## Requirements

- JDK 17
- Android Studio Ladybug (2024.2.x) or newer, **or** a standalone Gradle 8.9+
  with the Android SDK command-line tools
- Android SDK Platform 35 + Build-Tools (installed by Studio, or
  `sdkmanager "platforms;android-35" "build-tools;35.0.0"`)
- minSdk 26 (Android 8.0) — install size is small; everything but the catalog
  works fully offline
- Outbound HTTPS to `api.jikan.moe` and `media.myanimelist.net` for catalog and
  poster images

## Build & run

### Android Studio (recommended)

1. **File → Open…** and select this `android/` directory (not the repo root).
2. Let Studio sync. It will resolve `com.android.application`, Kotlin 2.0.21,
   Compose BOM 2024.12.01, Room 2.6.1 (via KSP), Retrofit 2.11 / OkHttp 4.12,
   Coil 2.7.0 and the Compose Material 3 set from `google()` + `mavenCentral()`.
3. Run on a device or emulator (API 26+).

### Command line

```bash
# One-time: generate the wrapper (we deliberately don't commit a wrapper jar)
gradle wrapper --gradle-version 8.9

# Debug APK
./gradlew :app:assembleDebug
# APK lands in app/build/outputs/apk/debug/app-debug.apk

# Unit tests for the pure domain logic
./gradlew :app:testDebugUnitTest
```

Release builds minify with R8 (`proguard-rules.pro` keeps the Gson DTOs and Room
models); the release block is untested — wire up your own signing config first.

## Data & privacy

- Library entries and preferences live in `anitracker.db` (Room) and the
  `anitracker_prefs` SharedPreferences file under the app's private storage.
- Uninstalling deletes everything; `android:allowBackup="false"` opts out of
  Google device backup on purpose.
- Export (JSON/CSV) uses the Storage Access Framework — you pick the file and
  location; the app never uploads anything anywhere.

## Project layout

```
android/
├─ app/src/main/
│  ├─ AndroidManifest.xml            # INTERNET + ACCESS_NETWORK_STATE only
│  ├─ java/com/anitracker/app/
│  │  ├─ AnitrackerApp.kt            # Application, manual DI (Room/prefs/repos)
│  │  ├─ MainActivity.kt             # enableEdgeToEdge + setContent
│  │  ├─ data/                       # Pure Kotlin domain layer (no Android imports)
│  │  │  ├─ Models.kt                # TrackingStatus, AnimeMeta, LibraryEntry, ...
│  │  │  ├─ LibraryLogic.kt          # status/progress/stats rules (port of web domain)
│  │  │  ├─ Transfer.kt              # JSON export/import, schema-compatible with web
│  │  │  ├─ Csv.kt                   # CSV export
│  │  │  ├─ local/                   # Room: entity, DAO, mappers, repositories
│  │  │  └─ remote/                  # Jikan v4 DTOs, Retrofit service, cached repository
│  │  └─ ui/                         # Material 3 theme, shared components, screens,
│  │                                  #   viewmodel, state-based tab/detail navigation
│  ├─ res/                           # themes, colors, adaptive icons, placeholder vector
│  └─ test/java/.../LibraryLogicTest.kt
└─ proguard-rules.pro
```

Catalog metadata (titles, scores, genres, synopses, images) belongs to MyAnimeList
and is provided by Jikan; scores and episode counts are the provider's, not ours.
