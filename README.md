# Scratchpad

**A minimal, ultra-lightweight macOS "rough copy" for code.**

Think of the rough notebook you used in school or college for quick math, scratch work, and throwaway ideas—built for programming. Open Scratchpad, pick a language, write a snippet, and run it against the compilers or interpreters already installed on your Mac. No project folders, no `Cargo.toml` / `package.json` boilerplate, no bundled runtimes, and no heavy IDE startup lag.

Built with **Rust + Tauri v2** and **CodeMirror 6** (`~3.48 MiB` `.app` bundle / `1.81 MiB` `.dmg` installer).

---

## Why Scratchpad?

- **Zero Bundled Runtimes:** Scratchpad never ships compilers or language runtimes inside the app. It discovers and uses whatever tools you already have installed on your system (`clang`, `gcc`, `rustc`, `go`, `python3`, `node`, `php`, `swift`, `javac`/`java`, `ruby`, `zsh`/`bash`).
- **Tiny Footprint, Instant Launch:** Uses macOS's native `WKWebView` via Tauri v2 and a tree-shaken CodeMirror 6 frontend (`~123 kB` gzipped core JS) with zero UI framework overhead.
- **Zero-Friction Rough Sheets:** Every sheet auto-saves continuously (debounced) to your Mac's Application Support folder—never interrupting you with *"Do you want to save changes?"* dialogs. Double-click any tab to rename it, or close it when you're done.
- **Built for Practice & Quick Experiments:**
  - Collapsible **`stdin`** drawer for competitive programming / DSA problems (`cin`, `scanf`, `input()`, etc.).
  - Real-time streamed `stdout` & `stderr` with compile time, execution time, and exit code in the bottom status bar.
  - One-keypress infinite-loop kill (`Cmd+.`) using Unix process-group termination (`killpg`) so no orphaned background processes linger.
  - Fast local ergonomics without heavy LSP lag: auto-closing brackets/quotes and lightweight suggestions for language keywords plus identifiers already in your current sheet.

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
| **Java** | `javac` + `java` | Compiled + executed | Uses `Main.java` (`public class Main`) |
| **Kotlin** | `kotlinc` + `java` | Compiled (`-include-runtime`) + `java -jar` | Uses `main.kt` (`fun main()`) |
| **Ruby** | `ruby` | Interpreted | |
| **Shell** | `zsh`, `bash` | Interpreted | |

> Installed languages show their resolved tool in the picker (e.g., `C++ (clang++)`). Missing toolchains remain selectable with a `(not found)` label and show an install hint when run. Click the `↻` button next to the language picker after installing a new compiler to rescan without restarting the app.

---

## OS Support & Setup

### Supported Operating System
- **macOS (Primary / Verified):** Tested and packaged for Apple Silicon (`aarch64-apple-darwin`) as `.app` and `.dmg`.
  - macOS GUI launches automatically load your login-shell `PATH` via `fix-path-env` so tools installed via Homebrew (`/opt/homebrew/bin`), `nvm`, `rustup` (`~/.cargo/bin`), or `/usr/local/go/bin` work identically to Terminal.
- **Linux / Windows Notes:**
  - **Linux:** The Rust backend uses standard Unix APIs (`std::os::unix::fs::PermissionsExt`, `process_group(0)`, `libc::killpg`), so building on Linux with Tauri v2's WebKitGTK prerequisites is straightforward, though `.deb`/`.AppImage` bundles are not configured by default in `src-tauri/tauri.conf.json`.
  - **Windows:** Not supported out of the box—`src-tauri/src/languages.rs` and `src-tauri/src/runner.rs` currently rely on Unix file permission modes and `libc::killpg` process groups.

---

### Option 1: Install from the `.dmg` (macOS)

If you have the built installer (`src-tauri/target/release/bundle/dmg/Scratchpad_0.1.0_aarch64.dmg`):

1. Double-click `Scratchpad_0.1.0_aarch64.dmg` (or run `open src-tauri/target/release/bundle/dmg/Scratchpad_0.1.0_aarch64.dmg`).
2. Drag **Scratchpad** into your **Applications** folder.
3. Eject the disk image and open **Scratchpad** from **Applications** or Spotlight (`Cmd+Space`).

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
git clone <your-repo-url> scratchpad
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

