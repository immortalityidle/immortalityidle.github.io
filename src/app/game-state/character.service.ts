import { inject, Injectable, Injector, signal, WritableSignal } from '@angular/core';
import { LogService, LogTopic } from './log.service';
import { MainLoopService } from './main-loop.service';
import { ActivityService } from './activity.service';
import { HellService } from './hell.service';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { CamelToTitlePipe, BigNumberPipe } from '../pipes';
import { AchievementService } from './achievement.service';
import { LifeSummaryComponent } from '../life-summary/life-summary.component';
import { Equipment, ItemStack } from './inventory.service';
import {
  CONCEPT_ABUNDANCE,
  CONCEPT_BEAUTY,
  CONCEPT_EFFECT_FOOD_YIELD,
  CONCEPT_TIDES,
  CONCEPT_WEALTH,
  ContemplationService,
} from './contemplation.service';
import { AppService } from '../app.service';

export type CharacterAttribute = {
  [key: string]: number | undefined;
  strength?: number;
  toughness?: number;
  speed?: number;
  intelligence?: number;
  charisma?: number;
  spirituality?: number;
  earthLore?: number;
  metalLore?: number;
  woodLore?: number;
  waterLore?: number;
  fireLore?: number;
  combatMastery?: number;
  magicMastery?: number;
  animalHandling?: number;
  performance?: number;
  smithing?: number;
  alchemy?: number;
  woodwork?: number;
  leatherwork?: number;
  formationMastery?: number;
  metalFist?: number;
};

export type AttributeType =
  | 'strength'
  | 'toughness'
  | 'speed'
  | 'intelligence'
  | 'charisma'
  | 'spirituality'
  | 'wisdom'
  | 'justice'
  | 'mercy'
  | 'wrath'
  | 'presence'
  | 'earthLore'
  | 'metalLore'
  | 'woodLore'
  | 'waterLore'
  | 'fireLore'
  | 'combatMastery'
  | 'animalHandling'
  | 'magicMastery'
  | 'performance'
  | 'smithing'
  | 'alchemy'
  | 'woodwork'
  | 'leatherwork'
  | 'formationMastery'
  | 'cooking'
  | 'haggling'
  | 'metalFist';

export type AttributeObject = {
  description: string;
  value: number;
  displayKey: WritableSignal<string>;
  displayValue: WritableSignal<number>;
  lifeStartValue: number;
  aptitude: number;
  displayAptitude: WritableSignal<number>;
  aptitudeMult: number;
  icon: string;
  attributeGroup: string;
};

export type AttributesObject = {
  [key in AttributeType]: AttributeObject;
};

export type SavedAttributeObject = {
  value: number;
  lifeStartValue: number;
  aptitude: number;
  aptitudeMult: number;
};

export type SavedAttributesObject = {
  [key in AttributeType]: SavedAttributeObject;
};

export type EquipmentPosition = 'head' | 'feet' | 'body' | 'legs' | 'leftHand' | 'rightHand';

export type EquipmentSlots = { [key in EquipmentPosition]: Equipment | null };

export type StatusType = 'health' | 'stamina' | 'qi' | 'nutrition';
export type CharacterStatus = {
  [key in StatusType]: {
    description: string;
    value: number;
    displayValue: WritableSignal<number>;
    max: number;
    displayMax: WritableSignal<number>;
    battleTickRecovery: number;
  };
};

export interface CharacterProperties {
  attributes: SavedAttributesObject;
  money: number;
  stashedMoney: number;
  hellMoney: number;
  equipment: EquipmentSlots;
  stashedEquipment: EquipmentSlots;
  itemPouches: ItemStack[];
  age: number;
  status: CharacterStatus;
  baseLifespan: number;
  foodLifespan: number;
  alchemyLifespan: number;
  statLifespan: number;
  spiritualityLifespan: number;
  magicLifespan: number;
  hygieneLifespan: number;
  attributeScalingLimit: number;
  attributeSoftCap: number;
  aptitudeGainDivider: number;
  condenseSoulCoreCost: number;
  reinforceMeridiansCost: number;
  bloodlineRank: number;
  qiUnlocked: boolean;
  qiCompressionLevel: number;
  totalLives: number;
  healthBonusFood: number;
  healthBonusBath: number;
  healthBonusMagic: number;
  healthBonusSoul: number;
  healthBonusDivine: number;
  empowermentPillsTaken: number;
  immortal: boolean;
  god: boolean;
  easyMode: boolean;
  highestMoney: number;
  highestAge: number;
  highestHealth: number;
  highestStamina: number;
  highestQi: number;
  highestAttributeValues: { [key: string]: number };
  yinYangBoosted: boolean;
  yin: number;
  yang: number;
  righteousWrathUnlocked: boolean;
  bonusMuscles: boolean;
  bonusBrains: boolean;
  bonusHealth: boolean;
  showLifeSummary: boolean;
  showTips: boolean;
  showUpdateAnimations: boolean;
  startingStaminaBoost: boolean;
  keepPouchItems: boolean;
  empowermentMax: number;
  vaultMaxMoneyBonus: number;
  bankerMaxMoneyBonus: number;
  energy: { [key: string]: number };
  staminaCap: number;
  inSeclusion: boolean;
  daysInSeclusion: number;
  seclusionEnabled: boolean;
  healthBonusPets: number;
  defenseBonusPets: number;
  healthBonusFoodCap: number;
  shapeshiftingUnlocked: boolean;
  availableForms: string[];
  currentForm: string;
}

export const INITIAL_AGE = 18 * 365;
export const BASIC_ATTRIBUTES = 'Basic Attributes';
export const SPIRITUAL_ATTRIBUTES = 'Spiritual Attributes';
export const DIVINE_ATTRIBUTES = 'Divine Attributes';
export const LORE_ATTRIBUTES = 'Lore';
export const SKILL_ATTRIBUTES = 'Skills';

export const FORM_HUMAN = 'human';
export const FORM_BULL = 'bull';
export const FORM_EAGLE = 'eagle';
export const FORM_SWAN = 'swan';

