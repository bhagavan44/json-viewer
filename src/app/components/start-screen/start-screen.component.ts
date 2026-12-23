import { Component, EventEmitter, Input, Output } from '@angular/core';

export type StartSide = 'left' | 'right';

/** What the workspace shows instead of two blank editors while both panes are empty. */
@Component({
  selector: 'app-start-screen',
  standalone: false,
  templateUrl: './start-screen.component.html',
  styleUrl: './start-screen.component.scss',
})
export class StartScreenComponent {
  /** The half a file is being dragged over. */
  @Input() dragSide: StartSide | null = null;
  @Output() pasteRequested = new EventEmitter<void>();
  @Output() openFile = new EventEmitter<StartSide>();
  @Output() sample = new EventEmitter<void>();
  @Output() startTyping = new EventEmitter<void>();
  /** A drag over, leaving, or a drop on one half: the left document's or the second one's. */
  @Output() fileOver = new EventEmitter<{ event: DragEvent; side: StartSide }>();
  @Output() fileLeave = new EventEmitter<DragEvent>();
  @Output() fileDrop = new EventEmitter<{ event: DragEvent; side: StartSide }>();
}
