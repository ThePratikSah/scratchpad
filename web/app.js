const DEFAULT_ARM64_URL =
  'https://github.com/ThePratikSah/scratchpad/releases/latest/download/Scratchpad_aarch64.dmg';
const DEFAULT_X64_URL =
  'https://github.com/ThePratikSah/scratchpad/releases/latest/download/Scratchpad_x64.dmg';
const RELEASES_API = 'https://api.github.com/repos/ThePratikSah/scratchpad/releases/latest';

const DEMO_SHEETS = [
  {
    id: 'cpp',
    title: 'two_sum.cpp',
    lang: 'cpp',
    tool: 'clang++',
    compileMs: 82,
    runMs: 4,
    stdin: '4 9\n2 7 11 15\n',
    code: `#include <iostream>
#include <unordered_map>
#include <vector>

int main() {
    int n, target;
    std::cin >> n >> target;
    std::unordered_map<int, int> seen;
    for (int i = 0, x; i < n && std::cin >> x; ++i) {
        if (seen.count(target - x)) {
            std::cout << seen[target - x] << " " << i << "\\n";
            return 0;
        }
        seen[x] = i;
    }
}`,
    output: '0 1\n',
  },
  {
    id: 'rust',
    title: 'primes.rs',
    lang: 'rust',
    tool: 'rustc',
    compileMs: 148,
    runMs: 3,
    stdin: '',
    code: `fn is_prime(n: u32) -> bool {
    n > 1 && (2..).take_while(|d| d * d <= n).all(|d| n % d != 0)
}

fn main() {
    let primes: Vec<u32> = (2..40).filter(|&n| is_prime(n)).collect();
    println!("Primes < 40: {:?}", primes);
}`,
    output: 'Primes < 40: [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37]\n',
  },
  {
    id: 'kotlin',
    title: 'main.kt',
    lang: 'kotlin',
    tool: 'kotlinc',
    compileMs: 490,
    runMs: 68,
    stdin: 'Pratik\n',
    code: `fun main() {
    val name = readlnOrNull()?.takeIf { it.isNotBlank() } ?: "World"
    val squares = (1..5).map { it * it }
    println("Hello, $name!")
    println("Squares: $squares")
}`,
    output: 'Hello, Pratik!\nSquares: [1, 4, 9, 16, 25]\n',
  },
  {
    id: 'js',
    title: 'live_eval.js',
    lang: 'javascript',
    tool: 'node',
    compileMs: null,
    runMs: 11,
    stdin: '',
    code: `// Sample JavaScript snippet — press Run (⌘↵)
const fib = [0, 1];
for (let i = 2; i < 10; i++) {
  fib.push(fib[i - 1] + fib[i - 2]);
}
console.log("Fibonacci(10):", fib.join(", "));
console.log("Sum:", fib.reduce((a, b) => a + b, 0));`,
    output: 'Fibonacci(10): 0, 1, 1, 2, 3, 5, 8, 13, 21, 34\nSum: 88\n',
  },
  {
    id: 'loop',
    title: 'loop_stop.py',
    lang: 'python',
    tool: 'python3',
    compileMs: null,
    runMs: 0,
    stdin: '',
    isInfinite: true,
    code: `# Test runaway process termination: press Run, then Stop (⌘.)
import time

tick = 0
while True:
    tick += 1
    print(f"tick {tick}", flush=True)
    time.sleep(0.35)`,
    output: '',
  },
];