@Injectable({
  providedIn: 'root',
})
export class CharacterService {
  private readonly appService = inject(AppService);
  private camelToTitlePipe = new CamelToTitlePipe();
  private bigNumberPipe: BigNumberPipe;
  private activityService?: ActivityService;
  private achievementService?: AchievementService;
  forceRebirth = false;
  fatherGift = false;
  lifespanTooltip = signal<string>('');
  private hellService?: HellService;
  maxMoney = 9.9999e23;
  vaultMaxMoneyBonus = 1;
  bankerMaxMoneyBonus = 1;
  conceptMaxMoneyBonus = 1;
  totalLives = 1;
  dead = false;
  attributeScalingLimit = 10;
  attributeSoftCap = 100000;
  aptitudeGainDivider = 5 * Math.pow(1.5, 9); // Exponential Soul Core ranks, up to 20%
  condenseSoulCoreCost = 10;
  condenseSoulCoreOriginalCost = 10;
  reinforceMeridiansCost = 1000;
  reinforceMeridiansOriginalCost = 1000;
  bloodlineCost = 1000;
  bloodlineRank = 0;
  qiUnlocked = false;
  qiCompressionLevel = 0;
  attackPower: { [key in AttributeType]?: number } = {
    strength: 0,
    toughness: 0,
    speed: 0,
    intelligence: 0,
    charisma: 0,
    spirituality: 0,
    earthLore: 0,
    metalLore: 0,
    woodLore: 0,
    waterLore: 0,
    fireLore: 0,
  };
  defense = 0;
  healthBonusFood = 0;
  healthBonusBath = 0;
  healthBonusMagic = 0;
  healthBonusSoul = 0;
  healthBonusDivine = 0;
  healthBonusPets = 1;
  defenseBonusPets = 1;
  petsAttributeBoost: { [key in AttributeType]?: number } = {};
  empowermentPillsTaken = 0;
  empowermentMult = 1;
  empowermentMax = 99;
  imperial = false;
  immortal = signal<boolean>(false);
  god = signal<boolean>(false);
  easyMode = false;
  ascensionUnlocked = false;
  yinYangBoosted = false;
  yin = 1;
  yang = 1;
  displayYin = signal<number>(1);
  displayYang = signal<number>(1);
  yinYangBalance = 0;
  righteousWrathUnlocked = false;
  bonusMuscles = false;
  bonusBrains = false;
  bonusHealth = false;
  showLifeSummary = true;
  showTips = false;
  showUpdateAnimations = true;
  dialogRef: MatDialogRef<LifeSummaryComponent> | null = null;
  moneyUpdates = 0;
  statusToFlash: string[] = [];
  fengshuiScore = 0;
  startingStaminaBoost = false;
  attributes: AttributesObject = {
    strength: {
      description: 'An immortal must have raw physical power.',
      value: 1,
      displayKey: signal<string>('strength'),
      displayValue: signal<number>(1),
      lifeStartValue: 1,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'fitness_center',
      attributeGroup: BASIC_ATTRIBUTES,
    },
    toughness: {
      description: 'An immortal must develop resilience to endure hardship.',
      value: 1,
      displayKey: signal<string>('toughness'),
      displayValue: signal<number>(1),
      lifeStartValue: 1,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'castle',
      attributeGroup: BASIC_ATTRIBUTES,
    },
    speed: {
      description: 'An immortal must be quick of foot and hand.',
      value: 1,
      displayKey: signal<string>('speed'),
      displayValue: signal<number>(1),
      lifeStartValue: 1,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'directions_run',
      attributeGroup: BASIC_ATTRIBUTES,
    },
    intelligence: {
      description: 'An immortal must understand the workings of the universe.',
      value: 1,
      displayKey: signal<string>('intelligence'),
      displayValue: signal<number>(1),
      lifeStartValue: 1,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'local_library',
      attributeGroup: BASIC_ATTRIBUTES,
    },
    charisma: {
      description: 'An immortal must influence the hearts and minds of others.',
      value: 1,
      displayKey: signal<string>('charisma'),
      displayValue: signal<number>(1),
      lifeStartValue: 1,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'forum',
      attributeGroup: BASIC_ATTRIBUTES,
    },
    spirituality: {
      description: 'An immortal must find deep connections to the divine.',
      value: 0,
      displayKey: signal<string>('spirituality'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'self_improvement',
      attributeGroup: SPIRITUAL_ATTRIBUTES,
    },
    wisdom: {
      description: 'A true deity must have a depth of understanding that exceeds that of mere mortals.',
      value: 0,
      displayKey: signal<string>('wisdom'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'cognition',
      attributeGroup: DIVINE_ATTRIBUTES,
    },
    justice: {
      description: 'A true deity must have a deep sense of what is fair and right.',
      value: 0,
      displayKey: signal<string>('justice'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'balance',
      attributeGroup: DIVINE_ATTRIBUTES,
    },
    mercy: {
      description: 'A true deity must have compassion on lesser beings.',
      value: 0,
      displayKey: signal<string>('mercy'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'volunteer_activism',
      attributeGroup: DIVINE_ATTRIBUTES,
    },
    wrath: {
      description: 'A true deity is capable of fierce anger far beyond mortal capability.',
      value: 0,
      displayKey: signal<string>('wrath'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'swords',
      attributeGroup: DIVINE_ATTRIBUTES,
    },
    presence: {
      description: 'A true deity projects an aura of commands and majesty.',
      value: 0,
      displayKey: signal<string>('presence'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'settings_accessibility',
      attributeGroup: DIVINE_ATTRIBUTES,
    },
    earthLore: {
      description: 'Understanding the earth and how to draw power and materials from it.',
      value: 0,
      displayKey: signal<string>('earthLore'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'landslide',
      attributeGroup: LORE_ATTRIBUTES,
    },
    metalLore: {
      description: 'Understanding metals and how to forge and use them.',
      value: 0,
      displayKey: signal<string>('metalLore'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'view_module',
      attributeGroup: LORE_ATTRIBUTES,
    },
    woodLore: {
      description: 'Understanding plants and how to grow and care for them.',
      value: 0,
      displayKey: signal<string>('woodLore'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'forest',
      attributeGroup: LORE_ATTRIBUTES,
    },
    waterLore: {
      description: 'Understanding potions and pills and how to make and use them.',
      value: 0,
      displayKey: signal<string>('waterLore'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'water',
      attributeGroup: LORE_ATTRIBUTES,
    },
    fireLore: {
      description: 'Burn! Burn! BURN!!!',
      value: 0,
      displayKey: signal<string>('fireLore'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'local_fire_department',
      attributeGroup: LORE_ATTRIBUTES,
    },
    combatMastery: {
      description: 'Mastery of combat skills.',
      value: 0,
      displayKey: signal<string>('combatMastery'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'sports_martial_arts',
      attributeGroup: SKILL_ATTRIBUTES,
    },
    magicMastery: {
      description: 'Mastery of magical skills.',
      value: 0,
      displayKey: signal<string>('magicMastery'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'auto_awesome',
      attributeGroup: SKILL_ATTRIBUTES,
    },
    animalHandling: {
      description: 'Skill in working with animals and monsters.',
      value: 0,
      displayKey: signal<string>('animalHandling'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'cruelty_free',
      attributeGroup: SKILL_ATTRIBUTES,
    },
    performance: {
      description: 'Skill in manipulating others with your voice.',
      value: 0,
      displayKey: signal<string>('performance'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'record_voice_over',
      attributeGroup: SKILL_ATTRIBUTES,
    },
    smithing: {
      description: 'Skill with the forge and anvil.',
      value: 0,
      displayKey: signal<string>('smithing'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'hardware',
      attributeGroup: SKILL_ATTRIBUTES,
    },
    alchemy: {
      description: 'Mastery of potions and pills.',
      value: 0,
      displayKey: signal<string>('alchemy'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'emoji_food_beverage',
      attributeGroup: SKILL_ATTRIBUTES,
    },
    woodwork: {
      description: 'Skill with saws and chisels.',
      value: 0,
      displayKey: signal<string>('woodwork'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'carpenter',
      attributeGroup: SKILL_ATTRIBUTES,
    },
    leatherwork: {
      description: 'Skill shaping hides into useful items.',
      value: 0,
      displayKey: signal<string>('leatherwork'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'pets',
      attributeGroup: SKILL_ATTRIBUTES,
    },
    formationMastery: {
      description: 'Experience creating formation flags.',
      value: 0,
      displayKey: signal<string>('formationMastery'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'flag',
      attributeGroup: SKILL_ATTRIBUTES,
    },
    cooking: {
      description: 'Mastery of the wok and other kitchen essentials.',
      value: 0,
      displayKey: signal<string>('cooking'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'soup_kitchen',
      attributeGroup: SKILL_ATTRIBUTES,
    },
    haggling: {
      description: 'Mastery of financial matters.',
      value: 0,
      displayKey: signal<string>('haggling'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'money_bag',
      attributeGroup: SKILL_ATTRIBUTES,
    },
    metalFist: {
      description:
        'Training in the secret practice of hardening your fists through unarmed combat, reducing all combat damage taken.',
      value: 0,
      displayKey: signal<string>('metalFist'),
      displayValue: signal<number>(0),
      lifeStartValue: 0,
      aptitude: 1,
      displayAptitude: signal<number>(1),
      aptitudeMult: 1,
      icon: 'hand_bones',
      attributeGroup: SKILL_ATTRIBUTES,
    },
  };
  status: CharacterStatus = {
    health: {
      description: 'Physical well-being.<br>Take too much damage and you will die.',
      value: 100,
      displayValue: signal<number>(100),
      max: 100,
      displayMax: signal<number>(100),
      battleTickRecovery: 0,
    },
    stamina: {
      description:
        'Physical energy to accomplish tasks.<br>Most activities use stamina, and if you let yourself run down you could get sick and have to stay in bed for a few days.',
      value: 100,
      displayValue: signal<number>(100),
      max: 100,
      displayMax: signal<number>(100),
      battleTickRecovery: 1,
    },
    qi: {
      description: 'Magical energy required for mysterious spiritual activities.',
      value: 0,
      displayValue: signal<number>(0),
      max: 0,
      displayMax: signal<number>(0),
      battleTickRecovery: 0,
    },
    nutrition: {
      description:
        'Eating is essential to life.<br>You will automatically eat whatever food you have available when you are hungry.<br>If you run out of food, you will automatically spend some money on cheap scraps each day.',
      value: 30,
      displayValue: signal<number>(30),
      max: 30,
      displayMax: signal<number>(30),
      battleTickRecovery: 0,
    },
  };
  money = 0;
  displayMoney = signal<number>(this.money);
  displayEnergy: WritableSignal<string>[] = [];
  stashedMoney = 0;
  hellMoney = 0;
  // age in days
  age = INITIAL_AGE;
  displayAge = signal<number>(this.age / 365);
  displayAgeYears = signal<number>(Math.floor(this.age / 365));
  displayAgeDays = signal<number>(this.age % 365);
  baseLifespan = 30 * 365;
  foodLifespan = 0; // bonus to lifespan based on food you've eaten
  alchemyLifespan = 0; // bonus to lifespan based on pills you've eaten
  statLifespan = 0; // bonus to lifespan based on base stat aptitudes
  spiritualityLifespan = 0; // bonus to lifespan based on spirituality
  hygieneLifespan = 0; // bonus to lifespan based good hygiene
  magicLifespan = 0;
  lifespan =
    this.baseLifespan +
    this.foodLifespan +
    this.alchemyLifespan +
    this.statLifespan +
    this.spiritualityLifespan +
    this.magicLifespan +
    this.hygieneLifespan;
  displayLifespan = signal<number>(this.lifespan);
  equipment: EquipmentSlots = {
    head: null,
    body: null,
    leftHand: null,
    rightHand: null,
    legs: null,
    feet: null,
  };
  stashedEquipment: EquipmentSlots = {
    head: null,
    body: null,
    leftHand: null,
    rightHand: null,
    legs: null,
    feet: null,
  };
  itemPouches: ItemStack[] = [];
  highestMoney = 0;
  highestAge = 0;
  highestHealth = 0;
  highestStamina = 0;
  highestQi = 0;
  highestAttributes: { [key: string]: WritableSignal<number> };
  keepPouchItems = false;
  energy: { [key: string]: number } = {};
  staminaCap = 1000000;
  staminaBreakdown = signal<string>('');
  healthBreakdown = signal<string>('');
  healthBonusFactor = 1;
  inSeclusion = signal<boolean>(false);
  daysInSeclusion = 0;
  daysInSeclusionDisplay = signal<number>(0);
  skipTicks = false;
  seclusionEnabled = signal<boolean>(false);
  yinYangHealthModifier = 1;
  healthBonusFoodCap = 19000;
  shapeshiftingUnlocked = false;
  availableForms = [FORM_HUMAN];
  currentForm = FORM_HUMAN;
  displayPriceDivider = signal<number>(1);
  dailyMoneyIn = 0;
  dailyMoneyOut = 0;

  constructor(
    private injector: Injector,
    private mainLoopService: MainLoopService,
    private logService: LogService,
    private contemplationService: ContemplationService,
    private dialog: MatDialog
  ) {
    setTimeout(() => (this.hellService = this.injector.get(HellService)));
    setTimeout(() => (this.activityService = this.injector.get(ActivityService)));
    setTimeout(() => (this.achievementService = this.injector.get(AchievementService)));

    this.bigNumberPipe = this.injector.get(BigNumberPipe);

    this.highestAttributes = {};
    const keys = Object.keys(this.attributes) as AttributeType[];
    for (const key in keys) {
      this.highestAttributes[keys[key]] = signal<number>(0);
    }

    mainLoopService.startDaySubject.subscribe(() => {
      this.dailyMoneyIn = 0;
      this.dailyMoneyOut = 0;
    });

    mainLoopService.tickSubject.subscribe(() => {
      if (this.skipTicks) {
        return;
      }

      if (this.inSeclusion()) {
        this.daysInSeclusion++;
      }
      if (!this.dead) {
        this.age++;
      }
      this.status.nutrition.value--; // tick the day's hunger
      this.checkForDeath();
    });

    mainLoopService.longTickSubject.subscribe(elapsedDays => {
      if (elapsedDays > 0) {
        const beautyConcept = this.contemplationService.getConcept(CONCEPT_BEAUTY);
        if (beautyConcept && beautyConcept.progress > 0) {
          const spriritualBeauty =
            Math.log(this.getAttributeValue('charisma')) * Math.log10(beautyConcept.progress + 10) * 1e-6;
          this.attributes.spirituality.value += spriritualBeauty * elapsedDays;
        }
        if (this.bloodlineRank >= 9 && !this.hellService?.inHell()) {
          this.increaseAptitudeDaily(elapsedDays);
        }
      }

      if (this.inSeclusion()) {
        this.daysInSeclusionDisplay.set(this.daysInSeclusion);
      }

      this.displayMoney.set(this.money);
      this.displayPriceDivider.set(this.getPriceDivider());
      this.displayAge.set(this.age / 365);
      this.displayAgeYears.set(Math.floor(this.age / 365));
      this.displayAgeDays.set(this.age % 365);

      this.displayLifespan.set(this.lifespan / 365);
      this.displayYin.set(this.yin);
      this.displayYang.set(this.yang);
      const statusKeys = Object.keys(this.status);
      for (const key of statusKeys) {
        const statusKey = key as StatusType;
        this.status[statusKey].displayValue.set(this.status[statusKey].value);
        this.status[statusKey].displayMax.set(this.status[statusKey].max);
      }
      const attributeKeys = Object.keys(this.attributes);
      for (const key of attributeKeys) {
        const attributeKey = key as AttributeType;
        this.attributes[attributeKey].displayValue.set(this.getAttributeValue(attributeKey));
        this.attributes[attributeKey].displayAptitude.set(this.attributes[attributeKey].aptitude);
      }
      let displayEnergyIndex = 0;
      for (const energyType in this.energy) {
        if (this.displayEnergy.length <= displayEnergyIndex) {
          this.displayEnergy.push(signal<string>(''));
        }
        this.displayEnergy[displayEnergyIndex].set(
          this.camelToTitlePipe.transform(energyType) +
            ' Energy: ' +
            this.bigNumberPipe.transform(this.energy[energyType])
        );
        displayEnergyIndex++;
      }

      let staminaBreakdownString =
        '<br><br>You currently have ' +
        Math.floor(this.status.stamina.value) +
        ' of ' +
        this.status.stamina.max +
        ' stamina.';
      if (this.status.stamina.max < this.staminaCap && this.activityService?.SoulCultivation.unlocked) {
        staminaBreakdownString += '<br><br>Your maximum stamina can be increased through Soul Cultivation.';
      }
      this.staminaBreakdown.set(staminaBreakdownString);

      let healthBreakdownString =
        '<br><br>You currently have ' +
        this.bigNumberPipe.transform(this.status.health.value) +
        ' of ' +
        this.bigNumberPipe.transform(this.status.health.max) +
        ' health.';
      healthBreakdownString += '<br><br>Base Health: 100.';
      healthBreakdownString +=
        '<br>Toughness Bonus: ' + Math.floor(Math.log2(this.getAttributeValue('toughness') + 2) * 5) + '.';
      if (this.healthBonusFood > 0) {
        healthBreakdownString += '<br>Food Bonus: ' + this.bigNumberPipe.transform(this.healthBonusFood) + '.';
      }
      if (this.healthBonusBath > 0) {
        healthBreakdownString += '<br>Hygiene Bonus: ' + this.healthBonusBath + '.';
      }
      if (this.healthBonusMagic > 0) {
        healthBreakdownString += '<br>Magic Bonus: ' + this.bigNumberPipe.transform(this.healthBonusMagic) + '.';
      }
      if (this.healthBonusSoul > 0) {
        healthBreakdownString +=
          '<br>Soul Cultivation Bonus: ' + this.bigNumberPipe.transform(this.healthBonusSoul) + '.';
      }
      if (this.yinYangHealthModifier !== 1) {
        healthBreakdownString +=
          '<br>Yin/Yang Balance Multiplier (applies to soul and magic bonuses): ' +
          this.bigNumberPipe.transform(this.yinYangHealthModifier) +
          '.';
      }
      if (this.healthBonusDivine > 0) {
        healthBreakdownString += '<br>Divine Bonus: ' + this.bigNumberPipe.transform(this.healthBonusDivine) + '.';
      }
      if (this.healthBonusFactor > 1) {
        healthBreakdownString +=
          '<br>Multiplier from Feng Shui, Contemplation, etc.: ' +
          this.bigNumberPipe.transform(this.healthBonusFactor) +
          '.';
      }
      if (this.healthBonusPets > 1) {
        healthBreakdownString +=
          '<br>Multiplier from pets: ' + this.bigNumberPipe.transform(this.healthBonusPets) + '.';
      }

      this.healthBreakdown.set(healthBreakdownString);

      if (this.highestMoney < this.money) {
        this.highestMoney = this.money;
      }
      if (this.highestAge < this.age) {
        this.highestAge = this.age;
      }
      if (this.highestHealth < this.status.health.value) {
        this.highestHealth = this.status.health.value;
      }
      if (this.highestStamina < this.status.stamina.value) {
        this.highestStamina = this.status.stamina.value;
      }
      if (this.highestQi < this.status.qi.value) {
        this.highestQi = this.status.qi.value;
      }

      if (this.dead) {
        return;
      }

      this.recalculateDerivedStats();
      this.setLifespanTooltip();
    });

    mainLoopService.doneReincarnatingSubject.subscribe(() => {
      this.dead = false;
    });
  }

  checkForDeath(): boolean {
    let deathMessage = '';
    if (this.forceRebirth) {
      deathMessage = 'You release your soul from your body at the age of ' + this.formatAge() + '.';
    } else if (this.age >= this.lifespan && !this.immortal()) {
      deathMessage =
        'You reach the end of your natural life and pass away from natural causes at the age of ' +
        this.formatAge() +
        '.';
    } else if (this.status.nutrition.value <= 0) {
      this.status.nutrition.value = 0;
      if (this.getAttributeValue('spirituality') > 0) {
        // you're spiritual now, you can fast!
        const starvationDamage = Math.max(this.status.health.value * 0.2, 20);
        this.logService.injury(
          LogTopic.COMBAT,
          'You take ' + this.bigNumberPipe.transform(starvationDamage) + ' damage from starvation.'
        ); // it's not really a combat message, but I didn't want to spam the event log
        this.status.health.value -= starvationDamage;
        if (this.status.health.value < 0) {
          this.status.health.value = 0;
        }
        this.increaseAttribute('spirituality', 0.1);
        if (this.status.health.value <= 0) {
          if (!this.immortal()) {
            deathMessage = 'You starve to death at the age of ' + this.formatAge() + '.';
          } else if (this.hellService?.inHell()) {
            this.hellService.beaten = true;
          }
        }
      } else if (!this.immortal()) {
        deathMessage = 'You starve to death at the age of ' + this.formatAge() + '.';
      }
    } else if (this.status.health.value <= 0 && !this.immortal()) {
      if (this.activityService!.activityDeath) {
        deathMessage = 'You die from overwork at the age of ' + this.formatAge() + '.';
      } else {
        deathMessage = 'You succumb to your wounds and die at the age of ' + this.formatAge() + '.';
      }
    }
    if (deathMessage !== '') {
      if (!this.immortal()) {
        this.logService.injury(LogTopic.EVENT, deathMessage);
        if (!this.forceRebirth) {
          this.logService.log(
            LogTopic.EVENT,
            "You have failed to achieve immortality and your life has ended. Don't worry, I'm sure you'll achieve immortality in your next life."
          );
        }
      }
      this.dead = true;
      if (!this.showLifeSummary) {
        this.mainLoopService.toast('A new life begins.');
      }
      this.reincarnate(deathMessage); // make sure character reincarnation fires before other things reset
      this.mainLoopService.reincarnating = true;
      this.forceRebirth = false;
      if (this.immortal()) {
        this.logService.log(LogTopic.EVENT, 'You are born anew, still an immortal but with the fresh vigor of youth.');
      } else {
        this.logService.log(
          LogTopic.EVENT,
          'Congratulations! The cycle of reincarnation has brought you back into the world. You have been born again. You are certain that lucky life number ' +
            this.totalLives +
            ' will be the one.'
        );
        this.logService.log(
          LogTopic.EVENT,
          "It takes you a few years to grow up and remember your purpose: to become an immortal. You're all grown up now, so get to it!"
        );
      }
      return true;
    }
    return false;
  }

  private formatAge(): string {
    const years = Math.floor(this.age / 365);
    const days = this.age % 365;
    return years + ' years, ' + days + ' days';
  }

  private setLifespanTooltip() {
    if (
      this.foodLifespan +
        this.alchemyLifespan +
        this.statLifespan +
        this.spiritualityLifespan +
        this.magicLifespan +
        this.hygieneLifespan <=
      0
    ) {
      this.lifespanTooltip.set('You have done nothing to extend your lifespan.');
      return;
    }
    let tooltip = 'Your base lifespan of ' + this.yearify(this.baseLifespan) + ' is extended by';
    if (this.immortal()) {
      tooltip =
        'You are immortal. If you had remained mortal, your base lifespan of ' +
        this.yearify(this.baseLifespan) +
        ' would be extended by';
    }
    if (this.foodLifespan > 0) {
      tooltip += '<br>Healthy Food: ' + this.yearify(this.foodLifespan);
    }
    if (this.alchemyLifespan > 0) {
      tooltip += '<br>Alchemy: ' + this.yearify(this.alchemyLifespan);
    }
    if (this.statLifespan > 0) {
      tooltip += '<br>Basic Attributes: ' + this.yearify(this.statLifespan);
    }
    if (this.spiritualityLifespan > 0) {
      tooltip += '<br>Spirituality and Balance: ' + this.yearify(this.spiritualityLifespan);
    }
    if (this.magicLifespan > 0) {
      tooltip += '<br>Magic: ' + this.yearify(this.magicLifespan);
    }
    if (this.hygieneLifespan > 0) {
      tooltip += '<br>Hygiene: ' + this.yearify(this.hygieneLifespan);
    }
    this.lifespanTooltip.set(tooltip);
  }

  yearify(value: number) {
    if (value < 365) {
      return '< 1 year';
    } else if (value < 730) {
      return '1 year';
    } else {
      return this.bigNumberPipe.transform(Math.floor(value / 365)) + ' years';
    }
  }

  private resetAptitudes() {
    const keys = Object.keys(this.attributes) as AttributeType[];
    for (const key in keys) {
      const attribute = this.attributes[keys[key]];
      attribute.lifeStartValue = 0;
      if (attribute.attributeGroup !== DIVINE_ATTRIBUTES) {
        attribute.aptitude = 1 + attribute.aptitude / this.aptitudeGainDivider; // keep up to 20% of aptitudes after Ascension
      }
      if (attribute.attributeGroup === BASIC_ATTRIBUTES || attribute.value >= 1) {
        attribute.value = 1;
      } else {
        attribute.value = 0;
      }
    }
    this.activityService!.checkRequirements();
    this.forceRebirth = true;
    this.mainLoopService.tick();
  }

  condenseSoulCore() {
    if (this.aptitudeGainDivider <= 5) {
      // double check we're not going over the max rank
      return;
    }
    this.logService.log(
      LogTopic.STORY,
      'Your spirituality coelesces around the core of your soul, strengthening it and reforging it into something stronger.'
    );
    this.logService.log(LogTopic.STORY, 'You now gain additional aptitude each time you reincarnate.');
    this.condenseSoulCoreCost *= 10;
    this.aptitudeGainDivider /= 1.5;
    this.resetAptitudes();
  }

  soulCoreRank(): number {
    return Math.log10(this.condenseSoulCoreCost / this.condenseSoulCoreOriginalCost); // Log base 10 because the cost is multiplied by 10 per rank.
  }

  reinforceMeridians() {
    if (this.attributeScalingLimit >= 10240) {
      // double check we're not going over the max rank
      return;
    }
    this.logService.log(
      LogTopic.STORY,
      'The pathways that carry your chi through your body have been strengthened and reinforced.'
    );
    this.logService.log(LogTopic.STORY, 'Your aptitudes can now give you a greater increase when gaining attributes.');

    this.reinforceMeridiansCost *= 10;
    this.attributeScalingLimit *= 2;
    this.resetAptitudes();
  }

  meridianRank(): number {
    return Math.log10(this.reinforceMeridiansCost / this.reinforceMeridiansOriginalCost); // Log base 10 because the cost is multiplied by 10 per rank.
  }

  upgradeBloodline() {
    if (this.bloodlineRank >= 9) {
      // double check we're not going over the max rank
      return;
    }
    this.logService.log(
      LogTopic.STORY,
      'You sacrifice your current life to strengthen a permanent bloodline that will pass on to all of your descendants.'
    );
    this.logService.log(
      LogTopic.STORY,
      'You will be reborn into your own family line and reap greater benefits from your previous lives.'
    );
    this.bloodlineCost *= 120;
    this.bloodlineRank++;
    this.resetAptitudes();
  }

  stashWeapons() {
    this.stashedEquipment.rightHand = this.equipment.rightHand;
    this.stashedEquipment.leftHand = this.equipment.leftHand;
    this.equipment.rightHand = null;
    this.equipment.leftHand = null;
  }

  stashArmor() {
    this.stashedEquipment.head = this.equipment.head;
    this.stashedEquipment.body = this.equipment.body;
    this.stashedEquipment.legs = this.equipment.legs;
    this.stashedEquipment.feet = this.equipment.feet;
    this.equipment.head = null;
    this.equipment.body = null;
    this.equipment.legs = null;
    this.equipment.feet = null;
  }

  stashMoney() {
    this.stashedMoney = this.money;
    this.updateMoney(0, true);
  }

  restoreMoney() {
    this.updateMoney(this.stashedMoney, true);
    this.stashedMoney = 0;
  }

  // reset everything but increase aptitudes
  reincarnate(causeOfDeath: string): void {
    this.totalLives++;

    const attributeGains = this.purifyAttributes();

    if (this.showLifeSummary) {
      if (this.dialogRef) {
        this.dialogRef.close();
      }
      this.dialogRef = this.dialog.open(LifeSummaryComponent, {
        width: this.appService.isMobile() ? '100vw' : '600px',
        maxWidth: this.appService.isMobile() ? '100vw' : '600px',
        maxHeight: '100vh',
        data: { causeOfDeath: causeOfDeath, attributeGains: attributeGains },
        autoFocus: false,
      });
    }

    this.status.health.value = 100;
    this.status.health.max = 100;
    if (this.startingStaminaBoost) {
      this.status.stamina.value = 1000;
      this.status.stamina.max = 1000;
    } else {
      this.status.stamina.value = 100;
      this.status.stamina.max = 100;
    }
    this.status.nutrition.value = 30;
    this.status.nutrition.max = 30;
    if (this.qiUnlocked) {
      this.status.qi.max = 1;
      this.status.qi.value = 1;
    } else {
      this.status.qi.max = 0;
      this.status.qi.value = 0;
    }

    this.healthBonusFood = 0;
    this.healthBonusBath = 0;
    this.healthBonusMagic = 0;

    // age in days
    this.age = INITIAL_AGE;
    this.foodLifespan = 0;
    this.alchemyLifespan = 0;
    this.spiritualityLifespan = 0;
    this.magicLifespan = 0;
    this.hygieneLifespan = 0;
    let totalAptitude = 0;
    totalAptitude +=
      this.attributes.strength.aptitude +
      this.attributes.toughness.aptitude +
      this.attributes.speed.aptitude +
      this.attributes.intelligence.aptitude +
      this.attributes.charisma.aptitude;
    this.statLifespan = this.getAptitudeMultipier(totalAptitude / 5);
    if (this.bloodlineRank < 5) {
      this.statLifespan *= 0.1;
    } else {
      this.statLifespan *= 5;
    }

    if (this.money < 0) {
      //sanity check that we're not persisting/growing debt at higher bloodline levels
      this.updateMoney(0, true);
    }
    if (this.bloodlineRank < 3) {
      this.updateMoney(0, true);
    } else if (this.bloodlineRank < 4) {
      this.updateMoney(this.money / 8, true);
    } else {
      this.updateMoney(4 * this.money, true);
    }
    this.updateHellMoney(0, true);
    this.recalculateDerivedStats();
    if (this.bloodlineRank === 0) {
      this.equipment = {
        head: null,
        body: null,
        leftHand: null,
        rightHand: null,
        legs: null,
        feet: null,
      };
    } else if (this.bloodlineRank <= 1) {
      this.equipment.body = null;
      this.equipment.head = null;
      this.equipment.legs = null;
      this.equipment.feet = null;
    }
    this.yin = 1;
    this.yang = 1;
  }

  purifyAttributes(): string {
    let attributeGains = '';

    const keys = Object.keys(this.attributes) as AttributeType[];
    for (const key in keys) {
      if (this.getAttributeValue(keys[key]) > 0 && this.attributes[keys[key]].attributeGroup !== DIVINE_ATTRIBUTES) {
        // gain aptitude based on last life's value
        const addedValue =
          (this.getAttributeValue(keys[key]) - (this.attributes[keys[key]].lifeStartValue || 0)) /
          this.aptitudeGainDivider;
        if (addedValue > 0) {
          // never reduce aptitudes during reincarnation
          this.attributes[keys[key]].aptitude += addedValue;
          const message =
            'Your aptitude for ' +
            this.camelToTitlePipe.transform(keys[key]) +
            ' increased by ' +
            this.bigNumberPipe.transform(addedValue) +
            '\n    New aptitude: ' +
            this.bigNumberPipe.transform(this.attributes[keys[key]].aptitude);
          this.logService.log(LogTopic.EVENT, message);
          attributeGains +=
            message +
            '\n    New starting value: ' +
            this.bigNumberPipe.transform(
              this.getAttributeStartingValue(this.getAttributeValue(keys[key]), this.attributes[keys[key]].aptitude)
            ) +
            '\n';
        }
        // start at the aptitude value
        this.attributes[keys[key]].value = this.getAttributeStartingValue(
          this.getAttributeValue(keys[key]),
          this.attributes[keys[key]].aptitude
        );
        this.attributes[keys[key]].lifeStartValue = this.attributes[keys[key]].value;
      }
    }
    return attributeGains;
  }

  getAttributeStartingValue(value: number, aptitude: number): number {
    if (value <= 0) {
      return 0;
    }
    if (aptitude < 0) {
      aptitude = 0;
    }
    if (value < 1) {
      return value / 10;
    }
    if (aptitude < this.attributeSoftCap) {
      return 1 + aptitude / 10;
    }
    return this.attributeSoftCap / 10 + Math.log2(aptitude - (this.attributeSoftCap - 1));
  }

  recalculateDerivedStats(): void {
    this.healthBonusFactor = 1;
    if (this.bonusHealth) {
      this.healthBonusFactor = 5;
    }
    const lifeConcepts = this.contemplationService.concepts.filter(
      concept => concept.effect.includes('life') && concept.progress > 0
    );
    for (const concept of lifeConcepts) {
      this.healthBonusFactor *= Math.log10(10 + concept.progress);
    }
    this.healthBonusFactor += this.fengshuiScore / 20;

    if (this.contemplationService.getConcept(CONCEPT_ABUNDANCE)?.discovered) {
      const foodIncreasingConcepts = this.contemplationService.concepts.filter(
        concept => concept.effect.includes(CONCEPT_EFFECT_FOOD_YIELD) && concept.progress > 0
      );
      let foodConceptMultiplier = 1;
      for (const concept of foodIncreasingConcepts) {
        foodConceptMultiplier += concept.progress;
      }
      foodConceptMultiplier = Math.sqrt(foodConceptMultiplier);
      this.healthBonusFoodCap = 19000 * foodConceptMultiplier;
    }

    const healthBonusMagicCap = 1000000 * (1 + this.qiCompressionLevel);
    const healthBonusSoulCap = 2000000;

    this.healthBonusMagic = Math.min(healthBonusMagicCap, this.healthBonusMagic);
    this.healthBonusSoul = Math.min(healthBonusSoulCap, this.healthBonusSoul);

    let effectiveHealthBonusMagic = this.healthBonusMagic;
    let effectiveHealthBonusSoul = this.healthBonusSoul;
    this.yinYangHealthModifier = 1;
    if (this.yinYangBoosted) {
      this.yinYangHealthModifier = 2 * this.yinYangBalance;
      effectiveHealthBonusMagic += this.yinYangHealthModifier * healthBonusMagicCap;
      effectiveHealthBonusSoul += this.yinYangHealthModifier * healthBonusSoulCap;
    }

    this.status.health.max =
      (100 +
        this.healthBonusFood +
        this.healthBonusBath +
        effectiveHealthBonusMagic +
        effectiveHealthBonusSoul +
        this.healthBonusDivine +
        Math.floor(Math.log2(this.getAttributeValue('toughness') + 2) * 5)) *
      this.healthBonusFactor;
    if (this.healthBonusPets >= 1) {
      this.status.health.max *= this.healthBonusPets;
    }

    const keys = Object.keys(this.attributes) as AttributeType[];
    for (const key in keys) {
      const attribute = keys[key];
      let petMultiplier = 1;
      if (this.petsAttributeBoost[attribute] && this.petsAttributeBoost[attribute] >= 1) {
        petMultiplier = this.petsAttributeBoost[attribute];
      }

      this.attributes[attribute].aptitudeMult = this.getAptitudeMultipier(
        this.attributes[attribute].aptitude,
        false,
        this.attributes[attribute].attributeGroup === DIVINE_ATTRIBUTES,
        petMultiplier
      );
      const concepts = this.contemplationService.concepts.filter(
        concept => concept.progress > 0 && concept.effect.includes(keys[key])
      );
      let conceptMultiplier = 1;
      for (const concept of concepts) {
        conceptMultiplier += Math.log10(10 + concept.progress);
      }
      this.attributes[keys[key]].aptitudeMult *= conceptMultiplier;
      if ((keys[key] === 'strength' || keys[key] === 'speed' || keys[key] === 'toughness') && this.bonusMuscles) {
        this.attributes[keys[key]].aptitudeMult *= 1000;
      }
      if ((keys[key] === 'intelligence' || keys[key] === 'charisma') && this.bonusBrains) {
        this.attributes[keys[key]].aptitudeMult *= 1000;
      }
      if (this.highestAttributes[keys[key]]() < this.getAttributeValue(keys[key])) {
        this.highestAttributes[keys[key]].set(this.getAttributeValue(keys[key]));
      }
    }

    this.spiritualityLifespan = this.getAptitudeMultipier(this.getAttributeValue('spirituality'), true) * 5; // No empowerment for lifespan
    this.lifespan =
      this.baseLifespan +
      this.foodLifespan +
      this.alchemyLifespan +
      this.statLifespan +
      this.spiritualityLifespan +
      this.magicLifespan +
      this.hygieneLifespan;
    let head = 1;
    let body = 1;
    let legs = 1;
    let feet = 1;
    if (this.equipment.head) {
      head = this.equipment.head.armorStats?.defense || 1;
    }
    if (this.equipment.body) {
      body = this.equipment.body.armorStats?.defense || 1;
    }
    if (this.equipment.legs) {
      legs = this.equipment.legs.armorStats?.defense || 1;
    }
    if (this.equipment.feet) {
      feet = this.equipment.feet.armorStats?.defense || 1;
    }
    for (const keyString in this.attackPower) {
      const key = keyString as AttributeType;
      const attributePower = Math.sqrt(this.getAttributeValue(key)) || 1;
      this.attackPower[key] = Math.floor(attributePower) || 1;
      if (this.getAttributeValue('combatMastery') > 1) {
        // multiply by log base 100 of combatMastery
        // Math.log(100)=4.605170185988092
        this.attackPower[key] *= Math.log(this.getAttributeValue('combatMastery') + 100) / 4.605170185988092;
      }
      if (this.righteousWrathUnlocked) {
        this.attackPower[key] *= 2;
      }
    }
    const toughnessDefense = Math.sqrt(this.getAttributeValue('toughness')) || 1;
    this.defense = Math.floor(toughnessDefense * (head + body + legs + feet)) || 1;
    if (this.righteousWrathUnlocked) {
      this.defense *= 2;
    }
    if (this.defenseBonusPets >= 1) {
      this.defense *= this.defenseBonusPets;
    }
    // calculate yin/yang balance bonus
    const tidesConcept = this.contemplationService.getConcept(CONCEPT_TIDES);
    const absoluteDifference = Math.abs(this.yang - this.yin);
    const averageValue = (this.yang + this.yin) / 2;
    let maxValue = 1;
    if (this.yinYangBoosted) {
      maxValue = 10;
    }
    if (averageValue === 0) {
      this.yinYangBalance = 0;
    } else if (tidesConcept && tidesConcept.progress > 0) {
      maxValue *= Math.log2(tidesConcept.progress + 2);
      if (absoluteDifference / averageValue > 0.5) {
        this.yinYangBalance = maxValue;
      } else {
        this.yinYangBalance = Math.max(maxValue - (maxValue * absoluteDifference) / averageValue, 0);
      }
    } else {
      this.yinYangBalance = Math.max(maxValue - (maxValue * absoluteDifference) / averageValue, 0);
    }
    this.empowermentMult = this.getEmpowermentMult();
  }

  getEmpowermentMult(): number {
    const max = this.empowermentMax;
    const empowermentFactor = this.empowermentPillsTaken * 0.01;
    let returnValue = 1 + (2 * max) / (1 + Math.pow(1.02, -empowermentFactor / 3)) - max;
    if (this.easyMode) {
      returnValue *= 100;
    }
    return returnValue;
  }

  //TODO: maybe cache the results on aptitude change instead of recalculating regularly
  getAptitudeMultipier(aptitude: number, noEmpowerment = false, divineAttribute = false, extraMultiplier = 1): number {
    if (aptitude < 0) {
      // should not happen, but sanity check it
      aptitude = 0;
    }
    const empowermentMultiplier = noEmpowerment || divineAttribute ? 1 : this.empowermentMult;
    let x = 1;
    if (aptitude < this.attributeScalingLimit) {
      // linear up to the scaling limit
      x = aptitude * empowermentMultiplier;
    } else if (aptitude < this.attributeScalingLimit * 10) {
      // from the limit to 10x the limit, change growth rate to 1/4
      x = (this.attributeScalingLimit + (aptitude - this.attributeScalingLimit) / 4) * empowermentMultiplier;
    } else if (aptitude < this.attributeScalingLimit * 100) {
      // from the 10x limit to 100x the limit, change growth rate to 1/20
      x =
        (this.attributeScalingLimit +
          (this.attributeScalingLimit * 9) / 4 +
          (aptitude - this.attributeScalingLimit * 10) / 20) *
        empowermentMultiplier;
    } else if (aptitude <= this.attributeSoftCap) {
      // from the 100x limit to softcap, change growth rate to 1/100
      x =
        (this.attributeScalingLimit +
          (this.attributeScalingLimit * 9) / 4 +
          (this.attributeScalingLimit * 90) / 20 +
          (aptitude - this.attributeScalingLimit * 100) / 100) *
        empowermentMultiplier;
    } else {
      const d =
        this.attributeScalingLimit +
        (this.attributeScalingLimit * 9) / 4 +
        (this.attributeScalingLimit * 90) / 20 +
        (this.attributeSoftCap - this.attributeScalingLimit * 100) / 100; // Pre-softcap
      x =
        (Math.pow((aptitude - this.attributeSoftCap) * Math.pow(this.attributeScalingLimit / 1e13, 0.15), 0.5) + d) *
        empowermentMultiplier; // Softcap
    }
    if (this.bloodlineRank >= 8) {
      if (this.attributes.wisdom.value > 0 && !divineAttribute) {
        x *= this.attributes.wisdom.value + 1;
      }
      return x;
    }
    let c = 365000; // Hardcap
    if (this.yinYangBoosted) {
      c += this.yinYangBalance * c;
    } else {
      c += this.yinYangBalance * c * 0.1;
    }
    c = c / (-1 - Math.log((x + c) / c)) + c; // soft-hardcap math
    if (this.attributes.wisdom.value > 0 && !divineAttribute) {
      c *= this.attributes.wisdom.value + 1;
    }
    c *= extraMultiplier;

    return c;
  }

  updateMoney(amount: number, justSetIt = false): number {
    if (justSetIt) {
      if (this.showUpdateAnimations && !this.appService.isMobile()) {
        this.moneyUpdates = amount - this.money;
      }
      this.money = amount;
    } else {
      if (amount > 0) {
        const multiplier = 1 + Math.pow(this.fengshuiScore, 1.5) / 100;
        amount *= multiplier;
        this.dailyMoneyIn += amount;
      } else {
        amount /= this.getPriceDivider();
        this.dailyMoneyOut += Math.abs(amount);
      }
      this.money += amount;
      if (this.showUpdateAnimations && !this.appService.isMobile()) {
        this.moneyUpdates += amount;
      }
    }
    const justiceMoneyBonus = 100 - 99 * Math.exp(-0.00001 * this.attributes.justice.value);
    const wealthConcept = this.contemplationService.getConcept(CONCEPT_WEALTH);
    let conceptMaxMoneyBonus = 1;
    if (wealthConcept && wealthConcept.progress > 0) {
      conceptMaxMoneyBonus = 1 + Math.log2(wealthConcept.progress + 2);
    }
    const modifiedMaxMoney =
      this.maxMoney *
      this.vaultMaxMoneyBonus *
      this.bankerMaxMoneyBonus *
      justiceMoneyBonus *
      conceptMaxMoneyBonus *
      this.conceptMaxMoneyBonus;

    if (this.money > modifiedMaxMoney) {
      this.money = modifiedMaxMoney;
    }
    if (this.money < 0) {
      this.money = 0;
    }
    return amount;
  }

  getPriceDivider() {
    let divider = 10 - 9 * Math.exp(-0.1 * Math.log10(this.attributes.haggling.value));
    if (divider < 1) {
      divider = 1;
    }
    return divider;
  }

  checkMoney(price: number) {
    return price / this.getPriceDivider() <= this.money;
  }

  updateHellMoney(amount: number, justSetIt = false) {
    if (justSetIt) {
      this.hellMoney = amount;
    } else {
      this.hellMoney += amount;
    }
    if (this.hellMoney > this.maxMoney) {
      this.hellMoney = this.maxMoney;
    }
  }

  updateEnergy(energyType: string, amount: number) {
    this.energy[energyType] = (this.energy[energyType] || 0) + amount;
  }

  flashStatus(statusToFlash: string) {
    if (!this.statusToFlash.includes(statusToFlash)) {
      this.statusToFlash.push(statusToFlash);
    }
  }

  getAttributeValue(attribute: AttributeType): number {
    let multiplier = 1;
    if (this.currentForm === FORM_BULL) {
      if (attribute === 'strength') {
        multiplier = 100;
      } else if (attribute === 'intelligence' || attribute === 'charisma') {
        multiplier = 0.01;
      }
    } else if (this.currentForm === FORM_EAGLE) {
      if (attribute === 'speed') {
        multiplier = 100;
      } else if (attribute === 'strength' || attribute === 'toughness') {
        multiplier = 0.01;
      }
    } else if (this.currentForm === FORM_SWAN) {
      if (attribute === 'charisma') {
        multiplier = 100;
      } else if (attribute === 'speed' || attribute === 'strength') {
        multiplier = 0.01;
      }
    }
    return this.attributes[attribute].value * multiplier;
  }

  increaseAttribute(attribute: AttributeType, amount: number, qiCompressionBonus: boolean = false): number {
    let increaseAmount = amount;
    if (this.attributes[attribute].attributeGroup !== DIVINE_ATTRIBUTES) {
      increaseAmount *= 1 + this.achievementService!.unlockedAchievements.length * 0.02; // 2% bonus per achievement
    }
    if (qiCompressionBonus) {
      increaseAmount *= this.qiCompressionLevel + 1;
    }
    increaseAmount *= this.attributes[attribute].aptitudeMult;
    this.attributes[attribute].value += increaseAmount;
    return increaseAmount;
  }

  increaseAptitudeDaily(days: number) {
    for (const key in this.attributes) {
      const typedKey = key as AttributeType;
      const attribute = this.attributes[typedKey];
      if (attribute.attributeGroup === BASIC_ATTRIBUTES) {
        attribute.aptitude += (attribute.value / 1e7) * days;
      }
    }
  }

  checkOverage() {
    if (this.healthBonusFood > this.healthBonusFoodCap) {
      this.healthBonusFood = this.healthBonusFoodCap;
    }
    if (this.healthBonusBath > 80000) {
      this.healthBonusBath = 80000;
    }
    if (this.status.stamina.max > this.staminaCap) {
      this.status.stamina.max = this.staminaCap;
    }
    if (this.status.nutrition.max > 1000) {
      this.status.nutrition.max = 1000;
    }
    if (this.status.health.value > this.status.health.max) {
      this.status.health.value = this.status.health.max;
    }
    if (this.status.stamina.value > this.status.stamina.max) {
      this.status.stamina.value = this.status.stamina.max;
    }
    if (this.status.nutrition.value > this.status.nutrition.max) {
      this.status.nutrition.value = this.status.nutrition.max;
    }
    if (this.status.qi.value > this.status.qi.max) {
      this.status.qi.value = this.status.qi.max;
    }
  }

  increaseMaxQi(value: number) {
    this.status.qi.max += value / (1 + this.qiCompressionLevel);
    const maxQi = Math.pow(10, this.qiCompressionLevel + 4);
    if (this.status.qi.max > maxQi) {
      this.status.qi.max = maxQi;
    }
  }

  getProperties(): CharacterProperties {
    const savedAttributes: SavedAttributesObject = JSON.parse(JSON.stringify(this.attributes));
    for (const key in savedAttributes) {
      const typedKey = key as AttributeType;
      // @ts-expect-error removing fields that don't need saving
      delete savedAttributes[typedKey].description;
      // @ts-expect-error removing fields that don't need saving
      delete savedAttributes[typedKey].displayKey;
      // @ts-expect-error removing fields that don't need saving
      delete savedAttributes[typedKey].displayValue;
      // @ts-expect-error removing fields that don't need saving
      delete savedAttributes[typedKey].displayAptitude;
      // @ts-expect-error removing fields that don't need saving
      delete savedAttributes[typedKey].icon;
      // @ts-expect-error removing fields that don't need saving
      delete savedAttributes[typedKey].attributeGroup;
    }

    const highestAttributeValues: { [key: string]: number } = {};
    const keys = Object.keys(this.attributes) as AttributeType[];
    for (const key in keys) {
      highestAttributeValues[keys[key]] = this.highestAttributes[keys[key]]();
    }

    return {
      attributes: savedAttributes,
      money: this.money,
      stashedMoney: this.stashedMoney,
      hellMoney: this.hellMoney,
      equipment: this.equipment,
      stashedEquipment: this.stashedEquipment,
      itemPouches: this.itemPouches,
      age: this.age,
      status: this.status,
      baseLifespan: this.baseLifespan,
      foodLifespan: this.foodLifespan,
      alchemyLifespan: this.alchemyLifespan,
      statLifespan: this.statLifespan,
      spiritualityLifespan: this.spiritualityLifespan,
      magicLifespan: this.magicLifespan,
      hygieneLifespan: this.hygieneLifespan,
      attributeScalingLimit: this.attributeScalingLimit,
      attributeSoftCap: this.attributeSoftCap,
      aptitudeGainDivider: this.aptitudeGainDivider,
      condenseSoulCoreCost: this.condenseSoulCoreCost,
      reinforceMeridiansCost: this.reinforceMeridiansCost,
      bloodlineRank: this.bloodlineRank,
      qiUnlocked: this.qiUnlocked,
      qiCompressionLevel: this.qiCompressionLevel,
      totalLives: this.totalLives,
      healthBonusFood: this.healthBonusFood,
      healthBonusBath: this.healthBonusBath,
      healthBonusMagic: this.healthBonusMagic,
      healthBonusSoul: this.healthBonusSoul,
      healthBonusDivine: this.healthBonusDivine,
      empowermentPillsTaken: this.empowermentPillsTaken,
      empowermentMax: this.empowermentMax,
      immortal: this.immortal(),
      god: this.god(),
      easyMode: this.easyMode,
      highestMoney: this.highestMoney,
      highestAge: this.highestAge,
      highestHealth: this.highestHealth,
      highestStamina: this.highestStamina,
      highestQi: this.highestQi,
      highestAttributeValues: highestAttributeValues,
      yinYangBoosted: this.yinYangBoosted,
      yin: this.yin,
      yang: this.yang,
      righteousWrathUnlocked: this.righteousWrathUnlocked,
      bonusMuscles: this.bonusMuscles,
      bonusBrains: this.bonusBrains,
      bonusHealth: this.bonusHealth,
      showLifeSummary: this.showLifeSummary,
      showTips: this.showTips,
      showUpdateAnimations: this.showUpdateAnimations,
      startingStaminaBoost: this.startingStaminaBoost,
      keepPouchItems: this.keepPouchItems,
      vaultMaxMoneyBonus: this.vaultMaxMoneyBonus,
      bankerMaxMoneyBonus: this.bankerMaxMoneyBonus,
      energy: this.energy,
      staminaCap: this.staminaCap,
      inSeclusion: this.inSeclusion(),
      daysInSeclusion: this.daysInSeclusion,
      seclusionEnabled: this.seclusionEnabled(),
      healthBonusPets: this.healthBonusPets,
      defenseBonusPets: this.defenseBonusPets,
      healthBonusFoodCap: this.healthBonusFoodCap,
      shapeshiftingUnlocked: this.shapeshiftingUnlocked,
      availableForms: this.availableForms,
      currentForm: this.currentForm,
    };
  }

  setProperties(properties: CharacterProperties): void {
    for (const key in properties.attributes) {
      const typedKey = key as AttributeType;
      this.attributes[typedKey].aptitude = properties.attributes[typedKey].aptitude;
      this.attributes[typedKey].aptitudeMult = properties.attributes[typedKey].aptitudeMult;
      this.attributes[typedKey].value = properties.attributes[typedKey].value;
      this.attributes[typedKey].lifeStartValue = properties.attributes[typedKey].lifeStartValue;
      this.highestAttributes[typedKey].set(properties.highestAttributeValues[typedKey] || 0);
    }
    this.vaultMaxMoneyBonus = properties.vaultMaxMoneyBonus;
    this.bankerMaxMoneyBonus = properties.bankerMaxMoneyBonus;
    this.updateMoney(properties.money, true);
    this.updateHellMoney(properties.hellMoney, true);
    this.stashedMoney = properties.stashedMoney;
    this.equipment = properties.equipment;
    this.stashedEquipment = properties.stashedEquipment;
    this.itemPouches = properties.itemPouches;
    this.age = properties.age;
    this.status = properties.status;
    this.baseLifespan = properties.baseLifespan;
    this.foodLifespan = properties.foodLifespan;
    this.alchemyLifespan = properties.alchemyLifespan;
    this.statLifespan = properties.statLifespan;
    this.spiritualityLifespan = properties.spiritualityLifespan;
    this.magicLifespan = properties.magicLifespan;
    this.hygieneLifespan = properties.hygieneLifespan;
    this.condenseSoulCoreCost = properties.condenseSoulCoreCost;
    // This is derived to avoid save issues. Calculate rank and subtract from power to reduce the exponential aptitude divider.
    this.aptitudeGainDivider =
      5 * Math.pow(1.5, 9 - Math.log10(this.condenseSoulCoreCost / this.condenseSoulCoreOriginalCost));
    this.reinforceMeridiansCost = properties.reinforceMeridiansCost;
    // Similarly here, 10 * 2 ^ rank.
    this.attributeScalingLimit =
      10 * Math.pow(2, Math.log10(this.reinforceMeridiansCost / this.reinforceMeridiansOriginalCost));
    this.attributeSoftCap = properties.attributeSoftCap;
    this.bloodlineRank = properties.bloodlineRank;
    this.bloodlineCost = 1000 * Math.pow(120, this.bloodlineRank); // This is derived to avoid save issues.
    this.qiUnlocked = properties.qiUnlocked;
    this.qiCompressionLevel = properties.qiCompressionLevel;
    this.totalLives = properties.totalLives;
    this.healthBonusFood = properties.healthBonusFood;
    this.healthBonusBath = properties.healthBonusBath;
    this.healthBonusMagic = properties.healthBonusMagic;
    this.healthBonusSoul = properties.healthBonusSoul;
    this.healthBonusDivine = properties.healthBonusDivine;
    this.empowermentPillsTaken = properties.empowermentPillsTaken;
    this.empowermentMax = properties.empowermentMax;
    this.immortal.set(properties.immortal);
    this.god.set(properties.god);
    this.easyMode = properties.easyMode;
    this.highestMoney = properties.highestMoney;
    this.highestAge = properties.highestAge;
    this.highestHealth = properties.highestHealth;
    this.highestStamina = properties.highestStamina;
    this.highestQi = properties.highestQi;
    this.yinYangBoosted = properties.yinYangBoosted;
    this.yin = properties.yin;
    this.yang = properties.yang;
    this.righteousWrathUnlocked = properties.righteousWrathUnlocked;
    this.bonusMuscles = properties.bonusMuscles;
    this.bonusBrains = properties.bonusBrains;
    this.bonusHealth = properties.bonusHealth;
    this.showLifeSummary = properties.showLifeSummary;
    this.showTips = properties.showTips;
    this.showUpdateAnimations = properties.showUpdateAnimations;
    this.startingStaminaBoost = properties.startingStaminaBoost;
    this.keepPouchItems = properties.keepPouchItems;
    this.energy = properties.energy;
    this.staminaCap = properties.staminaCap;
    this.inSeclusion.set(properties.inSeclusion);
    this.daysInSeclusion = properties.daysInSeclusion;
    this.seclusionEnabled.set(properties.seclusionEnabled || this.god());
    this.healthBonusPets = properties.healthBonusPets;
    this.defenseBonusPets = properties.defenseBonusPets;
    this.healthBonusFoodCap = properties.healthBonusFoodCap;
    this.shapeshiftingUnlocked = properties.shapeshiftingUnlocked;
    this.availableForms = properties.availableForms;
    this.currentForm = properties.currentForm;

    this.recalculateDerivedStats();
  }

  startSeclusion() {
    this.mainLoopService.pause = false;
    this.mainLoopService.tickDivider = 1;
    this.mainLoopService.longTickIntervalMS = 1000;
    this.mainLoopService.hyperSpeed = 2;
    this.daysInSeclusion = 0;
    this.daysInSeclusionDisplay.set(0);
    this.inSeclusion.set(true);
  }

  endSeclusion() {
    this.mainLoopService.tickDivider = 1;
    this.mainLoopService.longTickIntervalMS = 500;
    this.mainLoopService.hyperSpeed = 1;
    this.inSeclusion.set(false);
  }

  unlockForm(newForm: string) {
    if (!this.availableForms.includes(newForm)) {
      this.availableForms.push(newForm);
    }
  }

  changeForm() {
    let index = this.availableForms.indexOf(this.currentForm);
    index++;
    if (index >= this.availableForms.length) {
      index = 0;
    }
    this.currentForm = this.availableForms[index];
  }
}
