# Flynn Learning

Local-first adaptive learning app for young children (letters, numbers,
counting, colours), built from `PROJECT_SPEC.md`. The adaptive engine tracks
every atomic skill's practice weight, calibrates to the child's own response
times, schedules retention probes, records confusion pairs, and controls how
new material is introduced. See `docs/ARCHITECTURE.md` for the algorithm.

## Run (development, browser window)

```
npm install
npm run dev        # http://localhost:1420
```

Data persists in browser storage in dev mode; the desktop build uses SQLite.

## Tests

```
npm test           # 54 vitest tests covering every engine rule (spec §25, §28.10)
```

## Build the Windows desktop app (Tauri)

Rust (stable-msvc via rustup), the Tauri CLI and the SQL plugin are already
installed. To develop or rebuild the installer:

```
npm run tauri dev     # desktop window with SQLite storage
npm run tauri build   # produces .msi / .exe installers
```

Installers land in `src-tauri/target/release/bundle/` (`msi/` and `nsis/`).
End users need neither Rust nor Node — only WebView2, which Windows 10/11
ships with (the NSIS installer bundles a fallback).
