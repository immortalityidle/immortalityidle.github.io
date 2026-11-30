import { Component, forwardRef, inject } from '@angular/core';
import { FarmService } from '../game-state/farm.service';
import { MatIcon } from '@angular/material/icon';
import { NgOptimizedImage, PercentPipe, TitleCasePipe } from '@angular/common';
import { TooltipDirective } from '../tooltip/tooltip.directive';
import { BigNumberPipe, DisplayPricePipe } from '../pipes';
import { HomeService } from '../game-state/home.service';
import { HellService } from '../game-state/hell.service';
import { FarmOptionsModalComponent } from '../farm-options-modal/farm-options-modal.component';
import { MatDialog } from '@angular/material/dialog';
import { AppService } from '../app.service';

@Component({
  selector: 'app-farm-panel',
  templateUrl: './farm-panel.component.html',
  styleUrls: ['./farm-panel.component.less', '../app.component.less'],
  imports: [
    forwardRef(() => MatIcon),
    forwardRef(() => PercentPipe),
    forwardRef(() => TitleCasePipe),
    forwardRef(() => BigNumberPipe),
    forwardRef(() => DisplayPricePipe),
    forwardRef(() => TooltipDirective),
    forwardRef(() => NgOptimizedImage),
  ],
})
export class FarmPanelComponent {
  private readonly appService = inject(AppService);

  constructor(
    protected farmService: FarmService,
    protected homeService: HomeService,
    protected hellService: HellService,
    private dialog: MatDialog
  ) {}

  protected addFieldClicked(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.farmService.addField();
  }

  protected removeFieldClicked(event: MouseEvent, fieldIndex: number) {
    this.farmService.removeField(fieldIndex);
  }

  protected addPlotToFieldClicked(event: MouseEvent, fieldIndex: number) {
    event.preventDefault();
    event.stopPropagation();
    let quantity = 1;
    if (event) {
      if (event.shiftKey) {
        quantity *= 10;
      }
      if (event.ctrlKey) {
        quantity *= 100;
      }
    }
    this.farmService.assignFallowPlots(fieldIndex, quantity);
  }

  protected removePlotFromFieldClicked(event: MouseEvent, fieldIndex: number) {
    event.preventDefault();
    event.stopPropagation();
    let quantity = 1;
    if (event) {
      if (event.shiftKey) {
        quantity *= 10;
      }
      if (event.ctrlKey) {
        quantity *= 100;
      }
    }
    this.farmService.unassignPlots(fieldIndex, quantity);
  }

  protected changeCropClicked(event: MouseEvent, fieldIndex: number) {
    this.farmService.changeCrop(fieldIndex);
  }

  protected farmOptions() {
    this.dialog.open(FarmOptionsModalComponent, {
      width: this.appService.isMobile() ? '100vw' : '700px',
      maxWidth: this.appService.isMobile() ? '100vw' : '700px',
      maxHeight: '100vh',
      data: { someField: 'foo' },
      autoFocus: false,
    });
  }
}
