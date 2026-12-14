import { inject, Injectable, Injector } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { TextPanelComponent } from '../text-panel/text-panel.component';
import { CharacterService, StatusType } from '../game-state/character.service';
import { ActivityService } from '../game-state/activity.service';
import { Activity } from '../game-state/activity';
import { BattleService } from '../game-state/battle.service';
import { LogService, LogTopic } from '../game-state/log.service';
import { MainLoopService } from '../game-state/main-loop.service';
import { BigNumberPipe, DisplayPricePipe } from '../pipes';
import { AppService } from '../app.service';

@Injectable({
  providedIn: 'root',
})
export class ActivityPanelService {
  private readonly appService = inject(AppService);
  private activityService = inject(ActivityService);
  private battleService = inject(BattleService);
  private dialog = inject(MatDialog);
  private characterService = inject(CharacterService);
  private logService = inject(LogService);
  private mainLoopService = inject(MainLoopService);
  private bigNumberPipe: BigNumberPipe;
  private displayPrice: DisplayPricePipe;

  constructor(private injector: Injector) {
    this.bigNumberPipe = this.injector.get(BigNumberPipe);
    this.displayPrice = this.injector.get(DisplayPricePipe);
  }

  public doActivity(activity: Activity) {
    if (this.battleService.enemies.length > 0) {
      // in a battle, bail out
      return;
    }
    if (!activity.unlocked) {
      // activity is locked, bail out
      return;
    }
    if (!this.activityService.meetsRequirements(activity)) {
      this.logService.log(LogTopic.EVENT, activity.name[activity.level] + ' is unavailable now.');
      return;
    }
    const failedStatus = this.activityService.checkResourceUse(activity);
    if (failedStatus !== '') {
      this.characterService.flashStatus(failedStatus);
      this.logService.log(
        LogTopic.EVENT,
        "You don't meet the requirements to do " + activity.name[activity.level] + ' right now.'
      );
      return;
    }

    this.activityService.immediateActivity = activity;
    this.mainLoopService.tick();
    this.activityService.immediateActivity = null;
  }

  public showActivity(event: MouseEvent, activity: Activity) {
    event.stopPropagation();
    let bodyString = activity.description[activity.level] + '\n\n' + activity.consequenceDescription[activity.level];
    const resourceUse = activity.resourceUse[activity.level];
    for (const key in resourceUse) {
      let value = resourceUse[key as StatusType] || 0;
      if (key === 'qi' && this.characterService.qiCompressionLevel > 0) {
        value /= this.characterService.qiCompressionLevel + 1;
      }
      bodyString += '\nUses ' + this.bigNumberPipe.transform(value) + ' ' + key + '.';
    }
    if (activity.moneyCost[activity.level] !== 0) {
      bodyString += '\n\nCosts ' + this.displayPrice.transform(activity.moneyCost[activity.level]) + ' taels.';
    }
    bodyString += this.activityService.getYinYangDescription(activity.yinYangEffect[activity.level]);
    if (activity.projectionOnly) {
      bodyString +=
        '\n\nThis activity can only be performed by a spiritual projection of yourself back in the mortal realm.';
    }

    const dialogProperties = {
      titleText: activity.name[activity.level],
      bodyTextArray: [bodyString],
      imageFiles: [''],
    };
    if (activity.imageBaseName) {
      dialogProperties.imageFiles = ['assets/images/activities/' + activity.imageBaseName + activity.level + '.png'];
    }
    this.dialog.open(TextPanelComponent, {
      width: this.appService.isMobile() ? '100vw' : '400px',
      maxWidth: this.appService.isMobile() ? '100vw' : '400px',
      maxHeight: '100vh',
      data: dialogProperties,
      autoFocus: false,
    });
  }
}
