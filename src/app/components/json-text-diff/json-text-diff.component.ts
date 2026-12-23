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
import { TextDiffStats, countLineChanges } from '../../utils/json-text-diff';
import { EditorTheme, applyJsonTheme } from '../../utils/monaco-theme';

/** Compare as text: Monaco's diff editor over the two documents, read-only. */
@Component({
  selector: 'app-json-text-diff',
  standalone: false,
  templateUrl: './json-text-diff.component.html',
  styleUrl: './json-text-diff.component.scss',
})
export class JsonTextDiffComponent implements OnInit, OnChanges, OnDestroy {
  @ViewChild('diffHost', { static: true }) diffHost!: ElementRef<HTMLElement>;

  /** The left (before) text. */
  @Input() original = '';
  /** The right (after) text. */
  @Input() modified = '';
  @Input() leftName: string | null = null;
  @Input() rightName: string | null = null;
  @Input() theme: EditorTheme = 'vs-dark';
  /** Added and removed lines after each diff, or null when Monaco could not work one out. */
  @Output() stats = new EventEmitter<TextDiffStats | null>();

  private monaco: any = null;
  private diffEditor: any = null;
  private models: { original: any; modified: any } | null = null;
  private destroyed = false;

  ngOnInit(): void {
    loadMonaco()
      .then((monaco) => this.init(monaco))
      .catch((e) => console.error(e));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.models) {
      if (changes['original']) this.setText(this.models.original, this.original);
      if (changes['modified']) this.setText(this.models.modified, this.modified);
    }
    if (changes['theme'] && this.monaco)
      applyJsonTheme(this.monaco, this.diffHost.nativeElement, this.theme);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.diffEditor?.dispose();
    this.models?.original.dispose();
    this.models?.modified.dispose();
  }

  private setText(model: any, text: string): void {
    if (model.getValue() !== text) model.setValue(text);
  }

  private init(monaco: any): void {
    // Compare can be left (or switched back to Structural) before Monaco has loaded.
    if (this.destroyed) return;
    this.monaco = monaco;
    this.models = {
      original: monaco.editor.createModel(this.original, 'json'),
      modified: monaco.editor.createModel(this.modified, 'json'),
    };
    this.diffEditor = monaco.editor.createDiffEditor(this.diffHost.nativeElement, {
      theme: applyJsonTheme(monaco, this.diffHost.nativeElement, this.theme),
      automaticLayout: true,
      readOnly: true,
      originalEditable: false,
      // Indentation and spacing changes are part of what a text diff is for.
      ignoreTrimWhitespace: false,
      renderSideBySide: true,
      minimap: { enabled: false },
      fontSize: 14,
      fontFamily: EDITOR_FONT_FAMILY,
      scrollBeyondLastLine: false,
      folding: false,
      scrollbar: { verticalScrollbarSize: 10, alwaysConsumeMouseWheel: false },
      padding: { top: 8 },
    });
    this.diffEditor.setModel(this.models);
    this.diffEditor.onDidUpdateDiff(() => {
      const changes = this.diffEditor?.getLineChanges();
      this.stats.emit(changes ? countLineChanges(changes) : null);
    });
  }
}
