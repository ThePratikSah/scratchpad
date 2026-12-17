# Scratchpad

**A minimal, ultra-lightweight macOS "rough copy" for code.**

Think of the rough notebook you used in school or college for quick math, algorithm practice, and throwaway ideas, built for programming. Open Scratchpad, pick a language, write a snippet, and run it against the compilers or interpreters already installed on your Mac. No project folders, no `Cargo.toml` / `package.json` boilerplate, no bundled runtimes, and no heavy IDE startup lag.

Built with **Rust + Tauri v2** and **CodeMirror 6** (`~3.48 MiB` `.app` bundle / `1.82 MiB` `.dmg` installer).

---

## Why Scratchpad?

- **Zero Bundled Runtimes:** Scratchpad never ships compilers or language runtimes inside the app. It discovers and uses whatever tools you already have installed on your system (`clang`, `gcc`, `rustc`, `go`, `python3`, `node`, `php`, `swift`, `javac`/`java`, `kotlinc`, `ruby`, `zsh`/`bash`).
- **Tiny Footprint, Instant Launch:** Uses macOS's native `WKWebView` via Tauri v2 and a tree-shaken CodeMirror 6 frontend (`~132 kB` gzipped core JS) with zero UI framework overhead.
- **Zero-Friction Rough Sheets:** Every sheet auto-saves continuously (debounced) to your Mac—never interrupting you with *"Do you want to save changes?"* dialogs. Double-click any tab to rename it, jump between sheets with `Cmd+P`, or close tabs when you're done.
- **Per-Sheet Output & Undo Isolation:** Each rough sheet preserves its own output log, last exit status/timing, cursor position, and undo/redo history when you switch tabs.
- **Built for Practice & Quick Experiments:**
  - Collapsible **`stdin`** drawer for competitive programming / DSA problems (`cin`, `scanf`, `input()`, `readln()`, etc.).
  - Real-time streamed `stdout` & `stderr` with compile time, execution time, and exit code in the bottom status bar.
  - One-keypress infinite-loop kill (`Cmd+.`) using Unix process-group termination (`killpg`) so no orphaned background processes linger.
  - Built-in **Find & Replace** (`Cmd+F`), **auto-closing brackets & quotes**, and lightweight suggestions for language keywords plus identifiers already in your current sheet—without heavy LSP lag.
  - One-click **`Finder ↗`** button in the bottom status bar to reveal your saved sheet on disk anytime.

---

## Quick Start (First 60 Seconds)

1. **Launch Scratchpad** from Applications or Spotlight (`Cmd+Space`).
2. **Pick a language** from the top-right dropdown (e.g., `C++`, `Python`, `Go`, `Rust`, `Kotlin`).
   - If you haven't edited the starter snippet yet, switching languages automatically loads a minimal starter template for the new language.
3. **Write your code** and optionally click **`Input`** in the Output header to enter `stdin` data.
4. **Press `Cmd+Enter`** (or click **Run**) to compile/execute and view live streamed output.
5. **Switch or manage sheets:** Press `Cmd+N` for a new rough sheet, `Cmd+P` to search and jump between sheets, or `Cmd+J` to hide/show the Output panel.

---

## Supported Languages & Local Toolchains

Scratchpad automatically scans your `PATH` (including login-shell paths loaded from `.zprofile` / `.zshrc` when launched from Finder or Spotlight) and detects installed compilers and interpreters:

| Language | Binary Lookup Order | Execution Mode | Notes |
| :--- | :--- | :--- | :--- |
| **C++** | `clang++`, `g++` | Compiled (`-std=c++20 -O2`) | Separate compile & run timings |
| **C** | `clang`, `gcc` | Compiled (`-std=c17 -O2`) | Separate compile & run timings |
| **Rust** | `rustc` | Compiled (`-O`) | Single-file compilation, no Cargo setup needed |
| **Go** | `go` | Compiled (`go build`) + executed | Separate compile & run timings |
| **Python** | `python3`, `python` | Interpreted (`-u` unbuffered) | Live unbuffered stdout/stderr streaming |
| **JavaScript** | `node`, `bun`, `deno` | Interpreted | Uses `deno run --quiet` when Deno is selected |
| **TypeScript** | `bun`, `tsx`, `deno`, `node` | Interpreted | Supports native TypeScript execution on Node 22.6+ |
| **PHP** | `php` | Interpreted | |
| **Swift** | `swift` | Interpreted | |
| **Java** | `javac` + `java` | Compiled + executed | Auto-detects `public class <Name>` (falls back to `Main`) |
| **Kotlin** | `kotlinc` + `java` | Compiled (`-include-runtime`) + `java -jar` | Uses `main.kt` (`fun main()`) |
| **Ruby** | `ruby` | Interpreted | |
| **Shell** | `zsh`, `bash` | Interpreted | |

