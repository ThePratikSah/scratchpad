import './styles.css';
import { Channel, invoke } from '@tauri-apps/api/core';
import { ScratchEditor } from './editor';
import type {
  EditorFontPreset,
  EditorOptions,
  LanguageInfo,
  OpenedFileResult,
  RunEvent,
  SavedFileResult,
  ScratchSheet,
  WorkspaceData,
} from './types';

const tabsListEl = document.getElementById('tabs-list') as HTMLDivElement;
const newSheetBtn = document.getElementById('new-sheet-btn') as HTMLButtonElement;
const openFileBtn = document.getElementById('open-file-btn') as HTMLButtonElement;
const saveFileBtn = document.getElementById('save-file-btn') as HTMLButtonElement;
const languageSelect = document.getElementById('language-select') as HTMLSelectElement;
const refreshLangsBtn = document.getElementById('refresh-langs-btn') as HTMLButtonElement;
const runBtn = document.getElementById('run-btn') as HTMLButtonElement;
const runBtnLabel = document.getElementById('run-btn-label') as HTMLSpanElement;
const panelToggleBtn = document.getElementById('panel-toggle-btn') as HTMLButtonElement;
const layoutToggleBtn = document.getElementById('layout-toggle-btn') as HTMLButtonElement;
const themeToggleBtn = document.getElementById('theme-toggle-btn') as HTMLButtonElement;
const shortcutsBtn = document.getElementById('shortcuts-btn') as HTMLButtonElement;
const settingsBtn = document.getElementById('settings-btn') as HTMLButtonElement;
const settingsBackdropEl = document.getElementById('settings-modal-backdrop') as HTMLDivElement;
const closeSettingsBtn = document.getElementById('close-settings-btn') as HTMLButtonElement;
const shortcutsBackdropEl = document.getElementById('shortcuts-modal-backdrop') as HTMLDivElement;
const closeShortcutsBtn = document.getElementById('close-shortcuts-btn') as HTMLButtonElement;
const switcherBackdropEl = document.getElementById('switcher-modal-backdrop') as HTMLDivElement;
const switcherInputEl = document.getElementById('switcher-input') as HTMLInputElement;
const switcherListEl = document.getElementById('switcher-list') as HTMLDivElement;
const closeConfirmBackdropEl = document.getElementById('close-confirm-backdrop') as HTMLDivElement;
const closeConfirmTitleEl = document.getElementById('close-confirm-title') as HTMLHeadingElement;
const closeConfirmMessageEl = document.getElementById('close-confirm-message') as HTMLParagraphElement;
const closeConfirmDiscardBtn = document.getElementById('close-confirm-discard') as HTMLButtonElement;
const closeConfirmCancelBtn = document.getElementById('close-confirm-cancel') as HTMLButtonElement;
const closeConfirmSaveBtn = document.getElementById('close-confirm-save') as HTMLButtonElement;
const closeConfirmXBtn = document.getElementById('close-confirm-x-btn') as HTMLButtonElement;
const fontDecBtn = document.getElementById('font-dec-btn') as HTMLButtonElement;
const fontIncBtn = document.getElementById('font-inc-btn') as HTMLButtonElement;
const fontSizeValEl = document.getElementById('font-size-val') as HTMLSpanElement;
const fontFamilySelect = document.getElementById('font-family-select') as HTMLSelectElement;
const tab2Btn = document.getElementById('tab-2-btn') as HTMLButtonElement;
const tab4Btn = document.getElementById('tab-4-btn') as HTMLButtonElement;
const wrapToggle = document.getElementById('wrap-toggle') as HTMLInputElement;
const lineNumToggle = document.getElementById('linenum-toggle') as HTMLInputElement;
const activeLineToggle = document.getElementById('activeline-toggle') as HTMLInputElement;
const bracketsToggle = document.getElementById('brackets-toggle') as HTMLInputElement;
const autocompleteToggle = document.getElementById('autocomplete-toggle') as HTMLInputElement;
const workspaceEl = document.getElementById('workspace') as HTMLElement;
const editorPaneEl = document.getElementById('editor-pane') as HTMLElement;
const splitResizerEl = document.getElementById('split-resizer') as HTMLDivElement;
const outputPaneEl = document.getElementById('output-pane') as HTMLElement;
const statusDotEl = document.getElementById('status-dot') as HTMLSpanElement;
const runStatusEl = document.getElementById('run-status') as HTMLSpanElement;
const statusToolEl = document.getElementById('status-tool') as HTMLSpanElement;
const statusCursorEl = document.getElementById('status-cursor') as HTMLSpanElement;
const statusIndentEl = document.getElementById('status-indent') as HTMLButtonElement;
const statusLangEl = document.getElementById('status-lang') as HTMLSpanElement;
const statusSaveEl = document.getElementById('status-save') as HTMLSpanElement;
const openFinderBtn = document.getElementById('open-finder-btn') as HTMLButtonElement;
const stdinToggleBtn = document.getElementById('stdin-toggle-btn') as HTMLButtonElement;
const clearOutputBtn = document.getElementById('clear-output-btn') as HTMLButtonElement;
const hideOutputBtn = document.getElementById('hide-output-btn') as HTMLButtonElement;
const stdinDrawerEl = document.getElementById('stdin-drawer') as HTMLDivElement;
const stdinInputEl = document.getElementById('stdin-input') as HTMLTextAreaElement;
const outputLogEl = document.getElementById('output-log') as HTMLDivElement;

let languages: LanguageInfo[] = [];
let sheets: ScratchSheet[] = [];
let activeSheetId = '';
let isRunning = false;
let currentRunId = 0;
let saveTimer: number | null = null;
let editingTabId: string | null = null;

const storedTheme = localStorage.getItem('scratchpad-theme');
let isDark =
  storedTheme !== null
    ? storedTheme === 'dark'
    : window.matchMedia('(prefers-color-scheme: dark)').matches;

