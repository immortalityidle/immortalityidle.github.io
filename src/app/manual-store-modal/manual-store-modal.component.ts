import { Component, forwardRef } from '@angular/core';
import { StoreService } from '../game-state/store.service';
import { Item } from '../game-state/inventory.service';
import { NgClass, TitleCasePipe } from '@angular/common';
import { MatIcon } from '@angular/material/icon';
import { TooltipDirective } from '../tooltip/tooltip.directive';
import { DisplayPricePipe } from '../pipes';
import { MatDialogClose } from '@angular/material/dialog';

@Component({
  selector: 'app-store-modal',
  templateUrl: './manual-store-modal.component.html',
  styleUrls: ['./manual-store-modal.component.less', '../app.component.less'],
  imports: [
    forwardRef(() => NgClass),
    forwardRef(() => MatIcon),
    forwardRef(() => TitleCasePipe),
    forwardRef(() => DisplayPricePipe),
    forwardRef(() => TooltipDirective),
    MatDialogClose,
  ],
})
export class ManualStoreModalComponent {
  protected buyDisabled = true;

  constructor(protected storeService: StoreService) {
    storeService.storeOpened = true;
    this.storeService.selectedItem = null;
  }

  protected slotClicked(item: Item) {
    if (this.storeService.selectedItem === item) {
      this.storeService.selectedItem = null;
      this.buyDisabled = true;
    } else {
      this.storeService.selectedItem = item;
      if (item.owned && item.owned()) {
        this.buyDisabled = true;
      } else {
        this.buyDisabled = false;
      }
    }
  }
}