> Installed languages show their resolved tool in the picker (e.g., `C++ (clang++)`). Missing toolchains remain selectable with a `(not found)` label and show an install hint when run. Click the `↻` button next to the language picker after installing a new compiler to rescan without restarting the app.

---

## Installation & OS Setup

### Supported Operating System
- **macOS (Primary / Verified):** Tested and packaged for Apple Silicon (`aarch64-apple-darwin`) as `.app` and `.dmg`.
  - macOS GUI launches automatically load your login-shell `PATH` via `fix-path-env` so tools installed via Homebrew (`/opt/homebrew/bin`), `nvm`, `rustup` (`~/.cargo/bin`), or `/usr/local/go/bin` work identically to Terminal.
- **Linux / Windows Notes:**
  - **Linux:** The Rust backend uses standard Unix APIs (`std::os::unix::fs::PermissionsExt`, `process_group(0)`, `libc::killpg`), so building on Linux with Tauri v2's WebKitGTK prerequisites is straightforward, though `.deb`/`.AppImage` bundles are not configured by default in `src-tauri/tauri.conf.json`.
  - **Windows:** Not supported out of the box—`src-tauri/src/languages.rs` and `src-tauri/src/runner.rs` currently rely on Unix file permission modes and `libc::killpg` process groups.

---

### Option 1: Download from GitHub Releases (macOS)

