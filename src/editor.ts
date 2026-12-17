import { Compartment, EditorState, type Extension } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import {
  acceptCompletion,
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completeAnyWord,
  completeFromList,
  completionKeymap,
  ifNotIn,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { search, searchKeymap } from '@codemirror/search';
import {
  HighlightStyle,
  StreamLanguage,
  bracketMatching,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { LANGUAGE_KEYWORDS } from './keywords';
import type { EditorFontPreset, EditorOptions } from './types';

const FONT_STACKS: Record<EditorFontPreset, string> = {
  system: '"SF Mono", ui-monospace, Menlo, Monaco, "Cascadia Mono", monospace',
  'sf-mono': '"SF Mono", ui-monospace, monospace',
  menlo: 'Menlo, ui-monospace, monospace',
  jetbrains: '"JetBrains Mono", "SF Mono", Menlo, monospace',
};

const darkUiTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#1d1f23',
      color: '#e7e9ee',
    },
    '.cm-content': {
      caretColor: '#60a5fa',
      padding: '10px 0',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#60a5fa',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(59, 130, 246, 0.28)',
    },
    '.cm-gutters': {
      backgroundColor: '#1d1f23',
      color: '#5c6472',
      border: 'none',
      paddingLeft: '4px',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(255, 255, 255, 0.03)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'transparent',
      color: '#98a0ad',
    },
    '.cm-matchingBracket': {
      backgroundColor: 'rgba(96, 165, 250, 0.22)',
      outline: '1px solid rgba(96, 165, 250, 0.45)',
    },
  },
  { dark: true },
);

const lightUiTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#ffffff',
      color: '#181a1f',
    },
    '.cm-content': {
      caretColor: '#2563eb',
      padding: '10px 0',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#2563eb',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(37, 99, 235, 0.18)',
    },
    '.cm-gutters': {
      backgroundColor: '#ffffff',
      color: '#9aa2b0',
      border: 'none',
      paddingLeft: '4px',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(0, 0, 0, 0.025)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'transparent',
      color: '#4a5260',
    },
    '.cm-matchingBracket': {
      backgroundColor: 'rgba(37, 99, 235, 0.14)',
      outline: '1px solid rgba(37, 99, 235, 0.35)',
    },
  },
  { dark: false },
);

const darkHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword], color: '#c678dd' },
  { tag: [tags.string, tags.special(tags.string)], color: '#98c379' },
  { tag: [tags.number, tags.bool, tags.atom], color: '#d19a66' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#6b7280', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#61afef' },
  { tag: [tags.typeName, tags.className, tags.namespace], color: '#e5c07b' },
  { tag: [tags.variableName, tags.propertyName], color: '#e7e9ee' },
  { tag: [tags.operator, tags.punctuation], color: '#98a0ad' },
  { tag: tags.meta, color: '#56b6c2' },
]);

const lightHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword], color: '#9333ea' },
  { tag: [tags.string, tags.special(tags.string)], color: '#15803d' },
  { tag: [tags.number, tags.bool, tags.atom], color: '#b45309' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#9ca3af', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#2563eb' },
  { tag: [tags.typeName, tags.className, tags.namespace], color: '#0e7490' },
  { tag: [tags.variableName, tags.propertyName], color: '#181a1f' },
  { tag: [tags.operator, tags.punctuation], color: '#5a6270' },
  { tag: tags.meta, color: '#0284c7' },
]);

const loadedLangs = new Map<string, Extension>();

async function loadLanguageExtension(languageId: string): Promise<Extension> {
  const cached = loadedLangs.get(languageId);
  if (cached) return cached;

  let ext: Extension = [];
  switch (languageId) {
    case 'c':
    case 'cpp': {
      const { cpp } = await import('@codemirror/lang-cpp');
      ext = cpp();
      break;
    }
    case 'rust': {
      const { rust } = await import('@codemirror/lang-rust');
      ext = rust();
      break;
    }
    case 'go': {
      const { go } = await import('@codemirror/lang-go');
      ext = go();
      break;
    }
    case 'python': {
      const { python } = await import('@codemirror/lang-python');
      ext = python();
      break;
    }
    case 'javascript': {
      const { javascript } = await import('@codemirror/lang-javascript');
      ext = javascript();
      break;
    }
    case 'typescript': {
      const { javascript } = await import('@codemirror/lang-javascript');
      ext = javascript({ typescript: true });
      break;
    }
    case 'php': {
      const { php } = await import('@codemirror/lang-php');
      ext = php();
      break;
    }
    case 'java': {
      const { java } = await import('@codemirror/lang-java');
      ext = java();
      break;
    }
    case 'kotlin': {
      const { kotlin } = await import('@codemirror/legacy-modes/mode/clike');
      ext = StreamLanguage.define(kotlin);
      break;
    }
    case 'swift': {
      const { swift } = await import('@codemirror/legacy-modes/mode/swift');
      ext = StreamLanguage.define(swift);
      break;
    }
    case 'ruby': {
      const { ruby } = await import('@codemirror/legacy-modes/mode/ruby');
      ext = StreamLanguage.define(ruby);
      break;
    }
    case 'shell': {
      const { shell } = await import('@codemirror/legacy-modes/mode/shell');
      ext = StreamLanguage.define(shell);
      break;
    }
    default:
      ext = [];
  }

  const extList: Extension[] = [ext];
  const keywords = LANGUAGE_KEYWORDS[languageId];
  const wordSource = ifNotIn(['Comment', 'LineComment', 'BlockComment'], completeAnyWord);
  const sources = [{ autocomplete: wordSource }];
  if (keywords && keywords.length > 0) {
    const kwSource = ifNotIn(
      ['String', 'Comment', 'LineComment', 'BlockComment'],
      completeFromList(keywords.map((label) => ({ label, type: 'keyword' }))),
    );
    sources.unshift({ autocomplete: kwSource });
  }
  extList.push(EditorState.languageData.of(() => sources));

  loadedLangs.set(languageId, extList);
  return extList;
}

