import { Component, forwardRef, inject, OnDestroy } from '@angular/core';
import { GameStateService } from '../game-state/game-state.service';
import { MatIcon } from '@angular/material/icon';
import { TooltipDirective } from '../tooltip/tooltip.directive';
import { MatDialogClose } from '@angular/material/dialog';

@Component({
  selector: 'app-layout-options-modal',
  templateUrl: './layout-options-modal.component.html',
  styleUrl: './layout-options-modal.component.less',
  imports: [forwardRef(() => MatIcon), forwardRef(() => TooltipDirective), MatDialogClose],
})
export class LayoutOptionsModalComponent implements OnDestroy {
  protected readonly gameStateService = inject(GameStateService);
  inputSave = 'Layout #1';

  constructor() {
    this.gameStateService.ignoreKeyboardEvents = true;
  }

  ngOnDestroy(): void {
    this.gameStateService.ignoreKeyboardEvents = false;
  }

  inputSaveChange(event: Event) {
    if (!(event.target instanceof HTMLInputElement)) return;
    this.inputSave = event.target.value;
  }

  saveLayout() {
    this.gameStateService.saveLayout(this.inputSave);
  }

  protected lockPanelsToggle() {
    this.gameStateService.lockPanels = !this.gameStateService.lockPanels;
  }

  showPanelToggle(panelId: string) {
    const panel = this.gameStateService.panels.find(entry => entry.id === panelId);
    if (panel) {
      panel.hidden = !panel.hidden;
      if (panel.hidden) {
        this.gameStateService.removeLayoutPanelbyId(panelId);
      }
    }
  }
}
