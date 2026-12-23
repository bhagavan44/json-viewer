import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { EDITOR_FONT_FAMILY, loadMonaco } from '../../utils/monaco-loader';
import { EditorTheme, applyJsonTheme } from '../../utils/monaco-theme';

@Component({
  selector: 'app-json-editor',
  standalone: false,
  templateUrl: './json-editor.component.html',
  styleUrl: './json-editor.component.scss',
})
export class JsonEditorComponent implements OnInit, OnChanges, OnDestroy {
  @ViewChild('editorHost', { static: true }) editorHost!: ElementRef<HTMLElement>;

  @Input() code = '';
  @Input() theme: EditorTheme = 'vs-dark';
  @Output() codeChange = new EventEmitter<string>();
  /** Moves the cursor to a line and column (e.g. a parse error). `n` makes each request unique. */
  @Input() jumpTo: { line: number; column: number; n: number } | null = null;
  @Output() jumpHandled = new EventEmitter<void>();
  /** Ctrl/Cmd+K inside the editor, which Monaco would otherwise use as a chord prefix. */
  @Output() openPalette = new EventEmitter<void>();
  /** Selects and reveals a range of the text (character offsets). Each request is a new object. */
  @Input() select: { start: number; end: number } | null = null;
  @Output() selectHandled = new EventEmitter<void>();
  /** Where the cursor is (character offset), shortly after it stops moving. */
  @Output() cursorOffset = new EventEmitter<number>();
  private cursorTimer?: ReturnType<typeof setTimeout>;

  private editor: any = null;
  private destroyed = false;
  /** Prevents circular update: external code change → setValue → onDidChangeModelContent */
  private suppressChange = false;

  ngOnInit(): void {
    loadMonaco()
      .then(() => this.initEditor())
      .catch((e) => console.error(e));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['code'] && this.editor) {
      const current = this.editor.getValue();
      if (current !== this.code) {
        this.suppressChange = true;
        // Preserve cursor position when program updates the text
        const model = this.editor.getModel();
        const position = this.editor.getPosition();
        model.pushEditOperations(
          [],
          [{ range: model.getFullModelRange(), text: this.code }],
          () => null,
        );
        if (position) this.editor.setPosition(position);
        this.suppressChange = false;
      }
    }
    if (changes['jumpTo'] && this.jumpTo) {
      this.applyJump();
    }
    if (changes['select'] && this.select) {
      this.applySelect();
    }
    if (changes['theme'] && this.editor) {
      applyJsonTheme((window as any).monaco, this.editorHost.nativeElement, this.theme);
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    clearTimeout(this.cursorTimer);
    this.editor?.dispose();
  }

  private applyJump(): void {
    if (!this.editor || !this.jumpTo) return;
    const position = { lineNumber: this.jumpTo.line, column: this.jumpTo.column };
    this.editor.setPosition(position);
    this.editor.revealPositionInCenter(position);
    this.editor.focus();
    // Defer so the parent is not changed in the middle of its own change detection.
    Promise.resolve().then(() => this.jumpHandled.emit());
  }

  private applySelect(): void {
    if (!this.editor || !this.select) return;
    const model = this.editor.getModel();
    const start = model.getPositionAt(this.select.start);
    const end = model.getPositionAt(this.select.end);
    const range = {
      startLineNumber: start.lineNumber,
      startColumn: start.column,
      endLineNumber: end.lineNumber,
      endColumn: end.column,
    };
    this.editor.setSelection(range);
    this.editor.revealRangeInCenterIfOutsideViewport(range);
    Promise.resolve().then(() => this.selectHandled.emit());
  }

  private initEditor(): void {
    const monaco = (window as any).monaco;
    // The pane can be closed (or switched to a tree) before Monaco has loaded.
    if (!monaco || !this.editorHost || this.destroyed) return;

    this.editor = monaco.editor.create(this.editorHost.nativeElement, {
      value: this.code,
      language: 'json',
      theme: applyJsonTheme(monaco, this.editorHost.nativeElement, this.theme),
      automaticLayout: true,
      minimap: { enabled: false },
      // File drops are handled by the app (they open the file in this pane), not inserted as text.
      dropIntoEditor: { enabled: false },
      fontSize: 14,
      fontFamily: EDITOR_FONT_FAMILY,
      fontLigatures: true,
      tabSize: 2,
      formatOnPaste: true,
      formatOnType: false,
      scrollBeyondLastLine: false,
      lineNumbers: 'on',
      folding: true,
      foldingStrategy: 'indentation',
      renderLineHighlight: 'all',
      bracketPairColorization: { enabled: true },
      guides: { bracketPairs: true },
      wordWrap: 'on',
      scrollbar: {
        verticalScrollbarSize: 10,
        horizontal: 'hidden',
        alwaysConsumeMouseWheel: false,
      },
      padding: { top: 8 },
    });

    this.editor.onDidChangeModelContent(() => {
      if (!this.suppressChange) {
        this.codeChange.emit(this.editor.getValue());
      }
    });

    this.editor.addCommand(
      (window as any).monaco.KeyMod.CtrlCmd | (window as any).monaco.KeyCode.KeyK,
      () => this.openPalette.emit(),
    );
    this.applyJump();
    this.applySelect();

    this.editor.onDidChangeCursorPosition((e: any) => {
      clearTimeout(this.cursorTimer);
      this.cursorTimer = setTimeout(() => {
        const model = this.editor?.getModel();
        if (model) this.cursorOffset.emit(model.getOffsetAt(e.position));
      }, 150);
    });

    // Format shortcut: Shift+Alt+F
    this.editor.addAction({
      id: 'format-json',
      label: 'Format JSON',
      keybindings: [
        (window as any).monaco.KeyMod.Shift |
          (window as any).monaco.KeyMod.Alt |
          (window as any).monaco.KeyCode.KeyF,
      ],
      run: () => this.editor.getAction('editor.action.formatDocument')?.run(),
    });
  }
}
