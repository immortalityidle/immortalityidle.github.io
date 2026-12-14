import { inject, Injectable, Injector, signal, WritableSignal } from '@angular/core';
import {
  BattleService,
  EFFECT_CORRUPTION,
  EFFECT_DARKLIGHT,
  ELEMENT_EARTH,
  ELEMENT_FIRE,
  ELEMENT_METAL,
  ELEMENT_WATER,
  ELEMENT_WOOD,
  ENERGY_SPIRIT,
  LOOT_TYPE_GEM,
  TECHNIQUE_REFINEMENT_POWER,
} from './battle.service';
import { AttributeType, CharacterAttribute, CharacterService, StatusType } from '../game-state/character.service';
import {
  HomeService,
  HomeType,
  WORKSTATION_GEM_EXTRACTOR,
  WORKSTATION_TRAINING_CHAMBER,
} from '../game-state/home.service';
import { Equipment, InventoryService } from '../game-state/inventory.service';
import { ITEM_TYPE_METAL, ItemRepoService } from '../game-state/item-repo.service';
import { LogService, LogTopic } from './log.service';
import { MainLoopService } from './main-loop.service';
import { ImpossibleTaskService, ImpossibleTaskType } from './impossibleTask.service';
import { FOLLOWER_TYPE_TECHNIQUE_MASTER, FollowersService } from './followers.service';
import { HellService } from './hell.service';
import { FarmService } from './farm.service';
import { LocationService, LocationType, Realm } from './location.service';
import { BigNumberPipe, CamelToTitlePipe } from '../pipes';
import {
  CONCEPT_CREATION,
  CONCEPT_DIVINITY,
  CONCEPT_EARTH,
  CONCEPT_EFFECT_CREATION,
  CONCEPT_FIRE,
  CONCEPT_METAL,
  CONCEPT_NATURE,
  CONCEPT_TIDES,
  CONCEPT_WATER,
  CONCEPT_WOOD,
  ContemplationService,
} from './contemplation.service';
import {
  GOD_APHRODITE,
  GOD_APOLLO,
  GOD_ARTEMIS,
  GOD_ATHENA,
  GOD_DEMETER,
  GOD_DIONYSUS,
  GOD_HADES,
  GOD_HEPHAESTUS,
  GOD_HERA,
  GOD_HERMES,
  GOD_POSEIDON,
  GOD_ZEUS,
  PantheonService,
} from './pantheon.service';
import {
  Activity,
  ActivityLoopEntry,
  ActivityType,
  LoopChangeTrigger,
  SavedActivityLoop,
  YinYangEffect,
} from './activity';
import { AvatarModalComponent } from '../avatar-modal/avatar-modal.component';
import { MatDialog } from '@angular/material/dialog';
import { AppService } from '../app.service';

export interface ActivityProperties {
  autoRestart: boolean;
  pauseOnDeath: boolean;
  pauseBeforeDeath: boolean;
  activityLoop: ActivityLoopEntry[];
  unlockedActivities: ActivityType[];
  discoveredActivities: ActivityType[];
  openApprenticeships: number;
  spiritActivity: ActivityType | null;
  completedApprenticeships: ActivityType[];
  currentApprenticeship: ActivityType | undefined;
  savedActivityLoops: SavedActivityLoop[];
  loopChangeTriggers: LoopChangeTrigger[];
  triggerIndex: number;
  autoPauseUnlocked: boolean;
  autoRestUnlocked: boolean;
  pauseOnImpossibleFail: boolean;
  totalExhaustedDays: number;
  purifyGemsUnlocked: boolean;
  lifeActivities: { [key in ActivityType]?: number };
  familySpecialty: ActivityType | null;
  miningCounter: number;
  huntingCounter: number;
  fishingCounter: number;
  tauntCounter: number;
  recruitingCounter: number;
  petRecruitingCounter: number;
  coreCultivationCounter: number;
  researchWindCounter: number;
  pillMoldCounter: number;
  pillBoxCounter: number;
  pillPouchCounter: number;
  beforeDeathPauseUsed: boolean;
  oddJobDays: number;
  beggingDays: number;
  incomeMultiplier: number;
  hiddenActivities: ActivityType[];
  activityOptionsUnlocked: boolean;
  openPortals: ActivityType[];
  hideLockedActivities: boolean;
  forbiddenActivities: ActivityType[];
  unpaidActivities: ActivityType[];
  ignoreRequirements: { [key in ActivityType]?: string[] };
}

export interface DisplayActivity {
  trackField: WritableSignal<string>;
  name: WritableSignal<string>;
  displayed: WritableSignal<boolean>;
  projectionOnly: WritableSignal<boolean>;
  locked: WritableSignal<boolean>;
  activityType: WritableSignal<ActivityType>;
  tooltip: WritableSignal<string>;
  scheduleTooltip: WritableSignal<string>;
  apprenticeshipRequired: WritableSignal<boolean>;
  familySpecialty: WritableSignal<boolean>;
  displayLastIncome: WritableSignal<boolean>;
  lastIncomeString: WritableSignal<string>;
  hidden: WritableSignal<boolean>;
  nextRank: WritableSignal<string>;
  activity: Activity;
}

@Injectable({
  providedIn: 'root',
})
export class ActivityService {
  private readonly appService = inject(AppService);
  private dialog = inject(MatDialog);
  camelToTitle = new CamelToTitlePipe();
  bigNumberPipe: BigNumberPipe;
  activityLoop: ActivityLoopEntry[] = [];
  savedActivityLoops: SavedActivityLoop[] = [];
  loopChangeTriggers: LoopChangeTrigger[] = [];
  triggerIndex = 0;
  spiritActivity: ActivityType | null = null;
  autoRestart = false;
  autoPauseUnlocked = false;
  pauseOnImpossibleFail = true;
  pauseOnDeath = true;
  pauseBeforeDeath = false;
  beforeDeathPauseUsed = false;
  activities: Activity[];
  displayActivities: DisplayActivity[] = [];
  portals: Activity[];
  openApprenticeships = 1;
  oddJobDays = 0;
  beggingDays = 0;
  completedApprenticeships: ActivityType[] = [];
  currentIndex = 0;
  displayCurrentIndex = signal<number>(0);
  currentTickCount = 0;
  displayCurrentTickCount = signal<number>(0);
  exhaustionDays = 0;
  currentLoopEntry?: ActivityLoopEntry = undefined;
  currentApprenticeship: ActivityType | undefined = undefined;
  activityDeath = false; // Simpler to just check a flag for the achievement.
  autoRestUnlocked = false;
  totalExhaustedDays = 0;
  spiritActivityProgress = false;
  purifyGemsUnlocked = false;
  immediateActivity: Activity | null = null;
  lifeActivities: { [key in ActivityType]?: number } = {};
  familySpecialty: ActivityType | null = null;
  supportedSpecialties = [
    ActivityType.Begging,
    ActivityType.Cooking,
    ActivityType.Blacksmithing,
    ActivityType.Alchemy,
    ActivityType.Woodworking,
    ActivityType.Leatherworking,
  ];
  tauntCounter = 0;
  pillMoldCounter = 0;
  pillBoxCounter = 0;
  pillPouchCounter = 0;
  researchWindCounter = 0;
  miningCounter = 0;
  huntingCounter = 0;
  fishingCounter = 0;
  recruitingCounter = 0;
  petRecruitingCounter = 0;
  coreCultivationCounter = 0;
  locationService?: LocationService;
  hellService?: HellService;
  currentRealmDisplay = signal<string>(Realm.MortalRealm);
  incomeMultiplier = 1;
  hiddenActivities: ActivityType[] = [];
  activityOptionsUnlocked = signal<boolean>(false);
  displayedActivitiesCount = 0;
  hideLockedActivities = signal<boolean>(false);
  spiritActivityDisabled = signal<boolean>(false);
  forbiddenActivities: ActivityType[] = [];
  unpaidActivities: ActivityType[] = []; // note that this needs to be handled specifically for every activity that uses it
  skipTicks = false;
  natureMultiplier = 0;
  ignoreRequirements: { [key in ActivityType]?: string[] } = {};

  constructor(
    private injector: Injector,
    private characterService: CharacterService,
    private inventoryService: InventoryService,
    public homeService: HomeService,
    public farmService: FarmService,
    private mainLoopService: MainLoopService,
    private itemRepoService: ItemRepoService,
    private battleService: BattleService,
    private logService: LogService,
    private followerService: FollowersService,
    private impossibleTaskService: ImpossibleTaskService,
    private contemplationService: ContemplationService,
    private pantheonService: PantheonService
  ) {
    this.bigNumberPipe = this.injector.get(BigNumberPipe);
    this.activities = [
      this.DeliverMessages,
      this.ProvideWine,
      this.MoonlightTracking,
      this.SpaDay,
      this.CraftWithHephaestus,
      this.PullTheSun,
      this.ForgeDivineChains,
      this.SearchForPersephone,
      this.BoardGames,
      this.HuntTyphon,
      this.FishingWithPoseidon,
      this.SpeakWithDemeter,
      this.OfferDemeterWealth,
      this.MineDarklightGems,
      this.PrepareFeast,

      this.BurnMoney,
      this.HonorAncestors,
      this.Rehabilitation,
      this.CopperMining,
      this.ForgeHammer,
      this.ClimbMountain,
      this.AttackClimbers,
      this.MeltMountain,
      this.HealAnimals,
      this.LiftBoulder,
      this.SearchForExit,
      this.TeachTheWay,
      this.Interrogate,
      this.RecoverTreasure,
      this.ReplaceTreasure,
      this.EndureTheMill,
      this.FreezeMountain,
      this.ExamineContracts,
      this.HellSwim,
      this.hellRecruiting,

      this.ContemplateFire,
      this.ContemplateEarth,
      this.ContemplateWater,
      this.ContemplateMetal,
      this.ContemplateWood,

      this.Swim,
      this.ForgeChains,
      this.AttachChains,
      this.MakeBrick,
      this.MakeMortar,
      this.MakeScaffold,
      this.BuildTower,
      this.ResearchWind,
      this.TameWinds,
      this.LearnToFly,
      this.OfferDragonFood,
      this.OfferDragonWealth,
      this.TalkToDragon,
      this.GatherArmies,
      this.ConquerTheNation,
      this.MoveStars,
      this.Resting,
      this.Begging,
      this.Cooking,
      this.Blacksmithing,
      this.Woodworking,
      this.Leatherworking,
      this.Alchemy,
      this.Merchant,
      this.FormationCreation,
      this.Plowing,
      this.Clearing,
      this.Farming,
      this.Mining,
      this.Smelting,
      this.ChopWood,
      this.Hunting,
      this.Fishing,
      this.GatherHerbs,
      this.Taunting,
      this.Burning,
      this.OddJobs,
      this.BodyCultivation,
      this.MindCultivation,
      this.BalanceChi,
      this.CoreCultivation,
      this.InfuseEquipment,
      this.InfuseBody,
      this.ExtendLife,
      this.SoulCultivation,
      this.SynthesizingGems,
      this.PurifyGems,
      this.ExtractGems,
      this.Recruiting,
      this.TrainingFollowers,
      this.PetRecruiting,
      this.PetTraining,
      this.CombatTraining,
      this.RefineTechniques,
      this.ManipulateEnergy,
      this.UpgradeMenagerie,
    ];
    this.portals = [];
    setTimeout(() => (this.locationService = this.injector.get(LocationService)));
    setTimeout(() => (this.hellService = this.injector.get(HellService)));
    setTimeout(() => this.updateDisplayValues());

    mainLoopService.reincarnateSubject.subscribe(() => {
      this.reset();
    });

    mainLoopService.longTickSubject.subscribe(() => {
      this.checkRequirements();
      this.upgradeActivities();
      this.updateDisplayValues();
      this.updatePortals();

      const natureConcept = this.contemplationService.getConcept(CONCEPT_NATURE);
      if ((natureConcept?.progress || 0) > 0) {
        this.natureMultiplier = 1 + Math.log10(this.contemplationService.getConcept(CONCEPT_NATURE)?.progress || 0);
      } else {
        this.natureMultiplier = 0;
      }
    });

    mainLoopService.activityTickSubject.subscribe(() => {
      if (this.skipTicks) {
        return;
      }
      if (this.activityLoop.length === 0 && !this.immediateActivity) {
        this.mainLoopService.togglePause(true);
        return;
      }
      if (this.characterService.dead) {
        return;
      }
      if (
        this.pauseBeforeDeath &&
        !this.beforeDeathPauseUsed &&
        this.characterService.age >= this.characterService.lifespan - 1 &&
        !this.characterService.immortal()
      ) {
        this.logService.log(LogTopic.EVENT, 'The end of your natural life is imminent. Game paused.');
        this.mainLoopService.togglePause(true);
        this.beforeDeathPauseUsed = true;
        this.mainLoopService.autopauseTriggered = true;
        return;
      }
      if (this.exhaustionDays > 0) {
        this.totalExhaustedDays++;
        this.exhaustionDays--;
        if (this.immediateActivity) {
          this.logService.log(
            LogTopic.EVENT,
            'You were too exhausted to do ' +
              this.immediateActivity.name[this.immediateActivity.level] +
              ' today, but you are getting better.'
          );
        }
        return;
      }
      if (this.immediateActivity) {
        let activity = this.immediateActivity;
        if (this.autoRestUnlocked && this.checkResourceUse(activity) !== '') {
          // we can't do the activity because of resources, so rest instead
          activity = this.Resting;
        }
        this.lifeActivities[activity.activityType] = (this.lifeActivities[activity.activityType] || 0) + 1;
        activity.consequence[activity.level]();
        this.homeService.triggerWorkstations(activity.activityType);
        this.checkExhaustion();
        this.checkQiOveruse();
        // check for activity death
        this.activityDeath = false;
        if (this.characterService.status.health.value <= 0) {
          this.activityDeath = true;
        }
        this.handleSpiritActivity();
        return;
      }

      this.checkTriggers();

      // TODO: at high tick speeds, don't call the consequences here, instead figure out a set of counters, then do the consequences as a batch

      if (this.currentIndex < this.activityLoop.length) {
        this.currentLoopEntry = this.activityLoop[this.currentIndex];
        let activity = this.getActivityByType(this.currentLoopEntry.activity);
        // check if our current activity is zero-day
        if (
          activity === null ||
          this.currentLoopEntry.disabled ||
          this.currentLoopEntry.userDisabled ||
          this.currentLoopEntry.repeatTimes === 0
        ) {
          // don't do the activity, instead see if there's a next one we can switch to
          let index = 0;
          if (this.currentIndex < this.activityLoop.length - 1) {
            index = this.currentIndex + 1;
          }
          while (
            index !== this.currentIndex &&
            (this.activityLoop[index].repeatTimes === 0 ||
              this.activityLoop[index].disabled ||
              this.activityLoop[index].userDisabled ||
              this.getActivityByType(this.activityLoop[index].activity) === null)
          ) {
            index++;
            if (index >= this.activityLoop.length) {
              index = 0;
            }
          }
          if (index === this.currentIndex) {
            // we looped all the way around without getting any non-zero repeatTimes, pause the game and bail out
            this.mainLoopService.togglePause(true);
            return;
          } else {
            //switch to the found non-zero activity and restart the ticks for it
            this.currentIndex = index;
            this.currentLoopEntry = this.activityLoop[this.currentIndex];
            activity = this.getActivityByType(this.currentLoopEntry.activity);
            this.currentTickCount = 0;
          }
        }
        if (activity) {
          // this should always be true at this point
          const resourceRequired = this.checkResourceUse(activity);
          if (this.autoRestUnlocked && resourceRequired !== '') {
            this.logService.log(
              LogTopic.EVENT,
              "You don't have enough " +
                resourceRequired +
                ' to do ' +
                activity.name[activity.level] +
                ' so you spend the day recovering instead.'
            );
            activity = this.Resting;
          }
          this.lifeActivities[activity.activityType] = (this.lifeActivities[activity.activityType] || 0) + 1;
          activity.consequence[activity.level]();
          this.homeService.triggerWorkstations(activity.activityType);
        } else {
          console.log('Invalid activity, skipping activity for the day');
        }
        this.checkExhaustion();
        this.checkQiOveruse();
        // check for activity death
        this.activityDeath = false;
        if (this.characterService.status.health.value <= 0) {
          this.activityDeath = true;
        }
        this.currentTickCount++;
        if (this.currentTickCount >= this.currentLoopEntry.repeatTimes) {
          // hit the end of the current activity repeats, move on to the next
          this.currentTickCount = 0;
          this.currentIndex++;
          if (this.currentIndex >= this.activityLoop.length) {
            this.currentIndex = 0;
          }
          // skip to the next real available activity
          const startingIndex = this.currentIndex;
          while (
            this.activityLoop[this.currentIndex].repeatTimes === 0 ||
            this.activityLoop[this.currentIndex].disabled ||
            this.activityLoop[this.currentIndex].userDisabled ||
            this.getActivityByType(this.activityLoop[this.currentIndex].activity) === null
          ) {
            this.currentIndex++;
            if (this.currentIndex >= this.activityLoop.length) {
              this.currentIndex = 0;
            }
            if (
              this.currentIndex === startingIndex &&
              (this.activityLoop[this.currentIndex].repeatTimes === 0 ||
                this.activityLoop[this.currentIndex].disabled ||
                this.activityLoop[this.currentIndex].userDisabled ||
                this.getActivityByType(this.activityLoop[this.currentIndex].activity) === null)
            ) {
              // we looped all the way around without getting any valid activities, pause the game and bail out
              this.mainLoopService.togglePause(true);
              return;
            }
          }
        }
      } else {
        // make sure that we reset the current index if activities get removed so that we're past the end of the list
        this.currentIndex = 0;
      }
      this.handleSpiritActivity();
    });
  }

  updatePortals() {
    if (this.hellService?.inHell()) {
      // let hell manage its own portals
      return;
    }
    if (this.locationService?.currentRealm === Realm.MortalRealm) {
      if (this.hellService?.hellUnlocked()) {
        this.portals = [this.returnToHell];
        if (this.characterService.god()) {
          this.portals.push(this.PortalToDivineRealm);
        }
      }
    } else if (this.locationService?.currentRealm === Realm.DivineRealm) {
      this.portals = [
        this.PortalToMortalRealm,
        this.PortalToFireRealm,
        this.PortalToEarthRealm,
        this.PortalToWaterRealm,
        this.PortalToMetalRealm,
        this.PortalToWoodRealm,
      ];
      const spaceConcept = this.contemplationService.getConcept(CONCEPT_DIVINITY);
      if (spaceConcept && spaceConcept.progress > 0) {
        this.portals.push(this.PortalToPhilosopherStates);
      }
      if (this.pantheonService.getGod(GOD_HERMES)!.timesDefeated() > 0) {
        this.portals.push(this.AvatarPortal);
      }
    } else if (
      this.locationService?.currentRealm === Realm.RealmOfFire ||
      this.locationService?.currentRealm === Realm.RealmOfWater ||
      this.locationService?.currentRealm === Realm.RealmOfEarth ||
      this.locationService?.currentRealm === Realm.RealmOfMetal ||
      this.locationService?.currentRealm === Realm.RealmOfWood ||
      this.locationService?.currentRealm === Realm.PhilosopherStates
    ) {
      this.portals = [this.PortalToDivineRealm];
    }
    if (this.ReturnToGodhoodPortal.unlocked && !this.portals.includes(this.ReturnToGodhoodPortal)) {
      this.portals.push(this.ReturnToGodhoodPortal);
    }
  }

  updateDisplayValues() {
    this.displayCurrentIndex.set(this.currentIndex);
    this.displayCurrentTickCount.set(this.currentTickCount);
    this.currentRealmDisplay.set(this.locationService!.currentRealm);
    this.displayedActivitiesCount = 0;
    for (let i = 0; i < this.activities.length; i++) {
      const activity = this.activities[i];
      if (this.displayActivities.length <= i) {
        this.displayActivities.push({
          trackField: signal<string>(''),
          name: signal<string>(''),
          displayed: signal<boolean>(false),
          projectionOnly: signal<boolean>(false),
          locked: signal<boolean>(false),
          activityType: signal(activity.activityType),
          tooltip: signal<string>(''),
          scheduleTooltip: signal<string>(''),
          apprenticeshipRequired: signal<boolean>(false),
          familySpecialty: signal<boolean>(false),
          displayLastIncome: signal<boolean>(false),
          lastIncomeString: signal<string>(''),
          activity: activity,
          hidden: signal<boolean>(false),
          nextRank: signal<string>(''),
        });
      }
      const displayActivity = this.displayActivities[i];
      displayActivity.trackField.set(
        '' +
          activity.activityType +
          activity.name +
          activity.level +
          activity.lastIncome +
          activity.unlocked +
          activity.discovered
      );
      let displayed = activity.discovered || activity.unlocked;
      if (activity.realm && activity.realm !== this.locationService?.currentRealm) {
        displayed = false;
      }
      if (this.hideLockedActivities() && !activity.unlocked) {
        displayed = false;
      }
      displayActivity.displayed.set(displayed);
      if (displayed) {
        this.displayedActivitiesCount++;
      }
      displayActivity.name.set(activity.name[activity.level]);
      displayActivity.projectionOnly.set(activity.projectionOnly || false);
      displayActivity.locked.set(!activity.unlocked || this.battleService.enemies.length > 0);
      displayActivity.tooltip.set(this.getActivityTooltip(activity, true));
      displayActivity.scheduleTooltip.set(this.getActivityTooltip(activity, false));
      displayActivity.apprenticeshipRequired.set(
        activity.skipApprenticeshipLevel > 0 && !this.completedApprenticeships.includes(activity.activityType)
      );
      displayActivity.familySpecialty.set(this.familySpecialty === activity.activityType);
      if (activity.lastIncome && activity.lastIncome > 0) {
        displayActivity.displayLastIncome.set(true);
      } else {
        displayActivity.displayLastIncome.set(false);
      }
      displayActivity.lastIncomeString.set(
        'Exactly how much will you make doing this job?<br>It can depend on your attributes, but the last time you did this job you made<br>' +
          this.bigNumberPipe.transform(activity.lastIncome || 0) +
          ' taels.'
      );
      displayActivity.nextRank.set(this.getNextRankTooltip(activity));
      displayActivity.hidden.set(this.hiddenActivities.includes(activity.activityType));
    }

    if (this.spiritActivity !== null) {
      const activity = this.getActivityByType(this.spiritActivity);
      if (activity !== null && activity.unlocked) {
        this.spiritActivityDisabled.set(false);
      } else {
        this.spiritActivityDisabled.set(true);
      }
    } else {
      this.spiritActivityDisabled.set(true);
    }
  }

  getActivityTooltip(activity: Activity, doNow: boolean) {
    if (activity.activityType >= ActivityType.Hell || activity.activityType === ActivityType.EscapeHell) {
      return '';
    } else if (activity.unlocked) {
      if (doNow) {
        return 'Spend a day doing this activity';
      } else {
        let projectionString = '';
        if (this.characterService.qiUnlocked) {
          projectionString = '<br>Right-click to set this as your spriritual projection activity';
        }
        return (
          'Add this activity to your schedule<br>Shift- or Ctrl-click to repeat it 10x<br>Shift-Ctrl-click to repeat it 100x<br>Alt-click to add it to the top' +
          projectionString
        );
      }
    } else {
      let tooltipText = [
        'This activity is locked until you have the attributes required for it. You will need:<br>',
        ...Object.entries(activity.requirements[0]).map(entry => {
          if (
            this.ignoreRequirements[activity.activityType] &&
            this.ignoreRequirements[activity.activityType]!.includes(entry[0])
          ) {
            return undefined;
          }
          return entry[1]
            ? `${this.camelToTitle.transform(entry[0])}: ${this.bigNumberPipe.transform(entry[1])}`
            : undefined;
        }),
      ]
        .filter(line => line)
        .join('<br>');
      if (activity.landRequirements) {
        tooltipText += '<br>Land: ' + activity.landRequirements;
      }
      if (activity.fallowLandRequirements) {
        tooltipText += '<br>Fallow Land: ' + activity.fallowLandRequirements;
      }
      if (activity.farmedLandRequirements) {
        tooltipText += '<br>Farmed Land: ' + activity.farmedLandRequirements;
      }
      if (!this.locationService!.unlockedLocations.includes(activity.location)) {
        tooltipText += '<br>Access to ' + this.camelToTitle.transform(activity.location);
      }
      if (
        activity.realm &&
        activity.realm !== Realm.MortalRealm &&
        activity.location !== this.locationService?.location
      ) {
        tooltipText += '<br>Location: ' + this.camelToTitle.transform(activity.location);
      }

      if (activity.divinityRequired && activity.divinityRequired[activity.level] && !this.characterService.god()) {
        tooltipText += '<br>Godhood';
      }

      if (
        activity.immortalityRequired &&
        activity.immortalityRequired[activity.level] &&
        !this.characterService.immortal()
      ) {
        tooltipText += '<br>Immortality';
      }
      if (activity.conceptRequirements && activity.conceptRequirements[activity.level]) {
        tooltipText += '<br>' + activity.conceptRequirements[activity.level];
        if (activity.conceptRequirementsLevel && activity.conceptRequirementsLevel[activity.level]) {
          tooltipText += ': ' + this.bigNumberPipe.transform(activity.conceptRequirementsLevel[activity.level]);
        }
      }

      return tooltipText;
    }
  }

