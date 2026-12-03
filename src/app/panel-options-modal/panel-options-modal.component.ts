import { Component, forwardRef, Inject, inject, OnDestroy } from '@angular/core';
import { GameStateService } from '../game-state/game-state.service';
import { MatIcon } from '@angular/material/icon';
import { TooltipDirective } from '../tooltip/tooltip.directive';
import { MAT_DIALOG_DATA, MatDialogClose, MatDialogRef } from '@angular/material/dialog';

@Component({
  selector: 'app-panel-options-modal',
  imports: [forwardRef(() => MatIcon), forwardRef(() => TooltipDirective), MatDialogClose],
  templateUrl: './panel-options-modal.component.html',
  styleUrl: './panel-options-modal.component.less',
})
export class PanelOptionsModalComponent implements OnDestroy {
  protected gameStateService = inject(GameStateService);
  inputCustomLabel = '';
  panelIndex = 0;
  allowedPanels: { [key: string]: boolean } = {};
  private dialogRef = inject(MatDialogRef<PanelOptionsModalComponent>);

  constructor(
    @Inject(MAT_DIALOG_DATA)
    public data: { panelIndex: number }
  ) {
    this.panelIndex = data.panelIndex;
    const layoutCustomizations = this.gameStateService.layoutCustomizations()[this.panelIndex];
    for (const panel of this.gameStateService.panels) {
      if (layoutCustomizations.skipPanels) {
        this.allowedPanels[panel.name] = !layoutCustomizations?.skipPanels.includes(panel.id);
      } else {
        this.allowedPanels[panel.name] = true;
      }
    }
    this.inputCustomLabel = this.gameStateService.layoutCustomizations()[this.panelIndex]?.customName || '';
    this.gameStateService.ignoreKeyboardEvents = true;
  }

  ngOnDestroy(): void {
    this.gameStateService.ignoreKeyboardEvents = false;
  }

  inputCustomLabelChange(event: Event) {
    if (!(event.target instanceof HTMLInputElement)) return;
    this.inputCustomLabel = event.target.value;
  }

  saveCustomLabel() {
    this.gameStateService.changeCustomLabel(this.panelIndex, this.inputCustomLabel);
  }

  allowPanelToggle(panelId: string) {
    this.gameStateService.toggleCustomPanelAllowed(this.panelIndex, panelId);
  }

  resetCustomizations(panelIndex: number) {
    this.gameStateService.resetCustomizations(panelIndex);
    this.dialogRef.close();
  }
}