# Build .dmg installer (or both app & dmg)
pnpm tauri build --bundles dmg
```
Outputs are written to:
- `src-tauri/target/release/bundle/macos/Scratchpad.app`
- `src-tauri/target/release/bundle/dmg/Scratchpad_0.1.0_aarch64.dmg`

---

### Installing Local Compilers / Runtimes (Optional)

Install only the languages you want to practice with—Scratchpad picks them up automatically:

```bash
# C / C++ / Swift / Python 3 (included with Xcode CLT)
xcode-select --install

# Go, PHP, Node.js, Ruby, OpenJDK, Kotlin via Homebrew
brew install go php node ruby openjdk kotlin
```

---

## Usage & Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Cmd + Enter` | Run active sheet (opens Output panel if hidden) |
| `Cmd + .` | Stop currently running process |
| `Cmd + N` or `Cmd + T` | Create a new rough sheet |
| `Cmd + W` | Close current sheet (resets to a clean sheet if it's the last tab) |
| `Cmd + J` | Show / hide the Output panel |
| `Cmd + K` | Clear output log |
| `Cmd + S` | Flush auto-save immediately |
| `Cmd + ,` | Open / close Editor Settings modal (`⚙`) |
| `Cmd + /` | Open / close Keyboard Shortcuts modal (`?`) |
| `Cmd + =` / `Cmd + -` / `Cmd + 0` | Increase / decrease / reset editor font size |
| `Tab` | Accept autocomplete suggestion (or indent when popup is closed) |
| Double-click tab | Rename a sheet |

---

## Editor Options & Persistence

Click **`⚙`** (or press `Cmd+,`) to open the Editor Settings modal—all settings persist automatically:

- **Font Size:** `11px` – `24px` (default `14px`)
- **Font Family:** `System Mono`, `SF Mono`, `Menlo`, `JetBrains Mono`
- **Tab Size:** `2` or `4` spaces (also toggleable from the bottom status bar)
- **Word Wrap:** On / Off
- **Line Numbers:** On / Off
- **Highlight Active Line:** On / Off
- **Auto-Close Brackets:** Auto-pairs `()`, `[]`, `{}`, `""`, `''`, `` `` ``
- **Word & Keyword Suggestions:** Suggests language keywords plus identifiers already typed in the active sheet
- **Layout & Theme:** Switch between Dark / Light themes (`◐`), Side / Bottom split (`◫`), or hide the output panel completely (`◧`)

### Where Data Is Stored
- **Scratch sheets & tab order:** `~/Library/Application Support/com.pratik.scratchpad/` (`workspace.json` + `sheets/*.json`) — click **`Finder ↗`** in the bottom-right status bar at any time to reveal the saved file in Finder.
- **UI & editor preferences:** WebView `localStorage`
- **Temporary compile/run artifacts:** Created in an isolated directory under `$TMPDIR/scratchpad-runs/` per execution and deleted automatically when the run completes.

---

## Architecture

```text
scratchpad/
├── index.html                  # App shell: topbar, split workspace, output, bottom statusbar
├── vite.config.ts              # Vite build config (esbuild minification, safari15 target)
├── src/
│   ├── main.ts                 # Tab state, debounced auto-save, shortcuts, Channel streaming
│   ├── editor.ts               # CodeMirror 6 wrapper with Compartments & lazy lang loading
│   ├── keywords.ts             # Lightweight per-language keyword/builtin completion lists
│   ├── styles.css              # Dark/light theme variables, native macOS styling
│   └── types.ts                # TypeScript models matching Rust IPC payloads
└── src-tauri/
    ├── Cargo.toml              # Size-tuned release profile (opt-level="s", lto=true, strip=true)
    ├── tauri.conf.json         # Overlay titlebar, traffic light positioning, macOS bundle config
    └── src/
        ├── lib.rs              # Startup fix_path_env + Tauri command registration
        ├── languages.rs        # Declarative language registry & pure-Rust PATH scanner
        ├── runner.rs           # Isolated temp execution, Channel streaming, killpg cleanup
        └── storage.rs          # Atomic JSON workspace/sheet persistence
```

### Verification Commands
```bash
# Run Rust unit & integration tests (storage, language detection, C/Rust/Python execution & cancel)
cargo test --manifest-path src-tauri/Cargo.toml

# Typecheck and verify frontend production bundle
pnpm build
```
