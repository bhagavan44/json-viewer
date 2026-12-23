import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  ViewChild,
} from '@angular/core';
import { DiffResult } from '../../utils/json-diff';
import { CompareMode, TextDiffStats } from '../../utils/json-text-diff';

/**
 * The bar above the panes in Compare: mode, counts, the difference stepper and the main actions,
 * with the rest under "Options". It stays on one row.
 */
@Component({
  selector: 'app-compare-bar',
  standalone: false,
  templateUrl: './compare-bar.component.html',
  styleUrl: './compare-bar.component.scss',
})
export class CompareBarComponent {
  /** Structural (by key and path) or text (by line). Bind with [(mode)]. */
  @Input() mode: CompareMode = 'structural';
  @Output() modeChange = new EventEmitter<CompareMode>();

  /** The comparison, or null when the two panes can't be compared yet. */
  @Input() diff: DiffResult | null = null;
  /** The comparison is still running (in the worker); shown when `diff` is null. */
  @Input() pending = false;
  /** Why there is no comparison, shown when `diff` is null. */
  @Input() message = '';
  /** Both panes hold valid JSON. */
  @Input() ready = false;
  /** On a phone, everything but the stepper moves under "Options". */
  @Input() phone = false;

  /** The difference last stepped to, from 0; -1 before the first. */
  @Input() position = -1;
  @Output() step = new EventEmitter<1 | -1>();

  /** Paths to leave out (JSONPath, comma-separated). Bind with [(ignoreText)]. */
  @Input() ignoreText = '';
  @Output() ignoreTextChange = new EventEmitter<string>();
  @Input() ignoreError: string | null = null;
  /** Bind with [(matchArrays)]. */
  @Input() matchArrays = true;
  @Output() matchArraysChange = new EventEmitter<boolean>();
  /** Bind with [(changesOnly)]. */
  @Input() changesOnly = false;
  @Output() changesOnlyChange = new EventEmitter<boolean>();

  /** Text mode: the line counts of the diff, or null until there is one. */
  @Input() textStats: TextDiffStats | null = null;
  /** Text mode: sort keys and format both sides first. Bind with [(normalize)]. */
  @Input() normalize = false;
  @Output() normalizeChange = new EventEmitter<boolean>();

  @Output() copyPatch = new EventEmitter<void>();
  @Output() swap = new EventEmitter<void>();

  optionsOpen = false;
  @ViewChild('optionsButton') private optionsButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('options') private options?: ElementRef<HTMLElement>;

  /** Differences to step through: values in structural mode, runs of lines in text mode. */
  get total(): number {
    return this.mode === 'text' ? (this.textStats?.blocks ?? 0) : (this.diff?.changes.length ?? 0);
  }

  /** Text mode on a wide screen has all its controls in the bar. */
  get hasOptions(): boolean {
    return this.phone || this.mode === 'structural';
  }

  toggleOptions(): void {
    this.optionsOpen = !this.optionsOpen;
    // Into the panel once it is there, so a keyboard user can carry on inside it.
    if (this.optionsOpen) setTimeout(() => this.options?.nativeElement.focus());
  }

  closeOptions(): void {
    if (!this.optionsOpen) return;
    this.optionsOpen = false;
    this.optionsButton?.nativeElement.focus();
  }

  /** A press anywhere else closes the panel, without taking the focus back. */
  @HostListener('document:pointerdown', ['$event.target'])
  onPointerDown(target: EventTarget | null): void {
    if (!this.optionsOpen) return;
    const inside = [this.options, this.optionsButton].some((r) =>
      r?.nativeElement.contains(target as Node),
    );
    if (!inside) this.optionsOpen = false;
  }

  /** Tabbing out of the panel closes it too. */
  onFocusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (!next || next === this.optionsButton?.nativeElement) return;
    if (!this.options?.nativeElement.contains(next)) this.optionsOpen = false;
  }
}