const storedLayout = localStorage.getItem('scratchpad-layout');
let splitLayout: 'right' | 'bottom' = storedLayout === 'bottom' ? 'bottom' : 'right';

const storedPanelVisible = localStorage.getItem('scratchpad-output-visible');
let outputVisible = storedPanelVisible !== 'false';

const DEFAULT_EDITOR_OPTIONS: EditorOptions = {
  fontSize: 14,
  fontFamily: 'system',
  tabSize: 4,
  wordWrap: false,
  lineNumbers: true,
  highlightActiveLine: true,
  autoCloseBrackets: true,
  autocomplete: true,
};

function loadEditorOptions(): EditorOptions {
  try {
    const raw = localStorage.getItem('scratchpad-editor-options');
    if (!raw) return { ...DEFAULT_EDITOR_OPTIONS };
    const parsed = JSON.parse(raw) as Partial<EditorOptions>;
    return {
      fontSize:
        typeof parsed.fontSize === 'number'
          ? Math.max(11, Math.min(24, Math.round(parsed.fontSize)))
          : DEFAULT_EDITOR_OPTIONS.fontSize,
      fontFamily:
        parsed.fontFamily === 'sf-mono' ||
        parsed.fontFamily === 'menlo' ||
        parsed.fontFamily === 'jetbrains' ||
        parsed.fontFamily === 'system'
          ? parsed.fontFamily
          : DEFAULT_EDITOR_OPTIONS.fontFamily,
      tabSize: parsed.tabSize === 2 || parsed.tabSize === 4 ? parsed.tabSize : 4,
      wordWrap:
        typeof parsed.wordWrap === 'boolean' ? parsed.wordWrap : DEFAULT_EDITOR_OPTIONS.wordWrap,
      lineNumbers:
        typeof parsed.lineNumbers === 'boolean'
          ? parsed.lineNumbers
          : DEFAULT_EDITOR_OPTIONS.lineNumbers,
      highlightActiveLine:
        typeof parsed.highlightActiveLine === 'boolean'
          ? parsed.highlightActiveLine
          : DEFAULT_EDITOR_OPTIONS.highlightActiveLine,
      autoCloseBrackets:
        typeof parsed.autoCloseBrackets === 'boolean'
          ? parsed.autoCloseBrackets
          : DEFAULT_EDITOR_OPTIONS.autoCloseBrackets,
      autocomplete:
        typeof parsed.autocomplete === 'boolean'
          ? parsed.autocomplete
          : DEFAULT_EDITOR_OPTIONS.autocomplete,
    };
  } catch {
    return { ...DEFAULT_EDITOR_OPTIONS };
  }
}

let editorOptions: EditorOptions = loadEditorOptions();

function applyTheme(dark: boolean): void {
  isDark = dark;
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  localStorage.setItem('scratchpad-theme', dark ? 'dark' : 'light');
  editor?.setTheme(dark);
}

function applyLayout(layout: 'right' | 'bottom'): void {
  splitLayout = layout;
  workspaceEl.classList.toggle('split-right', layout === 'right');
  workspaceEl.classList.toggle('split-bottom', layout === 'bottom');
  outputPaneEl.style.flexBasis = '';
  localStorage.setItem('scratchpad-layout', layout);
}

function applyOutputVisible(visible: boolean): void {
  outputVisible = visible;
  workspaceEl.classList.toggle('output-hidden', !visible);
  panelToggleBtn.classList.toggle('active', visible);
  localStorage.setItem('scratchpad-output-visible', String(visible));
}

function syncOptionsUi(): void {
  fontSizeValEl.textContent = `${editorOptions.fontSize}px`;
  fontFamilySelect.value = editorOptions.fontFamily;
  tab2Btn.classList.toggle('active', editorOptions.tabSize === 2);
  tab4Btn.classList.toggle('active', editorOptions.tabSize === 4);
  wrapToggle.checked = editorOptions.wordWrap;
  lineNumToggle.checked = editorOptions.lineNumbers;
  activeLineToggle.checked = editorOptions.highlightActiveLine;
  bracketsToggle.checked = editorOptions.autoCloseBrackets;
  autocompleteToggle.checked = editorOptions.autocomplete;
  statusIndentEl.textContent = `Spaces: ${editorOptions.tabSize}`;
}

function updateEditorOptions(patch: Partial<EditorOptions>): void {
  editorOptions = {
    ...editorOptions,
    ...patch,
    fontSize: Math.max(11, Math.min(24, patch.fontSize ?? editorOptions.fontSize)),
  };
  localStorage.setItem('scratchpad-editor-options', JSON.stringify(editorOptions));
  editor.setOptions(editorOptions);
  syncOptionsUi();
}

const editor = new ScratchEditor(
  editorPaneEl,
  isDark,
  editorOptions,
  (code) => {
    const sheet = getActiveSheet();
    if (!sheet) return;
    sheet.code = code;
    sheet.updatedAt = Date.now();
    statusSaveEl.textContent = 'Saving...';
    syncTabDirtyIndicator(sheet.id);
    scheduleSave(sheet);
  },
  (line, col) => {
    statusCursorEl.textContent = `Ln ${line}, Col ${col}`;
  },
);

applyTheme(isDark);
applyLayout(splitLayout);
applyOutputVisible(outputVisible);
syncOptionsUi();

function getActiveSheet(): ScratchSheet | undefined {
  return sheets.find((s) => s.id === activeSheetId);
}

function getLanguageInfo(id: string): LanguageInfo | undefined {
  return languages.find((l) => l.id === id);
}

function scheduleSave(sheet: ScratchSheet): void {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
  }
  const snapshot = { ...sheet };
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    void invoke('save_sheet', { sheet: snapshot }).then(() => {
      statusSaveEl.textContent = 'Saved';
    });
  }, 300);
}