  getNextRankTooltip(activity: Activity) {
    let tooltipText = '';
    if (this.activityOptionsUnlocked() && activity.level < activity.name.length - 1) {
      tooltipText = [
        'The next level of this activity is locked until you have the attributes required for it. You will need:<br>',
        ...Object.entries(activity.requirements[activity.level + 1]).map(entry => {
          if (
            this.ignoreRequirements[activity.activityType] &&
            this.ignoreRequirements[activity.activityType]!.includes(entry[0])
          ) {
            return undefined;
          }
          return entry[1]
            ? `${this.camelToTitle.transform(entry[0])}: ${this.bigNumberPipe.transform(entry[1])}`
            : undefined;
        }),
      ]
        .filter(line => line)
        .join('<br>');
    }
    if (activity.divinityRequired && activity.divinityRequired[activity.level + 1]) {
      tooltipText += '<br>Godhood';
    }
    if (activity.immortalityRequired && activity.immortalityRequired[activity.level + 1]) {
      tooltipText += '<br>Immortality';
    }
    if (activity.conceptRequirements && activity.conceptRequirements[activity.level + 1]) {
      tooltipText += '<br>' + activity.conceptRequirements[activity.level + 1];
      if (activity.conceptRequirementsLevel && activity.conceptRequirementsLevel[activity.level + 1]) {
        tooltipText += ': ' + this.bigNumberPipe.transform(activity.conceptRequirementsLevel[activity.level + 1]);
      }
    }
    return tooltipText;
  }

  checkTriggers() {
    if (this.triggerIndex < this.loopChangeTriggers.length) {
      const trigger = this.loopChangeTriggers[this.triggerIndex];
      if (trigger.attribute === 'money') {
        if (this.characterService.money >= trigger.value) {
          this.triggerIndex++;
          this.loadActivityLoop(trigger.scheduleName);
        }
        return;
      }
      const attribute = trigger.attribute as AttributeType;
      if (this.characterService.attributes[attribute]) {
        if (this.characterService.getAttributeValue(attribute) >= trigger.value) {
          this.triggerIndex++;
          this.loadActivityLoop(trigger.scheduleName);
        }
        return;
      }
      const status = trigger.attribute as StatusType;
      if (this.characterService.status[status].max >= trigger.value) {
        this.triggerIndex++;
        this.loadActivityLoop(trigger.scheduleName);
      }
    }
  }

  checkExhaustion() {
    if (this.characterService.status.stamina.value < 0) {
      // take 5 days to recover, regain stamina, restart loop
      this.logService.injury(
        LogTopic.EVENT,
        'You collapse to the ground, completely exhausted. It takes you 5 days to recover enough to work again.'
      );
      this.exhaustionDays = 5;
      this.characterService.status.stamina.value = 100;
      this.characterService.status.health.value -= 0.01 * this.characterService.status.health.max;
    }
  }

  checkQiOveruse() {
    if (this.characterService.status.qi.value < 0) {
      this.logService.injury(
        LogTopic.EVENT,
        'You overextend your Qi and damage your Qi channels. It takes you 10 days to recover.'
      );
      if (this.characterService.status.qi.max > 1) {
        this.characterService.status.qi.max -= 1;
      }
      this.exhaustionDays = 10;
      this.characterService.status.health.value -= 0.01 * this.characterService.status.health.max;
    }
  }

  checkResourceUse(activity: Activity, spirit = false): string {
    const requiredResources = {
      health: 0.1,
      stamina: 0,
      qi: 0,
      nutrition: 0,
    };
    for (const key in activity.resourceUse[activity.level]) {
      requiredResources[key as StatusType] = activity.resourceUse?.[activity.level]?.[key as StatusType] ?? 0;
    }
    if (spirit) {
      requiredResources.qi += 5;
    }
    requiredResources.qi /= this.characterService.qiCompressionLevel + 1;
    for (const key in requiredResources) {
      if (this.characterService.status[key as StatusType].value < requiredResources[key as StatusType]) {
        return key;
      }
    }
    return '';
  }

  handleSpiritActivity() {
    if (
      this.spiritActivity !== null &&
      this.characterService.status.qi.value >= 5 / (this.characterService.qiCompressionLevel + 1)
    ) {
      this.spiritActivityProgress = true;
      const activity = this.getActivityByType(this.spiritActivity);
      // if we don't have the resources for spirit activities, just don't do them
      if (activity !== null && this.checkResourceUse(activity, true) === '' && activity.unlocked) {
        this.characterService.status.qi.value -= 5 / (this.characterService.qiCompressionLevel + 1);
        this.lifeActivities[activity.activityType] = (this.lifeActivities[activity.activityType] || 0) + 1;
        activity.consequence[activity.level]();
        this.homeService.triggerWorkstations(activity.activityType);
      } else {
        this.spiritActivityProgress = false;
      }
    } else {
      this.spiritActivityProgress = false;
    }
  }

  getYinYangDescription(yinYangEffect: YinYangEffect) {
    if (yinYangEffect === YinYangEffect.Yang) {
      return '\n\nPromotes the development of Yang energy.';
    }
    if (yinYangEffect === YinYangEffect.Yin) {
      return '\n\nPromotes the development of Yin energy.';
    }
    if (yinYangEffect === YinYangEffect.Balance) {
      return '\n\nPromotes a balance of Yin and Yang energies.';
    }
    if (yinYangEffect === YinYangEffect.Both) {
      return '\n\nPromotes both Yin and Yang energies.';
    }
    return '';
  }

  getProperties(): ActivityProperties {
    const unlockedActivities: ActivityType[] = [];
    const discoveredActivities: ActivityType[] = [];
    const openPortals: ActivityType[] = [];
    for (const activity of this.activities) {
      if (activity.unlocked) {
        unlockedActivities.push(activity.activityType);
      }
      if (activity.discovered) {
        discoveredActivities.push(activity.activityType);
      }
    }
    for (const portal of this.portals) {
      openPortals.push(portal.activityType);
    }
    return {
      autoRestart: this.autoRestart,
      autoPauseUnlocked: this.autoPauseUnlocked,
      pauseOnDeath: this.pauseOnDeath,
      pauseBeforeDeath: this.pauseBeforeDeath,
      activityLoop: this.activityLoop,
      unlockedActivities: unlockedActivities,
      discoveredActivities: discoveredActivities,
      openApprenticeships: this.openApprenticeships,
      spiritActivity: this.spiritActivity,
      completedApprenticeships: this.completedApprenticeships,
      currentApprenticeship: this.currentApprenticeship,
      savedActivityLoops: this.savedActivityLoops,
      loopChangeTriggers: this.loopChangeTriggers,
      triggerIndex: this.triggerIndex,
      autoRestUnlocked: this.autoRestUnlocked,
      pauseOnImpossibleFail: this.pauseOnImpossibleFail,
      totalExhaustedDays: this.totalExhaustedDays,
      purifyGemsUnlocked: this.purifyGemsUnlocked,
      lifeActivities: this.lifeActivities,
      familySpecialty: this.familySpecialty,
      tauntCounter: this.tauntCounter,
      pillMoldCounter: this.pillMoldCounter,
      pillBoxCounter: this.pillBoxCounter,
      pillPouchCounter: this.pillPouchCounter,
      researchWindCounter: this.researchWindCounter,
      miningCounter: this.miningCounter,
      huntingCounter: this.huntingCounter,
      fishingCounter: this.fishingCounter,
      recruitingCounter: this.recruitingCounter,
      petRecruitingCounter: this.petRecruitingCounter,
      coreCultivationCounter: this.coreCultivationCounter,
      beforeDeathPauseUsed: this.beforeDeathPauseUsed,
      oddJobDays: this.oddJobDays,
      beggingDays: this.beggingDays,
      incomeMultiplier: this.incomeMultiplier,
      hiddenActivities: this.hiddenActivities,
      forbiddenActivities: this.forbiddenActivities,
      unpaidActivities: this.unpaidActivities,
      activityOptionsUnlocked: this.activityOptionsUnlocked(),
      openPortals: openPortals,
      hideLockedActivities: this.hideLockedActivities(),
      ignoreRequirements: this.ignoreRequirements,
    };
  }

  setProperties(properties: ActivityProperties) {
    this.completedApprenticeships = properties.completedApprenticeships || [];
    const unlockedActivities = properties.unlockedActivities || [ActivityType.OddJobs, ActivityType.Resting];
    const discoveredActivities = properties.discoveredActivities || [ActivityType.OddJobs, ActivityType.Resting];
    for (const activity of this.activities) {
      activity.unlocked = unlockedActivities.includes(activity.activityType);
      activity.discovered =
        discoveredActivities.includes(activity.activityType) || unlockedActivities.includes(activity.activityType);
    }
    this.portals = [];
    for (const portalType of properties.openPortals) {
      const portalActivity = this.getActivityByType(portalType);
      if (portalActivity) {
        this.portals.push(portalActivity);
      }
    }
    this.autoRestart = properties.autoRestart;
    this.autoPauseUnlocked = properties.autoPauseUnlocked || false;
    this.pauseOnDeath = properties.pauseOnDeath;
    this.pauseBeforeDeath = properties.pauseBeforeDeath || false;
    this.beforeDeathPauseUsed = properties.beforeDeathPauseUsed;
    this.activityLoop = properties.activityLoop;
    this.spiritActivity = properties.spiritActivity ?? null;
    this.openApprenticeships = properties.openApprenticeships || 0;
    this.currentApprenticeship = properties.currentApprenticeship;
    this.savedActivityLoops = properties.savedActivityLoops;
    this.loopChangeTriggers = properties.loopChangeTriggers;
    this.triggerIndex = properties.triggerIndex;
    this.autoRestUnlocked = properties.autoRestUnlocked || false;
    this.purifyGemsUnlocked = properties.purifyGemsUnlocked || false;
    this.lifeActivities = properties.lifeActivities;
    this.familySpecialty = properties.familySpecialty;
    if (properties.pauseOnImpossibleFail === undefined) {
      this.pauseOnImpossibleFail = true;
    } else {
      this.pauseOnImpossibleFail = properties.pauseOnImpossibleFail;
    }
    this.totalExhaustedDays = properties.totalExhaustedDays || 0;
    this.tauntCounter = properties.tauntCounter;
    this.pillMoldCounter = properties.pillMoldCounter;
    this.pillBoxCounter = properties.pillBoxCounter;
    this.pillPouchCounter = properties.pillPouchCounter;
    this.researchWindCounter = properties.researchWindCounter;
    this.miningCounter = properties.miningCounter;
    this.huntingCounter = properties.huntingCounter;
    this.fishingCounter = properties.fishingCounter;
    this.recruitingCounter = properties.recruitingCounter;
    this.petRecruitingCounter = properties.petRecruitingCounter;
    this.coreCultivationCounter = properties.coreCultivationCounter;
    this.oddJobDays = properties.oddJobDays;
    this.beggingDays = properties.beggingDays;
    this.incomeMultiplier = properties.incomeMultiplier;
    this.hiddenActivities = properties.hiddenActivities;
    this.forbiddenActivities = properties.forbiddenActivities;
    this.unpaidActivities = properties.unpaidActivities;
    this.activityOptionsUnlocked.set(properties.activityOptionsUnlocked);
    this.hideLockedActivities.set(properties.hideLockedActivities);
    this.ignoreRequirements = properties.ignoreRequirements;
    setTimeout(() => this.checkRequirements());
    for (let i = 0; i < 5; i++) {
      // upgrade to anything that the loaded attributes allow
      setTimeout(() => this.upgradeActivities());
    }
  }

  meetsRequirements(activity: Activity, ignoreLocation = false): boolean {
    if (this.forbiddenActivities.includes(activity.activityType)) {
      return false;
    }
    if (
      !ignoreLocation &&
      this.locationService &&
      !this.locationService.unlockedLocations.includes(activity.location)
    ) {
      if (
        this.characterService.god() &&
        this.locationService.locationMap[activity.location].realm === Realm.MortalRealm
      ) {
        // location requirement isn't met, but as a god you can project there
        activity.projectionOnly = true;
      } else {
        activity.unlocked = false;
        return false;
      }
    }
    if (activity.realm && activity.realm !== Realm.MortalRealm) {
      // needs an exact match outside the mortal realm
      if (activity.location !== this.locationService?.location) {
        activity.unlocked = false;
        return false;
      }
    }
    if (activity.realm && activity.realm !== this.locationService?.currentRealm) {
      return false;
    }
    if (this.meetsRequirementsByLevel(activity, activity.level)) {
      activity.unlocked = true;
      if (activity.discovered) {
        // re-unlocking loop entries for an already discovered, newly unlocked activity
        for (const entry of this.activityLoop) {
          if (entry.activity === activity.activityType && entry.disabled) {
            entry.disabled = false;
          }
        }
      } else {
        activity.discovered = true;
      }

      return true;
    }
    if (activity.relockable) {
      activity.unlocked = false;
    }
    return false;
  }

  meetsRequirementsByLevel(activity: Activity, level: number): boolean {
    if (
      activity.skipApprenticeshipLevel > 0 &&
      this.openApprenticeships <= 0 &&
      activity.activityType !== this.currentApprenticeship &&
      !this.completedApprenticeships.includes(activity.activityType)
    ) {
      // we've never completed an apprenticeship in this job and it needs one
      return false;
    }
    if (activity.divinityRequired) {
      if (activity.divinityRequired[level] && !this.characterService.god()) {
        return false;
      }
    }
    if (activity.immortalityRequired) {
      if (activity.immortalityRequired[level] && !this.characterService.immortal()) {
        return false;
      }
    }
    if (activity.conceptRequirements) {
      const requiredConcept = activity.conceptRequirements[level];
      const concept = this.contemplationService.getConcept(requiredConcept);
      if (concept) {
        if (!concept.discovered) {
          return false;
        } else if (activity.conceptRequirementsLevel) {
          const requiredLevel = activity.conceptRequirementsLevel[level];
          if (concept?.progress < requiredLevel) {
            return false;
          }
        }
      }
    }
    const keys: (keyof CharacterAttribute)[] = Object.keys(
      activity.requirements[level]
    ) as (keyof CharacterAttribute)[];
    for (const keyIndex in keys) {
      const key = keys[keyIndex];
      if (
        this.ignoreRequirements[activity.activityType] &&
        this.ignoreRequirements[activity.activityType]!.includes(key.toString())
      ) {
        continue;
      }
      let requirementValue = 0;
      if (activity.requirements[level][key] !== undefined) {
        requirementValue = activity.requirements[level][key] ?? 0;
      }
      if (this.characterService.getAttributeValue(key as AttributeType) < requirementValue) {
        return false;
      }
    }
    if (activity.extraRequirements && activity.extraRequirements[level] && !activity.extraRequirements[level]()) {
      return false;
    }
    // max status value must be high enough to perform the activity
    const resourceUse = activity.resourceUse[level];
    for (const keyString in resourceUse) {
      const key = keyString as StatusType;
      let requiredMax = activity.resourceUse[level][key] || 0;
      if (key === 'qi') {
        requiredMax /= this.characterService.qiCompressionLevel + 1;
      }
      if (this.characterService.status[key].max < requiredMax) {
        return false;
      }
    }

    if (activity.landRequirements) {
      if (this.homeService.land < activity.landRequirements) {
        return false;
      }
    }
    if (activity.fallowLandRequirements) {
      if (this.farmService.fallowPlots < activity.fallowLandRequirements) {
        return false;
      }
    }
    if (activity.farmedLandRequirements) {
      if (this.farmService.farmedPlots < activity.farmedLandRequirements) {
        return false;
      }
    }
    return true;
  }

  checkRequirements(): void {
    if (!this.locationService) {
      // location service not initialized yet, bail out
      return;
    }
    if (this.hellService?.inHell()) {
      // hell handles its own activity checking
      return;
    }
    this.disableLockedActivities();
    for (const activity of this.activities) {
      if (activity.impossibleTaskIndex !== undefined) {
        // impossible task activities only care if you are on the task
        activity.unlocked = activity.impossibleTaskIndex === this.impossibleTaskService.activeTaskIndex;
        activity.discovered = activity.impossibleTaskIndex === this.impossibleTaskService.activeTaskIndex;
        continue;
      } else if (this.impossibleTaskService.activeTaskIndex === ImpossibleTaskType.Swim) {
        activity.unlocked = false;
        continue;
      }
      activity.projectionOnly = false;
      if (
        this.meetsRequirements(activity) &&
        activity.unlocked &&
        activity.discovered &&
        activity.notifiedLevel === undefined
      ) {
        this.logService.log(LogTopic.EVENT, 'An activity is available: ' + activity.name[activity.level] + '.');
        activity.notifiedLevel = activity.level;
      }
    }
  }

  disableLockedActivities() {
    for (let i = this.activityLoop.length - 1; i >= 0; i--) {
      if (!this.getActivityByType(this.activityLoop[i].activity)?.unlocked) {
        this.activityLoop[i].disabled = true;
      }
    }
  }

  upgradeActivities(): void {
    for (const activity of this.activities) {
      if (activity.downgradable && !this.meetsRequirementsByLevel(activity, activity.level)) {
        if (activity.level > 0) {
          activity.level--;
        } else {
          activity.unlocked = false;
        }
      } else if (activity.level < activity.description.length - 1) {
        if (this.meetsRequirementsByLevel(activity, activity.level + 1)) {
          activity.level++;
          if (activity.unlocked && activity.discovered && (activity.notifiedLevel || -1) < activity.level) {
            this.logService.log(LogTopic.EVENT, 'Activity upgraded! ' + activity.name[activity.level]);
            activity.notifiedLevel = activity.level;
          }
        }
      }
    }
  }

  getActivityName(activityType: ActivityType) {
    const activity = this.getActivityByType(activityType);
    if (activity) {
      return activity.name[activity.level];
    }
    return '';
  }

  reset(): void {
    this.beforeDeathPauseUsed = false;
    // determine family specialty
    let highest = 0;
    for (const key in this.lifeActivities) {
      const activityType = parseInt(key) as ActivityType;
      const value = this.lifeActivities[activityType] || 0;
      if (!activityType) {
        continue;
      }
      if (value > highest && this.supportedSpecialties.includes(activityType)) {
        highest = value;
        this.familySpecialty = activityType;
      }
    }
    this.lifeActivities = {};

    // downgrade all activities to base level
    this.openApprenticeships = 1;
    this.currentApprenticeship = undefined;
    this.oddJobDays = 0;
    this.beggingDays = 0;
    for (const activity of this.activities) {
      activity.level = 0;
      activity.unlocked = false;
      activity.notifiedLevel = undefined;
    }
    for (let i = 0; i < 5; i++) {
      // upgrade to anything that the starting attributes allow
      this.upgradeActivities();
    }

    if (this.impossibleTaskService.activeTaskIndex !== ImpossibleTaskType.Swim) {
      this.Resting.unlocked = true;
      this.OddJobs.unlocked = true;
    }
    if (this.autoRestart) {
      this.checkRequirements();
      if (this.pauseOnDeath && !this.characterService.immortal()) {
        this.logService.log(LogTopic.EVENT, 'Your current life has ended. Game paused.');
        this.mainLoopService.togglePause(true);
      }
    } else {
      this.activityLoop = [];
    }

    this.currentTickCount = 0;
    this.currentIndex = 0;
    this.triggerIndex = 0;
    if (this.loopChangeTriggers.length > 0) {
      // trigger entry 0 is special, it always loads on rebirth regardless of attribute values
      this.loadActivityLoop(this.loopChangeTriggers[0].scheduleName);
      this.triggerIndex++;
    }
  }

  getActivityByType(activityType: ActivityType): Activity | null {
    for (const activity of this.activities) {
      if (activity.activityType === activityType) {
        return activity;
      }
    }
    if (activityType === ActivityType.ReturnToHell) {
      // kind of an ugly hack to deal with portals outside of hell, refactor this later
      return this.returnToHell;
    }
    return null;
  }

  checkApprenticeship(activityType: ActivityType) {
    if (this.completedApprenticeships.includes(activityType)) {
      return;
    }
    if (this.currentApprenticeship === activityType) {
      // check for completed apprenticeship
      const activity = this.getActivityByType(activityType);
      if (activity) {
        if (activity.level >= activity.skipApprenticeshipLevel) {
          this.completedApprenticeships.push(activityType);
        }
      }
    } else if (this.openApprenticeships > 0) {
      // start an apprenticeship
      this.openApprenticeships--;
      this.currentApprenticeship = activityType;
      for (const activity of this.activities) {
        if (activity.skipApprenticeshipLevel > 0) {
          activity.unlocked = false;
        }
      }
      this.checkRequirements();
    }
  }

  saveActivityLoop(saveName: string = '') {
    const loop = this.savedActivityLoops.find(entry => entry.name === saveName);
    if (loop) {
      loop.activities = JSON.parse(JSON.stringify(this.activityLoop));
    } else {
      this.savedActivityLoops.push({
        name: saveName,
        activities: JSON.parse(JSON.stringify(this.activityLoop)),
      });
    }
  }

  loadActivityLoop(saveName: string) {
    const loop = this.savedActivityLoops.find(entry => entry.name === saveName);
    if (loop) {
      this.activityLoop = JSON.parse(JSON.stringify(loop.activities));
      this.checkRequirements();
      this.currentIndex = 0;
    }
  }

  removeActivityLoop(saveName: string) {
    const loopIndex = this.savedActivityLoops.findIndex(entry => entry.name === saveName);
    if (loopIndex >= 0) {
      this.savedActivityLoops.splice(loopIndex, 1);
    }
    // also clear any triggers that used that schedule
    for (let i = this.loopChangeTriggers.length - 1; i >= 0; i--) {
      if (this.loopChangeTriggers[i].scheduleName === saveName) {
        this.loopChangeTriggers.splice(i, 1);
      }
    }
  }

  gainNatureSprirituality(amount: number) {
    this.characterService.increaseAttribute('spirituality', amount * this.natureMultiplier);
  }

