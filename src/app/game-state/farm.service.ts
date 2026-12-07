import { Injectable, Injector, signal, WritableSignal } from '@angular/core';
import { MainLoopService } from './main-loop.service';
import { CharacterService } from './character.service';
import { InventoryService } from './inventory.service';
import { ItemRepoService } from './item-repo.service';
import { HellService } from './hell.service';
import { HomeService } from './home.service';
import { CONCEPT_EFFECT_FOOD_YIELD, ContemplationService } from './contemplation.service';
import { LogService, LogTopic } from './log.service';

export interface Field {
  cropName: string;
  cropId: string;
  plots: number;
  yield: number;
  maxPlotYield: number;
  daysToHarvest: number;
  originalDaysToHarvest: number;
  averageYield: number;
  imageFile?: string;
  upkeepCost: number;
}

export interface DisplayField {
  trackField: WritableSignal<string>;
  cropName: WritableSignal<string>;
  plots: WritableSignal<number>;
  yield: WritableSignal<number>;
  daysToHarvest: WritableSignal<number>;
  progressToHarvest: WritableSignal<number>;
  upkeepCost: WritableSignal<number>;
  averageYield: WritableSignal<number>;
  imageFile: WritableSignal<string>;
}

export interface FarmProperties {
  fields: Field[];
  autoFieldLimit: number;
  mostFields: number;
  hellFood: boolean;
  fallowPlots: number;
  unlockedCrops: string[];
  consecutiveHarvests: number;
  secludedDays: number;
  fieldWork: number;
  defaultCropType: string;
  autoStaggerUnlocked: boolean;
  autoStaggerEnabled: boolean;
  autoStaggerLimit: number;
  autoStaggerInterval: number;
}

// TODO: add growing herbs

@Injectable({
  providedIn: 'root',
})
export class FarmService {
  hellService?: HellService;
  autoFieldLimit = 0;
  fields: Field[] = [];
  displayFields: DisplayField[] = [];
  extraFields = 0;
  hellFood = false;
  smoothFarming = false;
  farmedPlots = 0;

  mostFields = 0;
  consecutiveHarvests = 0;
  fallowPlots = 0;
  displayFallowPlots = signal<number>(0);
  displayAddFields = signal<boolean>(false);
  displayFieldsCount = signal<string>('');
  unlockedCrops = ['rice'];
  skipTicks = false;
  conceptMultiplier = 1;
  secludedDays = 0;
  fieldWork = 0;
  autoStaggerUnlocked = false;
  autoStaggerEnabled = false;
  autoStaggerLimit = 1;
  autoStaggerInterval = 7;
  defaultCropType = 'rice';
  intervalHarvests: { [key: string]: number } = {};

  constructor(
    private injector: Injector,
    private characterService: CharacterService,
    private inventoryService: InventoryService,
    private logService: LogService,
    mainLoopService: MainLoopService,
    private homeService: HomeService,
    private itemRepoService: ItemRepoService,
    private contemplationService: ContemplationService
  ) {
    setTimeout(() => (this.hellService = this.injector.get(HellService)));

    mainLoopService.homeTickSubject.subscribe(() => {
      if (this.skipTicks) {
        return;
      }

      this.tick(mainLoopService.totalTicks);
    });

    mainLoopService.longTickSubject.subscribe(() => {
      this.conceptMultiplier = 1;
      const foodIncreasingConcepts = this.contemplationService.concepts.filter(
        concept => concept.effect.includes(CONCEPT_EFFECT_FOOD_YIELD) && concept.progress > 0
      );
      for (const concept of foodIncreasingConcepts) {
        this.conceptMultiplier += Math.log10(10 + concept.progress);
      }

      let totalPlots = this.fallowPlots;
      for (const field of this.fields) {
        totalPlots += field.plots;
      }
      if (totalPlots > this.mostFields) {
        this.mostFields = totalPlots;
      }

      this.displayFallowPlots.set(this.fallowPlots);
      let maxFields = 0;
      if (this.homeService.home) {
        maxFields = this.homeService.home.maxFields;
      }

      if (this.secludedDays > 0) {
        this.ageFields(this.secludedDays);
        this.secludedDays = 0;
      }

      this.displayAddFields.set(this.fields.length < maxFields);
      this.displayFieldsCount.set(this.fields.length + ' of ' + maxFields + ' fields planted');
      while (this.displayFields.length < this.fields.length) {
        this.displayFields.push({
          trackField: signal<string>(''),
          cropName: signal<string>(''),
          plots: signal<number>(0),
          yield: signal<number>(0),
          daysToHarvest: signal<number>(0),
          progressToHarvest: signal<number>(0),
          upkeepCost: signal<number>(0),
          averageYield: signal<number>(0),
          imageFile: signal<string>(''),
        });
      }
      while (this.displayFields.length > this.fields.length) {
        this.displayFields.pop();
      }
      for (let i = 0; i < this.fields.length; i++) {
        this.displayFields[i].trackField.set(
          i + this.fields[i].cropName + this.fields[i].daysToHarvest + this.fields[i].averageYield
        );
        this.displayFields[i].cropName.set(this.fields[i].cropName);
        this.displayFields[i].plots.set(this.fields[i].plots);
        this.displayFields[i].yield.set(this.fields[i].yield);
        this.displayFields[i].daysToHarvest.set(this.fields[i].daysToHarvest);
        this.displayFields[i].progressToHarvest.set(
          (this.fields[i].originalDaysToHarvest - this.fields[i].daysToHarvest) / this.fields[i].originalDaysToHarvest
        );
        this.displayFields[i].upkeepCost.set(this.fields[i].upkeepCost);
        this.displayFields[i].averageYield.set(this.fields[i].averageYield);
        this.displayFields[i].imageFile.set('assets/images/items/' + this.fields[i].imageFile + '.png');
      }
    });

    mainLoopService.reincarnateSubject.subscribe(() => {
      this.reset();
    });
  }