1. Go to the [Releases](https://github.com/ThePratikSah/scratchpad/releases) page and download the `.dmg` for your Mac:
   - **Apple Silicon (M1–M4):** `Scratchpad_<version>_aarch64.dmg`
   - **Intel Mac:** `Scratchpad_<version>_x64.dmg`
2. Open the `.dmg` and drag **Scratchpad** into your **Applications** folder.
3. Eject the disk image.
4. *(First launch only — unsigned build)* If macOS Gatekeeper says *"Scratchpad is damaged"* or *"developer cannot be verified"*, clear the quarantine attribute once in Terminal:
   ```bash
   xattr -cr /Applications/Scratchpad.app
   ```
5. Open **Scratchpad** from **Applications** or Spotlight (`Cmd+Space`).

---

### Option 2: Build & Run from Source (macOS)

#### 1. Prerequisites
- **Xcode Command Line Tools** (required for Rust/Tauri compilation on macOS, also provides `clang`, `clang++`, `python3`, `swift`):
  ```bash
  xcode-select --install
  ```
- **Rust & Cargo** (via [rustup](https://rustup.rs/)):
  ```bash
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
  ```
- **Node.js (v20+)** and **pnpm**:
  ```bash
  npm install -g pnpm
  ```

#### 2. Clone & Install Dependencies
```bash
git clone https://github.com/ThePratikSah/scratchpad.git
cd scratchpad
pnpm install
```

#### 3. Run in Development Mode
```bash
pnpm tauri dev
```

#### 4. Build Release Bundles (`.app` and `.dmg`)
```bash
# Build .app bundle only
pnpm tauri build --bundles app

# Build .dmg installer
pnpm tauri build --bundles dmg
```
Outputs are written to:
- `src-tauri/target/release/bundle/macos/Scratchpad.app`
- `src-tauri/target/release/bundle/dmg/Scratchpad_0.1.0_aarch64.dmg`

---

### Installing Local Compilers / Runtimes (Optional)

Install only the languages you want to practice with—Scratchpad detects them automatically:

```bash
# C / C++ / Swift / Python 3 (included with Xcode CLT)
xcode-select --install

# Go, PHP, Node.js, Ruby, OpenJDK, Kotlin via Homebrew
brew install go php node ruby openjdk kotlin
```

---

## Keyboard Shortcuts & Controls

Press **`Cmd + Shift + /`** (**`Cmd + ?`**) or click **`?`** in the top-right bar anytime inside the app to open the shortcuts cheat sheet:

| Shortcut | Action |
| :--- | :--- |
| `Cmd + Enter` | Run active sheet (opens Output panel if hidden) |
| `Cmd + .` | Stop currently running process |
| `Cmd + N` or `Cmd + T` | Create a new rough sheet |
| `Cmd + O` | Open an existing source file from disk |
| `Cmd + P` | Open Quick Sheet Switcher |
| `Cmd + W` | Close current sheet (prompts Save / Discard / Cancel if modified) |
| `Cmd + F` | Find & replace in current sheet |
| `Cmd + J` | Show / hide the Output panel |
| `Cmd + K` | Clear output log for the active sheet |
| `Cmd + S` | Save linked file to disk or flush JSON auto-save |
| `Cmd + Shift + S` | Save current sheet as a source file on disk (`Save As…`) |
| `Cmd + ,` | Open / close Editor Settings modal (`⚙`) |
| `Cmd + /` | Comment / uncomment current line or selection |
| `Cmd + Shift + /` | Open / close Keyboard Shortcuts modal (`?`) |
| `Cmd + =` / `Cmd + -` / `Cmd + 0` | Increase / decrease / reset editor font size |
| `Tab` | Accept autocomplete suggestion (or indent when popup is closed) |
| Double-click tab | Rename a sheet |

---

## Editor Settings & Customization

Click **`⚙`** (or press `Cmd+,`) to open the **Editor Settings** modal—all preferences save automatically:

- **Typography:**
  - **Font Size:** `11px` – `24px` (default `14px`)
  - **Font Family:** `System Mono`, `SF Mono`, `Menlo`, `JetBrains Mono`
  - **Tab Size:** `2` or `4` spaces (also toggleable from `Spaces: 4` in the bottom status bar)
- **Behavior:**
  - **Word Wrap:** On / Off
  - **Line Numbers:** On / Off
  - **Highlight Active Line:** On / Off
  - **Auto-Close Brackets:** Auto-pairs `()`, `[]`, `{}`, `""`, `''`, `` `` ``
  - **Word & Keyword Suggestions:** Suggests language keywords plus identifiers already typed in the active sheet
- **Layout & Theme:** Switch between Dark / Light themes (`◐`), Side / Bottom split (`◫`), or hide/show the Output panel (`◧` or `Cmd+J`).

### Where Data Is Stored
- **Scratch sheets & tab order:** `~/Library/Application Support/com.pratik.scratchpad/` (`workspace.json` + `sheets/*.json`) — click **`Finder ↗`** in the bottom-right status bar at any time to reveal the active sheet's saved file in Finder.
- **UI & editor preferences:** WebView `localStorage`.
- **Temporary compile/run artifacts:** Created in an isolated directory under `$TMPDIR/scratchpad-runs/` per execution and deleted automatically when the run completes.

---

## Architecture

```text
scratchpad/
├── index.html                  # App shell: topbar, modals, split workspace, output, bottom statusbar
├── vite.config.ts              # Vite build config (esbuild minification, safari15 target)
├── src/
│   ├── main.ts                 # Tabs, per-sheet output, quick switcher, modals, shortcuts, Channel stream
│   ├── editor.ts               # CodeMirror 6 wrapper with Compartments, search, & lazy lang loading
│   ├── keywords.ts             # Lightweight per-language keyword/builtin completion lists
│   ├── styles.css              # Dark/light theme variables, native macOS & modal styling
│   └── types.ts                # TypeScript models matching Rust IPC payloads
└── src-tauri/
    ├── Cargo.toml              # Size-tuned release profile (opt-level="s", lto=true, strip=true)
    ├── tauri.conf.json         # Overlay titlebar, traffic light positioning, macOS bundle config
    └── src/
        ├── lib.rs              # Startup fix_path_env + Tauri command registration
        ├── languages.rs        # Declarative language registry & pure-Rust PATH scanner
        ├── runner.rs           # Isolated temp execution, smart Java class detection, Channel, killpg
        └── storage.rs          # Atomic JSON workspace/sheet persistence + Finder target resolution
```

### Verification Commands
```bash
# Run Rust unit & integration tests (storage, language detection, Java parser, C/Rust/Python run & cancel)
cargo test --manifest-path src-tauri/Cargo.toml

# Typecheck and verify frontend production bundle
pnpm build
```

---

## License

Licensed under the [MIT License](LICENSE).