const TOOLCHAINS = [
  {
    id: 'cpp',
    name: 'C++',
    ext: '.cpp',
    mode: 'Compiled',
    bins: 'clang++ → g++',
    cmd: 'clang++ -std=c++20 -O2 main.cpp -o scratch_bin && ./scratch_bin',
    note: 'Separates compile duration from execution time and streams compiler diagnostics on stderr.',
    install: 'xcode-select --install',
  },
  {
    id: 'c',
    name: 'C',
    ext: '.c',
    mode: 'Compiled',
    bins: 'clang → gcc',
    cmd: 'clang -std=c17 -O2 main.c -o scratch_bin && ./scratch_bin',
    note: 'Fast single-file C17 compilation—ideal for pointers, bit-twiddling, and DSA drills.',
    install: 'xcode-select --install',
  },
  {
    id: 'rust',
    name: 'Rust',
    ext: '.rs',
    mode: 'Compiled',
    bins: 'rustc',
    cmd: 'rustc -O main.rs -o scratch_bin && ./scratch_bin',
    note: 'Compiles single files directly with rustc—no Cargo.toml or crate folder needed.',
    install: "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh",
  },
  {
    id: 'go',
    name: 'Go',
    ext: '.go',
    mode: 'Compiled',
    bins: 'go',
    cmd: 'go build -o scratch_bin main.go && ./scratch_bin',
    note: 'Uses go build + binary execution so run timing stays accurate without build noise.',
    install: 'brew install go',
  },
  {
    id: 'python',
    name: 'Python',
    ext: '.py',
    mode: 'Interpreted',
    bins: 'python3 → python',
    cmd: 'python3 -u main.py',
    note: 'Passes -u for unbuffered output so print() loops stream immediately.',
    install: 'xcode-select --install',
  },
  {
    id: 'javascript',
    name: 'JavaScript',
    ext: '.js',
    mode: 'Interpreted',
    bins: 'node → bun → deno',
    cmd: 'node main.js',
    note: 'Picks Node, Bun, or Deno automatically from your login-shell PATH.',
    install: 'brew install node',
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    ext: '.ts',
    mode: 'Interpreted',
    bins: 'bun → tsx → deno → node',
    cmd: 'bun main.ts  (or node main.ts on Node 22.6+)',
    note: 'Supports Bun, tsx, Deno, and native Node.js type stripping out of the box.',
    install: 'brew install oven-sh/bun/bun',
  },
  {
    id: 'php',
    name: 'PHP',
    ext: '.php',
    mode: 'Interpreted',
    bins: 'php',
    cmd: 'php main.php',
    note: 'Direct CLI execution for quick string, regex, or script checks.',
    install: 'brew install php',
  },
  {
    id: 'swift',
    name: 'Swift',
    ext: '.swift',
    mode: 'Interpreted',
    bins: 'swift',
    cmd: 'swift main.swift',
    note: 'Runs Apple Swift snippets directly via Xcode Command Line Tools.',
    install: 'xcode-select --install',
  },
  {
    id: 'java',
    name: 'Java',
    ext: '.java',
    mode: 'Compiled + JVM',
    bins: 'javac + java',
    cmd: 'javac Solution.java && java -cp <tmp> Solution',
    note: 'Auto-detects public class <Name> (or fallback class) so pasted classes compile cleanly.',
    install: 'brew install openjdk',
  },
  {
    id: 'kotlin',
    name: 'Kotlin',
    ext: '.kt',
    mode: 'Compiled + JVM',
    bins: 'kotlinc + java',
    cmd: 'kotlinc main.kt -include-runtime -d main.jar && java -jar main.jar',
    note: 'Compiles single-file main.kt with fun main() into an isolated temporary JAR.',
    install: 'brew install kotlin',
  },
  {
    id: 'ruby',
    name: 'Ruby',
    ext: '.rb',
    mode: 'Interpreted',
    bins: 'ruby',
    cmd: 'ruby main.rb',
    note: 'Uses system or Homebrew Ruby for instant one-liners and scripts.',
    install: 'brew install ruby',
  },
  {
    id: 'shell',
    name: 'Shell',
    ext: '.sh',
    mode: 'Interpreted',
    bins: 'zsh → bash',
    cmd: 'zsh main.sh',
    note: 'Great for prototyping pipelines, sed/awk filters, and small automation scripts.',
    install: 'Built into macOS (/bin/zsh)',
  },
];

// Theme toggle for the page
const pageThemeBtn = document.getElementById('page-theme-btn');
const metaThemeColor = document.getElementById('meta-theme-color');

function applyPageTheme(dark) {
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  localStorage.setItem('scratchpad-web-theme', dark ? 'dark' : 'light');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', dark ? '#111317' : '#F7F4ED');
  }
}

applyPageTheme(localStorage.getItem('scratchpad-web-theme') === 'dark');

pageThemeBtn?.addEventListener('click', () => {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  applyPageTheme(!isDark);
});