  tick(totalTicks: number) {
    if (this.characterService.dead) {
      return;
    }
    if (this.characterService.inSeclusion()) {
      this.secludedDays++;
      return;
    }
    if (!this.hellService?.inHell() || this.hellFood) {
      let upkeepCosts = 0;
      for (const field of this.fields) {
        upkeepCosts += field.upkeepCost || 0;
      }
      if (this.characterService.checkMoney(upkeepCosts)) {
        this.characterService.updateMoney(0 - upkeepCosts);
        this.ageFields();
      } else {
        this.logService.log(LogTopic.EVENT, "You don't have the funds required for your farms' upkeep.");
      }
    }
    if (this.autoStaggerEnabled && totalTicks % this.autoStaggerInterval === 0) {
      this.intervalHarvests = {};
    }
  }

  getProperties(): FarmProperties {
    return {
      fields: this.fields,
      autoFieldLimit: this.autoFieldLimit,
      mostFields: this.mostFields,
      hellFood: this.hellFood,
      fallowPlots: this.fallowPlots,
      unlockedCrops: this.unlockedCrops,
      consecutiveHarvests: this.consecutiveHarvests,
      secludedDays: this.secludedDays,
      fieldWork: this.fieldWork,
      defaultCropType: this.defaultCropType,
      autoStaggerUnlocked: this.autoStaggerUnlocked,
      autoStaggerEnabled: this.autoStaggerEnabled,
      autoStaggerLimit: this.autoStaggerLimit,
      autoStaggerInterval: this.autoStaggerInterval,
    };
  }

  setProperties(properties: FarmProperties) {
    this.fields = properties.fields;
    this.autoFieldLimit = properties.autoFieldLimit || 0;
    this.mostFields = properties.mostFields || 0;
    this.hellFood = properties.hellFood || false;
    this.fallowPlots = properties.fallowPlots;
    this.unlockedCrops = properties.unlockedCrops;
    this.secludedDays = properties.secludedDays;
    this.fieldWork = properties.fieldWork;
    this.defaultCropType = properties.defaultCropType;
    this.autoStaggerUnlocked = properties.autoStaggerUnlocked;
    this.autoStaggerEnabled = properties.autoStaggerEnabled;
    this.autoStaggerLimit = properties.autoStaggerLimit;
    this.autoStaggerInterval = properties.autoStaggerInterval;

    this.consecutiveHarvests = properties.consecutiveHarvests;
    this.farmedPlots = 0;
    for (const field of this.fields) {
      this.farmedPlots += field.plots;
    }
  }

  reset() {
    if (this.homeService.keepHome) {
      for (const field of this.fields) {
        field.averageYield = 0;
        field.yield = 0;
        field.daysToHarvest = field.originalDaysToHarvest;
      }
    } else {
      this.fields = [];
      this.extraFields = 0;
      this.farmedPlots = 0;
    }
  }

