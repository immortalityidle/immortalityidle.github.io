import { Injectable, signal } from '@angular/core';
import { LogService, LogTopic } from './log.service';
import { CharacterService } from '../game-state/character.service';
import { InventoryService, Item } from '../game-state/inventory.service';
import { HomeService, HomeType, Home } from '../game-state/home.service';
import { ItemRepoService } from '../game-state/item-repo.service';
import { MatDialog } from '@angular/material/dialog';
import { ELEMENT_EARTH, ELEMENT_FIRE, ELEMENT_METAL, ELEMENT_WATER, LOOT_TYPE_GEM } from './battle.service';
import { MainLoopService } from './main-loop.service';
import { TitleCasePipe } from '@angular/common';

@Injectable({
  providedIn: 'root',
})
export class StoreService {
  manuals: Item[];
  regularStoreItems: Item[];
  selectedItem: Item | null;
  soulCoreRank = 0;
  meridianRank = 0;
  bloodlineDescription = '';
  bloodLineHomeRequirement: Home = this.homeService.homesList[HomeType.Palace];
  qiCompressionDescription = '';
  qiCompressionCost = Infinity;
  storeOpened = false;
  furnitureIndex = 0;
  qiConsistency = [
    'ethereal',
    'airy',
    'vaporous',
    'watery',
    'creamy',
    'syrupy',
    'honey-thick',
    'semisolid',
    'solid',
    'adamant',
  ];
  bloodLineHomeRequirementDisplay = signal<string>('');

  constructor(
    private logService: LogService,
    private characterService: CharacterService,
    private inventoryService: InventoryService,
    private itemRepoService: ItemRepoService,
    private mainLoopService: MainLoopService,
    private titleCasePipe: TitleCasePipe,
    public homeService: HomeService,
    public dialog: MatDialog
  ) {
    this.selectedItem = null;

    this.manuals = [];

    this.regularStoreItems = [this.itemRepoService.items['rice'], this.itemRepoService.items['meat']];
    let firstCheck = true;
    mainLoopService.longTickSubject.subscribe(() => {
      this.updateStoreItems(firstCheck);
      firstCheck = false;
    });
  }

  updateStoreItems(squelchToasts = false) {
    for (const entryKey in this.inventoryService.soldGoods) {
      const item = this.itemRepoService.items[entryKey];
      if (
        item &&
        this.inventoryService.soldGoods[entryKey] > Math.pow(item.value, 3) * 10 &&
        !this.regularStoreItems.includes(item)
      ) {
        this.regularStoreItems.push(item);
        this.regularStoreItems.sort((a, b) => (a.type + a.subtype).localeCompare(b.type + b.subtype));
        if (!squelchToasts) {
          this.mainLoopService.toast('A new item is available in the shop: ' + this.titleCasePipe.transform(item.name));
        }
      }
    }
  }

  setFurnitureIndex(index: number) {
    this.furnitureIndex = index;
    this.selectedItem = null;
  }

  unlockManual(manual: Item) {
    if (!this.manuals.includes(manual)) {
      this.manuals.push(manual);
    }
  }

  buyManual() {
    if (this.selectedItem) {
      if (this.characterService.checkMoney(this.selectedItem.value)) {
        this.characterService.updateMoney(0 - this.selectedItem.value);
        if (this.selectedItem.type === 'manual' && this.selectedItem.use) {
          // use manuals immediately
          this.selectedItem.use();
        } else {
          this.inventoryService.addItem(this.selectedItem);
        }
      }
    }
  }

  isManualAvailable(): boolean {
    for (const manual of this.manuals) {
      if (manual.owned && !manual.owned()) {
        return true;
      }
    }
    return false;
  }

  buyFurniture(item: Item) {
    let price = item.value;
    if (this.homeService.ownedFurniture.includes(item.id)) {
      price = 0;
    } else if (this.characterService.checkMoney(price)) {
      this.characterService.updateMoney(0 - price);
      this.homeService.ownedFurniture.push(item.id);
    } else {
      // not enough money, bail out
      return;
    }
    // if the item is already in the bedroom, remove it from its old slot
    const currentIndex = this.homeService.bedroomFurniture.findIndex(existingItem => item.id === existingItem?.id);
    if (currentIndex >= 0) {
      this.homeService.setFurniture(null, currentIndex);
    }
    this.homeService.setFurniture(item, this.furnitureIndex);
  }