async function flushSaveNow(): Promise<void> {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  const sheet = getActiveSheet();
  if (sheet) {
    await invoke('save_sheet', { sheet });
    statusSaveEl.textContent = 'Saved';
  }
}

type StatusTone = 'neutral' | 'ok' | 'err' | 'warn';
type OutputKind = 'stdout' | 'stderr' | 'info';

interface SheetOutputState {
  chunks: Array<{ kind: OutputKind; text: string }>;
  totalChars: number;
  statusText: string;
  statusTone: StatusTone;
}

const MAX_DISPLAY_CHARS = 500_000;
const outputBySheet = new Map<string, SheetOutputState>();
let currentRunSheetId = '';
let switcherSelectedIdx = 0;

function getOutputState(sheetId: string): SheetOutputState {
  let state = outputBySheet.get(sheetId);
  if (!state) {
    state = {
      chunks: [],
      totalChars: 0,
      statusText: 'Ready',
      statusTone: 'neutral',
    };
    outputBySheet.set(sheetId, state);
  }
  return state;
}

function renderStatus(text: string, tone: StatusTone = 'neutral'): void {
  runStatusEl.textContent = text;
  runStatusEl.className = 'status-text';
  statusDotEl.className = 'status-dot';
  if (tone !== 'neutral') {
    runStatusEl.classList.add(tone);
    statusDotEl.classList.add(tone);
  }
}

function setStatus(text: string, tone: StatusTone = 'neutral', sheetId = activeSheetId): void {
  if (sheetId) {
    const state = getOutputState(sheetId);
    state.statusText = text;
    state.statusTone = tone;
  }
  if (!sheetId || sheetId === activeSheetId) {
    renderStatus(text, tone);
  }
}

function syncLanguageStatus(): void {
  const active = getActiveSheet();
  const info = active ? getLanguageInfo(active.languageId) : undefined;
  if (!info) {
    statusLangEl.textContent = '';
    statusToolEl.textContent = '';
    return;
  }
  statusLangEl.textContent = info.name;
  statusToolEl.textContent = info.available && info.resolvedTool ? info.resolvedTool : 'not installed';
}

function renderLanguageSelect(): void {
  const active = getActiveSheet();
  languageSelect.innerHTML = '';

  for (const lang of languages) {
    const opt = document.createElement('option');
    opt.value = lang.id;
    opt.textContent = lang.available
      ? `${lang.name} (${lang.resolvedTool})`
      : `${lang.name} (not found)`;
    languageSelect.appendChild(opt);
  }

  if (active) {
    languageSelect.value = active.languageId;
  }
  syncLanguageStatus();
}

function isSheetModified(sheet: ScratchSheet): boolean {
  if (sheet.savedCode !== undefined && sheet.savedCode !== null) {
    return sheet.code !== sheet.savedCode;
  }
  if (sheet.filePath) {
    return sheet.code !== '';
  }
  const starter = getLanguageInfo(sheet.languageId)?.starterCode ?? '';
  return sheet.code !== starter && sheet.code.trim() !== '';
}

function syncTabDirtyIndicator(sheetId: string): void {
  const sheet = sheets.find((s) => s.id === sheetId);
  if (!sheet) return;
  const tabEl = tabsListEl.querySelector<HTMLElement>(`.tab[data-sheet-id="${CSS.escape(sheetId)}"]`);
  if (!tabEl) return;
  const modified = isSheetModified(sheet);
  let dot = tabEl.querySelector<HTMLSpanElement>('.tab-dirty-dot');
  if (modified && !dot) {
    dot = document.createElement('span');
    dot.className = 'tab-dirty-dot';
    dot.title = 'Unsaved changes';
    const closeBtn = tabEl.querySelector('.tab-close');
    tabEl.insertBefore(dot, closeBtn);
  } else if (!modified && dot) {
    dot.remove();
  }
}

function renderTabs(): void {
  tabsListEl.innerHTML = '';

  for (const sheet of sheets) {
    const tab = document.createElement('div');
    tab.className = `tab${sheet.id === activeSheetId ? ' active' : ''}`;
    tab.dataset.sheetId = sheet.id;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', String(sheet.id === activeSheetId));
    if (sheet.filePath) {
      tab.title = sheet.filePath;
    }

    if (editingTabId === sheet.id) {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'tab-title-input';
      input.value = sheet.title;
      const commit = () => {
        const next = input.value.trim();
        if (next) {
          sheet.title = next;
          sheet.updatedAt = Date.now();
          scheduleSave(sheet);
        }
        editingTabId = null;
        renderTabs();
        editor.focus();
      };
      input.addEventListener('blur', commit);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        } else if (e.key === 'Escape') {
          editingTabId = null;
          renderTabs();
          editor.focus();
        }
      });
      tab.appendChild(input);
      tabsListEl.appendChild(tab);
      input.focus();
      input.select();
      continue;
    }

    const titleSpan = document.createElement('span');
    titleSpan.textContent = sheet.title;

    const extSpan = document.createElement('span');
    extSpan.className = 'tab-ext';
    const langInfo = getLanguageInfo(sheet.languageId);
    extSpan.textContent = langInfo ? `.${langInfo.extension}` : '';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'tab-close';
    closeBtn.textContent = '×';
    closeBtn.title = 'Close sheet (⌘W)';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      void closeSheet(sheet.id);
    });

    tab.addEventListener('click', () => {
      if (sheet.id !== activeSheetId) {
        void switchSheet(sheet.id);
      }
    });
    tab.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      editingTabId = sheet.id;
      renderTabs();
    });

    tab.append(titleSpan, extSpan);
    if (isSheetModified(sheet)) {
      const dirtyDot = document.createElement('span');
      dirtyDot.className = 'tab-dirty-dot';
      dirtyDot.title = 'Unsaved changes';
      tab.appendChild(dirtyDot);
    }
    tab.appendChild(closeBtn);
    tabsListEl.appendChild(tab);
  }

  const activeTab = tabsListEl.querySelector<HTMLElement>('.tab.active');
  activeTab?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

