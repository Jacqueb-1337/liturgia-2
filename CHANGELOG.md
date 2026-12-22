# Changelog

## 6.1.47 - 2026-12-21

- feat: add local Parakeet TDT 0.6B v3 speech recognition with Silero VAD in a native Electron utility process, replacing the Python/Vosk sidecar.
- feat: show Parakeet model download, loading, ready and retry states inline in the operator notification pill.
- fix: remove Python, pip, firewall and UAC requirements from speech recognition and recover the speech engine automatically if it stops responding.
- fix: remove Vosk-specific forced word remaps and phonetic Bible aliases so live transcription and verse suggestions use clean Parakeet output.
- test: cover Parakeet model download/resume/checksum, native speech UI, and inline notification progress.

## 6.1.46 - 2026-12-13

- feat: customize OBS widgets with editable text, timer variables, backgrounds, gradients and managed images.
- feat: morph widget property buttons into movable, resizable floating inspectors and back.
- fix: preserve transparency and background cropping in shared widget rendering.
- fix: package only runtime assets; exclude previous builds, server projects and development artifacts.

## 6.1.45 - 2026-12-12

- fix: keep backgrounds unblurred while Clear is active, including periodic license refreshes and video playback.
- fix: improve desktop remote verse and schedule layout and Stream dock connection status (PR #9).
- feat: pair and control Liturgia Stream securely across computers on the LAN (PR #10).

## 6.1.44 - 2026-12-12

- feat: bind live displays to a specific monitor or Windows physical output connector.
- fix: retain disconnected display assignments and restore live windows only on the intended display.
- fix: advertise Worship on usable LAN interfaces and recover discovery after network changes.
- test: cover display identity, output replacement, ambiguous monitors and LAN publisher recovery.

## 6.1.42 - 2026-12-12

- fix: verify Windows Stream firewall rules from the normal user session using the firewall COM API.

## 6.1.41 - 2026-12-09

- fix: replay authorized cached preview canvases immediately on browser remote subscription.
- fix: redraw remote canvas when resized instead of leaving it blank.
- test: cover cached preview permission filtering.
- docs: require continuous morph surfaces and matching visual endpoints.

## 6.1.40 - 2026-12-07

- feat: overhaul Browser Remote with compact presenter controls, media uploads, authentication and responsive layouts.
- feat: add Stream quick controls, scenes, mixer, monitoring and broadcast actions when connected to Worship.
- fix: unify floating-button popover layering and reversible morph animations.
- fix: upgrade Electron to 45.6.1, update native rebuild tooling and preserve EasyWorship file imports.
- test: cover remote protocol, media uploads, menu morphs and mixer overflow.

## 6.1.39 - 2026-12-05

- fix: import legacy EasyWorship Paradox Songs.DB and Songs.MB databases directly, with clearer missing-file errors.

## 6.1.38 - 2026-12-04

- feat: show license and free trial reminders at 30, 14, 7 and 1 days remaining
- feat: skip missed reminder windows and replace older notices, preserving reminder state across restarts
- feat: open existing subscription setup and Stripe billing portal from notification actions
- fix: distinguish informational renewal reminders, yellow trial warnings and red confirmed expiration errors
- test: cover reminder timing, renewal, billing classification and offline behavior

## 6.1.37 - 2026-10-25

- feat: import PowerPoint PPTX files using JavaScript OOXML parsing and HTML/SVG rendering without Microsoft PowerPoint or Windows Office APIs
- feat: treat presentations as one Media item with slide-one default, a scrollable thumbnail mini-player in Preview, and single-click Preview or double-click Go Live
- feat: expand presentations into individual slide rows within Schedule with independent preview and live actions
- feat: add operator-only Previous and Next controls on the live canvas for slide navigation and click-driven reveal steps
- feat: add an integrated Slide Creator with editable text, shapes, images, drag-and-resize layout, slide ordering and transitions
- feat: support per-presentation exclusions for physical monitors, network outputs and Liturgia Stream
- fix: preserve media tile and slide thumbnail DOM between clicks so double-click reliably sends content live
- fix: render actual per-version release notes in the updater and publish meaningful changelogs from CI
- fix: animate the first Schedule insertion and expanded nested verses consistently
- test: cover presentation serialization, step navigation, display routing and Electron slide player and creator interactions

## 6.1.36 - 2026-10-23

- feat: reuse the Media tab thumbnail grid for per-song backgrounds, including colors, gradients, images, GIFs, and videos
- feat: add song background search and reuse the existing New Color editor while preserving inheritance
- fix: restore the original splash GIF instead of the experimental GSAP vector animation
- fix: restore notification pill saved position immediately at startup and refine elastic drag and unread badge motion

## 6.1.35 - 2026-10-23

- fix: prevent repeated startup UAC prompts when Program display firewall verification fails; repair only when requested
- feat: add an operator notification center for multiple warnings, errors and status messages with Save Report and Fix actions
- feat: add per-song style overrides with per-setting inheritance and a Media Library background override
- fix: keep the song editor open during text-selection drags and replace the unreadable Edit Styles menu
- style: animate notification and song-editing panels, cards, tabs and controls with reduced-motion support

## 6.1.30 - 2026-09-26

- feat: add Liturgia Stream with persistent scenes, saved destinations, device persistence, encoder detection, RTMPS output, and output health
- feat: add a layered custom scene editor with per-source appearance controls, context actions, duplication, crop, pan, resize, and positioning
- feat: render each Worship Program layer through an independent network receiver with transparent backgrounds and source-specific style overrides
- fix: bring Browser Remote mobile and desktop controls, schedule navigation, selected song verses, scrolling, and live preview refresh into parity
- fix: keep presentation shortcuts working after schedule interactions while allowing normal typing in Bible and song searches
- fix: improve Worship Program capture, connected preview behavior, RTMPS rejection reporting, and closed-pipe handling

## 6.1.29 - 2026-09-26

- fix: preserve per-display safe area and schedule verse sync

## 6.1.28 - 2026-09-25

- fix: keep left and right song verse navigation scrolled to the selected verse
- fix: make Alt+number verse and chorus shortcuts target the correct flattened lyric position
- test: cover song keyboard navigation scrolling and numbered shortcut mapping

## 6.1.27 - 2026-09-25

- fix: keep text inputs focusable after schedule confirmations and rerenders
- fix: make schedule reordering easier with draggable headers and visible insertion indicators
- test: cover schedule focus and reorder safeguards

## 6.1.26 - 2026-09-06

- fix: build and publish Windows and Linux packages locally


## 6.1.25 - 2026-09-06

- fix: use fixed account server and correct shared Go Live selection


## 6.1.24 - 2026-08-24

- feat: add eBible.org Bible search, download, validation, and automatic import
- fix: make Widget and Dual Translation controls responsive and safe for partial Bibles


## 6.1.23 - 2026-08-24

- fix: open downloaded updates through Electron on every platform
- fix: choose the correct update package for Windows macOS and Linux


## 6.1.22 - 2026-08-24

- fix: render the first live presentation directly instead of crossfading from an empty frame
- fix: replace the fragile installer handoff and verify the helper is running before Liturgia exits
- feat: default fresh installs and global style reset to maximum song and verse background blur


## 6.1.21 - 2026-08-24

- fix: preserve completed live background transitions without black frame


## 6.1.20 - 2026-08-24

- fix: synchronize live clear black and go-live state
- fix: crossfade backgrounds and preserve unchanged background frames
- fix: keep song editor inputs focusable during normal use
- fix: launch downloaded installer reliably after Liturgia exits


## 6.1.19 - 2026-08-23

- fix: clear live text while retaining the unstyled background


## 6.1.18 - 2026-08-23

- fix: make Clear render the unstyled configured background on preview and live outputs
- fix: wait for the downloaded Windows installer to finish writing before closing Liturgia

## 6.1.17 - 2026-08-23

- fix: keep Songs and Bible search fields focused and prevent presentation shortcuts from consuming typed keys

## 6.1.16 - 2026-08-23

- fix: preserve the configured presentation background when Clear redraws the live output
- fix: make standalone media replace the live text layer rather than render behind it

## 6.1.15 - 2026-08-23

- feat: keep expandable live Preview and Live canvas thumbnails available on every compact Browser Remote tab

## 6.1.14 - 2026-08-23

- fix: stop repeated Browser Remote firewall elevation when Windows cannot verify an existing rule
- fix: keep Browser Remote preview, live snapshots, touch drag-and-drop, song actions, and saved splitters in sync with the desktop workspace

## 6.1.13 - 2026-08-23

- fix: wait for Liturgia to close before launching the Windows updater
- fix: make browser-remote splitters track touch drags reliably

## 6.1.12 - 2026-08-23

- fix: keep the compact browser remote visually consistent with the desktop workspace

## 6.1.11 - 2026-08-23

- fix: keep settings navigation and long panels scrollable within the window

## 6.1.10 - 2026-08-23

- feat: add remote desktop styling and service worker for offline support

## 6.1.9 - 2026-08-02

- fix: load Settings after subscription controls


## 6.1.8 - 2026-08-02

- feat: add offline license cache and desktop account access


## 6.1.7 - 2026-08-02

- fix: keep cloud relay state and mobile sessions available after websocket fallback


## 6.1.6 - 2026-07-15

- fix: restore website live output with 24 FPS output-only video fill and network display mirroring


## 6.1.5 - 2026-07-05

- fix: widget toggle restore and live selection precedence

## 6.1.4 - 2026-07-05

- fix: keep widget overlays active across normal verse/song changes
- fix: widget exit animations now play on the iframe surface
- fix: timer widgets normalize bad layouts and no longer save 0x0 bounds
- fix: tutorial prompt now respects dismissal on next launch

## 5.8.0 - 2026-05-17

- feat: right-click context menu (Cut, Copy, Paste, Select All) in song editor

## 5.7.1 - 2026-05-10

- feat: improved some of the transitions and aesthetics


## 5.7.0 - 2026-05-10

- fix: sorting of searched items in SONGS tab
- fix: overflow of changelog/diff in the update popover


## 5.6.0 - 2026-05-10

- fix: a race condition caused CLEAR and BLACK to not work correctly in tandem with schedule items
- fix: clicking an item in schedule will now go-to the item in either songs or bible tab and select it for go-live


## 5.5.0 - 2026-04-26

- fix: VideoPsalm import


## 5.4.3 - 2026-03-23

- fix: lots of issues with verse selection in the mobile app


## 5.4.2 - 2026-03-22

- fix: lots of bugs introduced in the previous update
- fix: some bugs with cloud relay


## 5.4.1 - 2026-03-22

- fix: fixed some issues with the sign-in flow and the view subscription modal 


## 5.4.0 - 2026-03-22

- fix: fixed an issue with search inputs not focusing on cold boot
- fix: fixed an issue with search inputs not focusing on cold boot
- feat: added some cloud relay logic


## 5.3.0 - 2026-03-20

- fix: fixed a bunch of issues and pushed a bunch of changes I forgot to commit before lol


## 5.2.0 - 2026-03-19

- feat: Bible export now supports both JSON and XML formats (matching thiagobodruk/bible schema)
- feat: Bible import flow redesigned with format info popover before file selection
- feat: export format chooser popover for selecting JSON or XML when exporting Bibles

## 5.0.7 - 2026-03-12

- fix: startup sanitizer now also collapses double blank lines left by earlier partial fix (stripping \\r left \\n\\n between each lyric line); each line is also trimmed
- fix: normalizeVerseSpacing collapses 3+ consecutive newlines to prevent same issue on fresh imports

## 5.0.6 - 2026-03-12

- fix: CRLF song sanitization moved to main process startup (runs before window opens, guaranteed to succeed); creates songs.json.bak as safety net before rewriting

## 5.0.5 - 2026-03-12

- fix: EasyWorship import no longer produces double blank lines between every lyric line (CRLF \\r\\n not fully stripped from RTF output)
- fix: existing imported songs with stale \\r characters are auto-cleaned on next launch

## 5.0.4 - 2026-03-12

- fix: all global keybinds (go-live Enter, prev/next verse, etc.) are now suppressed when any modal or editor overlay is open — pressing Enter in the song editor no longer triggers Go Live

## 5.0.3 - 2026-03-12

- fix: crash on startup caused by stray double comma in crash dialog message string

## 5.0.2 - 2026-03-12

- feat: app renamed to "Liturgia • Worship" across all titles, dialogs, and site pages
- feat: song list now sorts A-Z by title

## 5.0.1 - 2026-03-12

- fix: sidecar stderr (Vosk internal warnings) no longer triggers the "Errors detected" toast — downgraded from console.error to console.warn

## 5.0.0 - 2026-03-12

- feat: style editor — draggable safe-area overlay on canvas preview; resize from any edge or corner, move by dragging interior
- feat: style editor — per-section sync-from-global (↻) and reset-to-defaults (↺) buttons for per-display overrides
- feat: style editor — song inline-lyrics toggle collapses line breaks into a single flowing block
- fix: style editor — per-display preview no longer shows a black canvas when opened without active live content; displays placeholder text instead
- feat: network display now respects the safe area setting; text no longer overflows when safe area is adjusted
- fix: relay heartbeat re-registers session automatically on 404 (session expired) instead of looping in failure
- fix: speech recognition noise gate (JS + Python RMS) prevents Vosk from hallucinating Bible book abbreviations (Hag, Heb, Hab) from microphone silence
- refactor: all user-facing "AI" labels renamed to "Speech Recognition" (settings panel, toggles, status messages)

## 4.2.1 - 2026-03-10

- fix: verse overlay/ghosting on live display — backgroundsEqual now returns true when both contents have no background, preventing spurious crossfade
- fix: crossfade animation now re-renders with new content text after completing
- fix: removed duplicate external verse number (inline subscript number is sufficient)
- fix: dual translation not rendering on app reopen — display now refreshes when dual mode is restored from saved state
- fix: clear/black mode no longer leaves secondary translation text and divider visible on preview canvas
- feat: speech recognition — all OT books (Malachi, Kings, Chronicles, minor prophets, etc.) added to alias table
- feat: speech recognition — Vosk grammar word list sent at session start to bias decoder toward Bible book names (fixes misrecognitions like "malachi" → "maliki", "exodus" → "x oh x")

## 4.1.0 - 2026-03-02

- feat: multi-format Bible importer — supports Zefania XML, verse-per-line TXT, and JSON formats
- feat: settings UI for Bible import with drag-and-drop file picker
- feat: dynamic Bible metadata — book names, chapter/verse counts update live when a new Bible is loaded
- feat: speech recognition and reference validation use dynamic book names from the loaded Bible
- feat: website media clear/black now fades mirror out and back in (respects transition duration setting)
- feat: website mirror uses z-index overlay so clear/black falls back cleanly to last verse/song background
- fix: website item going live no longer leaves mirror overlaying subsequent verse, song, or photo content
- fix: switching away from a website item destroys the webview (stops audio/video playback)
- fix: black button now correctly stops video background draw loop (was only clearing text)
- fix: clear while website is active shows background underneath without flashing text

## 4.0.1 - 2026-03-01

- fix: book.name fallback to book.book for alternative Bible JSON formats

## 4.0.0 - 2026-03-01

- feat: live window video background plays continuously without restarting between verse changes
- feat: live window GIF background no longer restarts animation on verse change
- fix: video background loop skips crossfade path (was freezing on first frame)
- fix: black flash eliminated when changing verses with a video background
- fix: text fade-out animation no longer stomps on bgCtx during video background playback
- fix: fade-out loop now animates on textCtx when video loop owns bgCtx

## 3.0.19 - 2026-02-22

- fix: improve python discovery in packaged app for sidecar spawning
- fix: search common Windows python installation directories (Program Files, LocalAppData)
- fix: use shell spawning as fallback for PATH-based python resolution
- improve: more helpful error message when Python not found in packaged builds

## 3.0.18 - 2026-02-22

- fix: add splashscreen real-time sidecar download progress (0-100%)
- fix: register liturgia:// protocol handler for deep-link authentication
- fix: add deep-link auth listener to receive tokens from protocol handler
- fix: magic link auth now supports both app (deep link) and web (cookie) flows
- fix: verify token database lookup and creation in auth.db tokens table
- fix: list-tokens now returns all sessions when authenticating via magic link

## 3.0.17 - 2026-02-22

- fix: enable magic link auto-signin on web and app with full token list visibility
- fix: magic links now work via deep protocol (app) and cookies (web)
- fix: resolve token database mismatch between auth.db and verify flow
- fix: token list now displays when authenticating via magic link JWT

## 3.0.6 - 2026-02-20

- CRITICAL FIX: token handlers were returning test token instead of real token
- Secure token handlers (get/set/delete) were using undefined settingsPath variable
- This caused all signins to fail with 500 error and users to be signed out

## 3.0.5 - 2026-02-20

- fix: add single instance lock to prevent multiple windows
- fix: improve remote server port cleanup and EADDRINUSE handling
- improve: show dialog when user tries to open second instance

## 3.0.4 - 2026-02-20

- bump patch release

## 3.0.3 - 2026-02-20

- fix: add error handler for spawn() failures when Python not found
- improve: add Python dependency diagnostics in settings with download link
- improve: add "Recheck Dependencies" button for real-time validation
- improve: check Python availability on settings panel open
- improve: update UI in real-time after Python install without closing settings

## 3.0.2 - 2026-02-20

- improve: clearer error message when Python is not found

## 3.0.1 - 2026-02-20

- fix: move Python dependency check to background to prevent startup hang

## 3.0.0 - 2026-02-20

- release: AI verse suggestions with stable scrolling and automatic dependency installation
- Added real-time AI verse suggestion ticker with smart grouping and refinement detection
- Implemented smooth scroll animations, hover pause, and pending suggestion queue
- Auto-detects and installs Python dependencies (vosk, websockets, numpy)
- Cross-platform compatible (Windows, macOS, Linux)
- Fixed suggestion view stability when new items arrive while hovering

## 2.3.13 - 2026-01-30

- bump patch release

## 2.3.12 - 2026-01-29

- fixed some errors i forgot about

## 2.2.3 - 2026-01-23

- test version

## 2.2.2 - 2026-01-23

- Enhancement: In-app update download and installer progress UI.

## 2.2.1 - 2026-01-23

- Fix: Remove unused Theme textbox from Settings (prepares for future theming options).

## 2.2.0 - 2026-01-23

- Fix: Restore global UI styles so setup/login popover buttons and inputs use app-wide styles.
- Fix: Ensure setup modal inputs and buttons are styled and aligned in dark/light modes.
- Misc: Small UI polish and dark mode tweaks.