  updateAscensions() {
    this.soulCoreRank = this.characterService.soulCoreRank();
    this.meridianRank = this.characterService.meridianRank();
    if (this.characterService.bloodlineRank === 0) {
      // Weapons
      this.bloodlineDescription =
        'End your current life, sacrifice all attributes and aptitudes that are not protected by the power of your previous soul core ascensions, and enhance your bloodline. Your weapons equipped on death will become family heirlooms and will be inherited by your future self.';
      this.bloodLineHomeRequirement = this.homeService.homesList[HomeType.Mansion];
    } else if (this.characterService.bloodlineRank === 1) {
      // Armor
      this.bloodlineDescription =
        'End your current life, sacrifice all attributes and aptitudes that are not protected by the power of your previous soul core ascensions, and enhance your bloodline. Your armor and your weapons equipped on death will become family heirlooms and will be inherited by your future self.';
      this.bloodLineHomeRequirement = this.homeService.homesList[HomeType.Palace];
    } else if (this.characterService.bloodlineRank === 2) {
      // Inherit Money
      this.bloodlineDescription =
        "End your current life, sacrifice all attributes and aptitudes that are not protected by the power of your previous soul core ascensions, and enhance your bloodline. Your armor and your weapons equipped on death will become family heirlooms and will be inherited by your future self. You will also inherit some of your past self's money.";
      this.bloodLineHomeRequirement = this.homeService.homesList[HomeType.Castle];
    } else if (this.characterService.bloodlineRank === 3) {
      // Interest
      this.bloodlineDescription =
        "End your current life, sacrifice all attributes and aptitudes that are not protected by the power of your previous soul core ascensions, and enhance your bloodline. Your armor and your weapons equipped on death will become family heirlooms and will be inherited by your future self. You will also inherit your past self's money plus interest.";
      this.bloodLineHomeRequirement = this.homeService.homesList[HomeType.Fortress];
    } else if (this.characterService.bloodlineRank === 4) {
      // Basic Stat Lifespan
      this.bloodlineDescription =
        "End your current life, sacrifice all attributes and aptitudes that are not protected by the power of your previous soul core ascensions, and enhance your bloodline. Your armor and your weapons equipped on death will become family heirlooms and will be inherited by your future self. You will also inherit your past self's money plus interest. Your aptitudes extend your lifespan to a much greater degree.";
      this.bloodLineHomeRequirement = this.homeService.homesList[HomeType.Mountain];
    } else if (this.characterService.bloodlineRank === 5) {
      // Home
      this.bloodlineDescription =
        'End your current life, sacrifice all attributes and aptitudes that are not protected by the power of your previous soul core ascensions, and enhance your bloodline. You will keep your weapons, armor, and money with interest, as well as crafting materials in your workstations.';
      this.bloodLineHomeRequirement = this.homeService.homesList[HomeType.ForbiddenCity];
    } else if (this.characterService.bloodlineRank === 6) {
      // Entourage
      this.bloodlineDescription =
        'End your current life, sacrifice all attributes and aptitudes that are not protected by the power of your previous soul core ascensions, and enhance your bloodline. Your followers will have enhanced bloodlines and will follow you between incarnations. You will keep your weapons, armor, money with interest, and your Empire.';
      this.bloodLineHomeRequirement = this.homeService.homesList[HomeType.Capital];
    } else if (this.characterService.bloodlineRank === 7) {
      // Limit Break
      this.bloodlineDescription =
        'End your current life, sacrifice all attributes and aptitudes that are not protected by the power of your previous soul core ascensions, and enhance your bloodline. Break through the limits of humanity. You will keep your weapons, armor, money with interest, and your Empire.';
      this.bloodLineHomeRequirement = this.homeService.homesList[HomeType.ImperialSeat];
    } else if (this.characterService.bloodlineRank === 8) {
      // Daily Aptitude Increase
      this.bloodlineDescription =
        'End your current life, sacrifice all attributes and aptitudes that are not protected by the power of your previous soul core ascensions, and enhance your bloodline one last time. Finally, you will gain aptitudes every day from your current Attributes, improving constantly. You will keep your weapons, armor, money with interest, and your Empire.';
      this.bloodLineHomeRequirement = this.homeService.homesList[HomeType.Godthrone];
    } else if (this.characterService.bloodlineRank === 9) {
      this.bloodlineDescription =
        "You can't enhance your bloodline any further. Your armor and your weapons equipped on death will become family heirlooms and will be inherited by your future self. You will also inherit your past self's money plus interest. Your aptitudes extend your lifespan to a much greater degree. Your followers also have enhanced bloodlines and will follow you between incarnations. You will keep your Empire, and can break through the limits of humanity. Finally, you will gain aptitudes every day from your current Attributes.";
    }

    if (this.homeService.home) {
      this.bloodLineHomeRequirementDisplay.set(' and a ' + this.bloodLineHomeRequirement.name);
    } else {
      this.bloodLineHomeRequirementDisplay.set('');
    }
    this.qiCompressionDescription =
      'Compress your Qi from its current ' +
      this.qiConsistency[this.characterService.qiCompressionLevel] +
      ' state. This increases the power of Qi-based attacks and has other beneficial effect on abilities that use Qi.';
    this.qiCompressionCost = Math.pow(10, this.characterService.qiCompressionLevel + 3);
  }