export class ScratchEditor {
  private view: EditorView;
  private languageCompartment = new Compartment();
  private themeCompartment = new Compartment();
  private optionsCompartment = new Compartment();
  private states = new Map<string, EditorState>();
  private activeSheetId: string | null = null;
  private onChange: (doc: string) => void;
  private onCursorChange?: (line: number, col: number) => void;
  private isDark: boolean;
  private options: EditorOptions;

  constructor(
    parent: HTMLElement,
    isDark: boolean,
    options: EditorOptions,
    onChange: (doc: string) => void,
    onCursorChange?: (line: number, col: number) => void,
  ) {
    this.isDark = isDark;
    this.options = options;
    this.onChange = onChange;
    this.onCursorChange = onCursorChange;

    this.applyCssVars(options);
    this.view = new EditorView({
      state: this.createState('', []),
      parent,
    });
  }

  private applyCssVars(options: EditorOptions): void {
    const root = document.documentElement.style;
    root.setProperty('--editor-font-size', `${options.fontSize}px`);
    root.setProperty('--editor-font-family', FONT_STACKS[options.fontFamily]);
  }

  private optionsExtension(options: EditorOptions): Extension {
    return [
      options.lineNumbers ? lineNumbers() : [],
      options.highlightActiveLine
        ? [highlightActiveLine(), options.lineNumbers ? highlightActiveLineGutter() : []]
        : [],
      options.wordWrap ? EditorView.lineWrapping : [],
      options.autoCloseBrackets ? closeBrackets() : [],
      options.autocomplete
        ? autocompletion({ activateOnTyping: true, maxRenderedOptions: 18 })
        : [],
      EditorState.tabSize.of(options.tabSize),
      indentUnit.of(' '.repeat(options.tabSize)),
    ];
  }

  private emitCursor(state: EditorState): void {
    if (!this.onCursorChange) return;
    const head = state.selection.main.head;
    const line = state.doc.lineAt(head);
    this.onCursorChange(line.number, head - line.from + 1);
  }

  private createState(doc: string, langExt: Extension): EditorState {
    return EditorState.create({
      doc,
      extensions: [
        history(),
        indentOnInput(),
        bracketMatching(),
        search({ top: true }),
        keymap.of([
          ...closeBracketsKeymap,
          ...completionKeymap,
          ...searchKeymap,
          { key: 'Tab', run: acceptCompletion },
          indentWithTab,
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        this.optionsCompartment.of(this.optionsExtension(this.options)),
        this.languageCompartment.of(langExt),
        this.themeCompartment.of(this.themeExtension(this.isDark)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            this.onChange(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            this.emitCursor(update.state);
          }
        }),
      ],
    });
  }

  private themeExtension(isDark: boolean): Extension {
    return isDark
      ? [darkUiTheme, syntaxHighlighting(darkHighlight)]
      : [lightUiTheme, syntaxHighlighting(lightHighlight)];
  }

  async setSheet(sheetId: string, code: string, languageId: string): Promise<void> {
    if (this.activeSheetId) {
      this.states.set(this.activeSheetId, this.view.state);
    }

    this.activeSheetId = sheetId;
    const langExt = await loadLanguageExtension(languageId);

    const existing = this.states.get(sheetId);
    if (existing) {
      this.view.setState(existing);
      this.view.dispatch({
        effects: [
          this.languageCompartment.reconfigure(langExt),
          this.themeCompartment.reconfigure(this.themeExtension(this.isDark)),
          this.optionsCompartment.reconfigure(this.optionsExtension(this.options)),
        ],
      });
      if (existing.doc.toString() !== code) {
        this.view.dispatch({
          changes: { from: 0, to: existing.doc.length, insert: code },
        });
      }
    } else {
      const state = this.createState(code, langExt);
      this.states.set(sheetId, state);
      this.view.setState(state);
    }

    this.emitCursor(this.view.state);
    this.view.focus();
  }

  async setLanguage(languageId: string): Promise<void> {
    const langExt = await loadLanguageExtension(languageId);
    this.view.dispatch({
      effects: this.languageCompartment.reconfigure(langExt),
    });
    if (this.activeSheetId) {
      this.states.set(this.activeSheetId, this.view.state);
    }
  }

  replaceContent(code: string): void {
    this.view.dispatch({
      changes: { from: 0, to: this.view.state.doc.length, insert: code },
    });
    if (this.activeSheetId) {
      this.states.set(this.activeSheetId, this.view.state);
    }
  }

  deleteCachedSheet(sheetId: string): void {
    this.states.delete(sheetId);
  }

  setTheme(isDark: boolean): void {
    this.isDark = isDark;
    this.view.dispatch({
      effects: this.themeCompartment.reconfigure(this.themeExtension(isDark)),
    });
  }

  setOptions(options: EditorOptions): void {
    this.options = options;
    this.applyCssVars(options);
    this.view.dispatch({
      effects: this.optionsCompartment.reconfigure(this.optionsExtension(options)),
    });
    this.view.requestMeasure();
    if (this.activeSheetId) {
      this.states.set(this.activeSheetId, this.view.state);
    }
  }

  getCode(): string {
    return this.view.state.doc.toString();
  }

  focus(): void {
    this.emitCursor(this.view.state);
    this.view.focus();
  }
}