async function switchSheet(sheetId: string): Promise<void> {
  flushSaveNow();
  const target = sheets.find((s) => s.id === sheetId);
  if (!target) return;

  activeSheetId = target.id;
  void invoke('set_active_sheet', { id: target.id });

  stdinInputEl.value = target.stdin;
  updateStdinIndicator();
  renderTabs();
  renderLanguageSelect();
  renderSheetOutput(target.id);
  await editor.setSheet(target.id, target.code, target.languageId);
}

function nextScratchTitle(): string {
  const used = new Set<number>();
  for (const s of sheets) {
    const match = /^Scratch (\d+)$/.exec(s.title);
    if (match) {
      used.add(Number(match[1]));
    }
  }
  let n = 1;
  while (used.has(n)) {
    n += 1;
  }
  return `Scratch ${n}`;
}

async function createNewSheet(): Promise<void> {
  flushSaveNow();
  const current = getActiveSheet();
  const langId = current?.languageId ?? languages.find((l) => l.available)?.id ?? 'cpp';
  const langInfo = getLanguageInfo(langId);

  const id = `sheet-${Date.now()}`;
  const sheet: ScratchSheet = {
    id,
    title: nextScratchTitle(),
    languageId: langId,
    code: langInfo?.starterCode ?? '',
    stdin: '',
    updatedAt: Date.now(),
  };

  sheets.push(sheet);
  await invoke('save_sheet', { sheet });
  await switchSheet(sheet.id);
}

type CloseConfirmChoice = 'save' | 'discard' | 'cancel';

let resolveCloseConfirm: ((choice: CloseConfirmChoice) => void) | null = null;
let isClosingSheet = false;

function resolveCloseConfirmModal(choice: CloseConfirmChoice): void {
  closeConfirmBackdropEl.classList.add('hidden');
  const resolver = resolveCloseConfirm;
  resolveCloseConfirm = null;
  resolver?.(choice);
}

function askCloseConfirmation(sheet: ScratchSheet): Promise<CloseConfirmChoice> {
  if (resolveCloseConfirm) {
    resolveCloseConfirmModal('cancel');
  }
  closeAllModals(false);
  const ext = getLanguageInfo(sheet.languageId)?.extension;
  const displayName = ext ? `${sheet.title}.${ext}` : sheet.title;
  closeConfirmTitleEl.textContent = 'Unsaved Changes';
  closeConfirmMessageEl.textContent = `"${displayName}" has unsaved changes. Save it to a file before closing, or discard your changes.`;
  closeConfirmBackdropEl.classList.remove('hidden');
  closeConfirmSaveBtn.focus();

  return new Promise((resolve) => {
    resolveCloseConfirm = resolve;
  });
}

async function openFileFromDisk(): Promise<void> {
  try {
    const opened = await invoke<OpenedFileResult | null>('open_source_file');
    if (!opened) {
      editor.focus();
      return;
    }

    const alreadyOpen = sheets.find((s) => s.filePath === opened.path);
    if (alreadyOpen) {
      await switchSheet(alreadyOpen.id);
      setStatus(`Switched to ${opened.title}`, 'ok');
      return;
    }

    const fallbackLang =
      getActiveSheet()?.languageId ?? languages.find((l) => l.available)?.id ?? 'c';
    const languageId =
      opened.languageId && getLanguageInfo(opened.languageId) ? opened.languageId : fallbackLang;

    const newSheet: ScratchSheet = {
      id: `sheet-${Date.now()}`,
      title: opened.title,
      languageId,
      code: opened.code,
      savedCode: opened.code,
      filePath: opened.path,
      stdin: '',
      updatedAt: Date.now(),
    };

    const replaceInitial =
      sheets.length === 1 &&
      !sheets[0].filePath &&
      sheets[0].title === 'Scratch 1' &&
      !isSheetModified(sheets[0]) &&
      !sheets[0].stdin.trim();

    if (replaceInitial) {
      const oldId = sheets[0].id;
      if (saveTimer !== null) {
        window.clearTimeout(saveTimer);
        saveTimer = null;
      }
      editor.deleteCachedSheet(oldId);
      outputBySheet.delete(oldId);
      await invoke('delete_sheet', { id: oldId });
      sheets = [newSheet];
    } else {
      sheets.push(newSheet);
    }

    await invoke('save_sheet', { sheet: newSheet });
    await switchSheet(newSheet.id);
    setStatus(
      opened.languageId
        ? `Opened ${opened.title}`
        : `Opened ${opened.title} (${getLanguageInfo(languageId)?.name ?? languageId})`,
      'ok',
    );
  } catch (err) {
    setStatus(String(err), 'err');
  }
}

async function saveScratchSheet(sheet: ScratchSheet): Promise<void> {
  if (sheet.id === activeSheetId) {
    sheet.code = editor.getCode();
  }
  const codeToSave = sheet.code;
  const prevSavedCode = sheet.savedCode;
  const prevUpdatedAt = sheet.updatedAt;

  sheet.savedCode = codeToSave;
  sheet.updatedAt = Date.now();
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }

  try {
    await invoke('save_sheet', {
      sheet: { ...sheet, code: codeToSave, savedCode: codeToSave },
    });
    statusSaveEl.textContent = 'Saved';
    syncTabDirtyIndicator(sheet.id);
    setStatus('Saved', 'ok', sheet.id);
  } catch (err) {
    sheet.savedCode = prevSavedCode;
    sheet.updatedAt = prevUpdatedAt;
    syncTabDirtyIndicator(sheet.id);
    setStatus(String(err), 'err', sheet.id);
  }
}