  upgradeQiCompression() {
    if (!this.characterService.qiUnlocked) {
      this.logService.log(
        LogTopic.EVENT,
        "You haven't even begun to learn how to manipulate your qi, much less compress it."
      );
      return;
    }
    if (this.characterService.qiCompressionLevel >= 9) {
      this.logService.log(LogTopic.EVENT, "You can't compress your Qi any further.");
      return;
    }
    if (this.characterService.status.qi.max < this.qiCompressionCost) {
      this.logService.log(LogTopic.EVENT, 'You lack the required Qi development to compress your Qi.');
      return;
    }
    this.logService.log(
      LogTopic.STORY,
      'Your ' +
        this.qiConsistency[this.characterService.qiCompressionLevel] +
        ' Qi implodes within you, strengthening and thickening until it has an almost ' +
        this.qiConsistency[this.characterService.qiCompressionLevel + 1] +
        ' consistency. You will have greater power when you use Qi to strengthen your lifespan, infuse your body, or strike foes in battle.' +
        ' It may take more effort to build up your maximum Qi, but you are certain the struggle will be worth it.'
    );

    this.characterService.qiCompressionLevel++;
    this.characterService.status.qi.max = 1;
    this.dialog.closeAll();
  }

  condenseSoulCore() {
    if (this.soulCoreRank >= 9) {
      this.logService.log(LogTopic.EVENT, "You can't condense your soul core any further.");
      return;
    }
    if (this.characterService.getAttributeValue('spirituality') < this.characterService.condenseSoulCoreCost) {
      this.logService.log(LogTopic.EVENT, "You don't have the spirituality required to ascend.");
      return;
    }
    if (!this.gemRequirementsMet(this.soulCoreRank + 12, this.soulCoreRank > 2)) {
      this.logService.log(LogTopic.EVENT, "You don't have the gems required to ascend.");
      return;
    }
    this.characterService.condenseSoulCore();
    this.dialog.closeAll();
  }

  reinforceMeridians() {
    if (this.meridianRank >= 9) {
      this.logService.log(LogTopic.EVENT, "You can't reinforce your meridians any further.");
      return;
    }
    if (this.characterService.getAttributeValue('spirituality') < this.characterService.reinforceMeridiansCost) {
      this.logService.log(LogTopic.EVENT, "You don't have the spirituality required to ascend.");
      return;
    }
    if (!this.gemRequirementsMet(this.meridianRank + 16, this.meridianRank > 2)) {
      this.logService.log(LogTopic.EVENT, "You don't have the gems required to ascend.");
      return;
    }

    this.characterService.reinforceMeridians();
    this.dialog.closeAll();
  }

  upgradeBloodline() {
    if (this.characterService.getAttributeValue('spirituality') < this.characterService.bloodlineCost) {
      this.logService.log(LogTopic.EVENT, "You don't have the spirituality required to ascend.");
      return;
    }
    if (this.characterService.bloodlineRank >= 9) {
      this.logService.log(LogTopic.EVENT, "You can't enhance your bloodline any further.");
      return;
    }
    if (this.homeService.home && this.homeService.home.type < this.bloodLineHomeRequirement.type) {
      this.logService.log(LogTopic.EVENT, "You don't have a powerful enough home to ascend.");
      return;
    }
    this.characterService.upgradeBloodline();
    this.dialog.closeAll();
  }

  gemRequirementsMet(gemLevel: number, allElements: boolean): boolean {
    const minimumGemValue = gemLevel * 10;
    if (allElements) {
      const metalGemStack = this.inventoryService.itemStacks.find(
        itemStack =>
          itemStack.item?.type === LOOT_TYPE_GEM &&
          itemStack.item.subtype === ELEMENT_METAL &&
          itemStack.item.value >= minimumGemValue
      );
      const earthGemStack = this.inventoryService.itemStacks.find(
        itemStack =>
          itemStack.item?.type === LOOT_TYPE_GEM &&
          itemStack.item.subtype === ELEMENT_EARTH &&
          itemStack.item.value >= minimumGemValue
      );
      const waterGemStack = this.inventoryService.itemStacks.find(
        itemStack =>
          itemStack.item?.type === LOOT_TYPE_GEM &&
          itemStack.item.subtype === ELEMENT_WATER &&
          itemStack.item.value >= minimumGemValue
      );
      const fireGemStack = this.inventoryService.itemStacks.find(
        itemStack =>
          itemStack.item?.type === LOOT_TYPE_GEM &&
          itemStack.item.subtype === ELEMENT_FIRE &&
          itemStack.item.value >= minimumGemValue
      );
      const woodGemStack = this.inventoryService.itemStacks.find(
        itemStack =>
          itemStack.item?.type === LOOT_TYPE_GEM &&
          itemStack.item.subtype === 'wood' &&
          itemStack.item.value >= minimumGemValue
      );
      if (
        metalGemStack !== undefined &&
        earthGemStack !== undefined &&
        waterGemStack !== undefined &&
        fireGemStack !== undefined &&
        woodGemStack !== undefined
      ) {
        metalGemStack.quantity--;
        earthGemStack.quantity--;
        waterGemStack.quantity--;
        fireGemStack.quantity--;
        woodGemStack.quantity--;
        return true;
      } else {
        return false;
      }
    } else {
      const gemStack = this.inventoryService.itemStacks.find(
        itemStack => itemStack.item?.type === LOOT_TYPE_GEM && itemStack.item.value >= minimumGemValue
      );
      if (gemStack !== undefined) {
        gemStack.quantity--;
        return true;
      } else {
        return false;
      }
    }
    return false;
  }
}
