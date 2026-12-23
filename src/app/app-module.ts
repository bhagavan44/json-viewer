import {
  NgModule,
  isDevMode,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatMenuModule } from '@angular/material/menu';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { provideServiceWorker } from '@angular/service-worker';

import { App } from './app';
import { JsonEditorComponent } from './components/json-editor/json-editor.component';
import { JsonTreeComponent } from './components/json-tree/json-tree.component';
import { JsonTreeNodeComponent } from './components/json-tree-node/json-tree-node.component';
import { CommandPaletteComponent } from './components/command-palette/command-palette.component';
import { JsonTableComponent } from './components/json-table/json-table.component';
import { SaveDialogComponent } from './components/save-dialog/save-dialog.component';
import { FilesPanelComponent } from './components/files-panel/files-panel.component';
import { AppHeaderComponent } from './components/app-header/app-header.component';
import { CompareBarComponent } from './components/compare-bar/compare-bar.component';
import { JsonTextDiffComponent } from './components/json-text-diff/json-text-diff.component';
import { PaneHeaderComponent } from './components/pane-header/pane-header.component';
import { CompareMergedComponent } from './components/compare-merged/compare-merged.component';
import { StartScreenComponent } from './components/start-screen/start-screen.component';

@NgModule({
  declarations: [
    App,
    JsonEditorComponent,
    JsonTreeComponent,
    JsonTreeNodeComponent,
    CommandPaletteComponent,
    JsonTableComponent,
    SaveDialogComponent,
    FilesPanelComponent,
    AppHeaderComponent,
    CompareBarComponent,
    JsonTextDiffComponent,
    PaneHeaderComponent,
    CompareMergedComponent,
    StartScreenComponent,
  ],
  imports: [
    BrowserModule,
    FormsModule,
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatSnackBarModule,
    MatMenuModule,
    ScrollingModule,
  ],
  providers: [
    provideBrowserGlobalErrorListeners(),
    // No zone.js: rendering is driven by signals, template events and markForCheck().
    provideZonelessChangeDetection(),
    // Offline support and installability. Production builds only; `registerWhenStable` keeps the
    // first load free of service worker traffic.
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
  bootstrap: [App],
})
export class AppModule {}