async function saveSheetToDisk(sheet: ScratchSheet, forceDialog: boolean): Promise<boolean> {
  try {
    if (sheet.id === activeSheetId) {
      sheet.code = editor.getCode();
    }
    const codeToSave = sheet.code;
    const saved = await invoke<SavedFileResult | null>('save_source_file', {
      code: codeToSave,
      languageId: sheet.languageId,
      defaultTitle: sheet.title,
      existingPath: sheet.filePath ?? null,
      forceDialog,
    });
    if (!saved) {
      return false;
    }

    sheet.filePath = saved.path;
    sheet.savedCode = codeToSave;
    sheet.title = saved.title;
    sheet.updatedAt = Date.now();

    if (saved.languageId && getLanguageInfo(saved.languageId) && saved.languageId !== sheet.languageId) {
      sheet.languageId = saved.languageId;
      if (sheet.id === activeSheetId) {
        await editor.setLanguage(saved.languageId);
        renderLanguageSelect();
      }
    }

    if (saveTimer !== null) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    await invoke('save_sheet', { sheet });
    statusSaveEl.textContent = 'Saved';
    renderTabs();
    setStatus(`Saved ${saved.title}`, 'ok', sheet.id);
    return true;
  } catch (err) {
    setStatus(String(err), 'err', sheet.id);
    return false;
  }
}

async function finalizeCloseSheet(sheetId: string): Promise<void> {
  const index = sheets.findIndex((s) => s.id === sheetId);
  if (index === -1) return;

  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }

  const closing = sheets[index];
  editor.deleteCachedSheet(sheetId);
  outputBySheet.delete(sheetId);
  await invoke('delete_sheet', { id: sheetId });

  if (sheets.length === 1) {
    const langInfo = getLanguageInfo(closing.languageId);
    const fresh: ScratchSheet = {
      id: `sheet-${Date.now()}`,
      title: 'Scratch 1',
      languageId: closing.languageId,
      code: langInfo?.starterCode ?? '',
      stdin: '',
      updatedAt: Date.now(),
    };
    sheets = [fresh];
    await invoke('save_sheet', { sheet: fresh });
    await switchSheet(fresh.id);
    clearOutput('Press ⌘↵ to run with your local toolchain.', fresh.id);
    setStatus('Ready', 'neutral', fresh.id);
    return;
  }

  sheets.splice(index, 1);
  if (activeSheetId === sheetId) {
    const next = sheets[Math.min(index, sheets.length - 1)];
    await switchSheet(next.id);
  } else {
    renderTabs();
  }
}

async function closeSheet(sheetId: string): Promise<void> {
  if (isClosingSheet) return;
  const sheet = sheets.find((s) => s.id === sheetId);
  if (!sheet) return;

  isClosingSheet = true;
  try {
    if (sheet.id === activeSheetId) {
      sheet.code = editor.getCode();
    }

    if (isSheetModified(sheet)) {
      if (sheet.id !== activeSheetId) {
        await switchSheet(sheet.id);
      }
      const choice = await askCloseConfirmation(sheet);
      if (choice === 'cancel') {
        editor.focus();
        return;
      }
      if (choice === 'save') {
        const saved = await saveSheetToDisk(sheet, true);
        if (!saved) {
          editor.focus();
          return;
        }
      }
    }

    await finalizeCloseSheet(sheetId);
  } finally {
    isClosingSheet = false;
  }
}

function renderEmptyOutput(placeholder: string): void {
  outputLogEl.innerHTML = '';
  const empty = document.createElement('div');
  empty.className = 'output-empty';
  empty.textContent = placeholder;
  outputLogEl.appendChild(empty);
}

function renderSheetOutput(sheetId: string): void {
  const state = getOutputState(sheetId);
  renderStatus(state.statusText, state.statusTone);

  if (state.chunks.length === 0) {
    renderEmptyOutput('Press ⌘↵ to run with your local toolchain.');
    return;
  }

  outputLogEl.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (const chunk of state.chunks) {
    const span = document.createElement('span');
    span.className = `chunk-${chunk.kind}`;
    span.textContent = chunk.text;
    frag.appendChild(span);
  }
  outputLogEl.appendChild(frag);
  outputLogEl.scrollTop = outputLogEl.scrollHeight;
}

function clearOutput(placeholder = 'Output cleared.', sheetId = activeSheetId): void {
  if (sheetId) {
    const state = getOutputState(sheetId);
    state.chunks = [];
    state.totalChars = 0;
  }
  if (!sheetId || sheetId === activeSheetId) {
    renderEmptyOutput(placeholder);
  }
}

function appendOutput(text: string, kind: OutputKind, sheetId = activeSheetId): void {
  if (!text) return;
  const state = getOutputState(sheetId);
  if (state.totalChars >= MAX_DISPLAY_CHARS) {
    return;
  }
  const allowed = Math.min(text.length, MAX_DISPLAY_CHARS - state.totalChars);
  const clipped = allowed < text.length ? text.slice(0, allowed) : text;
  state.totalChars += clipped.length;

  const lastStateChunk = state.chunks[state.chunks.length - 1];
  if (lastStateChunk && lastStateChunk.kind === kind) {
    lastStateChunk.text += clipped;
  } else {
    state.chunks.push({ kind, text: clipped });
  }

  if (sheetId !== activeSheetId) return;

  const empty = outputLogEl.querySelector('.output-empty');
  if (empty) empty.remove();

  const shouldScroll =
    outputLogEl.scrollHeight - outputLogEl.scrollTop - outputLogEl.clientHeight < 40;

  const lastDomNode = outputLogEl.lastElementChild;
  if (lastDomNode && lastDomNode.className === `chunk-${kind}`) {
    lastDomNode.textContent = (lastDomNode.textContent ?? '') + clipped;
  } else {
    const span = document.createElement('span');
    span.className = `chunk-${kind}`;
    span.textContent = clipped;
    outputLogEl.appendChild(span);
  }

  if (shouldScroll) {
    outputLogEl.scrollTop = outputLogEl.scrollHeight;
  }
}