  changeCrop(fieldIndex: number) {
    let cropIndex = this.unlockedCrops.indexOf(this.fields[fieldIndex].cropName);
    cropIndex++;
    if (cropIndex >= this.unlockedCrops.length) {
      cropIndex = 0;
    }
    let cropItem = this.inventoryService.farmFoodList.find(entry => entry.name === this.unlockedCrops[cropIndex]);
    if (!cropItem) {
      cropItem = this.itemRepoService.items[this.unlockedCrops[cropIndex]];
    }
    if (!cropItem) {
      // couldn't find the crop, bail out
      return;
    }

    this.fields[fieldIndex].cropName = cropItem.name;
    this.fields[fieldIndex].cropId = cropItem.id;
    this.fields[fieldIndex].yield = 0;
    this.fields[fieldIndex].maxPlotYield = Math.ceil(200 / cropItem.value);
    this.fields[fieldIndex].daysToHarvest = 180 + cropItem.value;
    this.fields[fieldIndex].originalDaysToHarvest = 180 + cropItem.value;
    this.fields[fieldIndex].averageYield = 0;
    this.fields[fieldIndex].imageFile = cropItem.imageFile;
  }

  changeDefaultCrop() {
    let cropIndex = this.unlockedCrops.indexOf(this.defaultCropType);
    cropIndex++;
    if (cropIndex >= this.unlockedCrops.length) {
      cropIndex = 0;
    }
    let defaultCropItem = this.inventoryService.farmFoodList.find(
      entry => entry.name === this.unlockedCrops[cropIndex]
    );
    if (!defaultCropItem) {
      defaultCropItem = this.itemRepoService.items[this.unlockedCrops[cropIndex]];
    }
    if (!defaultCropItem) {
      // couldn't find the crop, bail out
      this.defaultCropType = 'rice';
    } else {
      this.defaultCropType = defaultCropItem.name;
    }
  }

  /**
   *
   * @param quantity -1 for all
   */
  plowPlot(quantity = 1) {
    if (quantity < 0) {
      quantity = this.homeService.land;
    }
    if (quantity > this.homeService.land) {
      quantity = this.homeService.land;
    }
    this.fallowPlots += quantity;
    this.homeService.land -= quantity;
  }

  clearPlot(quantity = 1) {
    if (quantity < 0) {
      quantity = this.fallowPlots;
    }
    if (quantity > this.fallowPlots) {
      quantity = this.fallowPlots;
    }
    this.fallowPlots -= quantity;
    this.homeService.land += quantity;
  }

  addField() {
    let maxFields = 0;
    if (this.homeService.home) {
      maxFields = this.homeService.home.maxFields;
    }

    if (this.fields.length >= maxFields) {
      return;
    }
    let cropItem = this.inventoryService.farmFoodList.find(item => item.name === this.defaultCropType);
    if (!cropItem) {
      cropItem = this.itemRepoService.items[this.defaultCropType];
    }
    if (!cropItem) {
      cropItem = this.inventoryService.farmFoodList[0];
    }

    this.fields.push({
      cropName: cropItem.name,
      cropId: cropItem.id,
      plots: 0,
      yield: 0,
      maxPlotYield: Math.ceil(200 / cropItem.value),
      daysToHarvest: 180 + cropItem.value,
      originalDaysToHarvest: 180 + cropItem.value,
      averageYield: 0,
      imageFile: cropItem.imageFile,
      upkeepCost: 0,
    });
  }

  removeField(fieldIndex: number) {
    this.unassignPlots(fieldIndex);
    this.fields.splice(fieldIndex, 1);
  }

  workFields(workValue: number) {
    this.fieldWork += workValue;
  }

  assignFallowPlots(fieldIndex: number, quantity: number = 1) {
    if (quantity > this.fallowPlots) {
      quantity = this.fallowPlots;
    }
    this.fields[fieldIndex].plots += quantity;
    this.farmedPlots += quantity;
    this.fallowPlots -= quantity;
    this.updateFieldUpkeep(fieldIndex);
  }

  setAllFieldsSize(size: number) {
    for (const field of this.fields) {
      // free up extra plots first
      if (field.plots > size) {
        const diff = field.plots - size;
        field.plots -= diff;
        this.fallowPlots += diff;
      }
    }
    for (let i = 0; i < this.fields.length; i++) {
      // then add plots as needed/available
      const field = this.fields[i];
      let diff = size - field.plots;
      if (diff > 0) {
        if (diff > this.fallowPlots) {
          diff = this.fallowPlots;
        }
        field.plots += diff;
        this.fallowPlots -= diff;
      }
      this.updateFieldUpkeep(i);
    }
  }