// GitHub Release link resolver (progressive enhancement)
const heroDownloadBtn = document.getElementById('hero-download-btn');
const heroDownloadLabel = document.getElementById('hero-download-label');
const navDownloadBtn = document.getElementById('nav-download-btn');
const downloadHint = document.getElementById('download-file-hint');
const releaseBadge = document.getElementById('release-badge');
const archButtons = document.querySelectorAll('.arch-btn');

let selectedArch = 'arm64';
const releaseState = {
  version: '0.1.0',
  arm64Url: DEFAULT_ARM64_URL,
  x64Url: DEFAULT_X64_URL,
  arm64Name: 'Scratchpad_aarch64.dmg',
  x64Name: 'Scratchpad_x64.dmg',
  arm64Size: '1.82 MiB',
  x64Size: '~1.9 MiB',
};

function renderDownloadCta() {
  const isArm = selectedArch === 'arm64';
  const url = isArm ? releaseState.arm64Url : releaseState.x64Url;
  const file = isArm ? releaseState.arm64Name : releaseState.x64Name;
  const size = isArm ? releaseState.arm64Size : releaseState.x64Size;

  if (heroDownloadBtn) {
    heroDownloadBtn.href = url;
    heroDownloadBtn.setAttribute('download', file);
  }
  if (navDownloadBtn) {
    navDownloadBtn.href = url;
    navDownloadBtn.setAttribute('download', file);
  }
  if (heroDownloadLabel) {
    heroDownloadLabel.textContent = isArm ? 'Download for Apple Silicon' : 'Download for Intel Mac';
  }
  if (downloadHint) {
    downloadHint.textContent = `${file} • ${size} • macOS 13+`;
  }
  if (releaseBadge) {
    releaseBadge.textContent = `v${releaseState.version} • ${releaseState.arm64Size} .dmg • MIT Open Source`;
  }
}

archButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedArch = btn.dataset.arch || 'arm64';
    archButtons.forEach((b) => b.classList.toggle('active', b === btn));
    renderDownloadCta();
  });
});

async function hydrateReleaseLinks() {
  try {
    const cached = sessionStorage.getItem('scratchpad-latest-release');
    let data = cached ? JSON.parse(cached) : null;
    if (!data) {
      const res = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) return;
      data = await res.json();
      sessionStorage.setItem('scratchpad-latest-release', JSON.stringify(data));
    }

    const version = String(data.tag_name || '0.1.0').replace(/^v/, '');
    releaseState.version = version;
    const assets = Array.isArray(data.assets) ? data.assets : [];

    for (const asset of assets) {
      const name = String(asset.name || '');
      if (name === 'Scratchpad_aarch64.dmg' || name.endsWith('aarch64.dmg')) {
        releaseState.arm64Size = `${(asset.size / (1024 * 1024)).toFixed(2)} MiB`;
      } else if (name === 'Scratchpad_x64.dmg' || name.endsWith('x64.dmg') || name.endsWith('x86_64.dmg')) {
        releaseState.x64Size = `${(asset.size / (1024 * 1024)).toFixed(2)} MiB`;
      }
    }
    renderDownloadCta();
  } catch {
    // Keep stable /releases/latest/download/ URLs as fallback
  }
}

renderDownloadCta();
void hydrateReleaseLinks();

// Copy buttons
document.querySelectorAll('[data-copy]').forEach((el) => {
  el.addEventListener('click', async () => {
    const text = el.getAttribute('data-copy');
    const tag = el.querySelector('.copy-tag');
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (tag) {
        const prev = tag.textContent;
        tag.textContent = 'Copied!';
        setTimeout(() => {
          tag.textContent = prev;
        }, 1400);
      }
    } catch {
      // Clipboard blocked
    }
  });
});

