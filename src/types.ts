export interface LanguageInfo {
  id: string;
  name: string;
  extension: string;
  available: boolean;
  resolvedTool: string | null;
  installHint: string;
  starterCode: string;
}

export interface ScratchSheet {
  id: string;
  title: string;
  languageId: string;
  code: string;
  stdin: string;
  updatedAt: number;
  filePath?: string | null;
  savedCode?: string | null;
}

export interface OpenedFileResult {
  path: string;
  title: string;
  languageId: string | null;
  code: string;
}

export interface SavedFileResult {
  path: string;
  title: string;
  languageId: string | null;
}

export interface WorkspaceData {
  activeSheetId: string;
  sheets: ScratchSheet[];
}

export type EditorFontPreset = 'system' | 'sf-mono' | 'menlo' | 'jetbrains';

export interface EditorOptions {
  fontSize: number;
  fontFamily: EditorFontPreset;
  tabSize: 2 | 4;
  wordWrap: boolean;
  lineNumbers: boolean;
  highlightActiveLine: boolean;
  autoCloseBrackets: boolean;
  autocomplete: boolean;
}

export type RunEvent =
  | { type: 'started'; runId: number; tool: string }
  | { type: 'phase'; runId: number; phase: string }
  | { type: 'stdout'; runId: number; text: string }
  | { type: 'stderr'; runId: number; text: string }
  | {
      type: 'finished';
      runId: number;
      exitCode: number | null;
      compileMs: number | null;
      runMs: number;
      cancelled: boolean;
    }
  | { type: 'error'; runId: number; message: string };
