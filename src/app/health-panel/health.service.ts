import { inject, Injectable } from '@angular/core';
import { MainLoopService } from '../game-state/main-loop.service';
import { CharacterService } from '../game-state/character.service';

@Injectable({
  providedIn: 'root',
})
export class HealthService {
  private mainLoopService = inject(MainLoopService);
  private characterService = inject(CharacterService);

  yinColor = '#000000';
  yangColor = '#ffffff';
  balanceString = 'perfect';
  flashHealth = false;
  flashStamina = false;
  flashQi = false;
  flashNutrition = false;
  moneyUpdates: number[] = [];
  popupCounter = 0;

  constructor() {
    this.mainLoopService.longTickSubject.subscribe(() => {
      this.flashHealth = this.characterService.statusToFlash.includes('health');
      this.flashStamina = this.characterService.statusToFlash.includes('stamina');
      this.flashQi = this.characterService.statusToFlash.includes('qi');
      this.flashNutrition = this.characterService.statusToFlash.includes('nutrition');
      this.characterService.statusToFlash = [];
      if (this.popupCounter < 1) {
        this.popupCounter++;
        return;
      }
      this.popupCounter = 0;
      if (this.characterService.moneyUpdates !== 0) {
        if (!this.moneyUpdates.includes(this.characterService.moneyUpdates)) {
          this.moneyUpdates.push(this.characterService.moneyUpdates);
        }
        this.characterService.moneyUpdates = 0;
      }
      this.updateYinYang();
    });
  }

  private updateYinYang() {
    let yang = this.characterService.yang;
    let yin = this.characterService.yin;
    if (yin < 1) {
      yin = 1;
    }
    if (yang < 1) {
      yang = 1;
    }
    if (yang >= yin) {
      this.yangColor = '#ffffff';
      const val = 255 - Math.round((yin / yang) * 255);
      let valstr = val.toString(16);
      if (valstr.length === 1) {
        valstr = '0' + valstr;
      }
      this.yinColor = '#' + valstr + valstr + valstr;
    } else {
      this.yinColor = '#000000';
      const val = Math.round((yang / yin) * 255);
      let valstr = val.toString(16);
      if (valstr.length === 1) {
        valstr = '0' + valstr;
      }
      this.yangColor = '#' + valstr + valstr + valstr;
    }
    const balanceValues = [
      'perfect',
      'exceptional',
      'excellent',
      'good',
      'fair',
      'poor',
      'terrible',
      'abysmal',
      'non-existent',
    ];
    const difference = Math.max((Math.abs(yang - yin) / ((yang + yin) / 2)) * 10000, 1);
    const differenceIndex = Math.min(Math.floor(Math.log(difference) / Math.log(5)), balanceValues.length - 1);
    this.balanceString = balanceValues[differenceIndex];
  }
}