// Interactive Demo Playground
const demoWindow = document.getElementById('demo-window');
const demoTabsEl = document.getElementById('demo-tabs');
const demoLangSelect = document.getElementById('demo-lang-select');
const demoRunBtn = document.getElementById('demo-run-btn');
const demoRunIcon = document.getElementById('demo-run-icon');
const demoRunLabel = document.getElementById('demo-run-label');
const demoPanelBtn = document.getElementById('demo-panel-btn');
const demoSplitBtn = document.getElementById('demo-split-btn');
const demoThemeBtn = document.getElementById('demo-theme-btn');
const demoWorkspace = document.getElementById('demo-workspace');
const demoGutter = document.getElementById('demo-gutter');
const demoHighlight = document.getElementById('demo-highlight');
const demoStdinBtn = document.getElementById('demo-stdin-btn');
const demoStdinBox = document.getElementById('demo-stdin-box');
const demoStdin = document.getElementById('demo-stdin');
const demoClearBtn = document.getElementById('demo-clear-btn');
const demoLog = document.getElementById('demo-log');
const demoDot = document.getElementById('demo-dot');
const demoStatus = document.getElementById('demo-status');
const demoTool = document.getElementById('demo-tool');
const demoCursor = document.getElementById('demo-cursor');
const demoLangLabel = document.getElementById('demo-lang-label');

let activeDemoId = DEMO_SHEETS[0].id;
let demoRunningTimer = null;
let demoLoopTimer = null;
let isDemoRunning = false;