function setRunningUi(running: boolean): void {
  isRunning = running;
  runBtn.classList.toggle('running', running);
  const icon = runBtn.querySelector('.run-icon');
  if (icon) icon.textContent = running ? '■' : '▶';
  runBtnLabel.textContent = running ? 'Stop' : 'Run';
  const kbd = runBtn.querySelector('kbd');
  if (kbd) kbd.textContent = running ? '⌘.' : '⌘↵';
  runBtn.title = running ? 'Stop execution (⌘.)' : 'Run code (⌘↵)';
}

async function runActiveSheet(): Promise<void> {
  const sheet = getActiveSheet();
  if (!sheet) return;

  if (!outputVisible) {
    applyOutputVisible(true);
  }

  const targetSheetId = sheet.id;
  currentRunSheetId = targetSheetId;
  await flushSaveNow();
  clearOutput('', targetSheetId);
  if (targetSheetId === activeSheetId) {
    outputLogEl.innerHTML = '';
  }
  setRunningUi(true);
  setStatus('Starting...', 'warn', targetSheetId);

  const channel = new Channel<RunEvent>();
  channel.onmessage = (event) => {
    switch (event.type) {
      case 'started':
        currentRunId = event.runId;
        break;
      case 'phase':
        if (event.runId !== currentRunId) return;
        setStatus(
          event.phase === 'compiling' ? 'Compiling...' : 'Running...',
          'warn',
          targetSheetId,
        );
        break;
      case 'stdout':
        if (event.runId !== currentRunId) return;
        appendOutput(event.text, 'stdout', targetSheetId);
        break;
      case 'stderr':
        if (event.runId !== currentRunId) return;
        appendOutput(event.text, 'stderr', targetSheetId);
        break;
      case 'finished': {
        if (event.runId !== currentRunId) return;
        setRunningUi(false);
        const timing =
          event.compileMs !== null
            ? `compiled ${event.compileMs}ms • ${event.runMs}ms`
            : `${event.runMs}ms`;
        if (event.cancelled) {
          setStatus(`Stopped • ${timing}`, 'warn', targetSheetId);
          appendOutput('\n[Process stopped]\n', 'info', targetSheetId);
        } else if (event.exitCode === 0) {
          setStatus(`Exited 0 • ${timing}`, 'ok', targetSheetId);
        } else {
          setStatus(`Exited ${event.exitCode ?? '?'} • ${timing}`, 'err', targetSheetId);
        }
        break;
      }
      case 'error':
        if (event.runId !== currentRunId) return;
        setRunningUi(false);
        setStatus('Error', 'err', targetSheetId);
        appendOutput(`${event.message}\n`, 'stderr', targetSheetId);
        break;
    }
  };

  try {
    await invoke('run_code', {
      languageId: sheet.languageId,
      code: sheet.code,
      stdinText: sheet.stdin,
      onEvent: channel,
    });
  } catch (err) {
    setRunningUi(false);
    setStatus('Error', 'err', targetSheetId);
    appendOutput(`${String(err)}\n`, 'stderr', targetSheetId);
  }
}

async function stopActiveRun(): Promise<void> {
  if (!isRunning) return;
  setStatus('Stopping...', 'warn', currentRunSheetId || activeSheetId);
  await invoke('stop_run');
}

function updateStdinIndicator(): void {
  const hasInput = stdinInputEl.value.length > 0;
  stdinToggleBtn.textContent = hasInput ? 'Input •' : 'Input';
}

// Event listeners
newSheetBtn.addEventListener('click', () => void createNewSheet());
openFileBtn.addEventListener('click', () => void openFileFromDisk());
saveFileBtn.addEventListener('click', () => {
  const active = getActiveSheet();
  if (active) void saveSheetToDisk(active, true);
});

closeConfirmDiscardBtn.addEventListener('click', () => resolveCloseConfirmModal('discard'));
closeConfirmCancelBtn.addEventListener('click', () => resolveCloseConfirmModal('cancel'));
closeConfirmXBtn.addEventListener('click', () => resolveCloseConfirmModal('cancel'));
closeConfirmSaveBtn.addEventListener('click', () => resolveCloseConfirmModal('save'));
closeConfirmBackdropEl.addEventListener('click', (e) => {
  if (e.target === closeConfirmBackdropEl) {
    resolveCloseConfirmModal('cancel');
  }
});

languageSelect.addEventListener('change', () => {
  const sheet = getActiveSheet();
  if (!sheet) return;
  const oldInfo = getLanguageInfo(sheet.languageId);
  const newLangId = languageSelect.value;
  const newInfo = getLanguageInfo(newLangId);

  // If the user hasn't modified the starter template yet, swap to the new language's starter template.
  const currentCode = editor.getCode();
  const isUntouchedStarter =
    currentCode.trim() === '' || (oldInfo && currentCode === oldInfo.starterCode);

  sheet.languageId = newLangId;
  sheet.updatedAt = Date.now();

  if (isUntouchedStarter && newInfo) {
    sheet.code = newInfo.starterCode;
    if (!sheet.filePath) {
      sheet.savedCode = undefined;
    }
    editor.replaceContent(newInfo.starterCode);
  }

  void editor.setLanguage(newLangId);
  syncLanguageStatus();
  renderTabs();
  scheduleSave(sheet);
});

refreshLangsBtn.addEventListener('click', async () => {
  languages = await invoke<LanguageInfo[]>('refresh_languages');
  renderLanguageSelect();
  setStatus('Toolchains refreshed', 'ok');
});

runBtn.addEventListener('click', () => {
  if (isRunning) {
    void stopActiveRun();
  } else {
    void runActiveSheet();
  }
});

panelToggleBtn.addEventListener('click', () => {
  applyOutputVisible(!outputVisible);
});

hideOutputBtn.addEventListener('click', () => {
  applyOutputVisible(false);
  editor.focus();
});