  Swim: Activity = {
    level: 0,
    name: ['Swim Deeper'],
    location: LocationType.DeepSea,
    realm: Realm.MortalRealm,
    impossibleTaskIndex: ImpossibleTaskType.Swim,
    imageBaseName: 'swim',
    activityType: ActivityType.Swim,
    description: ['Swim down further into the depths.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Reduce health by 100.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 20;
        this.characterService.status.health.value -= 100;
        this.impossibleTaskService.taskProgress[ImpossibleTaskType.Swim].progress++;
        this.impossibleTaskService.checkCompletion();
        if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.Swim].complete) {
          this.logService.log(
            LogTopic.STORY,
            'You dove all the way to the bottom of the ocean, through a hidden tunnel that led impossibly deep, and found the mythical sunken island.'
          );
        }
      },
    ],
    resourceUse: [
      {
        stamina: 20,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ForgeChains: Activity = {
    level: 0,
    location: LocationType.LargeCity,
    impossibleTaskIndex: ImpossibleTaskType.RaiseIsland,
    name: ['Forge Unbreakable Chain'],
    imageBaseName: 'forgechains',
    activityType: ActivityType.ForgeChains,
    description: ['Forge a chain strong enough to pull the island from the depths.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      'If you have the right facilities, materials, and knowledge you might be able to create an unbreakable chain.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 100;
        const workstation = this.homeService.workstations.find(ws =>
          ws.triggerActivities.includes(ActivityType.ForgeChains)
        );
        if (workstation === undefined) {
          this.logService.log(
            LogTopic.EVENT,
            "You think about forging chains, but you don't have the right workstation to even get started."
          );
        }
      },
    ],
    resourceUse: [
      {
        stamina: 100,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  AttachChains: Activity = {
    level: 0,
    name: ['Attach Chains to the Island'],
    location: LocationType.DeepSea,
    impossibleTaskIndex: ImpossibleTaskType.RaiseIsland,
    imageBaseName: 'attachchains',
    activityType: ActivityType.AttachChains,
    description: ['Swim deep and attach one of your chains to the island, then pull.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      'These chains are really, REALLY heavy. You better plan on having an Unbreakable Chain and a good place to rest afterwards.',
    ],
    consequence: [
      () => {
        if (this.inventoryService.consume('chain') > 0) {
          if (this.characterService.status.stamina.value >= 999000) {
            this.characterService.status.stamina.value -= 999000;
            this.logService.log(
              LogTopic.EVENT,
              'You attach a chain to the island, and give your chains a long, strenuous tug.'
            );
            this.impossibleTaskService.taskProgress[ImpossibleTaskType.RaiseIsland].progress++;
            this.impossibleTaskService.checkCompletion();
            if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.RaiseIsland].complete) {
              this.logService.log(
                LogTopic.STORY,
                'With a mighty pull on the chains, the island comes loose. You haul it to the surface.'
              );
            }
          } else {
            this.logService.injury(
              LogTopic.EVENT,
              'You strain yourself trying to lug the chain to an anchor point and collapse.'
            );
            this.characterService.status.stamina.value -= 999000;
            if (this.pauseOnImpossibleFail) {
              this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
              this.mainLoopService.togglePause(true);
            }
          }
        } else {
          this.logService.injury(
            LogTopic.EVENT,
            'You pass time exploring the hidden tunnels without a chain until a horror of the depths takes a nibble.'
          );
          this.characterService.status.health.value -= this.characterService.status.health.max * 0.05;
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
        }
      },
    ],
    resourceUse: [
      {
        stamina: 999000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  MakeBrick: Activity = {
    level: 0,
    name: ['Create an Everlasting Brick'],
    location: LocationType.LargeCity,
    impossibleTaskIndex: ImpossibleTaskType.BuildTower,
    imageBaseName: 'makebrick',
    activityType: ActivityType.MakeBrick,
    description: ['Create bricks sturdy enough to support the weight of your tower.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['If you have the right followers and materials you will create some everlasting bricks.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 100;
        const workstation = this.homeService.workstations.find(ws =>
          ws.triggerActivities.includes(ActivityType.MakeBrick)
        );
        if (workstation === undefined) {
          this.logService.log(
            LogTopic.EVENT,
            "You think about making bricks, but you don't have the right workstation to even get started."
          );
        }
      },
    ],
    resourceUse: [
      {
        stamina: 100,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  MakeScaffold: Activity = {
    level: 0,
    name: ['Build Scaffolding'],
    location: LocationType.LargeCity,
    impossibleTaskIndex: ImpossibleTaskType.BuildTower,
    imageBaseName: 'scaffolding',
    activityType: ActivityType.MakeScaffold,
    description: ['Set up the scaffolding for the next level of your tower.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      'If you have the right materials you might succeed in setting up the scaffolding for the next level.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 1000;
        const workstation = this.homeService.workstations.find(ws =>
          ws.triggerActivities.includes(ActivityType.MakeScaffold)
        );
        if (workstation === undefined) {
          this.logService.log(
            LogTopic.EVENT,
            "You think about making a scaffold, but you don't have the right workstation to even get started."
          );
        }
      },
    ],
    resourceUse: [
      {
        stamina: 1000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  MakeMortar: Activity = {
    level: 0,
    name: ['Mix Everlasting Mortar'],
    location: LocationType.LargeCity,
    impossibleTaskIndex: ImpossibleTaskType.BuildTower,
    imageBaseName: 'makemortar',
    activityType: ActivityType.MakeMortar,
    description: ['Mix mortar powerful enough to hold your mighty tower together.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      'If you have the right followers, facilities, and materials you might succeed in mixing some proper mortar.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 100;
        const workstation = this.homeService.workstations.find(
          ws => ws.triggerActivities.includes(ActivityType.MakeMortar) && ws.alchemyProduct === 'mortar'
        );
        if (workstation === undefined) {
          this.logService.log(
            LogTopic.EVENT,
            "You think about making mortar, but you don't have any workstations ready to get started."
          );
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
        }
      },
    ],
    resourceUse: [
      {
        stamina: 100,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  BuildTower: Activity = {
    level: 0,
    name: ['Build the Next Level'],
    location: LocationType.LargeCity,
    impossibleTaskIndex: ImpossibleTaskType.BuildTower,
    imageBaseName: 'buildtower',
    activityType: ActivityType.BuildTower,
    description: [
      'Assemble bricks, mortar, and scaffolding to construct the next level of your tower. You will need a lot of expert help for this.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['If you have the right followers and materials you will build the next level.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 1000;
        let numBuilders = 0;
        for (const follower of this.followerService.followers) {
          if (follower.job === 'builder') {
            numBuilders++;
          }
        }
        if (numBuilders < 10) {
          this.logService.injury(LogTopic.EVENT, 'You fumble without the proper help and hurt yourself.');
          this.characterService.status.health.value -= this.characterService.status.health.max * 0.05;
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }
        let value = 0;
        value = this.inventoryService.consume('scaffolding');
        if (value < 1) {
          this.logService.injury(
            LogTopic.EVENT,
            'You try building without a scaffolding, but it ends in a disaster and you are badly hurt.'
          );
          this.characterService.status.health.value -= this.characterService.status.health.max * 0.2;
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }
        value = 0;
        value = this.inventoryService.consume('mortar', 400);
        if (value < 1) {
          this.logService.injury(
            LogTopic.EVENT,
            'You try building without enough mortar, but it ends in a disaster and you are hurt.'
          );
          this.characterService.status.health.value -= this.characterService.status.health.value * 0.2;
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }
        value = 0;
        value = this.inventoryService.consume('brick', 200);
        if (value < 1) {
          this.logService.injury(
            LogTopic.EVENT,
            'You try building without enough bricks, but it ends in a disaster and you are hurt.'
          );
          this.characterService.status.health.value -= this.characterService.status.health.value * 0.2;
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }
        this.impossibleTaskService.taskProgress[ImpossibleTaskType.BuildTower].progress++;
        this.impossibleTaskService.checkCompletion();
      },
    ],
    resourceUse: [
      {
        stamina: 1000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ResearchWind: Activity = {
    level: 0,
    name: ['Research Wind Control'],
    location: LocationType.MountainTops,
    impossibleTaskIndex: ImpossibleTaskType.TameWinds,
    imageBaseName: 'researchwind',
    activityType: ActivityType.ResearchWind,
    description: ['Delve deep into wind lore to understand how the neverending storm can be controlled.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      'Compile your research and if you have done enough you may produce a Tome of Wind Control.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 1000;
        this.characterService.status.qi.value -= 1000 / (this.characterService.qiCompressionLevel + 1);
        if (this.characterService.status.stamina.value < 0 || this.characterService.status.qi.value < 0) {
          this.logService.log(LogTopic.EVENT, "You try to research, but you just don't have the energy.");
          return;
        }
        if (this.characterService.status.stamina.value >= 0 && this.characterService.status.qi.value >= 0) {
          this.researchWindCounter++;
          if (this.researchWindCounter > 100) {
            this.logService.log(LogTopic.CRAFTING, 'Research breakthrough! You produce a tome!.');
            this.inventoryService.addItem(this.itemRepoService.items['windTome']);
            this.researchWindCounter = 0;
          }
        }
      },
    ],
    resourceUse: [
      {
        stamina: 1000,
        qi: 1000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  TameWinds: Activity = {
    level: 0,
    name: ['Tame Winds'],
    location: LocationType.MountainTops,
    impossibleTaskIndex: ImpossibleTaskType.TameWinds,
    imageBaseName: 'tamewind',
    activityType: ActivityType.TameWinds,
    description: ['Use your research to tame the winds.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Uses an obscene amount of money. Use a Tome of Wind Control to tame the hurricane.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 10000;
        this.characterService.status.qi.value -= 10000 / (this.characterService.qiCompressionLevel + 1);
        if (this.characterService.money < 1e18) {
          this.logService.injury(
            LogTopic.EVENT,
            "You try to tame the winds, but without the proper funds you can't begin the magical ritual."
          );
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
        }
        this.characterService.updateMoney(0 - 1e18);
        let value = 0;
        value = this.inventoryService.consume('windTome');
        if (value > 0) {
          this.impossibleTaskService.taskProgress[ImpossibleTaskType.TameWinds].progress++;
          this.logService.log(LogTopic.EVENT, 'You feel yourself drawing closer to mastery over the winds.');
          this.impossibleTaskService.checkCompletion();
        } else {
          this.logService.injury(
            LogTopic.EVENT,
            'You try to tame the winds, but without the proper preparation you are blown off the top of the tower.'
          );
          this.characterService.status.health.value -= this.characterService.status.health.max * 0.5;
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
        }
      },
    ],
    resourceUse: [
      {
        stamina: 10000,
        qi: 10000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  LearnToFly: Activity = {
    level: 0,
    name: ['Learn To Fly'],
    location: LocationType.MountainTops,
    impossibleTaskIndex: ImpossibleTaskType.LearnToFly,
    imageBaseName: 'learntofly',
    activityType: ActivityType.LearnToFly,
    description: ['Jump off your tower and practice flying. This will definitely go well for you.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['You will certainly, probably, maybe not die doing this.'],
    consequence: [
      () => {
        this.characterService.status.qi.value -= 20000 / (this.characterService.qiCompressionLevel + 1);
        this.impossibleTaskService.taskProgress[ImpossibleTaskType.LearnToFly].progress++;
        if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.LearnToFly].progress < 2222) {
          this.logService.injury(
            LogTopic.EVENT,
            'Jumping off an impossibly tall tower ends about like you might expect. Your wounds may take a bit to heal, but at least you learned something.'
          );
          this.characterService.status.health.value -= 10000;
        } else if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.LearnToFly].progress < 4444) {
          this.logService.injury(
            LogTopic.EVENT,
            'You feel like you might have flown a litte bit, somewhere near the time you hit the ground.'
          );
          this.characterService.status.health.value -= 5000;
        } else if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.LearnToFly].progress < 6666) {
          this.logService.injury(
            LogTopic.EVENT,
            'You definitely did better that time. You did some great flying but sticking the landing is still tricky.'
          );
          this.characterService.status.health.value -= 1000;
        } else {
          this.logService.injury(LogTopic.EVENT, 'Almost there! Perfect landings are so hard.');
          this.characterService.status.health.value -= 100;
        }
        this.impossibleTaskService.checkCompletion();
        if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.LearnToFly].complete) {
          this.logService.log(
            LogTopic.STORY,
            'Your mastery of flight could take you far, even to where ancient dragons live.'
          );
        }
      },
    ],
    resourceUse: [
      {
        health: 1001,
        qi: 20000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  OfferDragonFood: Activity = {
    level: 0,
    name: ['Offer Food'],
    location: LocationType.MountainTops,
    impossibleTaskIndex: ImpossibleTaskType.BefriendDragon,
    imageBaseName: 'offerfood',
    activityType: ActivityType.OfferDragonFood,
    description: [
      'It turns out that dragons love a well-prepared meal. Bring the dragon a bunch and he may be more friendly.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['You will need a great deal of fine food for this to work.'],
    consequence: [
      () => {
        let value = 0;
        value = this.inventoryService.consume('food', 1000);
        if (value < 50000) {
          this.logService.injury(
            LogTopic.EVENT,
            'The dragon is offended by your paltry offering and takes a swipe at you with its massive claw.'
          );
          this.characterService.status.health.value -= this.characterService.status.health.max * 0.9;
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }
        if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.BefriendDragon].progress < 2000) {
          this.impossibleTaskService.taskProgress[ImpossibleTaskType.BefriendDragon].progress++;
          this.logService.log(
            LogTopic.EVENT,
            "The dragon accepts your offering. You think. It eats the food anyway, and doesn't attack you while doing it."
          );
        } else {
          this.logService.log(LogTopic.EVENT, "The dragon doesn't seem interested in any more food.");
        }
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  OfferDragonWealth: Activity = {
    level: 0,
    name: ['Offer Wealth'],
    location: LocationType.MountainTops,
    impossibleTaskIndex: ImpossibleTaskType.BefriendDragon,
    imageBaseName: 'offergold',
    activityType: ActivityType.OfferDragonWealth,
    description: ['You have heard that dragons like treasure. Bring the dragon a bunch and he may be more friendly.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['You will need a vast hoard of taels for this to work.'],
    consequence: [
      () => {
        if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.BefriendDragon].progress < 1000) {
          this.logService.log(
            LogTopic.EVENT,
            "The dragon is offended by your very presence and viciously attacks you. You'll need to warm him up with different offerings before you try this again."
          );
          this.characterService.status.health.value -= this.characterService.status.health.max * 0.9;
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }

        if (this.characterService.money < 1e21) {
          this.logService.injury(
            LogTopic.EVENT,
            'The dragon is offended by your paltry offering and takes a swipe at you with its massive claw.'
          );
          this.characterService.status.health.value -= this.characterService.status.health.max * 0.9;
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }
        this.characterService.updateMoney(0 - 1e21);
        if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.BefriendDragon].progress < 4000) {
          this.impossibleTaskService.taskProgress[ImpossibleTaskType.BefriendDragon].progress++;
        } else {
          this.logService.log(LogTopic.EVENT, "The dragon doesn't seem interested in any more money.");
        }
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  TalkToDragon: Activity = {
    level: 0,
    name: ['Talk to the Dragon'],
    location: LocationType.MountainTops,
    impossibleTaskIndex: ImpossibleTaskType.BefriendDragon,
    imageBaseName: 'talktodragon',
    activityType: ActivityType.TalkToDragon,
    description: ['Try to strike up a conversation with the dragon.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['The dragon probably likes you enough to talk to you now, right?'],
    consequence: [
      () => {
        if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.BefriendDragon].progress < 1000) {
          this.logService.log(
            LogTopic.EVENT,
            "The dragon is offended by your very presence and viciously attacks you. You'll need to warm him up with offerings before you try this again."
          );
          this.characterService.status.health.value -= this.characterService.status.health.max * 0.9;
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }

        if (this.characterService.getAttributeValue('charisma') < 5e16) {
          this.logService.injury(
            LogTopic.EVENT,
            "The dragon doesn't like the sound of your voice and takes a bite out of you. Maybe you should practice speaking with humans first."
          );
          this.characterService.status.health.value -= 10000;
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }
        if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.BefriendDragon].progress < 3500) {
          this.logService.log(
            LogTopic.EVENT,
            "The dragon doesn't like like you enough to talk to you, but at least he doesn't attack you."
          );
          return;
        }
        this.impossibleTaskService.taskProgress[ImpossibleTaskType.BefriendDragon].progress++;
        this.impossibleTaskService.checkCompletion();
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  GatherArmies: Activity = {
    level: 0,
    name: ['Gather Armies'],
    location: LocationType.LargeCity,
    impossibleTaskIndex: ImpossibleTaskType.ConquerTheNation,
    imageBaseName: 'gatherarmy',
    activityType: ActivityType.GatherArmies,
    description: ['Gather troops into armies. This will require vast amounts of food and money.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ["You rule a province by now, right? If not, this isn't going to go well."],
    consequence: [
      () => {
        if (this.homeService.homeValue < HomeType.Capital) {
          this.logService.injury(
            LogTopic.EVENT,
            "You don't even have your own province? What were you thinking? The nearby nobles send their forces against you."
          );
          for (let i = 0; i < 3; i++) {
            this.battleService.addArmy();
          }
          return;
        }
        let value = 0;
        value = this.inventoryService.consume('food', 100000, true);
        if (value < 1) {
          this.logService.injury(
            LogTopic.EVENT,
            "You don't have enough food to feed your army, so they revolt and fight you instead."
          );
          this.battleService.addArmy();
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }
        if (this.characterService.money < 1e22) {
          this.logService.injury(
            LogTopic.EVENT,
            "You don't have enough money to pay your army, so they revolt and fight you instead."
          );
          this.battleService.addArmy();
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }
        this.characterService.updateMoney(0 - 1e22);
        this.inventoryService.addItem(this.itemRepoService.items['army']);
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ConquerTheNation: Activity = {
    level: 0,
    name: ['Conquer More Territory'],
    location: LocationType.LargeCity,
    impossibleTaskIndex: ImpossibleTaskType.ConquerTheNation,
    imageBaseName: 'conquer',
    activityType: ActivityType.ConquerTheNation,
    description: ['Send out your armies to conquer the nation.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      "I'm sure you have plenty of armies for this. You wouldn't try this without enough armies, that would end badly.",
    ],
    consequence: [
      () => {
        let value = 0;
        value = this.inventoryService.consume(
          'army',
          this.impossibleTaskService.taskProgress[ImpossibleTaskType.ConquerTheNation].progress + 1
        );
        if (value < 1) {
          for (let i = 0; i < 5; i++) {
            this.battleService.addArmy();
          }
          this.logService.log(
            LogTopic.EVENT,
            'Your armies failed you, and you are forced to fight the enemy armies to a standstill.'
          );
          if (this.pauseOnImpossibleFail) {
            this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
            this.mainLoopService.togglePause(true);
          }
          return;
        }
        this.impossibleTaskService.taskProgress[ImpossibleTaskType.ConquerTheNation].progress++;
        this.impossibleTaskService.checkCompletion();
        if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.ConquerTheNation].complete) {
          this.logService.log(
            LogTopic.STORY,
            'You conquered the nation! You will surely bring an end to cruelty and strife for all under your wise rule.'
          );
        }
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  MoveStars: Activity = {
    level: 0,
    name: ['Move Stars'],
    location: LocationType.Self,
    impossibleTaskIndex: ImpossibleTaskType.RearrangeTheStars,
    imageBaseName: 'movestars',
    activityType: ActivityType.MoveStars,
    description: ['Extend your vast magical powers into the heavens and force the stars into alignment.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 900000;
        this.characterService.status.qi.value -= 50000 / (this.characterService.qiCompressionLevel + 1);
        if (this.characterService.status.stamina.value >= 0 && this.characterService.status.qi.value >= 0) {
          this.impossibleTaskService.taskProgress[ImpossibleTaskType.RearrangeTheStars].progress++;
          this.impossibleTaskService.checkCompletion();
          if (this.impossibleTaskService.taskProgress[ImpossibleTaskType.RearrangeTheStars].complete) {
            this.logService.log(
              LogTopic.STORY,
              'You are so near to achieving immortality you can almost taste it. It tastes like peaches.'
            );
          }
        }
      },
    ],
    resourceUse: [
      {
        stamina: 900000,
        qi: 50000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  OddJobs: Activity = {
    level: 0,
    name: ['Odd Jobs'],
    location: LocationType.SmallTown,
    imageBaseName: 'oddjobs',
    activityType: ActivityType.OddJobs,
    description: [
      'Run errands, pull weeds, clean toilet pits, or do whatever else you can to earn a coin. Undignified work for a future immortal, but you have to eat to live.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Increases all your basic attributes by a small amount and provides a little money.'],
    consequence: [
      () => {
        this.characterService.increaseAttribute('strength', 0.02);
        this.characterService.increaseAttribute('toughness', 0.02);
        this.characterService.increaseAttribute('speed', 0.02);
        this.characterService.increaseAttribute('intelligence', 0.02);
        this.characterService.increaseAttribute('charisma', 0.02);
        this.characterService.status.stamina.value -= 5;
        const money = this.characterService.updateMoney(3);
        this.OddJobs.lastIncome = money;
        this.oddJobDays++;
      },
    ],
    resourceUse: [
      {
        stamina: 5,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Resting: Activity = {
    level: 0,
    name: ['Resting', 'Meditation', 'Communing With Divinity', 'Finding True Inner Peace', 'Celestial Meditation'],
    location: LocationType.Self,
    imageBaseName: 'resting',
    activityType: ActivityType.Resting,
    yinYangEffect: [
      YinYangEffect.Yin,
      YinYangEffect.Yin,
      YinYangEffect.Yin,
      YinYangEffect.Balance,
      YinYangEffect.Balance,
    ],
    description: [
      'Take a break and get some sleep. Good sleeping habits are essential for cultivating immortal attributes.',
      'Enter a meditative state and begin your journey toward spiritual enlightenment.',
      'Extend your senses beyond the mortal realm and connect to deeper realities.',
      'Turn your senses inward and find pure stillness within.',
      'Let your divine mind contemplate the eternal universe.',
    ],
    consequenceDescription: [
      'Restores 50 Stamina and 2 Health.',
      'Restores 100 Stamina, 10 Health, and 1 Qi (if unlocked).',
      'Restores 200 Stamina, 20 Health, and 10 Qi (if unlocked).',
      'Restores 300 Stamina, 30 Health, and 20 Qi (if unlocked).',
      'Restores 1000 Stamina, 100 Health, and 50 Qi.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value += 50;
        this.characterService.status.health.value += 2;
        this.characterService.checkOverage();
        this.characterService.yin++;
      },
      () => {
        this.characterService.status.stamina.value += 100;
        this.characterService.status.health.value += 10;
        this.characterService.increaseAttribute('spirituality', 0.001, true);
        if (this.characterService.qiUnlocked) {
          this.characterService.status.qi.value += 1;
        }
        this.characterService.checkOverage();
        this.characterService.yin++;
        this.contemplationService.tick(1);
      },
      () => {
        this.characterService.status.stamina.value += 200;
        this.characterService.status.health.value += 20;
        this.characterService.status.qi.value += 10;
        this.characterService.increaseAttribute('spirituality', 0.5, true);
        this.characterService.checkOverage();
        this.characterService.yin++;
        this.contemplationService.tick(10);
      },
      () => {
        this.characterService.status.stamina.value += 300;
        this.characterService.status.health.value += 30;
        this.characterService.status.qi.value += 20;
        this.characterService.increaseAttribute('spirituality', 1, true);
        this.characterService.checkOverage();
        if (this.characterService.yin > this.characterService.yang) {
          this.characterService.yang++;
        } else {
          this.characterService.yin++;
        }
        this.contemplationService.tick(50);
      },
      () => {
        this.characterService.status.stamina.value += 1000;
        this.characterService.status.health.value += 100;
        this.characterService.status.qi.value += 50;
        this.characterService.increaseAttribute('spirituality', 10, true);
        this.characterService.checkOverage();
        if (this.characterService.yin > this.characterService.yang) {
          this.characterService.yang++;
        } else {
          this.characterService.yin++;
        }
        this.contemplationService.tick(888);
      },
    ],
    resourceUse: [{}, {}, {}, {}, {}],
    requirements: [
      {},
      {
        strength: 1000,
        speed: 1000,
        charisma: 1000,
        intelligence: 1000,
        toughness: 1000,
      },
      {
        strength: 1000000,
        speed: 1000000,
        charisma: 1000000,
        intelligence: 1000000,
        toughness: 1000000,
        spirituality: 100000,
        fireLore: 10000,
        waterLore: 10000,
        earthLore: 10000,
        metalLore: 10000,
        woodLore: 10000,
      },
      {
        strength: 1e21,
        speed: 1e21,
        charisma: 1e21,
        intelligence: 1e21,
        toughness: 1e21,
        spirituality: 1e21,
        fireLore: 1e18,
        waterLore: 1e18,
        earthLore: 1e18,
        metalLore: 1e18,
        woodLore: 1e18,
      },
      {
        strength: 1e35,
        speed: 1e35,
        charisma: 1e35,
        intelligence: 1e35,
        toughness: 1e35,
        spirituality: 1e28,
        fireLore: 1e35,
        waterLore: 1e35,
        earthLore: 1e35,
        metalLore: 1e35,
        woodLore: 1e35,
      },
    ],
    divinityRequired: [false, false, false, false, true],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0, 0, 0, 0, 0],
  };

  Begging: Activity = {
    level: 0,
    name: ['Begging', 'Street Performing', 'Oration', 'Politics'],
    location: LocationType.SmallTown,
    imageBaseName: 'begging',
    activityType: ActivityType.Begging,
    description: [
      'Find a nice spot on the side of the street, look sad, and put your hand out. Someone might put a coin in it if you are charasmatic enough.',
      'Add some musical flair to your begging.',
      'Move the crowds with your stirring speeches.',
      'Charm your way into civic leadership.',
    ],
    yinYangEffect: [YinYangEffect.Yang, YinYangEffect.Yang, YinYangEffect.Yang, YinYangEffect.Yang],
    consequenceDescription: [
      'Increases charisma and provides a little money.',
      'Increases charisma and provides some money.',
      'Increases charisma and provides money.',
      'Increases charisma, provides money, and makes you wonder if there is more to life than just money and fame.',
    ],
    consequence: [
      () => {
        this.characterService.increaseAttribute('charisma', 0.1);
        this.characterService.increaseAttribute('performance', 0.1);
        this.characterService.status.stamina.value -= 5;
        let money = 3 + Math.log2(this.characterService.getAttributeValue('charisma'));
        if (this.familySpecialty === ActivityType.Begging) {
          money += money * 0.2;
        }
        money = this.characterService.updateMoney(money);
        this.Begging.lastIncome = money;
        this.beggingDays++;
        this.characterService.yang++;
      },
      () => {
        this.characterService.increaseAttribute('charisma', 0.2);
        this.characterService.increaseAttribute('performance', 0.1);
        this.characterService.status.stamina.value -= 5;
        let money = 10 + Math.log2(this.characterService.getAttributeValue('charisma'));
        if (this.familySpecialty === ActivityType.Begging) {
          money += money * 0.2;
        }
        money = this.characterService.updateMoney(money);
        this.Begging.lastIncome = money;
        this.beggingDays++;
        this.characterService.yang++;
      },
      () => {
        this.characterService.increaseAttribute('charisma', 0.3);
        this.characterService.increaseAttribute('performance', 0.1);
        this.characterService.status.stamina.value -= 5;
        let money = 20 + Math.log2(this.characterService.getAttributeValue('charisma') * 2);
        if (this.familySpecialty === ActivityType.Begging) {
          money += money * 0.2;
        }
        money = this.characterService.updateMoney(money);
        this.Begging.lastIncome = money;
        this.beggingDays++;
        this.characterService.yang++;
      },
      () => {
        this.characterService.increaseAttribute('charisma', 0.5);
        this.characterService.increaseAttribute('performance', 0.1);
        this.characterService.status.stamina.value -= 5;
        let money = 30 + Math.log2(this.characterService.getAttributeValue('charisma') * 10);
        if (this.familySpecialty === ActivityType.Begging) {
          money += money * 0.2;
        }
        money = this.characterService.updateMoney(money);
        this.Begging.lastIncome = money;
        this.beggingDays++;
        this.characterService.yang++;
      },
    ],
    resourceUse: [
      {
        stamina: 5,
      },
      {
        stamina: 5,
      },
      {
        stamina: 5,
      },
      {
        stamina: 5,
      },
    ],
    requirements: [
      {
        charisma: 3,
      },
      {
        charisma: 100,
        performance: 100,
      },
      {
        charisma: 5000,
        performance: 10000,
      },
      {
        charisma: 10000,
        performance: 1000000,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0, 0, 0, 0],
  };

  Cooking: Activity = {
    level: 0,
    name: ['Cooking', 'Soul Food Preparation', 'Divine Cooking'],
    location: LocationType.SmallTown,
    imageBaseName: 'cooking',
    activityType: ActivityType.Cooking,
    description: [
      'Work as a chef. If you have a cooking workstation of your own, you can even make some meals for yourself.',
      'Work as a spiritual chef, devoting great energy to creating food that feeds both body and soul. If you have a cooking workstation of your own, you can even make some meals for yourself.',
      'Create the most divine meals. You will need a cooking workstation worthy of you.',
    ],
    yinYangEffect: [YinYangEffect.None, YinYangEffect.None, YinYangEffect.None],
    consequenceDescription: [
      'Increases charisma and intelligence and provides a little money.',
      'Increases charisma, intelligence, and spirituality.',
      'Increases charisma, intelligence, and spirituality.',
    ],
    consequence: [
      () => {
        this.characterService.increaseAttribute('charisma', 0.05);
        this.characterService.increaseAttribute('intelligence', 0.1);
        this.characterService.increaseAttribute('cooking', 0.1);
        this.characterService.status.stamina.value -= 10;
        if (!this.unpaidActivities.includes(ActivityType.Cooking)) {
          let money =
            5 +
            Math.log2(
              (this.characterService.getAttributeValue('charisma') +
                2 * this.characterService.getAttributeValue('intelligence')) /
                3
            );
          if (this.familySpecialty === ActivityType.Cooking) {
            money += money * 0.2;
          }
          money = this.characterService.updateMoney(money);
          this.Cooking.lastIncome = money;
        }
      },
      () => {
        this.characterService.increaseAttribute('charisma', 0.5, true);
        this.characterService.increaseAttribute('intelligence', 1, true);
        this.characterService.increaseAttribute('spirituality', 0.001, true);
        this.characterService.increaseAttribute('cooking', 0.1);
        this.characterService.status.stamina.value -= 90;
        if (!this.unpaidActivities.includes(ActivityType.Cooking)) {
          let money =
            10 +
            Math.log2(
              (this.characterService.getAttributeValue('charisma') +
                2 * this.characterService.getAttributeValue('intelligence')) /
                3 +
                this.characterService.getAttributeValue('spirituality') * 10
            );
          if (this.familySpecialty === ActivityType.Cooking) {
            money += money * 0.2;
          }
          money = this.characterService.updateMoney(money);
          this.Cooking.lastIncome = money;
        }
      },
      () => {
        this.characterService.increaseAttribute('charisma', 10, true);
        this.characterService.increaseAttribute('intelligence', 10, true);
        this.characterService.increaseAttribute('spirituality', 1, true);
        this.characterService.increaseAttribute('cooking', 1);
        this.characterService.status.stamina.value -= 1000;
      },
    ],
    resourceUse: [
      {
        stamina: 10,
      },
      {
        stamina: 90,
      },
      {
        stamina: 1000,
      },
    ],
    requirements: [
      {
        charisma: 10,
        intelligence: 20,
      },
      {
        charisma: 10000,
        speed: 10000,
        intelligence: 20000,
        spirituality: 10,
        cooking: 1000,
      },
      {
        charisma: 1e35,
        speed: 1e35,
        intelligence: 1e35,
        spirituality: 1e25,
        cooking: 1e14,
      },
    ],
    divinityRequired: [false, false, true],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0, 0, 0],
  };

  Blacksmithing: Activity = {
    level: 0,
    name: ['Apprentice Blacksmithing', 'Journeyman Blacksmithing', 'Blacksmithing', 'Master Blacksmithing'],
    location: LocationType.LargeCity,
    imageBaseName: 'blacksmithing',
    activityType: ActivityType.Blacksmithing,
    description: [
      "Work for the local blacksmith. You mostly pump the bellows, but at least you're learning a trade.",
      'Mold metal into useful things. You might even produce something you want to keep now and then.',
      'Create useful and beautiful metal objects. You might produce a decent weapon occasionally.',
      'Work the forges like a true master.',
    ],
    yinYangEffect: [YinYangEffect.Both, YinYangEffect.Both, YinYangEffect.Both, YinYangEffect.Both],
    consequenceDescription: [
      'Increases strength and toughness and provides a little money.',
      'Increases strength, toughness, and money.',
      'Build your physical power, master your craft, and create weapons.',
      'Bring down your mighty hammer and create works of metal wonder.',
    ],
    consequence: [
      // grade 0
      () => {
        this.checkApprenticeship(ActivityType.Blacksmithing);
        this.characterService.increaseAttribute('strength', 0.1);
        this.characterService.increaseAttribute('toughness', 0.1);
        this.characterService.increaseAttribute('smithing', 0.1);
        this.characterService.status.stamina.value -= 25;
        if (!this.unpaidActivities.includes(ActivityType.Blacksmithing)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('strength') + this.characterService.getAttributeValue('toughness')
            ) + this.characterService.getAttributeValue('metalLore');
          if (this.familySpecialty === ActivityType.Blacksmithing) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Blacksmithing.lastIncome = money;
        }
        this.characterService.increaseAttribute('metalLore', 0.1);
        this.characterService.increaseAttribute('metalLore', 0.001);
        this.characterService.yin++;
        this.characterService.yang++;
      },
      // grade 1
      () => {
        this.checkApprenticeship(ActivityType.Blacksmithing);
        this.characterService.increaseAttribute('strength', 0.2);
        this.characterService.increaseAttribute('toughness', 0.2);
        this.characterService.increaseAttribute('smithing', 0.1);
        this.characterService.status.stamina.value -= 25;
        if (!this.unpaidActivities.includes(ActivityType.Blacksmithing)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('strength') + this.characterService.getAttributeValue('toughness')
            ) +
            this.characterService.getAttributeValue('metalLore') * 2;
          if (this.familySpecialty === ActivityType.Blacksmithing) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Blacksmithing.lastIncome = money;
        }
        this.characterService.increaseAttribute('metalLore', 0.2);
        this.characterService.increaseAttribute('fireLore', 0.02);
        this.characterService.yin++;
        this.characterService.yang++;
      },
      // grade 2
      () => {
        this.checkApprenticeship(ActivityType.Blacksmithing);
        this.characterService.increaseAttribute('strength', 0.5);
        this.characterService.increaseAttribute('toughness', 0.5);
        this.characterService.increaseAttribute('smithing', 0.1);
        this.characterService.status.stamina.value -= 25;
        if (!this.unpaidActivities.includes(ActivityType.Blacksmithing)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('strength') + this.characterService.getAttributeValue('toughness')
            ) +
            this.characterService.attributes.fireLore.value +
            this.characterService.getAttributeValue('metalLore') * 5;
          if (this.familySpecialty === ActivityType.Blacksmithing) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Blacksmithing.lastIncome = money;
        }
        this.characterService.increaseAttribute('metalLore', 0.3);
        this.characterService.increaseAttribute('fireLore', 0.05);
        this.characterService.yin++;
        this.characterService.yang++;
      },
      // grade 3
      () => {
        this.checkApprenticeship(ActivityType.Blacksmithing);
        this.characterService.increaseAttribute('strength', 1, true);
        this.characterService.increaseAttribute('toughness', 1, true);
        this.characterService.increaseAttribute('smithing', 0.1);
        this.characterService.status.stamina.value -= 50;
        if (!this.unpaidActivities.includes(ActivityType.Blacksmithing)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('strength') + this.characterService.getAttributeValue('toughness')
            ) +
            this.characterService.attributes.fireLore.value +
            this.characterService.getAttributeValue('metalLore') * 10;
          if (this.familySpecialty === ActivityType.Blacksmithing) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Blacksmithing.lastIncome = money;
        }
        this.characterService.increaseAttribute('metalLore', 0.5, true);
        this.characterService.increaseAttribute('fireLore', 0.1, true);
        this.pillMoldCounter++;
        if (this.pillMoldCounter > 1000) {
          this.pillMoldCounter = 0;
          this.inventoryService.addItem(this.itemRepoService.items['pillMold']);
        }
        this.characterService.yin++;
        this.characterService.yang++;
      },
    ],
    resourceUse: [
      {
        stamina: 25,
      },
      {
        stamina: 25,
      },
      {
        stamina: 25,
      },
      {
        stamina: 50,
      },
    ],
    requirements: [
      {
        strength: 50,
        toughness: 50,
      },
      {
        strength: 400,
        toughness: 400,
        metalLore: 1,
        smithing: 100,
      },
      {
        strength: 2000,
        toughness: 2000,
        metalLore: 10,
        fireLore: 1,
        smithing: 10000,
      },
      {
        strength: 10000,
        toughness: 10000,
        metalLore: 100,
        fireLore: 10,
        smithing: 1000000,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 2,
    moneyCost: [0, 0, 0, 0],
  };

  GatherHerbs: Activity = {
    level: 0,
    name: ['Gathering Herbs'],
    location: LocationType.SmallTown,
    imageBaseName: 'herbs',
    activityType: ActivityType.GatherHerbs,
    description: ['Search the natural world for useful herbs.'],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: ['Find herbs and learn about plants'],
    consequence: [
      () => {
        this.characterService.increaseAttribute('intelligence', 0.1);
        this.characterService.increaseAttribute('speed', 0.1);
        this.characterService.status.stamina.value -= 10;
        this.inventoryService.generateHerb();
        this.characterService.increaseAttribute('woodLore', 0.003);
        this.characterService.yang++;
        this.gainNatureSprirituality(0.1);
      },
    ],
    resourceUse: [
      {
        stamina: 10,
      },
    ],
    requirements: [
      {
        speed: 20,
        intelligence: 20,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Alchemy: Activity = {
    level: 0,
    name: ['Apprentice Alchemy', 'Journeyman Alchemy', 'Alchemy', 'Master Alchemy'],
    location: LocationType.LargeCity,
    imageBaseName: 'alchemy',
    activityType: ActivityType.Alchemy,
    description: [
      "Get a job at the alchemist's workshop. It smells awful but you might learn a few things.",
      'Get a cauldron and do a little brewing of your own.',
      'Open up your own alchemy shop.',
      'Brew power, precipitate life, stir in some magic, and create consumable miracles.',
    ],
    yinYangEffect: [YinYangEffect.Yin, YinYangEffect.Yin, YinYangEffect.Yin, YinYangEffect.Yin],
    consequenceDescription: [
      'Get smarter, make a few taels, and learn the secrets of alchemy.',
      'Get smarter, make money, practice your craft. If you have some herbs, you might make a usable potion or pill.',
      'Get smarter, make money, and make some decent potions or pills.',
      'Create amazing potions and pills.',
    ],
    consequence: [
      () => {
        this.checkApprenticeship(ActivityType.Alchemy);
        this.characterService.increaseAttribute('intelligence', 0.1);
        this.characterService.increaseAttribute('alchemy', 0.1);
        this.characterService.status.stamina.value -= 10;
        if (!this.unpaidActivities.includes(ActivityType.Alchemy)) {
          let money =
            Math.log2(this.characterService.getAttributeValue('intelligence')) +
            this.characterService.getAttributeValue('waterLore');
          if (this.familySpecialty === ActivityType.Alchemy) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Alchemy.lastIncome = money;
        }
        this.characterService.increaseAttribute('woodLore', 0.05);
        this.characterService.increaseAttribute('waterLore', 0.1);
        this.characterService.yin++;
      },
      () => {
        this.checkApprenticeship(ActivityType.Alchemy);
        this.characterService.increaseAttribute('intelligence', 0.2);
        this.characterService.increaseAttribute('alchemy', 0.1);
        this.characterService.status.stamina.value -= 10;
        if (!this.unpaidActivities.includes(ActivityType.Alchemy)) {
          let money =
            Math.log2(this.characterService.getAttributeValue('intelligence')) +
            this.characterService.getAttributeValue('waterLore') * 2;
          if (this.familySpecialty === ActivityType.Alchemy) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Alchemy.lastIncome = money;
        }
        this.characterService.increaseAttribute('woodLore', 0.1);
        this.characterService.increaseAttribute('waterLore', 0.2);
        this.characterService.yin++;
      },
      () => {
        this.checkApprenticeship(ActivityType.Alchemy);
        this.characterService.increaseAttribute('intelligence', 0.5);
        this.characterService.increaseAttribute('alchemy', 0.1);
        this.characterService.status.stamina.value -= 10;
        if (!this.unpaidActivities.includes(ActivityType.Alchemy)) {
          let money =
            Math.log2(this.characterService.getAttributeValue('intelligence')) +
            this.characterService.getAttributeValue('waterLore') * 5;
          if (this.familySpecialty === ActivityType.Alchemy) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Alchemy.lastIncome = money;
        }
        this.characterService.increaseAttribute('woodLore', 0.15);
        this.characterService.increaseAttribute('waterLore', 0.3);
        this.characterService.yin++;
      },
      () => {
        this.checkApprenticeship(ActivityType.Alchemy);
        this.characterService.increaseAttribute('intelligence', 1, true);
        this.characterService.increaseAttribute('alchemy', 0.1);
        this.characterService.status.stamina.value -= 20;
        if (!this.unpaidActivities.includes(ActivityType.Alchemy)) {
          let money =
            Math.log2(this.characterService.getAttributeValue('intelligence')) +
            this.characterService.getAttributeValue('waterLore') * 10;
          if (this.familySpecialty === ActivityType.Alchemy) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Alchemy.lastIncome = money;
        }
        this.characterService.increaseAttribute('woodLore', 0.2, true);
        this.characterService.increaseAttribute('waterLore', 0.6, true);
        this.characterService.yin++;
      },
    ],
    resourceUse: [
      {
        stamina: 10,
      },
      {
        stamina: 10,
      },
      {
        stamina: 10,
      },
      {
        stamina: 20,
      },
    ],
    requirements: [
      {
        intelligence: 200,
      },
      {
        intelligence: 1000,
        waterLore: 1,
        alchemy: 100,
      },
      {
        intelligence: 8000,
        waterLore: 100,
        woodLore: 10,
        alchemy: 10000,
      },
      {
        intelligence: 100000,
        waterLore: 1000,
        woodLore: 100,
        fireLore: 10,
        alchemy: 1000000,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 2,
    moneyCost: [0, 0, 0, 0],
  };

  Merchant: Activity = {
    level: 0,
    name: ['Hawking Wares', 'Vending', 'Shopkeeping', 'Investing'],
    location: LocationType.SmallTown,
    imageBaseName: 'merchant',
    activityType: ActivityType.Merchant,
    description: [
      "Sell your stuff for a little money. You'll need a shopfront of some kind.",
      "Sell your stuff at a markup. You'll need a shopfront of some kind.",
      "Sell your stuff at a large markup. You'll need a shopfront of some kind.",
      "Become a moneylender and make some real money. You'll need a shopfront of some kind.",
    ],
    yinYangEffect: [YinYangEffect.None, YinYangEffect.None, YinYangEffect.None, YinYangEffect.None],
    consequenceDescription: [
      'Trades whatever you have in your shopfront for items available at the store.',
      'Sells whatever you have in your shopfront.',
      'Sells whatever you have in your shopfront.',
      'Sells whatever you have in your shopfront and uses your wealth to make more wealth. It takes money to make money!',
    ],
    consequence: [
      () => {
        this.characterService.increaseAttribute('charisma', 0.01);
        this.characterService.increaseAttribute('intelligence', 0.01);
        this.characterService.increaseAttribute('haggling', 0.01);
        this.characterService.status.stamina.value -= 20;
      },
      () => {
        this.characterService.increaseAttribute('charisma', 0.02);
        this.characterService.increaseAttribute('intelligence', 0.02);
        this.characterService.increaseAttribute('haggling', 0.02);
        this.characterService.status.stamina.value -= 30;
      },
      () => {
        this.characterService.increaseAttribute('charisma', 0.05);
        this.characterService.increaseAttribute('intelligence', 0.05);
        this.characterService.increaseAttribute('haggling', 0.05);
        this.characterService.status.stamina.value -= 40;
      },
      () => {
        this.characterService.increaseAttribute('charisma', 0.1);
        this.characterService.increaseAttribute('intelligence', 0.1);
        this.characterService.increaseAttribute('haggling', 0.1);
        this.characterService.status.stamina.value -= 100;
        this.characterService.updateMoney(this.characterService.money * 0.0000273);
      },
    ],
    resourceUse: [
      {
        stamina: 20,
      },
      {
        stamina: 30,
      },
      {
        stamina: 40,
      },
      {
        stamina: 100,
      },
    ],
    requirements: [
      {
        charisma: 1000,
        intelligence: 1000,
      },
      {
        charisma: 20000,
        intelligence: 20000,
        haggling: 20000,
      },
      {
        charisma: 5000000,
        intelligence: 5000000,
        haggling: 5000000,
      },
      {
        charisma: 1e12,
        intelligence: 1e12,
        haggling: 1e12,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0, 0, 0, 0],
  };

  ChopWood: Activity = {
    level: 0,
    name: ['Chopping Wood'],
    location: LocationType.Forest,
    imageBaseName: 'chopping',
    activityType: ActivityType.ChopWood,
    description: ['Work as a woodcutter, cutting logs in the forest.'],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: ['Get a log and learn about plants.'],
    consequence: [
      () => {
        this.characterService.increaseAttribute('strength', 0.1);
        this.characterService.status.stamina.value -= 10;
        this.inventoryService.addItem(this.inventoryService.getWood());
        this.characterService.increaseAttribute('woodLore', 0.01);
        this.characterService.yang++;
        this.gainNatureSprirituality(0.1);
      },
    ],
    resourceUse: [
      {
        stamina: 10,
      },
    ],
    requirements: [
      {
        strength: 100,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Woodworking: Activity = {
    level: 0,
    name: ['Apprentice Woodworking', 'Journeyman Woodworking', 'Woodworking', 'Master Woodworking'],
    location: LocationType.SmallTown,
    imageBaseName: 'woodworking',
    activityType: ActivityType.Woodworking,
    description: [
      "Work in a woodcarver's shop.",
      'Carve wood into useful items.',
      'Open your own woodworking shop.',
      'Carve pure poetry in wooden form.',
    ],
    yinYangEffect: [YinYangEffect.Yang, YinYangEffect.Yang, YinYangEffect.Yang, YinYangEffect.Yang],
    consequenceDescription: [
      'Increases strength and intelligence and provides a little money.',
      'Increases strength and intelligence and provides a little money. You may make something you want to keep now and then.',
      'Increases strength and intelligence, earn some money, create wooden equipment.',
      'Create the best of wooden weapons.',
    ],
    consequence: [
      () => {
        this.checkApprenticeship(ActivityType.Woodworking);
        this.characterService.increaseAttribute('strength', 0.1);
        this.characterService.increaseAttribute('intelligence', 0.1);
        this.characterService.increaseAttribute('woodwork', 0.1);
        this.characterService.status.stamina.value -= 20;
        if (!this.unpaidActivities.includes(ActivityType.Woodworking)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('strength') +
                this.characterService.getAttributeValue('intelligence')
            ) + this.characterService.getAttributeValue('woodLore');
          if (this.familySpecialty === ActivityType.Woodworking) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Woodworking.lastIncome = money;
        }
        this.characterService.increaseAttribute('woodLore', 0.001);
        this.characterService.yang++;
      },
      () => {
        this.checkApprenticeship(ActivityType.Woodworking);
        this.characterService.increaseAttribute('strength', 0.2);
        this.characterService.increaseAttribute('intelligence', 0.2);
        this.characterService.increaseAttribute('woodwork', 0.1);
        this.characterService.status.stamina.value -= 20;
        if (!this.unpaidActivities.includes(ActivityType.Woodworking)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('strength') +
                this.characterService.getAttributeValue('intelligence')
            ) +
            this.characterService.getAttributeValue('woodLore') * 2;
          if (this.familySpecialty === ActivityType.Woodworking) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Woodworking.lastIncome = money;
        }
        this.characterService.increaseAttribute('woodLore', 0.005);
        this.characterService.yang++;
      },
      () => {
        this.checkApprenticeship(ActivityType.Woodworking);
        this.characterService.increaseAttribute('strength', 0.5);
        this.characterService.increaseAttribute('intelligence', 0.5);
        this.characterService.increaseAttribute('woodwork', 0.1);
        this.characterService.status.stamina.value -= 20;
        if (!this.unpaidActivities.includes(ActivityType.Woodworking)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('strength') +
                this.characterService.getAttributeValue('intelligence')
            ) +
            this.characterService.getAttributeValue('woodLore') * 5;

          if (this.familySpecialty === ActivityType.Woodworking) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Woodworking.lastIncome = money;
        }
        this.characterService.increaseAttribute('woodLore', 0.02);
        this.characterService.yang++;
      },
      () => {
        this.checkApprenticeship(ActivityType.Woodworking);
        this.characterService.increaseAttribute('strength', 1, true);
        this.characterService.increaseAttribute('intelligence', 1, true);
        this.characterService.increaseAttribute('woodwork', 0.1);
        this.characterService.status.stamina.value -= 40;
        if (!this.unpaidActivities.includes(ActivityType.Woodworking)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('strength') +
                this.characterService.getAttributeValue('intelligence')
            ) +
            this.characterService.getAttributeValue('woodLore') * 10;
          if (this.familySpecialty === ActivityType.Woodworking) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Woodworking.lastIncome = money;
        }
        this.characterService.increaseAttribute('woodLore', 0.6, true);
        this.pillBoxCounter++;
        if (this.pillBoxCounter > 1000) {
          this.pillBoxCounter = 0;
          this.inventoryService.addItem(this.itemRepoService.items['pillBox']);
        }
        this.characterService.yang++;
      },
    ],
    resourceUse: [
      {
        stamina: 20,
      },
      {
        stamina: 20,
      },
      {
        stamina: 20,
      },
      {
        stamina: 40,
      },
    ],
    requirements: [
      {
        strength: 100,
        intelligence: 100,
      },
      {
        strength: 800,
        intelligence: 800,
        woodLore: 1,
        woodwork: 100,
      },
      {
        strength: 2000,
        intelligence: 2000,
        woodLore: 10,
        woodwork: 10000,
      },
      {
        strength: 10000,
        intelligence: 10000,
        woodLore: 100,
        woodwork: 1000000,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 2,
    moneyCost: [0, 0, 0, 0],
  };

  Leatherworking: Activity = {
    level: 0,
    name: ['Apprentice Leatherworking', 'Journeyman Leatherworking', 'Leatherworking', 'Master Leatherworking'],
    location: LocationType.SmallTown,
    imageBaseName: 'leatherworking',
    activityType: ActivityType.Leatherworking,
    description: [
      'Work in a tannery, where hides are turned into leather items.',
      'Convert hides into leather items.',
      'Open your own tannery.',
      'Fashion!',
    ],
    yinYangEffect: [YinYangEffect.Both, YinYangEffect.Both, YinYangEffect.Both, YinYangEffect.Both],
    consequenceDescription: [
      'Increases speed and toughness and provides a little money.',
      'Increases speed and toughness and provides a little money. You may make something you want to keep now and then.',
      'Increases speed and toughness, earn some money, create leather equipment.',
      'Create the fanciest pants you can imagine. Maybe some boots, too.',
    ],
    consequence: [
      () => {
        this.checkApprenticeship(ActivityType.Leatherworking);
        this.characterService.increaseAttribute('speed', 0.1);
        this.characterService.increaseAttribute('toughness', 0.1);
        this.characterService.status.stamina.value -= 20;
        if (!this.unpaidActivities.includes(ActivityType.Leatherworking)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('speed') + this.characterService.getAttributeValue('toughness')
            ) + this.characterService.getAttributeValue('earthLore');
          if (this.familySpecialty === ActivityType.Leatherworking) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Leatherworking.lastIncome = money;
        }
        this.characterService.increaseAttribute('earthLore', 0.001);
        this.characterService.increaseAttribute('leatherwork', 0.1);
        this.characterService.yin++;
        this.characterService.yang++;
      },
      () => {
        this.checkApprenticeship(ActivityType.Leatherworking);
        this.characterService.increaseAttribute('speed', 0.2);
        this.characterService.increaseAttribute('toughness', 0.2);
        this.characterService.status.stamina.value -= 20;
        if (!this.unpaidActivities.includes(ActivityType.Leatherworking)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('speed') + this.characterService.getAttributeValue('toughness')
            ) +
            this.characterService.getAttributeValue('earthLore') * 2;
          if (this.familySpecialty === ActivityType.Leatherworking) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Leatherworking.lastIncome = money;
        }
        this.characterService.increaseAttribute('earthLore', 0.005);
        this.characterService.increaseAttribute('leatherwork', 0.1);
        this.characterService.yin++;
        this.characterService.yang++;
      },
      () => {
        this.checkApprenticeship(ActivityType.Leatherworking);
        this.characterService.increaseAttribute('speed', 0.5);
        this.characterService.increaseAttribute('toughness', 0.5);
        this.characterService.status.stamina.value -= 20;
        if (!this.unpaidActivities.includes(ActivityType.Leatherworking)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('speed') + this.characterService.getAttributeValue('toughness')
            ) +
            this.characterService.getAttributeValue('earthLore') * 5;
          if (this.familySpecialty === ActivityType.Leatherworking) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Leatherworking.lastIncome = money;
        }
        this.characterService.increaseAttribute('earthLore', 0.02);
        this.characterService.increaseAttribute('leatherwork', 0.1);
        this.characterService.yin++;
        this.characterService.yang++;
      },
      () => {
        this.checkApprenticeship(ActivityType.Leatherworking);
        this.characterService.increaseAttribute('speed', 1, true);
        this.characterService.increaseAttribute('toughness', 1, true);
        this.characterService.status.stamina.value -= 40;
        if (!this.unpaidActivities.includes(ActivityType.Leatherworking)) {
          let money =
            Math.log2(
              this.characterService.getAttributeValue('speed') + this.characterService.getAttributeValue('toughness')
            ) +
            this.characterService.getAttributeValue('earthLore') * 10;
          if (this.familySpecialty === ActivityType.Leatherworking) {
            money += money * 0.2;
          }
          money *= this.incomeMultiplier;
          money = this.characterService.updateMoney(money);
          this.Leatherworking.lastIncome = money;
        }
        this.characterService.increaseAttribute('earthLore', 0.6, true);
        this.characterService.increaseAttribute('leatherwork', 0.1);
        this.pillPouchCounter++;
        if (this.pillPouchCounter > 1000) {
          this.pillPouchCounter = 0;
          this.inventoryService.addItem(this.itemRepoService.items['pillPouch']);
        }
        this.characterService.yin++;
        this.characterService.yang++;
      },
    ],
    resourceUse: [
      {
        stamina: 20,
      },
      {
        stamina: 20,
      },
      {
        stamina: 20,
      },
      {
        stamina: 40,
      },
    ],
    requirements: [
      {
        speed: 100,
        toughness: 100,
      },
      {
        speed: 800,
        toughness: 800,
        earthLore: 1,
        leatherwork: 100,
      },
      {
        speed: 2000,
        toughness: 2000,
        earthLore: 10,
        leatherwork: 10000,
      },
      {
        speed: 10000,
        toughness: 10000,
        earthLore: 100,
        leatherwork: 1000000,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 2,
    moneyCost: [0, 0, 0, 0],
  };

  FormationCreation: Activity = {
    level: 0,
    name: [
      'Apprentice Formation Creation',
      'Journeyman Formation Creation',
      'Formation Creation',
      'Master Formation Creation',
    ],
    location: LocationType.SmallTown,
    imageBaseName: 'formationCreation',
    activityType: ActivityType.FormationCreation,
    description: [
      'Work under a formation master to learn the basics of creating formation flags, talismans, arrays, and other essential parts of kits that can help you in battle.<br><br>This requires expertise in many other professions before you can even begin to practice it.',
      'Practice the essentials in creating formation flags, talismans, arrays, and other parts of kits that can help you in battle.<br><br>This requires expertise in many other professions.',
      'Work on your own in creating formation flags, talismans, arrays, and other essential parts of kits that can help you in battle.<br><br>This requires expertise in many other professions.',
      'Masterfully create formation flags, talismans, arrays, and other essential parts of kits that can help you in battle.',
    ],
    yinYangEffect: [YinYangEffect.Both, YinYangEffect.Both, YinYangEffect.Both, YinYangEffect.Both],
    consequenceDescription: [
      'If you have a formation workstation, you can make some weak formations kits.',
      'If you have a formation workstation, you can make some simple formations kits.',
      'If you have a formation workstation, you can make some formations kits.',
      'If you have a formation workstation, you can make some excellent formations kits.',
    ],
    consequence: [
      () => {
        this.checkApprenticeship(ActivityType.FormationCreation);
        this.characterService.increaseAttribute('formationMastery', 0.1);
        this.characterService.status.stamina.value -= 100;
        if (!this.unpaidActivities.includes(ActivityType.FormationCreation)) {
          let money =
            this.characterService.getAttributeValue('smithing') +
            this.characterService.attributes.cooking.value +
            this.characterService.getAttributeValue('alchemy') +
            this.characterService.getAttributeValue('woodwork') +
            this.characterService.getAttributeValue('leatherwork') +
            this.characterService.getAttributeValue('formationMastery');
          money *= this.incomeMultiplier * 10;
          money = this.characterService.updateMoney(money);
          this.FormationCreation.lastIncome = money;
        }
        this.characterService.yin++;
        this.characterService.yang++;
      },
      () => {
        this.checkApprenticeship(ActivityType.FormationCreation);
        this.characterService.increaseAttribute('formationMastery', 0.2);
        this.characterService.status.stamina.value -= 200;
        if (!this.unpaidActivities.includes(ActivityType.FormationCreation)) {
          let money =
            this.characterService.getAttributeValue('smithing') +
            this.characterService.attributes.cooking.value +
            this.characterService.getAttributeValue('alchemy') +
            this.characterService.getAttributeValue('woodwork') +
            this.characterService.getAttributeValue('leatherwork') +
            this.characterService.getAttributeValue('formationMastery');
          money *= this.incomeMultiplier * 100;
          money = this.characterService.updateMoney(money);
          this.FormationCreation.lastIncome = money;
        }
        this.characterService.yin++;
        this.characterService.yang++;
      },
      () => {
        this.checkApprenticeship(ActivityType.FormationCreation);
        this.characterService.increaseAttribute('formationMastery', 0.5);
        this.characterService.status.stamina.value -= 500;
        if (!this.unpaidActivities.includes(ActivityType.FormationCreation)) {
          let money =
            this.characterService.getAttributeValue('smithing') +
            this.characterService.attributes.cooking.value +
            this.characterService.getAttributeValue('alchemy') +
            this.characterService.getAttributeValue('woodwork') +
            this.characterService.getAttributeValue('leatherwork') +
            this.characterService.getAttributeValue('formationMastery');
          money *= this.incomeMultiplier * 1000;
          money = this.characterService.updateMoney(money);
          this.FormationCreation.lastIncome = money;
        }
        this.characterService.yin++;
        this.characterService.yang++;
      },
      () => {
        this.checkApprenticeship(ActivityType.FormationCreation);
        this.characterService.increaseAttribute('formationMastery', 1);
        this.characterService.status.stamina.value -= 1000;
        if (!this.unpaidActivities.includes(ActivityType.FormationCreation)) {
          let money =
            this.characterService.getAttributeValue('smithing') +
            this.characterService.attributes.cooking.value +
            this.characterService.getAttributeValue('alchemy') +
            this.characterService.getAttributeValue('woodwork') +
            this.characterService.getAttributeValue('leatherwork') +
            this.characterService.getAttributeValue('formationMastery');
          money *= this.incomeMultiplier * 5000;
          money = this.characterService.updateMoney(money);
          this.FormationCreation.lastIncome = money;
        }
        this.characterService.yin++;
        this.characterService.yang++;
      },
    ],
    resourceUse: [
      {
        stamina: 100,
      },
      {
        stamina: 200,
      },
      {
        stamina: 500,
      },
      {
        stamina: 1000,
      },
    ],
    requirements: [
      {
        smithing: 100,
        cooking: 100,
        alchemy: 100,
        woodwork: 100,
        leatherwork: 100,
      },
      {
        smithing: 10000,
        cooking: 10000,
        alchemy: 10000,
        woodwork: 10000,
        leatherwork: 10000,
        formationMastery: 1000,
      },
      {
        smithing: 1000000,
        cooking: 1000000,
        alchemy: 1000000,
        woodwork: 1000000,
        leatherwork: 1000000,
        formationMastery: 10000,
      },
      {
        smithing: 100000000,
        cooking: 100000000,
        alchemy: 100000000,
        woodwork: 100000000,
        leatherwork: 100000000,
        formationMastery: 100000,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 2,
    moneyCost: [0, 0, 0, 0],
  };

  Plowing: Activity = {
    level: 0,
    name: ['Plowing Land'],
    location: LocationType.SmallTown,
    imageBaseName: 'plowing',
    activityType: ActivityType.Plowing,
    description: ['Plow an unused plot of land into a field for growing crops.'],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: ['Increases strength and speed.'],
    consequence: [
      () => {
        this.farmService.plowPlot();
        this.characterService.status.stamina.value -= 50;
        this.characterService.increaseAttribute('strength', 0.1);
        this.characterService.increaseAttribute('speed', 0.1);
        this.characterService.increaseAttribute('woodLore', 0.001);
        this.characterService.increaseAttribute('earthLore', 0.001);
        this.characterService.yang++;
        this.gainNatureSprirituality(0.1);
      },
    ],
    resourceUse: [
      {
        stamina: 50,
      },
    ],
    requirements: [
      {
        strength: 10,
        speed: 10,
      },
    ],
    landRequirements: 1,
    unlocked: false,
    relockable: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Clearing: Activity = {
    level: 0,
    name: ['Clearing Land'],
    location: LocationType.SmallTown,
    imageBaseName: 'clearing',
    activityType: ActivityType.Clearing,
    description: ['Clear a fallow plot of farmland into an empty plot of land.'],
    yinYangEffect: [YinYangEffect.Yin],
    consequenceDescription: ['Increases strength and speed.'],
    consequence: [
      () => {
        this.farmService.clearPlot();
        this.characterService.status.stamina.value -= 50;
        this.characterService.increaseAttribute('strength', 0.1);
        this.characterService.increaseAttribute('speed', 0.1);
        this.characterService.increaseAttribute('woodLore', 0.001);
        this.characterService.increaseAttribute('earthLore', 0.001);
        this.characterService.yin++;
        this.gainNatureSprirituality(0.1);
      },
    ],
    resourceUse: [
      {
        stamina: 50,
      },
    ],
    requirements: [
      {
        strength: 10,
        speed: 10,
      },
    ],
    fallowLandRequirements: 1,
    unlocked: false,
    relockable: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Farming: Activity = {
    level: 0,
    name: ['Farming'],
    location: LocationType.SmallTown,
    imageBaseName: 'farming',
    activityType: ActivityType.Farming,
    description: [
      "Cultivate the crops in your fields. This is a waste of time if you don't have planted fields ready to work.",
    ],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: ['Increases strength and speed and helps your fields to produce more food.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 20;
        let farmPower = Math.floor(
          Math.log10(
            this.characterService.getAttributeValue('woodLore') + this.characterService.getAttributeValue('earthLore')
          )
        );
        if (farmPower < 1) {
          farmPower = 1;
        }
        this.farmService.workFields(farmPower);
        this.characterService.increaseAttribute('strength', 0.1);
        this.characterService.increaseAttribute('speed', 0.1);
        this.characterService.increaseAttribute('woodLore', 0.001);
        this.characterService.increaseAttribute('earthLore', 0.001);
        this.characterService.yang++;
        this.gainNatureSprirituality(0.1);
      },
    ],
    resourceUse: [
      {
        stamina: 20,
      },
    ],
    requirements: [
      {
        strength: 10,
        speed: 10,
      },
    ],
    farmedLandRequirements: 1,
    unlocked: false,
    relockable: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Mining: Activity = {
    level: 0,
    name: ['Mining'],
    location: LocationType.SmallTown,
    imageBaseName: 'mining',
    activityType: ActivityType.Mining,
    description: ['Dig in the ground for usable minerals.'],
    yinYangEffect: [YinYangEffect.Yin],
    consequenceDescription: ['Increases strength and sometimes finds something useful.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 20;
        this.characterService.increaseAttribute('strength', 0.1);
        this.characterService.increaseAttribute('earthLore', 0.05);
        this.miningCounter++;
        if (this.miningCounter % 2 === 1) {
          this.inventoryService.addItem(this.itemRepoService.items['coal']);
        }
        if (this.miningCounter > 5) {
          this.miningCounter = 0;
          this.inventoryService.addItem(this.inventoryService.getOre());
        }
        this.characterService.yin++;
      },
    ],
    resourceUse: [
      {
        stamina: 20,
      },
    ],
    requirements: [
      {
        strength: 70,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Smelting: Activity = {
    level: 0,
    name: ['Smelting'],
    location: LocationType.SmallTown,
    imageBaseName: 'smelting',
    activityType: ActivityType.Smelting,
    description: [
      'Smelt metal ores and fuel into usable metal. You can even keep the metal bars if you have a smelter of your own.',
    ],
    yinYangEffect: [YinYangEffect.Both],
    consequenceDescription: [
      'Increases toughness and intelligence. If you have metal ores, you can make them into bars.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 20;
        this.characterService.increaseAttribute('toughness', 0.1);
        this.characterService.increaseAttribute('intelligence', 0.1);
        this.characterService.increaseAttribute('metalLore', 0.01);
        this.characterService.yin++;
        this.characterService.yang++;
      },
    ],
    resourceUse: [
      {
        stamina: 20,
      },
    ],
    requirements: [
      {
        toughness: 100,
        intelligence: 100,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Hunting: Activity = {
    level: 0,
    name: ['Hunting'],
    location: LocationType.Forest,
    imageBaseName: 'hunting',
    activityType: ActivityType.Hunting,
    description: ['Hunt for animals in the nearby woods.'],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: ['Increases speed and a good hunt provides some meat.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 50;
        this.characterService.increaseAttribute('speed', 0.1);
        let counterSatisfied = 10;
        if (this.homeService.bedroomFurniture.find(item => item?.id === 'dogKennel')) {
          counterSatisfied = 5;
        }
        if (this.followerService.huntingBonus) {
          counterSatisfied = 1;
        }
        this.characterService.increaseAttribute('animalHandling', 0.1);
        this.huntingCounter++;
        if (this.huntingCounter > counterSatisfied) {
          this.huntingCounter = 0;
          let quantity = 1;
          if (this.pantheonService.getGod(GOD_ARTEMIS)!.timesDefeated() > 0) {
            quantity += this.farmService.conceptMultiplier;
          }
          this.inventoryService.addItem(this.itemRepoService.items['meat'], quantity);
          this.inventoryService.addItem(
            this.inventoryService.getHide(),
            Math.floor(this.followerService.jobs['hunter'].totalPower / 20)
          );
        }
        this.characterService.yang++;
        this.gainNatureSprirituality(0.1);
      },
    ],
    resourceUse: [
      {
        stamina: 50,
      },
    ],
    requirements: [
      {
        speed: 200,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Fishing: Activity = {
    level: 0,
    name: ['Fishing'],
    location: LocationType.SmallPond,
    imageBaseName: 'fishing',
    // cormorant fishing later!
    activityType: ActivityType.Fishing,
    description: ['Grab your net and see if you can catch some fish.'],
    yinYangEffect: [YinYangEffect.Yin],
    consequenceDescription: ['Increases intelligence and strength and you might catch a fish.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 30;
        this.characterService.increaseAttribute('strength', 0.1);
        this.characterService.increaseAttribute('intelligence', 0.1);
        this.characterService.increaseAttribute('animalHandling', 0.02);
        this.characterService.increaseAttribute('waterLore', 0.01);
        this.fishingCounter++;
        let counterSatisfied = 10;
        if (this.homeService.bedroomFurniture.find(item => item?.id === 'cormorantCage')) {
          counterSatisfied = 5;
        }
        if (this.fishingCounter > counterSatisfied) {
          this.fishingCounter = 0;
          this.inventoryService.addItem(this.itemRepoService.items['carp']);
        }
        this.characterService.yin++;
        this.gainNatureSprirituality(0.1);
        const tidesConcept = this.contemplationService.getConcept(CONCEPT_TIDES);
        if (tidesConcept && tidesConcept.progress > 0) {
          this.contemplationService.tick(Math.floor(Math.log2(tidesConcept.progress + 2)));
        }
      },
    ],
    resourceUse: [
      {
        stamina: 30,
      },
    ],
    requirements: [
      {
        strength: 15,
        intelligence: 15,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Burning: Activity = {
    level: 0,
    name: ['Burning Things'],
    location: LocationType.SmallTown,
    imageBaseName: 'burning',
    activityType: ActivityType.Burning,
    description: ['Light things on fire and watch them burn.'],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: ['You will be charged for what you burn. Teaches you to love fire.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 5;
        const moneyCost = this.characterService.increaseAttribute('fireLore', 0.1);
        this.characterService.updateMoney(0 - moneyCost);
        this.characterService.yang++;
      },
    ],
    resourceUse: [
      {
        stamina: 5,
      },
    ],
    requirements: [
      {
        intelligence: 10,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  BalanceChi: Activity = {
    level: 0,
    name: ['Balance Your Chi'],
    location: LocationType.Self,
    imageBaseName: 'balance',
    activityType: ActivityType.BalanceChi,
    description: ['Balance the flow of your chi and widen your meridians.'],
    yinYangEffect: [YinYangEffect.Balance],
    consequenceDescription: ['Increases your weakest lore.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 100;
        let lowStat = 'earthLore' as AttributeType;
        for (const attribute of ['metalLore', 'woodLore', 'waterLore', 'fireLore'] as AttributeType[]) {
          if (this.characterService.getAttributeValue(attribute) < this.characterService.getAttributeValue(lowStat)) {
            lowStat = attribute;
          }
        }
        let value = 0.01;
        if (this.characterService.qiUnlocked || this.characterService.easyMode) {
          value = 0.1;
        }
        this.characterService.increaseAttribute(lowStat, value, true);
        this.characterService.increaseAttribute('spirituality', 0.001, true);
        if (this.characterService.yin > this.characterService.yang) {
          this.characterService.yang++;
        } else {
          this.characterService.yin++;
        }
      },
    ],
    resourceUse: [
      {
        stamina: 100,
      },
    ],
    requirements: [
      {
        strength: 1000,
        speed: 1000,
        toughness: 1000,
        charisma: 1000,
        intelligence: 1000,
        earthLore: 1000,
        metalLore: 1000,
        woodLore: 1000,
        waterLore: 1000,
        fireLore: 1000,
        spirituality: 1,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  BodyCultivation: Activity = {
    level: 0,
    name: ['Body Cultivation'],
    location: LocationType.Self,
    imageBaseName: 'bodycultivation',
    activityType: ActivityType.BodyCultivation,
    description: [
      'Focus on the development of your body. Unblock your meridians, let your chi flow, and prepare your body for immortality.',
    ],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: ['Increases your physical abilities and strengthen your aptitudes in them.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 100;
        this.characterService.increaseAttribute('strength', 1, true);
        this.characterService.increaseAttribute('speed', 1, true);
        this.characterService.increaseAttribute('toughness', 1, true);
        this.characterService.attributes.strength.aptitude += 0.1;
        this.characterService.attributes.speed.aptitude += 0.1;
        this.characterService.attributes.toughness.aptitude += 0.1;
        this.characterService.increaseAttribute('spirituality', 0.001, true);
        this.characterService.yang++;
      },
    ],
    resourceUse: [
      {
        stamina: 100,
      },
    ],
    requirements: [
      {
        strength: 5000,
        speed: 5000,
        toughness: 5000,
        spirituality: 1,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  MindCultivation: Activity = {
    level: 0,
    name: ['Mind Cultivation'],
    location: LocationType.Self,
    imageBaseName: 'mindcultivation',
    activityType: ActivityType.MindCultivation,
    description: [
      'Focus on the development of your mind. Unblock your meridians, let your chi flow, and prepare your mind for immortality.',
    ],
    yinYangEffect: [YinYangEffect.Yin],
    consequenceDescription: ['Increases your mental abilities and strengthen your aptitudes in them.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 100;
        this.characterService.increaseAttribute('intelligence', 1, true);
        this.characterService.increaseAttribute('charisma', 1, true);
        this.characterService.attributes.intelligence.aptitude += 0.1;
        this.characterService.attributes.charisma.aptitude += 0.1;
        this.characterService.increaseAttribute('spirituality', 0.001, true);
        this.characterService.yin++;
      },
    ],
    resourceUse: [
      {
        stamina: 100,
      },
    ],
    requirements: [
      {
        charisma: 5000,
        intelligence: 5000,
        spirituality: 1,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  CoreCultivation: Activity = {
    level: 0,
    name: ['Core Cultivation'],
    location: LocationType.Self,
    imageBaseName: 'corecultivation',
    activityType: ActivityType.CoreCultivation,
    description: ['Focus on the development of your soul core.'],
    yinYangEffect: [YinYangEffect.Both],
    consequenceDescription: [
      'A very advanced cultivation technique. Make sure you have achieved a deep understanding of elemental balance before attempting this. Gives you a small chance of increasing your Qi capabilities.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 200;
        if (this.characterService.qiUnlocked) {
          this.coreCultivationCounter++;
          if (this.coreCultivationCounter > 100) {
            this.coreCultivationCounter = 0;
            this.characterService.increaseMaxQi(1);
            this.characterService.status.qi.value++;
          }
        }
        this.characterService.yang++;
        this.characterService.yin++;
      },
    ],
    resourceUse: [
      {
        stamina: 200,
      },
    ],
    requirements: [
      {
        woodLore: 1000,
        waterLore: 1000,
        fireLore: 1000,
        metalLore: 1000,
        earthLore: 1000,
        spirituality: 1000,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  SoulCultivation: Activity = {
    level: 0,
    name: ['Soul Cultivation', 'Divine Cultivation', 'Olympian Cultivation'],
    location: LocationType.Self,
    imageBaseName: 'soulcultivation',
    activityType: ActivityType.SoulCultivation,
    description: [
      'Focus on the development of your immortal soul.',
      'Focus on the development of your divine soul.',
      'Use the knowledge you have gained from foreign gods to improve the development of your divine soul.',
    ],
    yinYangEffect: [YinYangEffect.Balance, YinYangEffect.Balance, YinYangEffect.Balance],
    consequenceDescription: [
      "An immortal's cultivation technique. Balance your attributes and your lore, and improve yourself in every way.",
      "An divine being's cultivation technique. Balance your attributes and your lore, and improve yourself in every way.",
      'An advanced divine cultivation technique. Improve your divinity in every way.',
    ],
    consequence: [
      () => {
        this.characterService.status.health.value -= 1000;
        let lowStat = 'earthLore' as AttributeType;
        for (const attribute of ['metalLore', 'woodLore', 'waterLore', 'fireLore'] as AttributeType[]) {
          if (this.characterService.getAttributeValue(attribute) < this.characterService.getAttributeValue(lowStat)) {
            lowStat = attribute;
          }
        }
        this.characterService.increaseAttribute(lowStat, 1, true);

        lowStat = 'strength' as AttributeType;
        for (const attribute of ['speed', 'toughness', 'intelligence', 'charisma'] as AttributeType[]) {
          if (this.characterService.getAttributeValue(attribute) < this.characterService.getAttributeValue(lowStat)) {
            lowStat = attribute;
          }
        }
        this.characterService.increaseAttribute(lowStat, 1, true);
        this.characterService.increaseAttribute('spirituality', 0.01, true);

        this.characterService.healthBonusSoul++;
        this.characterService.status.stamina.max++;
        this.characterService.increaseMaxQi(1);
        this.characterService.recalculateDerivedStats();
        this.characterService.checkOverage();
        if (this.characterService.yin > this.characterService.yang) {
          this.characterService.yang++;
        } else {
          this.characterService.yin++;
        }
      },
      () => {
        this.characterService.status.qi.value -= 10000 / (this.characterService.qiCompressionLevel + 1);
        let lowStat = 'earthLore' as AttributeType;
        for (const attribute of ['metalLore', 'woodLore', 'waterLore', 'fireLore'] as AttributeType[]) {
          if (this.characterService.getAttributeValue(attribute) < this.characterService.getAttributeValue(lowStat)) {
            lowStat = attribute;
          }
        }
        this.characterService.increaseAttribute(lowStat, 100, true);

        lowStat = 'strength' as AttributeType;
        for (const attribute of ['speed', 'toughness', 'intelligence', 'charisma'] as AttributeType[]) {
          if (this.characterService.getAttributeValue(attribute) < this.characterService.getAttributeValue(lowStat)) {
            lowStat = attribute;
          }
        }
        this.characterService.increaseAttribute(lowStat, 100, true);
        this.characterService.increaseAttribute('spirituality', 1, true);

        this.characterService.healthBonusSoul += 100;
        this.characterService.healthBonusDivine += 10;
        this.characterService.status.stamina.max += 100;
        this.characterService.increaseMaxQi(100);
        this.characterService.recalculateDerivedStats();
        this.characterService.checkOverage();
        if (this.characterService.yin > this.characterService.yang) {
          this.characterService.yang += 10;
        } else {
          this.characterService.yin += 10;
        }
      },
      () => {
        this.characterService.status.qi.value -= 100000 / (this.characterService.qiCompressionLevel + 1);
        let lowStat = 'earthLore' as AttributeType;
        for (const attribute of ['metalLore', 'woodLore', 'waterLore', 'fireLore'] as AttributeType[]) {
          if (this.characterService.getAttributeValue(attribute) < this.characterService.getAttributeValue(lowStat)) {
            lowStat = attribute;
          }
        }
        this.characterService.increaseAttribute(lowStat, 1000, true);

        lowStat = 'strength' as AttributeType;
        for (const attribute of ['speed', 'toughness', 'intelligence', 'charisma'] as AttributeType[]) {
          if (this.characterService.getAttributeValue(attribute) < this.characterService.getAttributeValue(lowStat)) {
            lowStat = attribute;
          }
        }
        this.characterService.increaseAttribute(lowStat, 1000, true);
        this.characterService.increaseAttribute('spirituality', 100, true);

        this.characterService.healthBonusSoul += 1000;
        this.characterService.healthBonusDivine += 100;
        this.characterService.status.stamina.max += 1000;
        this.characterService.increaseMaxQi(1000);
        this.characterService.recalculateDerivedStats();
        this.characterService.checkOverage();
        if (this.characterService.yin > this.characterService.yang) {
          this.characterService.yang += 100;
        } else {
          this.characterService.yin += 100;
        }
      },
    ],
    resourceUse: [
      {
        health: 1000,
      },
      {
        qi: 10000,
      },
      {
        qi: 100000,
      },
    ],
    requirements: [
      {
        spirituality: 1e15,
      },
      {
        spirituality: 1e25,
      },
      {
        spirituality: 1e32,
      },
    ],
    immortalityRequired: [true, true, true],
    divinityRequired: [false, true, true],
    conceptRequirements: ['', CONCEPT_DIVINITY, ''],
    conceptRequirementsLevel: [0, 1e12, 0],
    extraRequirements: [
      () => true,
      () => true,
      () => (this.pantheonService.getGod(GOD_ZEUS)?.timesDefeated() || 0) > 0,
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    downgradable: true,
    moneyCost: [0, 0, 0],
  };

  InfuseEquipment: Activity = {
    level: 0,
    name: ['Infuse Equipment'],
    location: LocationType.Self,
    imageBaseName: 'infuseequipment',
    activityType: ActivityType.InfuseEquipment,
    description: ['Infuse the power of a gem into your equipment.'],
    yinYangEffect: [YinYangEffect.Both],
    consequenceDescription: ['An advanced magical technique.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 200;
        this.characterService.status.qi.value -= 10 / (this.characterService.qiCompressionLevel + 1);
        this.characterService.yang++;
        this.characterService.yin++;
      },
    ],
    resourceUse: [
      {
        stamina: 200,
        qi: 10,
      },
    ],
    requirements: [
      {
        strength: 2e7,
        toughness: 2e7,
        speed: 2e7,
        spirituality: 10000,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  InfuseBody: Activity = {
    level: 0,
    name: ['Infuse Body'],
    location: LocationType.Self,
    imageBaseName: 'infusebody',
    activityType: ActivityType.InfuseBody,
    description: [
      'Direct your magical energy into reinforcing your physical body, making it healthier and more able to sustain damage without falling.',
    ],
    yinYangEffect: [YinYangEffect.Both],
    consequenceDescription: ['Make sure you have enough magical power before attempting this.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 200;
        if (
          this.characterService.qiUnlocked &&
          this.characterService.status.qi.value >= 10 / (this.characterService.qiCompressionLevel + 1)
        ) {
          this.characterService.status.qi.value -= 10 / (this.characterService.qiCompressionLevel + 1);
          this.characterService.healthBonusMagic++;
        }
        if (this.characterService.god()) {
          this.characterService.healthBonusDivine++;
        }
        this.characterService.recalculateDerivedStats();
        this.characterService.yang++;
        this.characterService.yin++;
      },
    ],
    resourceUse: [
      {
        stamina: 200,
        qi: 10,
      },
    ],
    requirements: [
      {
        woodLore: 1000,
        waterLore: 1000,
        fireLore: 1000,
        metalLore: 1000,
        earthLore: 1000,
        spirituality: 1000,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ExtendLife: Activity = {
    level: 0,
    name: ['Extending Life'],
    location: LocationType.Self,
    imageBaseName: 'extendlife',
    activityType: ActivityType.ExtendLife,
    description: ['Direct your magical energy into extending your lifespan, making you live longer.'],
    yinYangEffect: [YinYangEffect.Both],
    consequenceDescription: ['Make sure you have enough magical power before attempting this.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 400;
        if (
          this.characterService.qiUnlocked &&
          this.characterService.status.qi.value >= 20 / (this.characterService.qiCompressionLevel + 1)
        ) {
          this.characterService.status.qi.value -= 20 / (this.characterService.qiCompressionLevel + 1);
          if (this.characterService.magicLifespan < 36500 * (1 + this.characterService.qiCompressionLevel)) {
            this.characterService.magicLifespan += 10;
          }
        }
        this.characterService.yang++;
        this.characterService.yin++;
      },
    ],
    resourceUse: [
      {
        stamina: 400,
        qi: 20,
      },
    ],
    requirements: [
      {
        woodLore: 10000,
        waterLore: 10000,
        fireLore: 10000,
        metalLore: 10000,
        earthLore: 10000,
        spirituality: 10000,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Recruiting: Activity = {
    level: 0,
    name: ['Recruiting Followers'],
    location: LocationType.LargeCity,
    imageBaseName: 'recruiting',
    activityType: ActivityType.Recruiting,
    description: ['Look for followers willing to serve you.'],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: [
      'Gives you a small chance of finding a follower, if you are powerful enough to attract any.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 100;
        if (!this.followerService.followersUnlocked) {
          this.logService.log(
            LogTopic.FOLLOWER,
            'Every potential follower ignores your recruiting efforts after sensing your low cultivation.'
          );
          return;
        }
        if (this.characterService.money < 1000000) {
          this.logService.log(LogTopic.FOLLOWER, "You don't have the funds required to recruit anyone.");
          return;
        }
        this.characterService.updateMoney(-1000000);
        this.recruitingCounter++;
        if (this.recruitingCounter > 100) {
          this.recruitingCounter = 0;
          this.followerService.generateFollower();
        }
        this.characterService.yang++;
      },
    ],
    resourceUse: [
      {
        stamina: 100,
      },
    ],
    requirements: [
      {
        charisma: 5e7,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [1000000],
  };

  TrainingFollowers: Activity = {
    level: 0,
    name: ['Training Followers'],
    location: LocationType.LargeCity,
    imageBaseName: 'trainingfollowers',
    activityType: ActivityType.TrainingFollowers,
    description: ['Train your followers to make them more powerful.'],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: [
      'Gives one of your followers some experience. They might learn more if you are a better leader.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 1000;
        this.followerService.trainFollower(10 * Math.log10(this.characterService.getAttributeValue('charisma')), false);
        this.characterService.yang++;
      },
    ],
    resourceUse: [
      {
        stamina: 1000,
      },
    ],
    requirements: [
      {
        charisma: 1e10,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Taunting: Activity = {
    level: 0,
    name: ['Looking for Trouble'],
    location: LocationType.Self,
    imageBaseName: 'taunting',
    activityType: ActivityType.Taunting,
    description: ['Go looking for an enemy and call them out to battle.'],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: ['Has a chance to incite a fight.'],
    consequence: [
      () => {
        this.tauntCounter++;
        if (this.tauntCounter > 20 || this.battleService.autoTroubleUnlocked) {
          this.battleService.trouble();
          this.tauntCounter = 0;
        }
        this.characterService.yang++;
      },
    ],
    resourceUse: [{}],
    requirements: [
      {
        strength: 100,
        toughness: 100,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  CombatTraining: Activity = {
    level: 0,
    name: ['Combat Training'],
    location: LocationType.Self,
    imageBaseName: 'combattraining',
    activityType: ActivityType.CombatTraining,
    description: [
      'Hone every fiber of your being to martial sepremacy. Your experience in the Hell of Mirrors allowed you to examine your own combat form and understand how to improve it. Now all you need is practice.',
    ],
    yinYangEffect: [YinYangEffect.Both],
    consequenceDescription: ['Trains your Combat Mastery.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 10000;
        this.characterService.increaseAttribute('combatMastery', 0.01, true);
        this.characterService.yang++;
        this.characterService.yin++;
      },
    ],
    resourceUse: [
      {
        stamina: 10000,
      },
    ],
    requirements: [
      {
        combatMastery: 1,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  PetRecruiting: Activity = {
    level: 0,
    name: ['Finding Pets'],
    location: LocationType.SmallTown,
    imageBaseName: 'findingpets',
    activityType: ActivityType.PetRecruiting,
    description: ['Look for animals that want to be your pets.'],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: ['Uses 100,000 food. Gives you a small chance of finding a pet.'],
    consequence: [
      () => {
        if (this.inventoryService.getQuantityByType('food') < 100000) {
          return;
        }
        this.characterService.status.stamina.value -= 100;
        if (this.inventoryService.consume('food', 100000, true) <= 0) {
          return;
        }
        this.characterService.increaseAttribute('animalHandling', 1, true);
        if (this.followerService.followersUnlocked) {
          this.petRecruitingCounter++;
          if (this.petRecruitingCounter > 100) {
            this.petRecruitingCounter = 0;
            this.followerService.generateFollower(true);
          }
        }
        this.characterService.yang++;
        this.gainNatureSprirituality(1);
      },
    ],
    resourceUse: [
      {
        stamina: 100,
      },
    ],
    requirements: [
      {
        animalHandling: 1e14,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  PetTraining: Activity = {
    level: 0,
    name: ['Training Pets'],
    location: LocationType.SmallTown,
    imageBaseName: 'trainingpets',
    activityType: ActivityType.PetTraining,
    description: ['Train your pets to make them more powerful.'],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: [
      'Uses 100k food. Gives you a small chance for each pet of increasing their power. They might learn more if you are a better with animals.',
    ],
    consequence: [
      () => {
        if (this.inventoryService.getQuantityByType('food') < 100000) {
          return;
        }
        this.characterService.status.stamina.value -= 1000;
        // Consuming this food is kind of expensive performance wise, but since the stacks are so high
        // it would be impractical to ask players to keep so much in inventory. Maybe we can keep track of
        // a hidden temporary food value or something in the future?
        if (this.inventoryService.consume('food', 100000, true) <= 0) {
          return;
        }
        this.characterService.increaseAttribute('animalHandling', 1, true);
        this.followerService.trainFollower(
          10 * Math.log10(this.characterService.getAttributeValue('animalHandling')),
          true
        );
        this.characterService.yang++;
        this.gainNatureSprirituality(1);
      },
    ],
    resourceUse: [
      {
        stamina: 1000,
      },
    ],
    requirements: [
      {
        animalHandling: 1e18,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  PurifyGems: Activity = {
    level: 0,
    name: ['Purifying Gems'],
    location: LocationType.Self,
    imageBaseName: 'purifyinggems',
    activityType: ActivityType.PurifyGems,
    description: ['Purify corrupted spirit gems into life gems.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Uses a corrupted spirit gem.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 100000;
        const corruptedGemStackIndex = this.inventoryService.itemStacks.findIndex(
          itemStack =>
            itemStack.item?.type === LOOT_TYPE_GEM &&
            itemStack.item.subtype === EFFECT_CORRUPTION &&
            itemStack.quantity >= 1
        );
        if (corruptedGemStackIndex !== -1) {
          const corruptedGemStack = this.inventoryService.itemStacks[corruptedGemStackIndex];
          corruptedGemStack.quantity--;
          if (corruptedGemStack.quantity === 0) {
            this.inventoryService.setItemEmptyStack(corruptedGemStackIndex);
          }
          this.inventoryService.addItem(
            this.inventoryService.generateSpiritGem(corruptedGemStack!.item!.value / 5, 'life')
          );
        }
      },
    ],
    resourceUse: [
      {
        stamina: 100000,
      },
    ],
    requirements: [
      {
        spirituality: 1e24,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ExtractGems: Activity = {
    level: 0,
    name: ['Extracting Gems'],
    location: LocationType.Self,
    imageBaseName: 'extractinggems',
    activityType: ActivityType.ExtractGems,
    description: [
      'Use a ' +
        WORKSTATION_GEM_EXTRACTOR +
        ' and your gemologist followers to extract raw spirit energy from spirit gems.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Uses gems from your inventory.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 1000;
        this.characterService.status.qi.value -= 1000 / (this.characterService.qiCompressionLevel + 1);
      },
    ],
    resourceUse: [
      {
        stamina: 1000,
        qi: 1000,
      },
    ],
    requirements: [
      {
        spirituality: 1e24,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  SynthesizingGems: Activity = {
    level: 0,
    name: ['Synthesizing Gems'],
    location: LocationType.Self,
    imageBaseName: 'synthesizinggems',
    activityType: ActivityType.SynthesizingGems,
    description: ['Use your understanding of creation to generate artificial spirit gems.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Uses some taels to create a gem.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 100000;
        let creationPower = 1;
        let creationQuantity = 0;
        const creation_concepts = this.contemplationService.concepts.filter(
          concept => concept.effect.includes(CONCEPT_EFFECT_CREATION) && concept.progress > 0
        );
        for (const concept of creation_concepts) {
          creationPower += Math.ceil(4 * Math.log2(2 + concept.progress));
          creationQuantity += Math.ceil(Math.log10(10 + concept.progress));
        }
        const gemToCreate = this.inventoryService.generateSpiritGem(creationPower);
        const price = gemToCreate.value * creationQuantity * 10;
        if (this.characterService.checkMoney(price)) {
          this.characterService.updateMoney(0 - price);
          this.inventoryService.addItem(gemToCreate, creationQuantity);
        }
      },
    ],
    resourceUse: [
      {
        stamina: 100000,
      },
    ],
    requirements: [{}],
    conceptRequirements: [CONCEPT_CREATION],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  RefineTechniques: Activity = {
    level: 0,
    name: ['Refine Techniques'],
    location: LocationType.Self,
    imageBaseName: 'refiningtechniques',
    activityType: ActivityType.RefineTechniques,
    description: [
      'Refine your family techniques.<br>You will need a dedicated training chamber in your home and at least one Technique Master follower.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      'Use your training chamber to improve the family technique that you have selected for refinement.',
    ],
    consequence: [
      () => {
        const trainingChambers = this.homeService.workstations.filter(ws => ws.id === WORKSTATION_TRAINING_CHAMBER);
        if (trainingChambers.length <= 0 || this.locationService?.currentRealm === Realm.Hell) {
          this.logService.log(
            LogTopic.EVENT,
            "You fail to refine any techniques because you don't have access to a dedicated training chamber workstation."
          );
          return;
        }
        const followerPower = this.followerService.jobs[FOLLOWER_TYPE_TECHNIQUE_MASTER].totalPower;
        if (followerPower < 1) {
          this.logService.log(
            LogTopic.EVENT,
            "You fail to refine any techniques because you don't have access to a technique master to help you train."
          );
          return;
        }
        const technique = this.battleService.techniques.find(t => t.refinementFocus);
        if (!technique) {
          this.logService.log(
            LogTopic.EVENT,
            "You fail to refine any techniques because you don't have a technique selected as the focus for refinement."
          );
          return;
        }
        this.characterService.status.stamina.value -= 10000;
        for (const chamber of trainingChambers) {
          this.battleService.refineTechnique(
            technique,
            chamber.techniqueRefinementAspect || TECHNIQUE_REFINEMENT_POWER,
            followerPower
          );
        }
      },
    ],
    resourceUse: [
      {
        stamina: 10000,
      },
    ],
    requirements: [
      {
        combatMastery: 1,
      },
    ],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ManipulateEnergy: Activity = {
    level: 0,
    name: ['Manipulating Energy'],
    location: LocationType.Self,
    imageBaseName: 'manipulatingenergy',
    activityType: ActivityType.ManipulateEnergy,
    description: [
      'Manipulate absorbed energy, allowing you to use an Energy Manipulator workstation to convert energy between different forms.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Use an Energy Manipulator workstation.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 10000;
      },
    ],
    resourceUse: [
      {
        stamina: 10000,
      },
    ],
    requirements: [
      {
        wisdom: 1,
        justice: 1,
      },
    ],
    divinityRequired: [true],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  BurnMoney: Activity = {
    level: 0,
    name: ['Burn Money'],
    location: LocationType.Self,
    realm: Realm.Hell,
    activityType: ActivityType.BurnMoney,
    description: ['Burn mortal realm money to receive hell money.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Burns a huge pile of mortal money. Gives you some hell money.'],
    consequence: [
      () => {
        if (this.characterService.money < 1e6) {
          this.logService.log(
            LogTopic.EVENT,
            "You fail to burn the money that you don't have, and feel pretty dumb for trying."
          );
          return;
        }
        this.characterService.updateMoney(-1e6);
        this.hellService!.burnedMoney += 1e6;
        if (this.hellService!.fasterHellMoney) {
          this.characterService.updateHellMoney(10);
        } else {
          this.characterService.updateHellMoney(1);
        }
      },
    ],
    resourceUse: [
      {
        stamina: 10,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [1e6],
  };

  hellRecruiting: Activity = {
    level: 0,
    name: ['Recruiting the Damned'],
    location: LocationType.TongueRipping,
    realm: Realm.Hell,
    activityType: ActivityType.HellRecruiting,
    description: ['Look for followers willing to help you.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Uses 1000 hell money. Gives you a small chance of finding a follower.'],
    consequence: [
      () => {
        if (this.characterService.getAttributeValue('charisma') < 1e6) {
          this.logService.log(LogTopic.EVENT, 'You completely fail to catch the attention of any of the damned.');
          return;
        }
        if (this.characterService.hellMoney < 1000) {
          this.logService.injury(
            LogTopic.EVENT,
            "You don't have enough hell money. The damned souls around you team up with the demons to give you a beating."
          );
          this.characterService.status.health.value -= this.characterService.status.health.max * 0.2;
          if (this.characterService.status.health.value <= 0) {
            this.battleService.beaten = true;
          }
          return;
        }
        this.characterService.status.stamina.value -= 100;
        this.characterService.updateHellMoney(-1000);
        if (Math.random() < 0.01) {
          this.followerService.generateFollower(false, 'damned');
          this.logService.log(LogTopic.EVENT, 'Your recruiting efforts seem to infuriate the demons here.');
        } else {
          this.logService.log(
            LogTopic.EVENT,
            'You pass around some bribes but fail to find any interested followers today.'
          );
        }
      },
    ],
    resourceUse: [
      {
        stamina: 100,
      },
    ],
    requirements: [{}],
    unlocked: false,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Rehabilitation: Activity = {
    level: 0,
    name: ['Rehabilitate Ruffian'],
    location: LocationType.Steamers,
    realm: Realm.Hell,
    activityType: ActivityType.Rehabilitation,
    description: [
      'You recognize a bunch of the ruffians here as people who used to beat and rob you in your past lives. Perhaps you can give them some some friendly rehabilitation. With your fists.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      'Uses 10 hell money as bait. Breaks a ruffian out of their basket and picks a fight with them.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 100;
        this.battleService.addEnemy({
          name: 'Ruffian',
          baseName: 'deadruffian',
          health: 100,
          maxHealth: 100,
          defense: 10,
          defeatEffect: 'respawnDouble',
          loot: [],
          techniques: [
            {
              name: 'Attack',
              ticks: 0,
              ticksRequired: 10,
              baseDamage: 10,
              unlocked: true,
            },
          ],
          location: this.locationService?.location || LocationType.Steamers,
        });
      },
    ],
    resourceUse: [
      {
        stamina: 100,
      },
    ],
    requirements: [{}],
    unlocked: false,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  HonorAncestors: Activity = {
    level: 0,
    name: ['Honor Ancestors'],
    location: LocationType.TreesOfKnives,
    realm: Realm.Hell,
    activityType: ActivityType.HonorAncestors,
    description: [
      'You look around and realize that you have many family members and ancestors here. You should probably give them some credit for what they have done for you. And some money.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Uses 1 hell money.'],
    consequence: [
      () => {
        if (this.characterService.hellMoney < 1) {
          this.logService.log(
            LogTopic.EVENT,
            'Your ancestors are not impressed with your lack of financial offerings.'
          );
          return;
        }
        this.characterService.updateHellMoney(-1);
        this.inventoryService.addItem(this.itemRepoService.items['tokenOfGratitude']);
      },
    ],
    resourceUse: [
      {
        stamina: 10,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  CopperMining: Activity = {
    level: 0,
    name: ['Copper Mining'],
    location: LocationType.CopperPillars,
    realm: Realm.Hell,
    activityType: ActivityType.CopperMining,
    description: [
      "The copper pillars here look like they're made of a decent grade of copper. It looks like you have enough slack in your chains to turn and break off some pieces.",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Produces one copper bar.'],
    consequence: [
      () => {
        if (this.characterService.getAttributeValue('strength') < 1e24) {
          this.logService.log(LogTopic.EVENT, "You try to crack into the pillar, but you're not strong enough.");
          return;
        }
        this.characterService.status.stamina.value -= 100000;
        this.inventoryService.addItem(this.itemRepoService.items['copperBar']);
      },
    ],
    resourceUse: [
      {
        stamina: 100000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ForgeHammer: Activity = {
    level: 0,
    name: ['Forge Hammer'],
    location: LocationType.CopperPillars,
    realm: Realm.Hell,
    activityType: ActivityType.ForgeHammer,
    description: [
      'Shape a bar of copper into a hammer using your bare hands. This would be so much easier with an anvil and tools.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Produces the worst hammer in the world.'],
    consequence: [
      () => {
        if (this.characterService.getAttributeValue('strength') < 1e24) {
          this.logService.log(
            LogTopic.EVENT,
            'Your weak muscles flinch at the very thought of trying to mold metal by hand.'
          );
          return;
        }
        this.characterService.status.stamina.value -= 100000;
        if (this.inventoryService.consume(ITEM_TYPE_METAL, 1) > 0) {
          const newHammer: Equipment = {
            id: 'weapon',
            imageFile: 'copperHammer',
            name: 'Copper Hammer',
            type: 'equipment',
            slot: 'rightHand',
            value: 1,
            weaponStats: {
              baseDamage: 1,
              material: ITEM_TYPE_METAL,
              baseName: 'hammer',
            },
            description: 'A crude copper hammer.',
            shopable: false,
          };
          this.inventoryService.addItem(newHammer);
        }
      },
    ],
    resourceUse: [
      {
        stamina: 100000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ClimbMountain: Activity = {
    level: 0,
    name: ['Climb the Mountain'],
    location: LocationType.MountainOfKnives,
    realm: Realm.Hell,
    activityType: ActivityType.ClimbMountain,
    description: [
      "Take another step up the mountain. The path before you seems exceptionally jagged. Maybe you shouldn't have killed so very many little spiders.",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Works off some of that murderous karma you have built up.'],
    consequence: [
      () => {
        if (
          this.characterService.getAttributeValue('strength') < 1e24 ||
          this.characterService.getAttributeValue('toughness') < 1e24
        ) {
          this.logService.log(
            LogTopic.EVENT,
            'Your legs give out before you can take a single step up the mountain. Maybe if you were stronger and tougher you could climb.'
          );
          return;
        }
        this.characterService.status.stamina.value -= 1000;
        this.hellService!.mountainSteps++;
      },
    ],
    resourceUse: [
      {
        stamina: 1000,
      },
    ],
    requirements: [
      {
        strength: 1e24,
        toughness: 1e24,
      },
    ],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  AttackClimbers: Activity = {
    level: 0,
    name: ['Attack Climbers'],
    location: LocationType.MountainOfKnives,
    realm: Realm.Hell,
    activityType: ActivityType.AttackClimbers,
    description: [
      "The murderers on this mountain look pretty distracted. It wouldn't be hard to knock them down to the bottom.",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Knock a climber off the mountain.'],
    consequence: [
      () => {
        this.hellService!.mountainSteps = 0;
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  MeltMountain: Activity = {
    level: 0,
    name: ['Melt the Mountain'],
    location: LocationType.MountainOfIce,
    realm: Realm.Hell,
    activityType: ActivityType.MeltMountain,
    description: [
      "The mountain is far to slippery climb. The only way you're getting to the top is to bring the top down to you.",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Focus your connection to fire and melt that sucker down.'],
    consequence: [
      () => {
        if (this.characterService.attributes.fireLore.value < 1e16) {
          this.logService.log(LogTopic.EVENT, "Your connection to fire isn't nearly as strong as you thought it was.");
          return;
        }

        const numberSpawned = Math.log10(this.characterService.attributes.fireLore.value);
        for (let i = 0; i < numberSpawned; i++) {
          this.battleService.addEnemy({
            name: 'Ice Golem',
            baseName: 'icegolem',
            health: 1e15,
            maxHealth: 1e15,
            defense: 1e6,
            loot: [this.itemRepoService.items['iceCore']],
            techniques: [
              {
                name: 'Attack',
                ticks: 0,
                ticksRequired: 10,
                baseDamage: 1e6,
                unlocked: true,
              },
            ],
            location: this.locationService?.location || LocationType.MountainOfIce,
          });
        }
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  FreezeMountain: Activity = {
    level: 0,
    name: ['Rockify the Lava'],
    location: LocationType.MountainOfFire,
    realm: Realm.Hell,
    activityType: ActivityType.FreezeMountain,
    description: ['Swimming in lava is less fun that it seemed like it would be.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Focus your connection to water and turn that lava back to stone.'],
    consequence: [
      () => {
        if (this.characterService.getAttributeValue('waterLore') < 1e16) {
          this.logService.log(LogTopic.EVENT, "Your connection to water isn't nearly as strong as you thought it was.");
          return;
        }
        const numberSpawned = Math.log10(this.characterService.getAttributeValue('waterLore'));
        for (let i = 0; i < numberSpawned; i++) {
          this.battleService.addEnemy({
            name: 'Lava Golem',
            baseName: 'lavagolem',
            health: 1e15,
            maxHealth: 1e15,
            defense: 1e6,
            loot: [this.itemRepoService.items['fireCore']],
            techniques: [
              {
                name: 'Attack',
                ticks: 0,
                ticksRequired: 10,
                baseDamage: 1e6,
                unlocked: true,
              },
            ],
            location: this.locationService?.location || LocationType.MountainOfFire,
          });
        }
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  HealAnimals: Activity = {
    level: 0,
    name: ['Heal Animals'],
    location: LocationType.CattlePit,
    realm: Realm.Hell,
    activityType: ActivityType.HealAnimals,
    description: [
      'You notice that not all the animals here are frenzied killers. Some of them are sick, wounded, and miserable. You resolve to do what good you can here.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Heals an animal.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 10000;
        this.characterService.status.qi.value -= 10000 / (this.characterService.qiCompressionLevel + 1);
        this.hellService!.animalsHealed++;
      },
    ],
    resourceUse: [
      {
        stamina: 10000,
        qi: 10000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  LiftBoulder: Activity = {
    level: 0,
    name: ['Lift the Boulder Higher'],
    location: LocationType.CrushingBoulder,
    realm: Realm.Hell,
    activityType: ActivityType.LiftBoulder,
    description: ['The boulder is heavy, but you are strong. See how high you can lift it.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Lift it!'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 10000;
        this.characterService.status.qi.value -= 10000 / (this.characterService.qiCompressionLevel + 1);
        this.hellService!.boulderHeight++;
      },
    ],
    resourceUse: [
      {
        stamina: 10000,
        qi: 10000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  HellSwim: Activity = {
    level: 0,
    name: ['Swim Deeper into the Blood'],
    location: LocationType.BloodPool,
    realm: Realm.Hell,
    activityType: ActivityType.HellSwim,
    description: ['Swim down further into the crimson depths.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Make some progress and reduce health by 1000.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 2000;
        this.characterService.status.health.value -= 1000;
        this.hellService!.swimDepth++;
      },
    ],
    resourceUse: [
      {
        stamina: 2000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  SearchForExit: Activity = {
    level: 0,
    name: ['Search for the Exit'],
    location: LocationType.WrongfulDead,
    realm: Realm.Hell,
    activityType: ActivityType.SearchForExit,
    description: [
      "The lost souls here are searching for a way out, and they can't seem to see the portal you came in on. You could help them search for the exit they're seeking.",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Has a chance of finding the exit based on your intelligence.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 200000;
        if (this.characterService.getAttributeValue('intelligence') <= 1e24) {
          this.logService.log(
            LogTopic.EVENT,
            'You stumble around completely lost like the rest of the souls here. If only you were smarter.'
          );
          return;
        }
        const threshold = Math.log10(this.characterService.getAttributeValue('intelligence') - 1e24) * 0.00001;
        if (Math.random() < threshold) {
          this.hellService!.exitFound = true;
        }
      },
    ],
    resourceUse: [
      {
        stamina: 200000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  TeachTheWay: Activity = {
    level: 0,
    name: ['Teach the Way to the Exit'],
    location: LocationType.WrongfulDead,
    realm: Realm.Hell,
    activityType: ActivityType.TeachTheWay,
    description: ["If you've discovered the way to the exit, you could teach the other damned souls here the way out."],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Help the wrongful dead to escape.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 200000;

        if (!this.hellService!.exitFound) {
          this.logService.log(LogTopic.EVENT, "You fail miserably at teaching a way you don't know yourself.");
          return;
        }

        if (this.characterService.getAttributeValue('charisma') <= 1e24) {
          this.logService.log(LogTopic.EVENT, 'The damned souls completely ignore your attempts at instruction.');
          return;
        }
        const numberTaught = Math.floor(Math.log10(this.characterService.getAttributeValue('charisma') - 1e24));
        this.hellService!.soulsEscaped += numberTaught;
      },
    ],
    resourceUse: [
      {
        stamina: 200000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  Interrogate: Activity = {
    level: 0,
    name: ['Interrogate the Damned'],
    location: LocationType.Dismemberment,
    realm: Realm.Hell,
    activityType: ActivityType.Interrogate,
    description: [
      'Find out where the tomb looters here hid their stolen treasures. You might be able to reverse some of the damage they have done.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Has a chance to make a treasure map based on your charisma.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 1000;
        if (this.characterService.getAttributeValue('charisma') <= 1e24) {
          this.logService.log(LogTopic.EVENT, 'The damned here completely ignore you attempts.');
          return;
        }
        const threshold = Math.log10(this.characterService.getAttributeValue('charisma') - 1e24) * 0.00001;
        if (Math.random() < threshold) {
          this.inventoryService.addItem(this.itemRepoService.items['treasureMap']);
        } else {
          this.logService.log(
            LogTopic.EVENT,
            'You almost talk a soul into telling you where their treasure is hidden.'
          );
        }
      },
    ],
    resourceUse: [
      {
        stamina: 1000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  RecoverTreasure: Activity = {
    level: 0,
    name: ['Recover a Treasure'],
    location: LocationType.Dismemberment,
    realm: Realm.Hell,
    activityType: ActivityType.RecoverTreasure,
    description: [
      "Recover a stolen relic. You'll need all your wits to find it even if you have one the sketchy maps the damned can provide.",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Has a chance to recover a relic using a treasure map.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 1000;
        if (this.characterService.getAttributeValue('intelligence') <= 1e24) {
          this.logService.log(
            LogTopic.EVENT,
            "The puzzle your best puzzling but can't figure out how to even start on this relic."
          );
          return;
        }
        const threshold = Math.log10(this.characterService.getAttributeValue('intelligence') - 1e24) * 0.00001;
        if (Math.random() < threshold) {
          if (this.inventoryService.consume('treasureMap') > 0) {
            this.inventoryService.addItem(this.itemRepoService.items['stolenRelic']);
          }
        } else {
          this.logService.log(
            LogTopic.EVENT,
            "You think you're getting close to figuring out where this relic is. If only you were more clever."
          );
        }
      },
    ],
    resourceUse: [
      {
        stamina: 1000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ReplaceTreasure: Activity = {
    level: 0,
    name: ['Replace a Treasure'],
    location: LocationType.Dismemberment,
    realm: Realm.Hell,
    activityType: ActivityType.ReplaceTreasure,
    description: [
      "Return a stolen relic to the tomb where it came from. You'll need to be quick to avoid the tomb's traps.",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Has a chance to successully put a relic back based on your speed.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 1000;
        if (this.characterService.getAttributeValue('speed') <= 1e24) {
          this.logService.log(LogTopic.EVENT, 'You are too slow to even attempt replacing a treasure.');
          return;
        }
        const threshold = Math.log10(this.characterService.getAttributeValue('speed') - 1e24) * 0.00001;
        if (Math.random() < threshold) {
          if (this.inventoryService.consume('stolenRelic') > 0) {
            this.hellService!.relicsReturned++;
          }
        } else {
          this.logService.log(
            LogTopic.EVENT,
            'You make a good effort to run through the tomb, but you fail. Try harder!'
          );
        }
      },
    ],
    resourceUse: [
      {
        stamina: 1000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  EndureTheMill: Activity = {
    level: 0,
    name: ['Endure the Mill'],
    location: LocationType.Mills,
    realm: Realm.Hell,
    activityType: ActivityType.Endure,
    description: [
      "Trapped under the millstone like this, there's not much you can do but endure the punishment. Fortunately, you probably never went out looking for tiny spiders to squash, right?",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Try not to give up. You can do this!'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 1000;
        // TODO: tune this
        const damage = Math.max(100000 - this.characterService.getAttributeValue('toughness') / 1e23, 100);
        this.characterService.status.health.value -= damage;
        if (this.characterService.status.health.value <= 0) {
          this.battleService.beaten = true;
        } else {
          this.hellService!.timesCrushed++;
        }
      },
    ],
    resourceUse: [
      {
        stamina: 1000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ExamineContracts: Activity = {
    level: 0,
    name: ['Examine Contracts'],
    location: LocationType.Saws,
    realm: Realm.Hell,
    activityType: ActivityType.ExamineContracts,
    description: [
      "As if the saw-wielding demons weren't bad enough, this place is a haven for fiendish bureaucrats. Huge piles of paper containing the contracts, covenants, bylaws, stipulations, regulations, and heretofor unspecified legal nonsense for this hell. Maybe if you go through them carefully, you can find a loophole to get yourself an audience with the boss.",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Requires lots of stamina because hellish legalese is so incredibly boring.'],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 500000;
        if (this.characterService.getAttributeValue('intelligence') <= 1e24) {
          this.logService.log(LogTopic.EVENT, "You can't even begin to read the complex contracts.");
          return;
        }
        const threshold = Math.log10(this.characterService.getAttributeValue('intelligence') - 1e24) * 0.00001;
        if (Math.random() < threshold) {
          this.hellService!.contractsExamined++;
        } else {
          this.logService.log(LogTopic.EVENT, 'You very nearly make out the meaning of the scrawled contract.');
        }
      },
    ],
    resourceUse: [
      {
        stamina: 500000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  HellOddJobs: Activity = {
    level: 0,
    name: ['Odd Jobs'],
    location: LocationType.SmallTown,
    imageBaseName: 'oddjobs',
    activityType: ActivityType.OddJobs,
    description: [
      "Run errands, pull weeds, clean toilet pits, or do whatever else you can to earn a coin. Undignified work for an aspiring god, but you can't manage anything more profitable when you're projecting your spirit this far.",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Increases all your basic attributes by a small amount and provides a little money.'],
    consequence: [
      () => {
        this.characterService.increaseAttribute('strength', 0.02);
        this.characterService.increaseAttribute('toughness', 0.02);
        this.characterService.increaseAttribute('speed', 0.02);
        this.characterService.increaseAttribute('intelligence', 0.02);
        this.characterService.increaseAttribute('charisma', 0.02);
        this.characterService.status.stamina.value -= 5;
        const money = this.characterService.updateMoney(3);
        this.OddJobs.lastIncome = money;
        this.oddJobDays++;
      },
    ],
    resourceUse: [
      {
        stamina: 5,
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ContemplateFire: Activity = {
    level: 0,
    name: ['Contemplate Fire'],
    location: LocationType.BurningInferno,
    realm: Realm.RealmOfFire,
    imageBaseName: 'contemplateFire',
    activityType: ActivityType.ContemplateFire,
    description: [
      'Gaze into the Blaze.<br>Delve into the mysteries of fire.<br>Advance your understanding of all Tao concepts that stem from fire, ignoring your chosen contemplation.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Increases your understanding of fire based Tao principles.'],
    consequence: [
      () => {
        this.contemplationService.groupTick(CONCEPT_FIRE, 1000);
      },
    ],
    resourceUse: [
      {
        stamina: 100000,
      },
    ],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ContemplateWater: Activity = {
    level: 0,
    name: ['Contemplate Water'],
    location: LocationType.VastOcean,
    realm: Realm.RealmOfWater,
    imageBaseName: 'contemplateWater',
    activityType: ActivityType.ContemplateWater,
    description: [
      'Gaze into the Depths.<br>Delve into the mysteries of Water.<br>Advance your understanding of all Tao concepts that stem from water, ignoring your chosen contemplation.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Increases your understanding of water based Tao principles.'],
    consequence: [
      () => {
        this.contemplationService.groupTick(CONCEPT_WATER, 1000);
      },
    ],
    resourceUse: [
      {
        stamina: 100000,
      },
    ],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ContemplateEarth: Activity = {
    level: 0,
    name: ['Contemplate Earth'],
    location: LocationType.EndlessTunnels,
    realm: Realm.RealmOfEarth,
    imageBaseName: 'contemplateEarth',
    activityType: ActivityType.ContemplateEarth,
    description: [
      'Cast your mind into the stone.<br>Delve into the mysteries of earth.<br>Advance your understanding of all Tao concepts that stem from earth, ignoring your chosen contemplation.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Increases your understanding of earth based Tao principles.'],
    consequence: [
      () => {
        this.contemplationService.groupTick(CONCEPT_EARTH, 1000);
      },
    ],
    resourceUse: [
      {
        stamina: 100000,
      },
    ],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ContemplateMetal: Activity = {
    level: 0,
    name: ['Contemplate Metal'],
    location: LocationType.IronCaverns,
    realm: Realm.RealmOfMetal,
    imageBaseName: 'contemplateMetal',
    activityType: ActivityType.ContemplateMetal,
    description: [
      'Let yourself become as strong as steel.<br>Delve into the mysteries of metal.<br>Advance your understanding of all Tao concepts that stem from metal, ignoring your chosen contemplation.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Increases your understanding of metal based Tao principles.'],
    consequence: [
      () => {
        this.contemplationService.groupTick(CONCEPT_METAL, 1000);
      },
    ],
    resourceUse: [
      {
        stamina: 100000,
      },
    ],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ContemplateWood: Activity = {
    level: 0,
    name: ['Contemplate Wood'],
    location: LocationType.EverTree,
    realm: Realm.RealmOfWood,
    imageBaseName: 'contemplateWood',
    activityType: ActivityType.ContemplateWood,
    description: [
      'Become one with the tree.<br>Delve into the mysteries of wood.<br>Advance your understanding of all Tao concepts that stem from wood, ignoring your chosen contemplation.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Increases your understanding of wood based Tao principles.'],
    consequence: [
      () => {
        this.contemplationService.groupTick(CONCEPT_WOOD, 1000);
      },
    ],
    resourceUse: [
      {
        stamina: 100000,
      },
    ],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  escapeHell: Activity = {
    level: 0,
    location: LocationType.Self,
    realm: Realm.Hell,
    name: ['Escape from this hell'],
    activityType: ActivityType.EscapeHell,
    description: ["Return to the gates of Lord Yama's realm."],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.battleService.clearEnemies();
        this.hellService!.moveToHell(LocationType.Gates);
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  returnToHell: Activity = {
    level: 0,
    location: LocationType.Self,
    realm: Realm.MortalRealm,
    name: ["Return to Lord Yama's Realm"],
    activityType: ActivityType.ReturnToHell,
    description: ["Return to Lord Yama's Realm and face the trials of the 18 hells."],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.hellService?.enterTheHells();
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  FinishHell: Activity = {
    level: 0,
    name: ['Challenge Lord Yama'],
    location: LocationType.Self,
    realm: Realm.Hell,
    activityType: ActivityType.FinishHell,
    description: [
      "You've had enough of this place and learned everything these hells can teach you. Your karmic debt is paid. Challenge Lord Yama to prove you deserve your rightful place in the heavens.",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.hellService?.fightYama();
      },
    ],
    requirements: [{}],
    resourceUse: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  PortalToMortalRealm: Activity = {
    level: 0,
    location: LocationType.Self,
    realm: Realm.Hell,
    name: ['Portal to the Mortal Realm'],
    activityType: ActivityType.MortalRealmPortal,
    description: ['Open a portal to return to the Mortal Realm.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.hellService?.returnToMortalRealm();
        this.updatePortals();
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  PortalToDivineRealm: Activity = {
    level: 0,
    location: LocationType.Self,
    realm: Realm.MortalRealm,
    name: ['Portal to the Divine Realm'],
    activityType: ActivityType.DivineRealmPortal,
    description: ['Open a portal to Ascend to the Divine Realm.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.locationService?.setRealm(Realm.DivineRealm);
        this.updatePortals();
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  PortalToFireRealm: Activity = {
    level: 0,
    location: LocationType.MountPenglai,
    realm: Realm.DivineRealm,
    name: ['Portal to the Fire Realm'],
    activityType: ActivityType.FireRealmPortal,
    description: ['Open a portal to the elemental Fire Realm.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.locationService?.setRealm(Realm.RealmOfFire);
        this.updatePortals();
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  PortalToEarthRealm: Activity = {
    level: 0,
    location: LocationType.MountPenglai,
    realm: Realm.DivineRealm,
    name: ['Portal to the Earth Realm'],
    activityType: ActivityType.EarthRealmPortal,
    description: ['Open a portal to the elemental Earth Realm.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.locationService?.setRealm(Realm.RealmOfEarth);
        this.updatePortals();
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  PortalToWaterRealm: Activity = {
    level: 0,
    location: LocationType.MountPenglai,
    realm: Realm.DivineRealm,
    name: ['Portal to the Water Realm'],
    activityType: ActivityType.WaterRealmPortal,
    description: ['Open a portal to the elemental Water Realm.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.locationService?.setRealm(Realm.RealmOfWater);
        this.updatePortals();
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  PortalToMetalRealm: Activity = {
    level: 0,
    location: LocationType.MountPenglai,
    realm: Realm.DivineRealm,
    name: ['Portal to the Metal Realm'],
    activityType: ActivityType.MetalRealmPortal,
    description: ['Open a portal to the elemental Metal Realm.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.locationService?.setRealm(Realm.RealmOfMetal);
        this.updatePortals();
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  PortalToWoodRealm: Activity = {
    level: 0,
    location: LocationType.MountPenglai,
    realm: Realm.DivineRealm,
    name: ['Portal to the Wood Realm'],
    activityType: ActivityType.WoodRealmPortal,
    description: ['Open a portal to the elemental Wood Realm.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.locationService?.setRealm(Realm.RealmOfWood);
        this.updatePortals();
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  AvatarPortal: Activity = {
    level: 0,
    location: LocationType.MountPenglai,
    realm: Realm.DivineRealm,
    name: ['Avatar Portal'],
    activityType: ActivityType.AvatarPortal,
    description: [
      'Step through a portal that will transform you back into a mortal and allow you to take on special challenges.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.dialog.open(AvatarModalComponent, {
          width: this.appService.isMobile() ? '100vw' : undefined,
          maxWidth: this.appService.isMobile() ? '100vw' : undefined,
          maxHeight: '100vh',
          autoFocus: false,
        });
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  ReturnToGodhoodPortal: Activity = {
    level: 0,
    location: LocationType.MountPenglai,
    realm: Realm.DivineRealm,
    name: ['Divinity Portal'],
    activityType: ActivityType.ReturnToGodhoodPortal,
    description: ['A portal that will transform you back into a god, if you have proven you are worthy to return.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.dialog.open(AvatarModalComponent, {
          width: this.appService.isMobile() ? '100vw' : undefined,
          maxWidth: this.appService.isMobile() ? '100vw' : undefined,
          maxHeight: '100vh',
          autoFocus: false,
        });
      },
    ],
    requirements: [{}],
    unlocked: false,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  PortalToPhilosopherStates: Activity = {
    level: 0,
    location: LocationType.DivineArena,
    realm: Realm.DivineRealm,
    name: ['Portal to ' + Realm.PhilosopherStates],
    activityType: ActivityType.PhilosopherStatesRealmPortal,
    description: ['Open a portal to ' + Realm.PhilosopherStates],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [''],
    consequence: [
      () => {
        this.locationService?.setRealm(Realm.PhilosopherStates);
        this.pantheonService.unlockPantheon(Realm.PhilosopherStates);
        this.pantheonService.discoverGod(GOD_HERMES);
        this.updatePortals();
      },
    ],
    requirements: [{}],
    unlocked: true,
    discovered: true,
    skipApprenticeshipLevel: 0,
    resourceUse: [{}],
    moneyCost: [0],
  };

  DeliverMessages: Activity = {
    level: 0,
    name: ['Delivering Messages'],
    location: LocationType.MessageDepot,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'deliverMessages',
    activityType: ActivityType.DeliverMessages,
    description: [
      "It appears that you won't be able to get a duel with any of these strange foreign gods until their urgent needs are met.<br><br>You shrug and prepare to deliver some of these scrolls to their destinations.",
    ],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: ['Uses a lot of stamina. How does this little guy keep this up all day?'],
    consequence: [
      () => {
        const staminaCost = Math.min(this.characterService.staminaCap - 1, 8000000);
        if (this.characterService.status.stamina.max < staminaCost) {
          this.logService.log(
            LogTopic.EVENT,
            'Hermes calls out: "Did you skip leg day or something? Where is your stamina? Do some cardio workouts before you come back here."'
          );
          return;
        }
        if (this.characterService.status.stamina.value < staminaCost) {
          this.logService.log(
            LogTopic.EVENT,
            'Hermes calls out: "Hey, thanks for trying to help, but you look exhausted. Come back when you\'re fresh."'
          );
          return;
        }
        this.pantheonService.increaseGodProgress(GOD_HERMES, 1);
        this.logService.log(
          LogTopic.EVENT,
          'Hermes calls out: "Thanks, pal, maybe you\'re quicker than you look! And your legs look like they\'ve gotten a little more go-go-go to them."'
        );

        this.characterService.increaseAttribute('speed', 100, true);
        if (this.characterService.staminaCap < 1e8) {
          this.characterService.staminaCap++;
        }
        this.characterService.status.stamina.value = 0;
        this.characterService.yang += 100;
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ProvideWine: Activity = {
    level: 0,
    name: ['Providing Wine'],
    location: LocationType.VerdantVineyard,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'provideWine',
    activityType: ActivityType.ProvideWine,
    description: ['Supply this strange drunken god with the wine he needs for his celebrations.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['How much can this guy drink?'],
    consequence: [
      () => {
        if (this.inventoryService.consume('herb', 1e6, true, false, 'wine') === -1) {
          this.logService.log(
            LogTopic.EVENT,
            'Dionysus says: "Oh, no, this won\'t do at all. We\'re going to need much more than this."'
          );
          return;
        }
        this.pantheonService.increaseGodProgress(GOD_DIONYSUS, 1);
        this.logService.log(
          LogTopic.EVENT,
          'Dionysus says: "Well, well, well! What a nice surprise! This is just what we needed."'
        );
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  MoonlightTracking: Activity = {
    level: 0,
    name: ['Moonlight Tracking'],
    location: LocationType.Woodlands,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'moonlightTracking',
    activityType: ActivityType.MoonlightTracking,
    description: ['Track woodland beasts by the light of the moon to prove your hunting skills.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      'The beasts in these strange woods are both exotic and delicious, but hunting them is exhausting.',
    ],
    consequence: [
      () => {
        const staminaCost = Math.min(this.characterService.staminaCap - 1, 12000000);
        if (
          this.characterService.status.stamina.max < staminaCost ||
          this.characterService.status.stamina.value < staminaCost
        ) {
          this.logService.log(
            LogTopic.EVENT,
            'Artemis calls out: "Go rest, strange god. You are not prepared for tonight\'s hunt."'
          );
          return;
        }
        let quantity = 1;
        if (this.pantheonService.getGod(GOD_ARTEMIS)!.timesDefeated() > 0) {
          quantity *= this.farmService.conceptMultiplier;
        }
        this.inventoryService.addItem(this.inventoryService.getWildMeat(500), quantity); // TODO: Tune this
        this.pantheonService.increaseGodProgress(GOD_ARTEMIS, 1);
        this.logService.log(
          LogTopic.EVENT,
          'Artemis whispers: "A fine kill, strange god. Perhaps you do know your way around the woods."'
        );

        if (this.characterService.staminaCap < 1e9) {
          this.characterService.staminaCap++;
        }
        this.characterService.status.stamina.value -= staminaCost;
      },
    ],
    resourceUse: [{}],
    requirements: [
      {
        animalHandling: 1e24,
      },
    ],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  SpaDay: Activity = {
    level: 0,
    name: ['Spa Day'],
    location: LocationType.GardenOfDelights,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'spaDay',
    activityType: ActivityType.SpaDay,
    description: [
      'Aphrodite insists that you join her for a series of spa treatments before your duel. You will need to provide the supplies.',
    ],
    yinYangEffect: [YinYangEffect.Yin],
    consequenceDescription: [
      'The treatments may be exhausting, but you will look your best after this, the goddess assures you.',
    ],
    consequence: [
      () => {
        const staminaCost = Math.min(this.characterService.staminaCap - 1, 15000000);
        if (
          this.characterService.status.stamina.max < staminaCost ||
          this.characterService.status.stamina.value < staminaCost
        ) {
          this.logService.log(
            LogTopic.EVENT,
            'Aphrodite takes your hand and whispers: "Go take a little rest, honey. You\'ll need all your strength for what\'s coming."'
          );
          return;
        }

        if (this.inventoryService.consume('herb', 2, false, true, 'nectar') <= 0) {
          this.logService.log(
            LogTopic.EVENT,
            'Aphrodite waves you off with a laugh. "A little liquid refreshment for the two of us would be the least you could bring."'
          );
          return;
        }

        let pillStack = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .find(itemStack => itemStack.item?.type === 'pill' && itemStack.item.effect?.includes('charisma'));
        if (!pillStack) {
          this.logService.log(
            LogTopic.EVENT,
            'Aphrodite brushes a finger against your cheek and whispers: "You\'ll need to bring a few party favors for our little soiree to begin. A little bit of candy? I think you know what I mean."'
          );
          return;
        }
        pillStack = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .find(
            itemStack =>
              itemStack.item?.type === 'pill' &&
              itemStack.item.effect?.includes('charisma') &&
              itemStack.quantity >= 1000
          );

        if (!pillStack) {
          this.logService.log(
            LogTopic.EVENT,
            'Aphrodite runs a hand across your shoulder and down your arm. "Ah, I see you\'ve brought some treats to share. We\'re going to need a few more of those."'
          );
          return;
        }

        this.inventoryService.consume('herb', 2, false, false, 'nectar');

        this.inventoryService.useItem(pillStack!.item!, 2000); // yes, use double the amount that actually get used. that's how sharing with a goddess works
        pillStack.quantity -= 1000;

        this.pantheonService.increaseGodProgress(GOD_APHRODITE, 1);
        this.logService.log(LogTopic.EVENT, 'Aphrodite breathes in your ear: "You are looking more lovely already."');

        if (this.characterService.staminaCap < 1e9) {
          this.characterService.staminaCap++;
        }
        this.characterService.status.stamina.value -= staminaCost;
        this.characterService.yin += 10000;
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  CraftWithHephaestus: Activity = {
    level: 0,
    name: ['Crafting With Hephaestus'],
    location: LocationType.TheMightyForge,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'craftWithHephaestus',
    activityType: ActivityType.CraftWithHephaestus,
    description: [
      'Looking at Hephaustus and his forge, you sense there may be room for some collaboration between the two of you.',
    ],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: ['Work with Hephaestus and help him craft the ultimate gift for his wife, Aphrodite.'],
    consequence: [
      () => {
        const staminaCost = Math.min(this.characterService.staminaCap - 1, 20000000);
        if (
          this.characterService.status.stamina.max < staminaCost ||
          this.characterService.status.stamina.value < staminaCost
        ) {
          this.logService.log(
            LogTopic.EVENT,
            'Hephaestus looks you over. "You look tired, friend. The Forge is no place to get careless."'
          );
          return;
        }

        let dreadsteelStack = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .find(itemStack => itemStack.item?.id === 'dreadsteelBar');
        if (!dreadsteelStack) {
          this.logService.log(
            LogTopic.EVENT,
            "Dreadsteel. Ever heard of it? Stronger than any metal I've ever heard of. Only seen it once, way down deep in the dark depths. It's the only thing that will do for my bride's gift."
          );
          return;
        }
        dreadsteelStack = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .find(itemStack => itemStack.item?.id === 'dreadsteelBar' && itemStack.quantity >= 10000);
        if (!dreadsteelStack) {
          this.logService.log(LogTopic.EVENT, "You found some! Bring some more, we'll need to get this perfect.");
          return;
        }

        let cokeStack = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .find(itemStack => itemStack.item?.type === 'coke');
        if (!cokeStack) {
          this.logService.log(
            LogTopic.EVENT,
            "We're going to need fuel that burns hotter than wood or charcoal for this. Maybe you can come up with something."
          );
          return;
        }
        cokeStack = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .find(itemStack => itemStack.item?.type === 'coke' && itemStack.quantity >= 100000);
        if (!cokeStack) {
          this.logService.log(LogTopic.EVENT, "Oh, this is good. Burns hot and strong. We'll need more.");
          return;
        }

        let gemStack = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .find(itemStack => itemStack.item?.type === LOOT_TYPE_GEM && itemStack.item.value > 1700);
        if (!gemStack) {
          this.logService.log(
            LogTopic.EVENT,
            "We're going to need gems, and not just simple things like diamongs and rubies. Maybe something from your homeland? They'd need to be high quality."
          );
          return;
        }
        gemStack = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .find(
            itemStack =>
              itemStack.item?.type === LOOT_TYPE_GEM && itemStack.item.value > 1700 && itemStack.quantity >= 100000
          );
        if (!gemStack) {
          this.logService.log(LogTopic.EVENT, "These gems will do, but we'll need more of them.");
          return;
        }

        cokeStack.quantity -= 100000;
        dreadsteelStack.quantity -= 10000;
        gemStack.quantity -= 100000;

        this.characterService.increaseAttribute('strength', 10, true);
        this.characterService.increaseAttribute('toughness', 10, true);

        this.pantheonService.increaseGodProgress(GOD_HEPHAESTUS, 1);
        this.logService.log(
          LogTopic.EVENT,
          'Hephaestus looks at the metal on the anvil appraisingly. "We\'re on the right track, friend. Thank you."'
        );

        if (this.characterService.staminaCap < 1e10) {
          this.characterService.staminaCap += 10;
        }
        this.characterService.status.stamina.value -= staminaCost;
        this.characterService.yang += 10000;
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  PullTheSun: Activity = {
    level: 0,
    name: ['Pulling the Sun Across the Sky'],
    location: LocationType.AuditoriumOfLight,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'pullTheSun',
    activityType: ActivityType.PullTheSun,
    description: [
      "This realm has the strangest laws of motion. Instead of the world moving in clean arcs around the sun, here the sun is pulled across the sky. Apollo uses a divine chariot. You'll have to use your own strength and wits. And chains. Definitely some chains.",
    ],
    yinYangEffect: [YinYangEffect.Yang],
    consequenceDescription: [
      'Pull the sun across the sky of the Philosopher States. Plotting the proper course seems to be as important as the strength and qi required to move the sun',
    ],
    consequence: [
      () => {
        const staminaCost = Math.min(this.characterService.staminaCap - 1, 25000000);
        if (
          this.characterService.status.stamina.max < staminaCost ||
          this.characterService.status.stamina.value < staminaCost
        ) {
          this.logService.log(
            LogTopic.EVENT,
            'Apollo puts a hand all your shoulder and shakes his head. "Rest, strange foreign god. You need it. I\'ll pull today\'s sun."'
          );
          return;
        }

        let chainStack = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .find(itemStack => itemStack.item?.id === 'divineChain');
        if (!chainStack) {
          this.logService.log(
            LogTopic.EVENT,
            "You'll need something to pull the sun. A chain longer, stronger, and lighter than anything you've ever created before."
          );
          return;
        }
        chainStack = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .find(itemStack => itemStack.item?.id === 'divineChain' && itemStack.quantity >= 100);
        if (!chainStack) {
          this.logService.log(LogTopic.EVENT, "You'll need a few more chains.");
          return;
        }

        chainStack.quantity -= 100;
        this.characterService.increaseAttribute('strength', 10, true);
        this.characterService.increaseAttribute('intelligence', 10, true);

        this.pantheonService.increaseGodProgress(GOD_APOLLO, 1);
        this.logService.log(LogTopic.EVENT, 'Apollo nods in your direction. He seems pleased with your work today.');

        if (this.characterService.staminaCap < 1e10) {
          this.characterService.staminaCap += 10;
        }
        this.characterService.status.stamina.value -= staminaCost;
        this.characterService.yang += 10000;
      },
    ],
    resourceUse: [
      {
        qi: 1e8,
      },
    ],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  ForgeDivineChains: Activity = {
    level: 0,
    location: LocationType.TheMightyForge,
    name: ['Forging Divine Chains'],
    imageBaseName: 'forgechains',
    activityType: ActivityType.ForgeDivineChains,
    description: ['Forge chains strong enough for divine purposes.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      'If you have the right facilities, materials, and knowledge you might be able to create a divine chain.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 20000000;
        const workstation = this.homeService.workstations.find(ws =>
          ws.triggerActivities.includes(ActivityType.ForgeDivineChains)
        );
        if (workstation === undefined) {
          this.logService.log(
            LogTopic.EVENT,
            "You think about forging divine chains, but you don't have the right workstation to even get started, and Hephaestus is busy using his."
          );
        }
      },
    ],
    resourceUse: [
      {
        stamina: 20000000,
      },
    ],
    requirements: [{}],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  SearchForPersephone: Activity = {
    level: 0,
    name: ['Searching For Persephone'],
    location: LocationType.HarvestHome,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'searchForPersephone',
    activityType: ActivityType.SearchForPersephone,
    description: ['Demeter points you to where she last saw her daughter. You can discern faint signs of her passing.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Follow the signs to search for Persephone.'],
    consequence: [
      () => {
        this.logService.log(LogTopic.EVENT, 'You are ambushed by a strange shadowy creature.');
        this.battleService.addHadesMinion();
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  BoardGames: Activity = {
    level: 0,
    name: ['Play Board Games'],
    location: LocationType.FortressOfWisdom,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'boardGames',
    activityType: ActivityType.BoardGames,
    description: ['Athena sits across a marble table from you, ready to play.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Challenge the goddess of strategy to a strategy board game.'],
    consequence: [
      () => {
        this.characterService.increaseAttribute('intelligence', 1000, true);
        const successChance = this.characterService.getAttributeValue('intelligence') * 1e-62;
        if (Math.random() < successChance) {
          this.logService.log(LogTopic.EVENT, 'You manage to win a game against the goddess.');
          this.pantheonService.increaseGodProgress(GOD_ATHENA, 1);
        } else {
          this.logService.log(
            LogTopic.EVENT,
            'Athena slides her final pawn across the board for the win. Perhaps next time.'
          );
        }
      },
    ],
    resourceUse: [{}],
    requirements: [
      {
        intelligence: 1e56,
      },
    ],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  HuntTyphon: Activity = {
    level: 0,
    name: ['Hunt Down Typhon'],
    location: LocationType.MaritalSanctuary,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'huntTyphon',
    activityType: ActivityType.HuntTyphon,
    description: [
      "Apparently not all of Hera's children came from her union with Zeus. This one seems more like a pure embodiment of her jealousy and rage.",
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      "Seek out the monster Typhon and deliver some divine discipline. You'll have to find him first though, and that doesn't seem like it's going to be easy.",
    ],
    consequence: [
      () => {
        const staminaCost = Math.min(this.characterService.staminaCap - 1, 30000000);
        if (
          this.characterService.status.stamina.max < staminaCost ||
          this.characterService.status.stamina.value < staminaCost
        ) {
          this.logService.log(
            LogTopic.EVENT,
            'Hera calls out: "My, what poor stamina the gods of your realm must have. Look for him a little harder next time."'
          );
          return;
        }
        if (this.characterService.staminaCap < 1e10) {
          this.characterService.staminaCap += 10;
        }
        this.characterService.status.stamina.value -= staminaCost;
        if (Math.random() < (this.pantheonService.getGod(GOD_HERA)!.timesDefeated() + 1) * 0.01) {
          this.battleService.addTyphon();
        } else {
          this.logService.log(LogTopic.EVENT, 'Hera calls out: "A good effort! Keep searching!"');
        }
      },
    ],
    resourceUse: [{}],
    requirements: [
      {
        intelligence: 1e56,
      },
    ],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  FishingWithPoseidon: Activity = {
    level: 0,
    name: ['Fishing with Poseidon'],
    location: LocationType.OceanAbode,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'fishingWithPoseidon',
    activityType: ActivityType.FishingWithPoseidon,
    description: ['Take Poseidon up on his offer to go fishing.'],
    yinYangEffect: [YinYangEffect.Balance],
    consequenceDescription: [
      'The fish in these deep waters are both exotic and delicious, and fishing for them is more relaxing than you would have expected.',
    ],
    consequence: [
      () => {
        let quantity = 1;
        if (this.pantheonService.getGod(GOD_POSEIDON)!.timesDefeated() > 0) {
          quantity *= this.farmService.conceptMultiplier;
        }
        this.inventoryService.addItem(this.inventoryService.getDeepSeaFish(5000), quantity);
        this.pantheonService.increaseGodProgress(GOD_POSEIDON, 1);
        this.logService.log(LogTopic.EVENT, 'Poseidon laughs. "A good catch, my friend. Let\'s get a few more."');

        this.characterService.status.stamina.value -= 18000000;
        if (this.characterService.yin > this.characterService.yang + 10) {
          this.characterService.yang += 10;
        } else if (this.characterService.yang > this.characterService.yin + 10) {
          this.characterService.yin += 10;
        }
        this.characterService.increaseAttribute('spirituality', 1000, true);
        this.characterService.checkOverage();
        let contemplationAmount = 10000;
        const tidesConcept = this.contemplationService.getConcept(CONCEPT_TIDES);
        if (tidesConcept && tidesConcept.progress > 0) {
          contemplationAmount *= Math.floor(Math.log2(tidesConcept.progress + 2));
        }
        this.contemplationService.tick(contemplationAmount);
      },
    ],
    resourceUse: [
      {
        stamina: 18000000,
      },
    ],
    requirements: [
      {
        animalHandling: 1e27,
      },
    ],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  SpeakWithDemeter: Activity = {
    level: 0,
    name: ['Speak with Demeter'],
    location: LocationType.HarvestHome,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'speakWithDemeter',
    activityType: ActivityType.SpeakWithDemeter,
    description: ['Hades has asked you to negotiate a peace with his new mother-in-law.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Try to calm Demeter and convince her that her daughter ran off with Hades willingly.'],
    consequence: [
      () => {
        const hades = this.pantheonService.getGod(GOD_HADES);

        if (hades!.unlockProgress() >= hades!.unlockProgressRequired()) {
          this.characterService.increaseAttribute('charisma', 1000, true);
          this.logService.log(LogTopic.EVENT, 'You have a lovely conversation with your friend Demeter.');
          return;
        }

        this.characterService.increaseAttribute('toughness', 1000, true);
        let successChance = this.characterService.getAttributeValue('toughness') * 1e-64;
        if (Math.random() > successChance) {
          this.logService.log(
            LogTopic.EVENT,
            "You attempt to discuss Persephone and Hades with Demeter, but you aren't tough enough to withstand her initial outbursts. She flies into a rage and attacks you."
          );
          this.pantheonService.challengeGod(this.pantheonService.getGod(GOD_DEMETER)!);
          return;
        }

        this.characterService.increaseAttribute('charisma', 1000, true);
        successChance = this.characterService.getAttributeValue('charisma') * 1e-64;
        if (Math.random() > successChance) {
          this.logService.log(
            LogTopic.EVENT,
            'You make an impassioned plea for Demeter to calm her wrath, but her anger continues to burn. If only you were a better speaker...'
          );
          return;
        }

        this.characterService.increaseAttribute('intelligence', 1000, true);
        successChance = this.characterService.getAttributeValue('intelligence') * 1e-64;
        if (Math.random() > successChance) {
          this.logService.log(
            LogTopic.EVENT,
            "You make a logical argument for Demeter to accept her daughter's choice of husband, but she is not yet convinced. If only you more clever..."
          );
          return;
        }

        if (hades!.unlockProgress() < hades!.unlockProgressRequired() / 2) {
          this.logService.log(LogTopic.EVENT, 'Demeter is still not convinced, but you feel you are making progress.');
          this.pantheonService.increaseGodProgress(GOD_HADES, 1);
        } else if (hades!.unlockProgress() < hades!.unlockProgressRequired()) {
          this.logService.log(
            LogTopic.EVENT,
            "Demeter's anger is abated, but now she demands that Hades offer an appropriate bride price. Something rare and precious that only his domain could provide. And something from you personally, since you have decided to act as his agent."
          );
        }
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    extraRequirements: [() => this.pantheonService.isGodDiscovered(GOD_HADES)],
    divinityRequired: [true],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  OfferDemeterWealth: Activity = {
    level: 0,
    name: ['Offer Demeter Wealth'],
    location: LocationType.HarvestHome,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'offerDemeterWealth',
    activityType: ActivityType.OfferDemeterWealth,
    description: ['Hades has asked you to negotiate a peace with his new mother-in-law.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      'Offer Demeter wealth to calm her and get her to accept the marriage of Hades and Persphones.',
    ],
    consequence: [
      () => {
        const hades = this.pantheonService.getGod(GOD_HADES);
        if (hades!.unlockProgress() < hades!.unlockProgressRequired() / 2) {
          this.logService.log(
            LogTopic.EVENT,
            'Demeter is enraged beyond comprehension and attacks you with all her might.'
          );
          this.pantheonService.challengeGod(this.pantheonService.getGod(GOD_DEMETER)!);
          return;
        }

        // supply darkstone, spirit, and elemental gems,
        if (this.inventoryService.consume(LOOT_TYPE_GEM, 100, true, true, EFFECT_DARKLIGHT) === -1) {
          this.logService.log(
            LogTopic.EVENT,
            'Demeter says: "What meager offerings. I\'m sure that Hades can provide more than this from his realm."'
          );
          return;
        }
        const gemSubtypes = [ENERGY_SPIRIT, ELEMENT_EARTH, ELEMENT_FIRE, ELEMENT_WATER, ELEMENT_WOOD, ELEMENT_METAL];
        const gemSubtypeColors = ['white', 'brown', 'red', 'blue', 'green', 'silvery'];
        for (let i = 0; i < gemSubtypes.length; i++) {
          if (this.inventoryService.consume(LOOT_TYPE_GEM, 100, true, true, gemSubtypes[i]) === -1) {
            this.logService.log(
              LogTopic.EVENT,
              'Demeter says: "What about some of those pretty ' +
                gemSubtypeColors[i] +
                ' gems from your land that you seem to like? Those would be a fine addition to the bride price. Let\'s say 100 of them."'
            );
            return;
          }
        }

        this.inventoryService.consume(LOOT_TYPE_GEM, 100, true, false, EFFECT_DARKLIGHT);
        this.inventoryService.consume(LOOT_TYPE_GEM, 100, true, false, ENERGY_SPIRIT);
        this.inventoryService.consume(LOOT_TYPE_GEM, 100, true, false, ELEMENT_EARTH);
        this.inventoryService.consume(LOOT_TYPE_GEM, 100, true, false, ELEMENT_FIRE);
        this.inventoryService.consume(LOOT_TYPE_GEM, 100, true, false, ELEMENT_WATER);
        this.inventoryService.consume(LOOT_TYPE_GEM, 100, true, false, ELEMENT_WOOD);
        this.inventoryService.consume(LOOT_TYPE_GEM, 100, true, false, ELEMENT_METAL);

        if (hades!.unlockProgress() < hades!.unlockProgressRequired()) {
          this.logService.log(
            LogTopic.EVENT,
            'Demeter nods in approval and accepts the offering. You feel like you have made progress towards resolving her anger.'
          );
          this.pantheonService.increaseGodProgress(GOD_HADES, 1);
        } else {
          this.logService.log(LogTopic.EVENT, 'Demeter thanks you and offers you a strange fruit.');
          this.inventoryService.addItem(this.itemRepoService.items['pomegranate']);
        }
      },
    ],
    resourceUse: [{}],
    requirements: [{}],
    extraRequirements: [() => this.pantheonService.isGodDiscovered(GOD_HADES)],
    divinityRequired: [true],
    unlocked: false,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  MineDarklightGems: Activity = {
    level: 0,
    name: ['Mine Darklight Gems'],
    location: LocationType.TartarusPalace,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'mineDarklightGems',
    activityType: ActivityType.MineDarklightGems,
    description: ['Dig for treasure unique to the dark realm where Hades dwells.'],
    yinYangEffect: [YinYangEffect.Yin],
    consequenceDescription: [
      'Digging in the black depths may seem hopeless at first, but Hades assures you that treasures can be found if you persist.',
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 25000000;
        this.characterService.increaseAttribute('strength', 1000);
        this.characterService.increaseAttribute('earthLore', 50);
        if (this.characterService.staminaCap < 1e11) {
          this.characterService.staminaCap += 10;
        }
        if (this.characterService.getAttributeValue('strength') < 1e65 / 2) {
          this.logService.log(
            LogTopic.EVENT,
            'Hades calls out: "Feel free to take whatever you need from my lands, but you\'ll need a little more muscle on your frame if you want to get anything from these stones."'
          );
          return;
        }
        this.miningCounter++;
        if (this.miningCounter > 200) {
          this.miningCounter = 0;
          this.inventoryService.addItem(this.itemRepoService.items['darklightGem']);
        }
        this.characterService.yin++;
      },
    ],
    resourceUse: [
      {
        stamina: 25000000,
      },
    ],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  PrepareFeast: Activity = {
    level: 0,
    name: ['Prepare a Feast'],
    location: LocationType.LightningLodge,
    realm: Realm.PhilosopherStates,
    imageBaseName: 'prepareFeast',
    activityType: ActivityType.PrepareFeast,
    description: ['Prepare a feast fit for the gods of the Philosopher states.'],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: [
      "With a combination of the foods from your land and the new ones you have discovered since leaving, you hope to create festivities jubilant enough to make Hera forget her husband's indescretions.<br><br>You are tempted to try to send Zeus to the Hell of the Mountain of Ice for a few millenia to make sure this isn't required again.",
    ],
    consequence: [
      () => {
        this.characterService.status.stamina.value -= 30000000;
        const requiredWine = 1e5;
        const requiredNectar = 1e3;
        const requiredDistinctMeals = 12;
        const requiredMeals = 1e5;
        // nectar, wine, ambrosia, divine meals. multiple types of each required in large quantities
        const wineStacks = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .filter(itemStack => itemStack.item?.id === 'nectar');
        let totalWine = 0;
        for (const wineStack of wineStacks) {
          totalWine += wineStack.quantity;
        }
        if (totalWine < requiredWine) {
          this.logService.log(
            LogTopic.EVENT,
            'Zeus observes the preparations and shakes his head. "No, no, no! Drinks, strange god! The wine must flow like water!"'
          );
          return;
        }

        const nectarStacks = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .filter(itemStack => itemStack.item?.id === 'nectar');
        let totalNectar = 0;
        for (const nectarStack of nectarStacks) {
          totalNectar += nectarStack.quantity;
        }
        if (totalNectar === 0) {
          this.logService.log(
            LogTopic.EVENT,
            'Zeus observes the preparations and shakes his head. "No, no, no! Drinks, strange god! Get some proper drinks!"'
          );
          return;
        } else if (totalNectar < requiredNectar) {
          this.logService.log(
            LogTopic.EVENT,
            'Zeus observes the preparations and shakes his head. "More drinks, strange god! Nectar for all!"'
          );
          return;
        }
        const divineFoodStacks = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .filter(itemStack => itemStack.item?.imageFile === 'divinefood' && itemStack.quantity >= requiredMeals)
          .sort((a, b) => (a.item?.value || 0) - (b.item?.value || 0));
        let lastValue = 0;
        let distinctValues = 0;
        for (const divineFoodStack of divineFoodStacks) {
          if (divineFoodStack.item?.value !== lastValue) {
            distinctValues++;
          }
          lastValue = divineFoodStack.item?.value || 0;
        }
        if (distinctValues < 1) {
          this.logService.log(
            LogTopic.EVENT,
            'Zeus frowns at the preparations. "I don\'t know about the gods of your homeland, but the gods here have an appetite! We need more divine food!"'
          );
          return;
        }
        if (distinctValues < requiredDistinctMeals) {
          this.logService.log(
            LogTopic.EVENT,
            'Zeus observes the preparations with interest. "Surely you wouldn\'t deny us a taste of a few more types of delicacies from your homeland!"'
          );
          return;
        }
        const ambrosiaStacks = this.inventoryService.itemStacks
          .slice(this.inventoryService.heirloomSlots())
          .filter(itemStack => itemStack.item?.imageFile === 'ambrosia');
        lastValue = 0;
        distinctValues = 0;
        for (const ambrosiaStack of ambrosiaStacks) {
          if (ambrosiaStack.item?.value !== lastValue) {
            distinctValues++;
          }
          lastValue = ambrosiaStack.item?.value || 0;
        }
        if (distinctValues < 1) {
          this.logService.log(
            LogTopic.EVENT,
            'Zeus is eagerly observing the preparations. "We\'ll need some proper meals now! Ambrosia for all!"'
          );
          return;
        }
        if (distinctValues < requiredDistinctMeals) {
          this.logService.log(
            LogTopic.EVENT,
            'Zeus is salivating. "So close to perfect! We just need a wider variety of food fit for the Olympian gods! Then she\'ll forget all about those mortal women!"'
          );
          return;
        }
        for (const divineFoodStack of divineFoodStacks) {
          this.inventoryService.eatFood(divineFoodStack.item!, divineFoodStack.quantity, true);
        }
        for (const ambrosiaStack of ambrosiaStacks) {
          this.inventoryService.eatFood(ambrosiaStack.item!, ambrosiaStack.quantity, true);
        }
        this.logService.log(LogTopic.EVENT, 'Zeus and Hera seem to enjoy the feast immensely.');
        this.characterService.increaseAttribute('strength', 10000);
        this.characterService.increaseAttribute('toughness', 10000);
        this.characterService.increaseAttribute('speed', 10000);
        this.characterService.increaseAttribute('charisma', 10000);
        this.characterService.increaseAttribute('intelligence', 10000);
        this.characterService.increaseAttribute('cooking', 100);
        this.characterService.healthBonusDivine += 1000;
        for (const nectarStack of nectarStacks) {
          this.characterService.healthBonusDivine += nectarStack.quantity / 10;
          const index = this.inventoryService.itemStacks.indexOf(nectarStack);
          this.inventoryService.setItemEmptyStack(index);
        }
        for (const wineStack of wineStacks) {
          this.characterService.healthBonusDivine += wineStack.quantity / 1000;
          const index = this.inventoryService.itemStacks.indexOf(wineStack);
          this.inventoryService.setItemEmptyStack(index);
        }
        this.pantheonService.increaseGodProgress(GOD_ZEUS, 1);
      },
    ],
    resourceUse: [
      {
        stamina: 30000000,
      },
    ],
    requirements: [
      {
        cooking: 1e20,
      },
    ],
    divinityRequired: [true],
    unlocked: true,
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };

  UpgradeMenagerie: Activity = {
    level: 0,
    name: ['Upgrading Your Menagerie'],
    location: LocationType.SmallTown,
    imageBaseName: 'upgradeMenagerie',
    activityType: ActivityType.UpgradeMenagerie,
    description: [
      'Upgrade your menagerie to reduce its energy cost, allow it to hold more pets, or strengthen its ability to empower your pets.',
    ],
    yinYangEffect: [YinYangEffect.None],
    consequenceDescription: ['Improve your menagerie.'],
    consequence: [
      () => {
        this.characterService.status.qi.value -= 100000 / (this.characterService.qiCompressionLevel + 1);
        if (!this.followerService.upgradeMenagerie()) {
          this.logService.log(LogTopic.EVENT, 'Your menagerie cannot be imroved any more.');
        }
      },
    ],
    resourceUse: [
      {
        qi: 100000,
      },
    ],
    requirements: [{}],
    divinityRequired: [true],
    unlocked: false,
    extraRequirements: [
      () => {
        return this.followerService.menagerieUnlocked;
      },
    ],
    skipApprenticeshipLevel: 0,
    moneyCost: [0],
  };
}
/* eslint-enable @typescript-eslint/ban-ts-comment */