const LANG_KEYWORDS = {
  cpp: new Set(['include', 'define', 'int', 'long', 'double', 'float', 'char', 'bool', 'void', 'auto', 'const', 'constexpr', 'for', 'while', 'do', 'if', 'else', 'switch', 'case', 'break', 'continue', 'return', 'struct', 'class', 'namespace', 'using', 'template', 'typename', 'true', 'false', 'nullptr', 'std']),
  c: new Set(['include', 'define', 'int', 'long', 'double', 'float', 'char', 'void', 'const', 'for', 'while', 'do', 'if', 'else', 'switch', 'case', 'break', 'continue', 'return', 'struct', 'typedef', 'sizeof', 'static', 'NULL', 'true', 'false']),
  rust: new Set(['fn', 'let', 'mut', 'const', 'pub', 'struct', 'enum', 'impl', 'trait', 'for', 'in', 'while', 'loop', 'if', 'else', 'match', 'return', 'use', 'mod', 'as', 'where', 'true', 'false', 'self', 'Self', 'async', 'await']),
  go: new Set(['package', 'import', 'func', 'var', 'const', 'type', 'struct', 'interface', 'map', 'chan', 'for', 'range', 'if', 'else', 'switch', 'case', 'default', 'return', 'defer', 'go', 'true', 'false', 'nil']),
  python: new Set(['def', 'class', 'import', 'from', 'as', 'for', 'in', 'while', 'if', 'elif', 'else', 'try', 'except', 'finally', 'with', 'return', 'yield', 'pass', 'break', 'continue', 'and', 'or', 'not', 'is', 'lambda', 'True', 'False', 'None']),
  javascript: new Set(['const', 'let', 'var', 'function', 'return', 'for', 'of', 'in', 'while', 'if', 'else', 'switch', 'case', 'break', 'continue', 'class', 'extends', 'import', 'export', 'from', 'async', 'await', 'try', 'catch', 'new', 'true', 'false', 'null', 'undefined']),
  typescript: new Set(['const', 'let', 'var', 'function', 'return', 'for', 'of', 'in', 'while', 'if', 'else', 'switch', 'case', 'break', 'continue', 'class', 'interface', 'type', 'enum', 'implements', 'extends', 'import', 'export', 'from', 'async', 'await', 'try', 'catch', 'new', 'true', 'false', 'null', 'undefined']),
  kotlin: new Set(['fun', 'val', 'var', 'class', 'data', 'sealed', 'object', 'interface', 'for', 'in', 'while', 'if', 'else', 'when', 'return', 'import', 'package', 'true', 'false', 'null', 'is', 'as', 'by']),
  java: new Set(['public', 'private', 'protected', 'class', 'interface', 'static', 'final', 'void', 'int', 'long', 'double', 'boolean', 'for', 'while', 'if', 'else', 'switch', 'case', 'return', 'new', 'import', 'package', 'true', 'false', 'null', 'var']),
  swift: new Set(['func', 'let', 'var', 'struct', 'class', 'enum', 'protocol', 'for', 'in', 'while', 'if', 'else', 'guard', 'switch', 'case', 'return', 'import', 'true', 'false', 'nil']),
  php: new Set(['function', 'class', 'public', 'private', 'protected', 'return', 'for', 'foreach', 'as', 'while', 'if', 'elseif', 'else', 'switch', 'case', 'echo', 'print', 'true', 'false', 'null', 'use', 'namespace']),
  ruby: new Set(['def', 'class', 'module', 'end', 'do', 'for', 'in', 'while', 'if', 'elsif', 'else', 'unless', 'return', 'yield', 'require', 'true', 'false', 'nil']),
  shell: new Set(['if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'while', 'do', 'done', 'case', 'esac', 'function', 'return', 'export', 'local', 'echo', 'true', 'false']),
};

const LANG_TYPES = new Set([
  'u32', 'u64', 'i32', 'i64', 'usize', 'isize', 'f64', 'bool', 'str', 'String',
  'Vec', 'Option', 'Result', 'Some', 'None', 'Ok', 'Err', 'vector', 'unordered_map',
  'string', 'cout', 'cin', 'console', 'Math', 'Array', 'Map', 'Set', 'Int', 'List',
  'println', 'printf', 'print',
]);

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightCode(code, lang) {
  const kwSet = LANG_KEYWORDS[lang] || LANG_KEYWORDS.cpp;
  const hashComments = lang === 'python' || lang === 'ruby' || lang === 'shell';
  const preprocHash = lang === 'c' || lang === 'cpp';
  let out = '';
  let i = 0;

  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];

    // Line comments
    if ((hashComments && ch === '#') || (!hashComments && ch === '/' && next === '/')) {
      const end = code.indexOf('\n', i);
      const slice = end === -1 ? code.slice(i) : code.slice(i, end);
      out += `<span class="tok-cmt">${escapeHtml(slice)}</span>`;
      i += slice.length;
      continue;
    }

    // Block comments
    if (!hashComments && ch === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2);
      const slice = end === -1 ? code.slice(i) : code.slice(i, end + 2);
      out += `<span class="tok-cmt">${escapeHtml(slice)}</span>`;
      i += slice.length;
      continue;
    }

    // C/C++ preprocessor directives
    if (preprocHash && ch === '#') {
      let j = i + 1;
      while (j < code.length && /[A-Za-z_]/.test(code[j])) j++;
      out += `<span class="tok-meta">${escapeHtml(code.slice(i, j))}</span>`;
      i = j;
      if (code.slice(i).match(/^\s*<[^>]+>/)) {
        const m = code.slice(i).match(/^(\s*)(<[^>]+>)/);
        if (m) {
          out += m[1] + `<span class="tok-str">${escapeHtml(m[2])}</span>`;
          i += m[0].length;
        }
      }
      continue;
    }

    // Strings & chars
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < code.length) {
        if (code[j] === '\\') {
          j += 2;
          continue;
        }
        if (code[j] === ch) {
          j += 1;
          break;
        }
        if (ch !== '`' && code[j] === '\n') break;
        j += 1;
      }
      out += `<span class="tok-str">${escapeHtml(code.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(code[i - 1]))) {
      let j = i + 1;
      while (j < code.length && /[0-9a-fA-FxXbB._]/.test(code[j])) j++;
      out += `<span class="tok-num">${escapeHtml(code.slice(i, j))}</span>`;
      i = j;
      continue;
    }

    // Identifiers / keywords / types / functions
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < code.length && /[A-Za-z0-9_$!]/.test(code[j])) j++;
      const word = code.slice(i, j);
      const after = code.slice(j).match(/^\s*\(/);
      if (kwSet.has(word)) {
        out += `<span class="tok-kw">${escapeHtml(word)}</span>`;
      } else if (LANG_TYPES.has(word) || /^[A-Z][A-Za-z0-9_]*$/.test(word)) {
        out += `<span class="tok-type">${escapeHtml(word)}</span>`;
      } else if (after) {
        out += `<span class="tok-fn">${escapeHtml(word)}</span>`;
      } else {
        out += escapeHtml(word);
      }
      i = j;
      continue;
    }

    // Operators
    if (/[+\-*/%=<>!&|^~?:]/.test(ch)) {
      out += `<span class="tok-op">${escapeHtml(ch)}</span>`;
      i += 1;
      continue;
    }

    out += escapeHtml(ch);
    i += 1;
  }

  return out + (code.endsWith('\n') ? ' ' : '');
}

function renderDemoCode(code, lang) {
  if (!demoGutter || !demoHighlight) return;
  const lines = code.split('\n').length;
  demoGutter.textContent = Array.from({ length: lines }, (_, i) => String(i + 1)).join('\n');
  demoHighlight.innerHTML = highlightCode(code, lang);
  demoHighlight.scrollTop = 0;
  demoHighlight.scrollLeft = 0;
  demoGutter.scrollTop = 0;
  if (demoCursor) {
    demoCursor.textContent = 'Ln 1, Col 1';
  }
}

function setDemoStatus(text, tone) {
  if (demoStatus) demoStatus.textContent = text;
  if (demoDot) {
    demoDot.className = 'demo-dot' + (tone ? ` ${tone}` : '');
  }
}

function setDemoRunningUi(running) {
  isDemoRunning = running;
  demoRunBtn?.classList.toggle('running', running);
  if (demoRunIcon) demoRunIcon.textContent = running ? '■' : '▶';
  if (demoRunLabel) demoRunLabel.textContent = running ? 'Stop' : 'Run';
}

function stopDemoExecution() {
  if (demoRunningTimer) {
    clearTimeout(demoRunningTimer);
    demoRunningTimer = null;
  }
  if (demoLoopTimer) {
    clearInterval(demoLoopTimer);
    demoLoopTimer = null;
  }
  if (isDemoRunning) {
    setDemoRunningUi(false);
    setDemoStatus('Stopped • 1.2s', 'warn');
    if (demoLog) {
      const info = document.createElement('span');
      info.className = 'info';
      info.textContent = '\n[Process stopped via killpg]\n';
      demoLog.appendChild(info);
    }
  }
}

function renderDemoTabs() {
  if (!demoTabsEl) return;
  demoTabsEl.innerHTML = '';
  for (const sheet of DEMO_SHEETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `demo-tab${sheet.id === activeDemoId ? ' active' : ''}`;
    btn.textContent = sheet.title;
    btn.addEventListener('click', () => selectDemoSheet(sheet.id));
    demoTabsEl.appendChild(btn);
  }
}

function selectDemoSheet(id) {
  stopDemoExecution();
  const sheet = DEMO_SHEETS.find((s) => s.id === id);
  if (!sheet) return;
  activeDemoId = sheet.id;
  renderDemoTabs();
  if (demoStdin) demoStdin.value = sheet.stdin;
  if (demoLangSelect) demoLangSelect.value = sheet.lang;
  if (demoTool) demoTool.textContent = sheet.tool;
  const tc = TOOLCHAINS.find((t) => t.id === sheet.lang);
  if (demoLangLabel && tc) demoLangLabel.textContent = tc.name;

  if (demoStdinBtn) {
    demoStdinBtn.textContent = sheet.stdin ? 'Input •' : 'Input';
  }
  if (demoLog) {
    demoLog.textContent = sheet.output || 'Press Run (⌘↵) to execute.';
  }
  if (sheet.output) {
    const timing =
      sheet.compileMs !== null
        ? `compiled ${sheet.compileMs}ms • ${sheet.runMs}ms`
        : `${sheet.runMs}ms`;
    setDemoStatus(`Exited 0 • ${timing}`, 'ok');
  } else {
    setDemoStatus('Ready', '');
  }
  renderDemoCode(sheet.code, sheet.lang);
}

function runDemoSheet() {
  if (isDemoRunning) {
    stopDemoExecution();
    return;
  }
  const sheet = DEMO_SHEETS.find((s) => s.id === activeDemoId);
  if (!sheet || !demoLog) return;

  demoWorkspace?.classList.remove('output-hidden');
  demoPanelBtn?.classList.add('active');
  demoLog.innerHTML = '';
  setDemoRunningUi(true);

  if (sheet.lang === 'javascript') {
    const logs = [];
    const fakeConsole = {
      log: (...args) => logs.push(args.map((a) => String(a)).join(' ')),
      error: (...args) => logs.push(args.map((a) => String(a)).join(' ')),
    };
    const t0 = performance.now();
    try {
      const fn = new Function('console', sheet.code);
      fn(fakeConsole);
      const ms = Math.max(1, Math.round(performance.now() - t0));
      demoLog.textContent = logs.join('\n') + (logs.length ? '\n' : '');
      setDemoStatus(`Exited 0 • ${ms}ms`, 'ok');
    } catch (err) {
      const errSpan = document.createElement('span');
      errSpan.className = 'stderr';
      errSpan.textContent = `${err instanceof Error ? err.message : String(err)}\n`;
      demoLog.appendChild(errSpan);
      setDemoStatus('Exited 1 • 2ms', 'err');
    }
    setDemoRunningUi(false);
    return;
  }

  if (sheet.isInfinite) {
    setDemoStatus('Running...', 'warn');
    let tick = 0;
    demoLoopTimer = setInterval(() => {
      tick += 1;
      demoLog.textContent += `tick ${tick}\n`;
      demoLog.scrollTop = demoLog.scrollHeight;
    }, 350);
    return;
  }

  const hasCompile = sheet.compileMs !== null;
  setDemoStatus(hasCompile ? 'Compiling...' : 'Running...', 'warn');

  demoRunningTimer = setTimeout(() => {
    demoRunningTimer = null;
    if (hasCompile) {
      setDemoStatus('Running...', 'warn');
    }
    demoRunningTimer = setTimeout(() => {
      demoRunningTimer = null;
      setDemoRunningUi(false);

      if (sheet.id === 'kotlin' && demoStdin) {
        const name = demoStdin.value.trim() || 'World';
        demoLog.textContent = `Hello, ${name}!\nSquares: [1, 4, 9, 16, 25]\n`;
      } else {
        demoLog.textContent = sheet.output;
      }

      const timing =
        sheet.compileMs !== null
          ? `compiled ${sheet.compileMs}ms • ${sheet.runMs}ms`
          : `${sheet.runMs}ms`;
      setDemoStatus(`Exited 0 • ${timing}`, 'ok');
    }, 180);
  }, hasCompile ? 220 : 80);
}

if (demoLangSelect) {
  for (const tc of TOOLCHAINS) {
    const opt = document.createElement('option');
    opt.value = tc.id;
    opt.textContent = tc.name;
    demoLangSelect.appendChild(opt);
  }
  demoLangSelect.addEventListener('change', () => {
    const matching = DEMO_SHEETS.find((s) => s.lang === demoLangSelect.value);
    if (matching) {
      selectDemoSheet(matching.id);
    } else {
      const tc = TOOLCHAINS.find((t) => t.id === demoLangSelect.value);
      if (tc && demoTool && demoLangLabel) {
        demoTool.textContent = tc.bins.split('→')[0].trim();
        demoLangLabel.textContent = tc.name;
      }
      const cur = DEMO_SHEETS.find((s) => s.id === activeDemoId);
      if (cur) renderDemoCode(cur.code, demoLangSelect.value);
    }
  });
}

demoHighlight?.addEventListener('scroll', () => {
  if (demoGutter) demoGutter.scrollTop = demoHighlight.scrollTop;
});

demoStdin?.addEventListener('input', () => {
  const sheet = DEMO_SHEETS.find((s) => s.id === activeDemoId);
  if (sheet) sheet.stdin = demoStdin.value;
  if (demoStdinBtn) demoStdinBtn.textContent = demoStdin.value ? 'Input •' : 'Input';
});

demoRunBtn?.addEventListener('click', runDemoSheet);
demoClearBtn?.addEventListener('click', () => {
  if (demoLog) demoLog.textContent = '';
  setDemoStatus('Ready', '');
});
demoStdinBtn?.addEventListener('click', () => {
  const show = demoStdinBox?.classList.contains('hidden');
  demoStdinBox?.classList.toggle('hidden', !show);
  demoStdinBtn.classList.toggle('active', Boolean(show));
});
demoPanelBtn?.addEventListener('click', () => {
  const hidden = demoWorkspace?.classList.toggle('output-hidden');
  demoPanelBtn.classList.toggle('active', !hidden);
});
demoSplitBtn?.addEventListener('click', () => {
  demoWorkspace?.classList.remove('output-hidden');
  demoPanelBtn?.classList.add('active');
  const isRight = demoWorkspace?.classList.contains('split-right');
  demoWorkspace?.classList.toggle('split-right', !isRight);
  demoWorkspace?.classList.toggle('split-bottom', Boolean(isRight));
});
demoThemeBtn?.addEventListener('click', () => {
  const cur = demoWindow?.getAttribute('data-demo-theme') || 'dark';
  demoWindow?.setAttribute('data-demo-theme', cur === 'dark' ? 'light' : 'dark');
});

selectDemoSheet(DEMO_SHEETS[0].id);

// Interactive 13-Language Toolchain Matrix
const langGrid = document.getElementById('lang-grid');
const inspExt = document.getElementById('insp-ext');
const inspName = document.getElementById('insp-name');
const inspMode = document.getElementById('insp-mode');
const inspBins = document.getElementById('insp-bins');
const inspCmd = document.getElementById('insp-cmd');
const inspNote = document.getElementById('insp-note');
const inspBrew = document.getElementById('insp-brew');
const inspCopyBtn = document.getElementById('insp-copy-btn');

let activeToolchainId = 'cpp';

function renderToolchainInspector() {
  const tc = TOOLCHAINS.find((t) => t.id === activeToolchainId) || TOOLCHAINS[0];
  if (inspExt) inspExt.textContent = tc.ext;
  if (inspName) inspName.textContent = tc.name;
  if (inspMode) inspMode.textContent = tc.mode;
  if (inspBins) inspBins.textContent = tc.bins;
  if (inspCmd) inspCmd.textContent = tc.cmd;
  if (inspNote) inspNote.textContent = tc.note;
  if (inspBrew) inspBrew.textContent = tc.install;

  langGrid?.querySelectorAll('.lang-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.getAttribute('data-lang') === tc.id);
  });
}

if (langGrid) {
  for (const tc of TOOLCHAINS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `lang-chip${tc.id === activeToolchainId ? ' active' : ''}`;
    chip.setAttribute('data-lang', tc.id);
    chip.innerHTML = `${tc.name} <span>${tc.ext}</span>`;
    chip.addEventListener('click', () => {
      activeToolchainId = tc.id;
      renderToolchainInspector();
    });
    langGrid.appendChild(chip);
  }
  renderToolchainInspector();
}

inspCopyBtn?.addEventListener('click', async () => {
  if (!inspBrew) return;
  try {
    await navigator.clipboard.writeText(inspBrew.textContent || '');
    inspCopyBtn.textContent = 'Copied!';
    setTimeout(() => {
      inspCopyBtn.textContent = 'Copy install';
    }, 1400);
  } catch {
    // Clipboard blocked
  }
});

// Scroll reveal + meter fill animation
const revealObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('in');
      entry.target.querySelectorAll('.meter-fill[data-width]').forEach((bar) => {
        bar.style.width = bar.getAttribute('data-width') || '0%';
      });
      revealObserver.unobserve(entry.target);
    }
  },
  { threshold: 0.12 },
);

document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

// Interactive Shortcut Cards
const shortcutMap = {
  Enter: 'run',
  '.': 'stop',
  n: 'new',
  p: 'switcher',
  f: 'find',
  j: 'panel',
  k: 'clear',
  ',': 'settings',
  '/': 'comment',
};

function flashShortcutCard(id) {
  const card = document.querySelector(`.kbd-card[data-shortcut="${id}"]`);
  if (!card) return;
  card.classList.add('lit');
  setTimeout(() => card.classList.remove('lit'), 420);
}

document.querySelectorAll('.kbd-card').forEach((card) => {
  card.addEventListener('click', () => {
    flashShortcutCard(card.getAttribute('data-shortcut'));
  });
});

window.addEventListener('keydown', (e) => {
  if (!e.metaKey || e.shiftKey) return;
  const key = e.key === 'Enter' || e.key === '.' || e.key === ',' || e.key === '/' ? e.key : e.key.toLowerCase();
  const id = shortcutMap[key];
  if (id) {
    flashShortcutCard(id);
  }
});