  /**
   *
   * @param quantity -1 for all
   */
  unassignPlots(fieldIndex: number, quantity: number = -1) {
    if (quantity < 0 || quantity > this.fields[fieldIndex].plots) {
      quantity = this.fields[fieldIndex].plots;
    }
    this.fields[fieldIndex].plots -= quantity;
    this.farmedPlots -= quantity;
    this.fallowPlots += quantity;
    this.updateFieldUpkeep(fieldIndex);
  }

  ageFields(days = 1) {
    let totalYield = 0;
    let harvested = false;

    for (const field of this.fields) {
      const workValue = this.fieldWork;
      let fieldYield = 0;
      if (field.plots > 0) {
        const fieldDays = days + (field.originalDaysToHarvest - field.daysToHarvest);
        let harvests = Math.floor(fieldDays / field.originalDaysToHarvest);
        const remainder = fieldDays % field.originalDaysToHarvest;
        field.daysToHarvest = field.originalDaysToHarvest - remainder;
        if (harvests > 0) {
          if (
            days === 1 && // only perform autostaggering outside of seclusion
            this.autoStaggerEnabled &&
            (this.intervalHarvests[field.cropName] || 0) >= this.autoStaggerLimit
          ) {
            harvests = 0;
            field.daysToHarvest = 0;
          } else {
            fieldYield = field.yield + workValue * field.plots;
            if (fieldYield > field.maxPlotYield * field.plots * harvests) {
              fieldYield = field.maxPlotYield * field.plots * harvests;
              // carry over leftover work to the next harvest
              field.yield = Math.min(
                fieldYield - field.maxPlotYield * field.plots * harvests,
                field.maxPlotYield * field.plots
              );
            } else {
              field.yield = 0;
            }
            fieldYield *= this.conceptMultiplier;
            totalYield += fieldYield;
            this.inventoryService.addItem(this.itemRepoService.items[field.cropId], fieldYield);
            harvested = true;
            this.intervalHarvests[field.cropName] = (this.intervalHarvests[field.cropName] || 0) + harvests;
          }
        } else if (field.daysToHarvest > 0) {
          field.yield += workValue * field.plots;
          if (field.yield > field.maxPlotYield * field.plots) {
            field.yield = field.maxPlotYield * field.plots;
          }
        }
      }
      if (days === 1) {
        field.averageYield = (field.averageYield * 364 + fieldYield) / 365;
        if (this.smoothFarming && !harvested && field.plots > 0 && field.averageYield > 0.25) {
          // smooth farming bonus crops on a day when no crops are harvested
          const smoothFarmingYield = Math.floor(field.averageYield) || 1;
          totalYield += smoothFarmingYield;
          this.inventoryService.addItem(this.itemRepoService.items[field.cropId], smoothFarmingYield);
        }
      }
    }
    this.fieldWork = 0;
    if (totalYield > 0 && days === 1) {
      this.consecutiveHarvests++;
      if (this.consecutiveHarvests >= 30) {
        this.smoothFarming = true;
      }
    } else {
      this.consecutiveHarvests = 0;
    }
  }

  unlockCrop(cropName: string) {
    if (!this.unlockedCrops.includes(cropName)) {
      this.unlockedCrops.push(cropName);
    }
  }

  updateFieldUpkeep(index: number) {
    if (!this.homeService.home) {
      return;
    }
    const field = this.fields[index];
    let upkeep = 0;
    let fieldCostThreshold = this.homeService.home.fieldCostScaling;
    if (field.plots > fieldCostThreshold) {
      upkeep += field.plots - fieldCostThreshold;
    }
    fieldCostThreshold *= 10;
    if (field.plots > fieldCostThreshold) {
      upkeep += Math.pow(field.plots - fieldCostThreshold, 2);
    }
    fieldCostThreshold *= 10;
    if (field.plots > fieldCostThreshold) {
      upkeep += Math.pow(field.plots - fieldCostThreshold, 3);
    }
    fieldCostThreshold *= 5;
    if (field.plots > fieldCostThreshold) {
      upkeep += Math.pow(1.7, field.plots - fieldCostThreshold);
    }
    field.upkeepCost = upkeep;
  }

  getTotalFarmLand(): number {
    let totalLand = 0;
    for (const field of this.fields) {
      totalLand += field.plots;
    }
    return totalLand;
  }
}