layoutToggleBtn.addEventListener('click', () => {
  if (!outputVisible) {
    applyOutputVisible(true);
  }
  applyLayout(splitLayout === 'right' ? 'bottom' : 'right');
});

themeToggleBtn.addEventListener('click', () => {
  applyTheme(!isDark);
});

function setModalOpen(
  backdrop: HTMLDivElement,
  trigger: HTMLButtonElement,
  open: boolean,
): void {
  backdrop.classList.toggle('hidden', !open);
  trigger.classList.toggle('active', open);
  trigger.setAttribute('aria-expanded', String(open));
}

function closeAllModals(refocusEditor = false): void {
  setModalOpen(settingsBackdropEl, settingsBtn, false);
  setModalOpen(shortcutsBackdropEl, shortcutsBtn, false);
  switcherBackdropEl.classList.add('hidden');
  if (resolveCloseConfirm) {
    resolveCloseConfirmModal('cancel');
  }
  if (refocusEditor) {
    editor.focus();
  }
}

function getFilteredSheets(): ScratchSheet[] {
  const q = switcherInputEl.value.trim().toLowerCase();
  if (!q) return sheets;
  return sheets.filter((s) => {
    const lang = getLanguageInfo(s.languageId);
    return (
      s.title.toLowerCase().includes(q) ||
      (lang?.name.toLowerCase().includes(q) ?? false) ||
      (lang?.extension.toLowerCase().includes(q) ?? false)
    );
  });
}

function renderSwitcherList(): void {
  const items = getFilteredSheets();
  if (items.length === 0) {
    switcherListEl.innerHTML = '<div class="switcher-empty">No matching sheets</div>';
    return;
  }
  switcherSelectedIdx = Math.max(0, Math.min(switcherSelectedIdx, items.length - 1));
  switcherListEl.innerHTML = '';

  items.forEach((sheet, idx) => {
    const row = document.createElement('div');
    row.className = `switcher-item${idx === switcherSelectedIdx ? ' active' : ''}`;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(idx === switcherSelectedIdx));

    const title = document.createElement('span');
    title.className = 'switcher-item-title';
    title.textContent = sheet.title;

    const meta = document.createElement('span');
    meta.className = 'switcher-item-meta';
    const lang = getLanguageInfo(sheet.languageId);
    meta.textContent = lang ? `${lang.name} (.${lang.extension})` : sheet.languageId;

    row.addEventListener('click', () => {
      closeAllModals(false);
      void switchSheet(sheet.id);
    });

    row.append(title, meta);
    switcherListEl.appendChild(row);
  });
}

function openQuickSwitcher(): void {
  const isAlreadyOpen = !switcherBackdropEl.classList.contains('hidden');
  if (isAlreadyOpen) {
    closeAllModals(true);
    return;
  }
  closeAllModals(false);
  switcherInputEl.value = '';
  switcherSelectedIdx = Math.max(
    0,
    sheets.findIndex((s) => s.id === activeSheetId),
  );
  renderSwitcherList();
  switcherBackdropEl.classList.remove('hidden');
  switcherInputEl.focus();
}

switcherBackdropEl.addEventListener('click', (e) => {
  if (e.target === switcherBackdropEl) {
    closeAllModals(true);
  }
});

switcherInputEl.addEventListener('input', () => {
  switcherSelectedIdx = 0;
  renderSwitcherList();
});

switcherInputEl.addEventListener('keydown', (e) => {
  const items = getFilteredSheets();
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (items.length > 0) {
      switcherSelectedIdx = (switcherSelectedIdx + 1) % items.length;
      renderSwitcherList();
    }
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (items.length > 0) {
      switcherSelectedIdx = (switcherSelectedIdx - 1 + items.length) % items.length;
      renderSwitcherList();
    }
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const chosen = items[switcherSelectedIdx];
    if (chosen) {
      closeAllModals(false);
      void switchSheet(chosen.id);
    }
  }
});

function toggleModal(backdrop: HTMLDivElement, trigger: HTMLButtonElement): void {
  const isCurrentlyOpen = !backdrop.classList.contains('hidden');
  closeAllModals(false);
  if (!isCurrentlyOpen) {
    setModalOpen(backdrop, trigger, true);
  } else {
    editor.focus();
  }
}

settingsBtn.addEventListener('click', () => {
  toggleModal(settingsBackdropEl, settingsBtn);
});

shortcutsBtn.addEventListener('click', () => {
  toggleModal(shortcutsBackdropEl, shortcutsBtn);
});

closeSettingsBtn.addEventListener('click', () => {
  closeAllModals(true);
});

closeShortcutsBtn.addEventListener('click', () => {
  closeAllModals(true);
});

settingsBackdropEl.addEventListener('click', (e) => {
  if (e.target === settingsBackdropEl) {
    closeAllModals(true);
  }
});

shortcutsBackdropEl.addEventListener('click', (e) => {
  if (e.target === shortcutsBackdropEl) {
    closeAllModals(true);
  }
});

fontDecBtn.addEventListener('click', () => {
  updateEditorOptions({ fontSize: editorOptions.fontSize - 1 });
});

fontIncBtn.addEventListener('click', () => {
  updateEditorOptions({ fontSize: editorOptions.fontSize + 1 });
});

fontFamilySelect.addEventListener('change', () => {
  updateEditorOptions({ fontFamily: fontFamilySelect.value as EditorFontPreset });
});

tab2Btn.addEventListener('click', () => {
  updateEditorOptions({ tabSize: 2 });
});

tab4Btn.addEventListener('click', () => {
  updateEditorOptions({ tabSize: 4 });
});

wrapToggle.addEventListener('change', () => {
  updateEditorOptions({ wordWrap: wrapToggle.checked });
});

lineNumToggle.addEventListener('change', () => {
  updateEditorOptions({ lineNumbers: lineNumToggle.checked });
});

activeLineToggle.addEventListener('change', () => {
  updateEditorOptions({ highlightActiveLine: activeLineToggle.checked });
});

bracketsToggle.addEventListener('change', () => {
  updateEditorOptions({ autoCloseBrackets: bracketsToggle.checked });
});

autocompleteToggle.addEventListener('change', () => {
  updateEditorOptions({ autocomplete: autocompleteToggle.checked });
});

statusIndentEl.addEventListener('click', () => {
  updateEditorOptions({ tabSize: editorOptions.tabSize === 4 ? 2 : 4 });
});

openFinderBtn.addEventListener('click', async () => {
  try {
    await flushSaveNow();
    await invoke('open_saved_location', { sheetId: activeSheetId || null });
  } catch (err) {
    setStatus(String(err), 'err');
  }
});

stdinToggleBtn.addEventListener('click', () => {
  const willShow = stdinDrawerEl.classList.contains('hidden');
  stdinDrawerEl.classList.toggle('hidden', !willShow);
  stdinToggleBtn.classList.toggle('active', willShow);
  if (willShow) {
    stdinInputEl.focus();
  }
});

stdinInputEl.addEventListener('input', () => {
  const sheet = getActiveSheet();
  if (!sheet) return;
  sheet.stdin = stdinInputEl.value;
  sheet.updatedAt = Date.now();
  updateStdinIndicator();
  scheduleSave(sheet);
});

clearOutputBtn.addEventListener('click', () => {
  clearOutput();
  setStatus('Ready');
});

// Resizable split divider
splitResizerEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  splitResizerEl.classList.add('dragging');
  const rect = workspaceEl.getBoundingClientRect();

  const onMove = (ev: PointerEvent) => {
    if (splitLayout === 'right') {
      const outputWidth = rect.right - ev.clientX;
      const clamped = Math.max(200, Math.min(rect.width - 200, outputWidth));
      outputPaneEl.style.flexBasis = `${clamped}px`;
    } else {
      const outputHeight = rect.bottom - ev.clientY;
      const clamped = Math.max(120, Math.min(rect.height - 140, outputHeight));
      outputPaneEl.style.flexBasis = `${clamped}px`;
    }
  };

  const onUp = () => {
    splitResizerEl.classList.remove('dragging');
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
});

// Global macOS keyboard shortcuts (capture phase so they work inside CodeMirror too)
window.addEventListener(
  'keydown',
  (e) => {
    const anyModalOpen =
      !settingsBackdropEl.classList.contains('hidden') ||
      !shortcutsBackdropEl.classList.contains('hidden') ||
      !switcherBackdropEl.classList.contains('hidden') ||
      !closeConfirmBackdropEl.classList.contains('hidden');

    if (e.key === 'Escape' && anyModalOpen) {
      e.preventDefault();
      e.stopPropagation();
      closeAllModals(true);
      return;
    }

    if (!e.metaKey) return;
    const key = e.key.toLowerCase();

    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      void runActiveSheet();
    } else if (e.key === '.') {
      e.preventDefault();
      e.stopPropagation();
      void stopActiveRun();
    } else if (key === 'n' || key === 't') {
      e.preventDefault();
      e.stopPropagation();
      void createNewSheet();
    } else if (key === 'o') {
      e.preventDefault();
      e.stopPropagation();
      void openFileFromDisk();
    } else if (key === 'p') {
      e.preventDefault();
      e.stopPropagation();
      openQuickSwitcher();
    } else if (key === 'w') {
      e.preventDefault();
      e.stopPropagation();
      if (activeSheetId) void closeSheet(activeSheetId);
    } else if (key === 'j') {
      e.preventDefault();
      e.stopPropagation();
      applyOutputVisible(!outputVisible);
    } else if (key === 'k') {
      e.preventDefault();
      e.stopPropagation();
      clearOutput();
      setStatus('Ready');
    } else if (key === 's') {
      e.preventDefault();
      e.stopPropagation();
      const active = getActiveSheet();
      if (!active) return;
      if (e.shiftKey) {
        void saveSheetToDisk(active, true);
      } else if (active.filePath) {
        void saveSheetToDisk(active, false);
      } else {
        void saveScratchSheet(active);
      }
    } else if (e.key === ',') {
      e.preventDefault();
      e.stopPropagation();
      toggleModal(settingsBackdropEl, settingsBtn);
    } else if (e.shiftKey && (e.key === '?' || e.key === '/')) {
      e.preventDefault();
      e.stopPropagation();
      toggleModal(shortcutsBackdropEl, shortcutsBtn);
    } else if (e.key === '=' || e.key === '+') {
      e.preventDefault();
      e.stopPropagation();
      updateEditorOptions({ fontSize: editorOptions.fontSize + 1 });
    } else if (e.key === '-') {
      e.preventDefault();
      e.stopPropagation();
      updateEditorOptions({ fontSize: editorOptions.fontSize - 1 });
    } else if (e.key === '0') {
      e.preventDefault();
      e.stopPropagation();
      updateEditorOptions({ fontSize: DEFAULT_EDITOR_OPTIONS.fontSize });
    }
  },
  { capture: true },
);

window.addEventListener('beforeunload', () => {
  flushSaveNow();
});

async function init(): Promise<void> {
  const [detectedLangs, workspace] = await Promise.all([
    invoke<LanguageInfo[]>('list_languages'),
    invoke<WorkspaceData>('load_workspace'),
  ]);

  languages = detectedLangs;
  sheets = workspace.sheets;
  activeSheetId = workspace.activeSheetId;

  const active = getActiveSheet() ?? sheets[0];
  if (active) {
    activeSheetId = active.id;
    stdinInputEl.value = active.stdin;
    updateStdinIndicator();
    renderTabs();
    renderLanguageSelect();
    renderSheetOutput(active.id);
    await editor.setSheet(active.id, active.code, active.languageId);
  }
}

void init();
