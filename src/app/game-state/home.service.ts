import { Injectable, Injector, signal, WritableSignal } from '@angular/core';
import { LogService, LogTopic } from './log.service';
import { MainLoopService } from './main-loop.service';
import { CharacterService, EquipmentPosition } from './character.service';
import { InventoryService, Item, ItemStack } from './inventory.service';
import { ITEM_TYPE_METAL, ITEM_TYPE_REFINED_METAL, ItemRepoService } from './item-repo.service';
import { HellService } from './hell.service';
import { ActivityType } from './activity';
import { ActivityService } from './activity.service';
import { TitleCasePipe } from '@angular/common';
import { FollowersService } from './followers.service';
import {
  ELEMENT_EARTH,
  ELEMENT_FIRE,
  ELEMENT_METAL,
  ELEMENT_WATER,
  ELEMENT_WOOD,
  ENERGY_SPIRIT,
  LOOT_TYPE_GEM,
  TECHNIQUE_REFINEMENT_BERZERK,
  TECHNIQUE_REFINEMENT_COOLDOWN,
  TECHNIQUE_REFINEMENT_CRITICAL_CHANCE,
  TECHNIQUE_REFINEMENT_CRITICAL_DAMAGE,
  TECHNIQUE_REFINEMENT_DIVINITY,
  TECHNIQUE_REFINEMENT_ENERGY_USAGE,
  TECHNIQUE_REFINEMENT_LIFESTEAL,
  TECHNIQUE_REFINEMENT_POWER,
  TECHNIQUE_REFINEMENT_QI_USAGE,
  TECHNIQUE_REFINEMENT_SEVERING,
  TECHNIQUE_REFINEMENT_WEAPONS,
} from './battle.service';
import {
  CONCEPT_EFFECT_FOOD_YIELD,
  CONCEPT_EFFECT_HOME_RECOVERY,
  CONCEPT_FORTIFICATION,
  CONCEPT_FREEDOM,
  ContemplationService,
} from './contemplation.service';
import { ImpossibleTaskService, ImpossibleTaskType } from './impossibleTask.service';
import { BigNumberPipe } from '../pipes';
import { GOD_HEPHAESTUS, PantheonService } from './pantheon.service';
import { FarmService } from './farm.service';

export interface Home {
  name: string;
  type: HomeType;
  description: string;
  cost: number;
  costPerDay: number;
  landRequired: number;
  maxInventory: number;
  upgradeToTooltip: string;
  baseHealthRecovery: number;
  healthRecovery: number;
  baseStaminaRecovery: number;
  staminaRecovery: number;
  baseQiRecovery: number;
  qiRecovery: number;
  maxFurniture: number;
  maxWorkstations: number;
  maxWorkstationPower: number;
  daysToBuild: number;
  maxFields: number;
  fieldCostScaling: number;
  locked?: boolean;
}

export interface DisplayHome {
  name: WritableSignal<string>;
  description: WritableSignal<string>;
  downgradable: WritableSignal<boolean>;
  upgradable: WritableSignal<boolean>;
  upgradeTooltip: WritableSignal<string>;
  nextHomeCost: WritableSignal<number>;
  nextHomeCostPerDay: WritableSignal<number>;
  nextHomeLandRequired: WritableSignal<number>;
  buildTimeYears: WritableSignal<string>;
  hasFurniture: WritableSignal<boolean>;
  costPerDay: WritableSignal<number>;
  healthRecovery: WritableSignal<number>;
  staminaRecovery: WritableSignal<number>;
  qiRecovery: WritableSignal<number>;
  availableWorkstations: WritableSignal<number>;
  maxWorkstations: WritableSignal<number>;
}

export enum HomeType {
  None = -1,
  SquatterTent,
  OwnTent,
  DirtyShack,
  SimpleHut,
  PleasantCottage,
  LargeHouse,
  CourtyardHouse,
  Manor,
  Mansion,
  Palace,
  Castle,
  Fortress,
  Mountain,
  ForbiddenCity,
  Capital,
  ImperialSeat,
  Godthrone,
  PocketDimension,
  HandcraftedRealm,
  PersonalPlanet,
  BespokeGalaxy,
  PrivateUniverse,
}

export interface Workstation {
  name?: string;
  id: string;
  triggerActivities: ActivityType[];
  power: number;
  setupCost: number;
  divine?: boolean;
  maintenanceCost: number;
  description: string;
  maxInputs: number;
  inputs: ItemStack[];
  equipmentSlot?: EquipmentPosition;
  alchemyProduct?: string;
  techniqueRefinementAspect?: string;
  energyManipulation?: string;
  merchantMode?: string;
  productCounter?: number;
  locked?: boolean;
  limitable?: boolean;
  powerLimitEnabled?: boolean;
  powerLimit?: number;
  unique?: boolean;
  consequence: (workstation: Workstation, activityType: ActivityType) => void;
}

export interface HomeProperties {
  land: number;
  homeValue: HomeType;
  bedroomFurniture: (Item | null)[];
  landPrice: number;
  keepFurniture: boolean;
  nextHomeCostReduction: number;
  houseBuildingProgress: number;
  upgrading: boolean;
  ownedFurniture: string[];
  highestLand: number;
  highestLandPrice: number;
  bestHome: HomeType;
  thugPause: boolean;
  hellHome: boolean;
  homeUnlocked: boolean;
  keepHome: boolean;
  seeFurnitureEffects: boolean;
  workstations: Workstation[];
  totalCrafts: number;
  forgeChainsCounter: number;
  pillsMade: number;
  merchantAutobuyItem: string | null;
  unlockedWorkstations: string[];
  nectarUnlocked: boolean;
  qiAttackRefinementUnlocked: boolean;
  lifestealRefinementUnlocked: boolean;
  berzerkRefinementUnlocked: boolean;
  infusableSlots: EquipmentPosition[];
  godHomesUnlocked: boolean;
  inputQuantityBonus: number;
}

export const WORKSTATION_TRAINING_CHAMBER = 'Training Chamber';
export const WORKSTATION_ENERGY_MANIPULATOR = 'Energy Manipulator';
export const WORKSTATION_GEM_EXTRACTOR = 'Gem Extractor';
export const WORKSTATION_WANDERER_PACK = "Wanderer's Crafting Backpack";
export const WORKSTATION_DIVINE_ANVIL = 'Divine Anvil';

export const MANIPULATION_SPIRIT = 'transform elemental energy into spirit energy';
export const MANIPULATION_ELEMENTAL = 'transform spirit energy into elemental energy';

export const MERCHANT_MODE_BUY_SELL = 'Buy and sell';
export const MERCHANT_MODE_BUY = 'Buy only';
export const MERCHANT_MODE_SELL = 'Sell only';

@Injectable({
  providedIn: 'root',
})
export class HomeService {
  hellService?: HellService;
  farmService?: FarmService;
  activityService?: ActivityService;
  followerService?: FollowersService;
  impossibleTaskService?: ImpossibleTaskService;
  bigNumberPipe: BigNumberPipe;
  keepFurniture = false;
  land: number;
  landPrice: number;
  ownedFurniture: string[] = [];
  grandfatherTent = false;
  houseBuildingProgress = 1;
  upgrading = signal<boolean>(false);
  thugPause = false;
  hellHome = signal<boolean>(false);
  homeUnlocked = false;
  keepHome = false;
  bedroomFurniture: (Item | null)[] = [null, null, null, null, null, null, null, null, null];
  openBedroomFurnitureSlots = 0;
  seeFurnitureEffects = false;
  workstations: Workstation[] = [];
  totalCrafts = 0;
  forgeChainsCounter = 0;
  pillCraftsRequired = 5;
  pillsMade = 0;
  merchantAutobuyItem: string | null = null;
  qiAttackRefinementUnlocked = false;
  lifestealRefinementUnlocked = false;
  berzerkRefinementUnlocked = false;
  infusableSlots: EquipmentPosition[] = ['head', 'body', 'legs', 'feet', 'rightHand', 'leftHand'];
  godHomesUnlocked = false;
  inputQuantityBonus = 1;
  defaultLockedWorkstations: string[] = [
    WORKSTATION_WANDERER_PACK,
    WORKSTATION_DIVINE_ANVIL,
    WORKSTATION_TRAINING_CHAMBER,
    WORKSTATION_ENERGY_MANIPULATOR,
    WORKSTATION_GEM_EXTRACTOR,
  ];

  wandererPackWorkstation: Workstation = {
    id: WORKSTATION_WANDERER_PACK,
    triggerActivities: [
      ActivityType.Smelting,
      ActivityType.Blacksmithing,
      ActivityType.Woodworking,
      ActivityType.Leatherworking,
      ActivityType.Alchemy,
      ActivityType.Cooking,
      ActivityType.Merchant,
      ActivityType.FormationCreation,
      ActivityType.InfuseEquipment,
      ActivityType.CombatTraining,
      ActivityType.ManipulateEnergy,
      ActivityType.ExtractGems,
    ],
    power: 1,
    setupCost: 0,
    maintenanceCost: 0,
    description: 'A magnificent backpack with all the tools a wanderer might need to do various handycrafts.',
    maxInputs: 4,
    inputs: [
      this.inventoryService.getEmptyItemStack(),
      this.inventoryService.getEmptyItemStack(),
      this.inventoryService.getEmptyItemStack(),
      this.inventoryService.getEmptyItemStack(),
    ],
    consequence: (workstation: Workstation, activityType: ActivityType) => {
      if (activityType === ActivityType.Smelting) {
        this.smeltMetal(workstation, 5);
      } else if (
        activityType === ActivityType.Blacksmithing ||
        activityType === ActivityType.Woodworking ||
        activityType === ActivityType.Leatherworking
      ) {
        this.createEquipment(workstation, activityType);
      } else if (activityType === ActivityType.Alchemy) {
        this.craftAlchemy(workstation, activityType);
      } else if (activityType === ActivityType.Cooking) {
        this.cookFood(workstation, 2);
      } else if (activityType === ActivityType.Merchant) {
        this.merchantWork(workstation);
      } else if (activityType === ActivityType.FormationCreation) {
        this.createFormationKit(workstation);
      } else if (activityType === ActivityType.InfuseEquipment) {
        this.infuseEquipment(workstation);
      } else if (activityType === ActivityType.CombatTraining) {
        this.characterService.increaseAttribute('combatMastery', 0.01);
      } else if (activityType === ActivityType.ManipulateEnergy) {
        this.manipulateEnergy(workstation);
      } else if (activityType === ActivityType.ExtractGems) {
        this.extractGems(workstation);
      }
    },
    techniqueRefinementAspect: TECHNIQUE_REFINEMENT_POWER,
    alchemyProduct: 'potions',
    energyManipulation: MANIPULATION_SPIRIT,
    merchantMode: MERCHANT_MODE_BUY_SELL,
    limitable: true,
    locked: true,
    equipmentSlot: 'head',
    unique: true,
  };

  homesList: Home[] = [
    {
      name: 'Squatter Tent',
      type: HomeType.SquatterTent,
      description:
        'A dirty tent pitched in an unused field. Costs nothing, but you get what you pay for. The mice around here are pretty nasty, so you should really buy some land and get a safer place to stay.',
      cost: 0,
      costPerDay: 0,
      landRequired: 0,
      maxInventory: 10,
      upgradeToTooltip: '',
      healthRecovery: 0,
      staminaRecovery: 0,
      qiRecovery: 0,
      baseHealthRecovery: 0,
      baseStaminaRecovery: 0,
      baseQiRecovery: 0,
      maxFurniture: 0,
      maxWorkstations: 0,
      maxWorkstationPower: 0,
      daysToBuild: 1,
      maxFields: 5,
      fieldCostScaling: 5,
    },
    {
      name: 'Tent of Your Own',
      type: HomeType.OwnTent,
      description: 'A decent tent pitched on your own bit of land. The occasional ruffian might give you trouble.',
      cost: 100,
      costPerDay: 1,
      landRequired: 1,
      maxInventory: 15,
      upgradeToTooltip: 'Get a better home and stop the mouse invasions.',
      healthRecovery: 0.5,
      staminaRecovery: 1,
      qiRecovery: 0,
      baseHealthRecovery: 0.5,
      baseStaminaRecovery: 1,
      baseQiRecovery: 0,
      maxFurniture: 0,
      maxWorkstations: 0,
      maxWorkstationPower: 0,
      daysToBuild: 1,
      maxFields: 6,
      fieldCostScaling: 5,
    },
    {
      name: 'Dirty Shack',
      type: HomeType.DirtyShack,
      description: 'A cheap dirt-floored wooden shack. At least it has a door to keep ruffians out.',
      cost: 1000,
      costPerDay: 5,
      landRequired: 5,
      maxInventory: 20,
      upgradeToTooltip: 'Get a better home and stop the ruffians from stealing your wealth.',
      healthRecovery: 0.5,
      staminaRecovery: 3,
      qiRecovery: 0,
      baseHealthRecovery: 0.5,
      baseStaminaRecovery: 3,
      baseQiRecovery: 0,
      maxFurniture: 1,
      maxWorkstations: 0,
      maxWorkstationPower: 0,
      daysToBuild: 1,
      maxFields: 8,
      fieldCostScaling: 10,
    },
    {
      name: 'Simple Hut',
      type: HomeType.SimpleHut,
      description:
        'A very simple hut. This home and all future homes will remain in your family, and you will reincarnate as its heir.',
      cost: 10000,
      costPerDay: 10,
      landRequired: 10,
      maxInventory: 25,
      upgradeToTooltip: 'Get a better house and give your descendants a permanent place to settle.',
      healthRecovery: 0.7,
      staminaRecovery: 5,
      qiRecovery: 0,
      baseHealthRecovery: 0.7,
      baseStaminaRecovery: 5,
      baseQiRecovery: 0,
      maxFurniture: 2,
      maxWorkstations: 0,
      maxWorkstationPower: 0,
      daysToBuild: 10,
      maxFields: 10,
      fieldCostScaling: 10,
    },
    {
      name: 'Pleasant Cottage',
      type: HomeType.PleasantCottage,
      description: 'A nice little home where you can rest peacefully.',
      cost: 100000,
      costPerDay: 20,
      landRequired: 20,
      maxInventory: 30,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 1,
      staminaRecovery: 10,
      qiRecovery: 0.1,
      baseHealthRecovery: 1,
      baseStaminaRecovery: 10,
      baseQiRecovery: 0.1,
      maxFurniture: 3,
      maxWorkstations: 1,
      maxWorkstationPower: 0,
      daysToBuild: 30,
      maxFields: 12,
      fieldCostScaling: 10,
    },
    {
      name: 'Large House',
      type: HomeType.LargeHouse,
      description: 'A large house where you can live and work.',
      cost: 1000000,
      costPerDay: 50,
      landRequired: 50,
      maxInventory: 35,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 2,
      staminaRecovery: 15,
      qiRecovery: 0.2,
      baseHealthRecovery: 2,
      baseStaminaRecovery: 15,
      baseQiRecovery: 0.2,
      maxFurniture: 4,
      maxWorkstations: 2,
      maxWorkstationPower: 0,
      daysToBuild: 90,
      maxFields: 14,
      fieldCostScaling: 12,
    },
    {
      name: 'Courtyard House',
      type: HomeType.CourtyardHouse,
      description: 'A large house with a wall and an enclosed courtyard. Perfect for building a thriving business.',
      cost: 1e7,
      costPerDay: 80,
      landRequired: 80,
      maxInventory: 40,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 3,
      staminaRecovery: 20,
      qiRecovery: 0.3,
      baseHealthRecovery: 3,
      baseStaminaRecovery: 20,
      baseQiRecovery: 0.3,
      maxFurniture: 5,
      maxWorkstations: 3,
      maxWorkstationPower: 0,
      daysToBuild: 180,
      maxFields: 16,
      fieldCostScaling: 14,
    },
    {
      name: 'Manor',
      type: HomeType.Manor,
      description: 'A large manor house. You are really moving up in the world.',
      cost: 1e8,
      costPerDay: 100,
      landRequired: 100,
      maxInventory: 50,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 4,
      staminaRecovery: 25,
      qiRecovery: 0.4,
      baseHealthRecovery: 4,
      baseStaminaRecovery: 25,
      baseQiRecovery: 0.4,
      maxFurniture: 6,
      maxWorkstations: 3,
      maxWorkstationPower: 0,
      daysToBuild: 365,
      maxFields: 18,
      fieldCostScaling: 16,
    },
    {
      name: 'Mansion',
      type: HomeType.Mansion,
      description: 'An elaborate mansion.',
      cost: 1e9,
      costPerDay: 120,
      landRequired: 120,
      maxInventory: 50,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 5,
      staminaRecovery: 30,
      qiRecovery: 0.5,
      baseHealthRecovery: 5,
      baseStaminaRecovery: 30,
      baseQiRecovery: 0.5,
      maxFurniture: 7,
      maxWorkstations: 4,
      maxWorkstationPower: 1,
      daysToBuild: 3650,
      maxFields: 20,
      fieldCostScaling: 18,
    },
    {
      name: 'Palace',
      type: HomeType.Palace,
      description: 'A lavish palace.',
      cost: 1e10,
      costPerDay: 150,
      landRequired: 150,
      maxInventory: 55,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 10,
      staminaRecovery: 35,
      qiRecovery: 1,
      baseHealthRecovery: 10,
      baseStaminaRecovery: 35,
      baseQiRecovery: 1,
      maxFurniture: 8,
      maxWorkstations: 4,
      maxWorkstationPower: 1,
      daysToBuild: 36500,
      maxFields: 22,
      fieldCostScaling: 20,
    },
    {
      name: 'Castle',
      type: HomeType.Castle,
      description: 'An imposing castle.',
      cost: 1e11,
      costPerDay: 160,
      landRequired: 150,
      maxInventory: 60,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 15,
      staminaRecovery: 40,
      qiRecovery: 2,
      baseHealthRecovery: 15,
      baseStaminaRecovery: 40,
      baseQiRecovery: 2,
      maxFurniture: 9,
      maxWorkstations: 5,
      maxWorkstationPower: 1,
      daysToBuild: 365000,
      maxFields: 25,
      fieldCostScaling: 24,
    },
    {
      name: 'Fortress',
      type: HomeType.Fortress,
      description: 'An indomitable fortress.',
      cost: 1e12,
      costPerDay: 180,
      landRequired: 180,
      maxInventory: 65,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 20,
      staminaRecovery: 50,
      qiRecovery: 3,
      baseHealthRecovery: 20,
      baseStaminaRecovery: 50,
      baseQiRecovery: 3,
      maxFurniture: 9,
      maxWorkstations: 5,
      maxWorkstationPower: 1,
      daysToBuild: 3650000,
      maxFields: 28,
      fieldCostScaling: 28,
    },
    {
      name: 'Mountain',
      type: HomeType.Mountain,
      description: 'An entire mighty mountain.',
      cost: 1e13,
      costPerDay: 500,
      landRequired: 500,
      maxInventory: 70,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 30,
      staminaRecovery: 100,
      qiRecovery: 4,
      baseHealthRecovery: 30,
      baseStaminaRecovery: 100,
      baseQiRecovery: 4,
      maxFurniture: 9,
      maxWorkstations: 6,
      maxWorkstationPower: 2,
      daysToBuild: 365e5,
      maxFields: 32,
      fieldCostScaling: 32,
    },
    {
      name: 'Forbidden City',
      type: HomeType.ForbiddenCity,
      description: 'A city of your very own.',
      cost: 1e14,
      costPerDay: 1000,
      landRequired: 1000,
      maxInventory: 80,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 50,
      staminaRecovery: 200,
      qiRecovery: 5,
      baseHealthRecovery: 50,
      baseStaminaRecovery: 200,
      baseQiRecovery: 5,
      maxFurniture: 9,
      maxWorkstations: 6,
      maxWorkstationPower: 2,
      daysToBuild: 365e6,
      maxFields: 36,
      fieldCostScaling: 36,
    },
    {
      name: 'Capital',
      type: HomeType.Capital,
      description: 'The entire province is yours now.',
      cost: 1e15,
      costPerDay: 10000,
      landRequired: 10000,
      maxInventory: 100,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 80,
      staminaRecovery: 300,
      qiRecovery: 10,
      baseHealthRecovery: 80,
      baseStaminaRecovery: 300,
      baseQiRecovery: 10,
      maxFurniture: 9,
      maxWorkstations: 7,
      maxWorkstationPower: 2,
      daysToBuild: 365e7,
      maxFields: 40,
      fieldCostScaling: 40,
    },
    {
      name: 'Seat of the Empire',
      type: HomeType.ImperialSeat,
      description: "You've built quite a little empire for yourself.",
      cost: 1e16,
      costPerDay: 1e6,
      landRequired: 1e6,
      maxInventory: 110,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 100,
      staminaRecovery: 500,
      qiRecovery: 20,
      baseHealthRecovery: 100,
      baseStaminaRecovery: 500,
      baseQiRecovery: 20,
      maxFurniture: 9,
      maxWorkstations: 8,
      maxWorkstationPower: 3,
      daysToBuild: 365e8,
      maxFields: 45,
      fieldCostScaling: 45,
    },
    {
      name: 'Godthrone',
      type: HomeType.Godthrone,
      description: 'All in the land kneel far beneath you.',
      cost: 1e17,
      costPerDay: 1e7,
      landRequired: 1e7,
      maxInventory: 120,
      upgradeToTooltip: 'Get a better house.',
      healthRecovery: 150,
      staminaRecovery: 1000,
      qiRecovery: 30,
      baseHealthRecovery: 150,
      baseStaminaRecovery: 1000,
      baseQiRecovery: 30,
      maxFurniture: 9,
      maxWorkstations: 9,
      maxWorkstationPower: 3,
      daysToBuild: 365e9,
      maxFields: 50,
      fieldCostScaling: 50,
    },
    {
      name: 'Pocket Dimension',
      type: HomeType.PocketDimension,
      description:
        'Using the same principles as your storage ring, you have carved out a modest dimension all of your own.',
      cost: 0,
      costPerDay: 0,
      landRequired: 0,
      maxInventory: 140,
      upgradeToTooltip: 'Get a transdimensional house.',
      healthRecovery: 1500,
      staminaRecovery: 10000,
      qiRecovery: 300,
      baseHealthRecovery: 1500,
      baseStaminaRecovery: 10000,
      baseQiRecovery: 300,
      maxFurniture: 9,
      maxWorkstations: 12,
      maxWorkstationPower: 4,
      daysToBuild: 365e11,
      maxFields: 80,
      fieldCostScaling: 60,
      locked: true,
    },
    {
      name: 'Handcrafted Realm',
      type: HomeType.HandcraftedRealm,
      description:
        'Using the same principles as your storage ring, you have carved out a larger dimension all of your own.',
      cost: 0,
      costPerDay: 0,
      landRequired: 0,
      maxInventory: 150,
      upgradeToTooltip: 'Get a better transdimensional house.',
      healthRecovery: 5000,
      staminaRecovery: 100000,
      qiRecovery: 800,
      baseHealthRecovery: 5000,
      baseStaminaRecovery: 100000,
      baseQiRecovery: 800,
      maxFurniture: 9,
      maxWorkstations: 14,
      maxWorkstationPower: 5,
      daysToBuild: 365e13,
      maxFields: 120,
      fieldCostScaling: 80,
      locked: true,
    },

    /*
    PersonalPlanet,
    BespokeGalaxy,
    PrivateUniverse,
    */
  ];

  workstationsList: Workstation[] = [
    {
      id: 'Smelter',
      triggerActivities: [ActivityType.Smelting],
      power: 0,
      setupCost: 1000,
      maintenanceCost: 10,
      description:
        'A smelter that will produce metal bars when you do Smelting.<br>You will need to provide your own ore and fuel.',
      maxInputs: 2,
      inputs: [],
      consequence: (workstation: Workstation) => {
        this.smeltMetal(workstation, 5);
      },
    },
    {
      id: 'Superior Smelter',
      triggerActivities: [ActivityType.Smelting, ActivityType.MakeBrick],
      power: 0,
      setupCost: 1000000,
      maintenanceCost: 10000000,
      description:
        'An enormous smelter that will produce metal bars when you do Smelting, or possible make other things that require intense heat.<br>You will need to provide your own ore and fuel.',
      maxInputs: 3,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        if (activityType === ActivityType.MakeBrick) {
          this.makeBricks(workstation);
          return;
        }
        this.smeltMetal(workstation, 1);
      },
    },
    {
      id: 'Basic Anvil',
      triggerActivities: [ActivityType.Blacksmithing],
      power: 0,
      setupCost: 10000,
      maintenanceCost: 100,
      description:
        'A simple anvil that will let you craft your own equipment when you do Blacksmithing.<br>You will need to provide your own metal bars.',
      maxInputs: 1,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        this.createEquipment(workstation, activityType);
      },
    },
    {
      id: 'Heavy Anvil',
      triggerActivities: [ActivityType.Blacksmithing],
      power: 1,
      setupCost: 1000000,
      maintenanceCost: 1000,
      description:
        'A massive anvil that will let you craft more powerful equipment when you do Blacksmithing.<br>You will need to provide your own metal bars.',
      maxInputs: 2,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        this.createEquipment(workstation, activityType);
      },
    },
    {
      id: 'Masterwork Anvil',
      triggerActivities: [ActivityType.Blacksmithing, ActivityType.ForgeChains],
      power: 2,
      setupCost: 10000000,
      maintenanceCost: 10000,
      description:
        'An enchanted anvil that will let you craft extremely powerful equipment when you do Blacksmithing.<br>You will need to provide your own metal bars.',
      maxInputs: 3,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        if (activityType === ActivityType.ForgeChains) {
          this.forgeChains(workstation);
        } else {
          this.createEquipment(workstation, activityType);
        }
      },
    },
    {
      id: WORKSTATION_DIVINE_ANVIL,
      triggerActivities: [ActivityType.Blacksmithing, ActivityType.ForgeDivineChains],
      power: 3,
      setupCost: 0,
      maintenanceCost: 100000,
      description:
        'A divine anvil that will let you craft godlike equipment when you do Blacksmithing.<br>You will need to provide your own metal bars.',
      maxInputs: 4,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        if (activityType === ActivityType.ForgeDivineChains) {
          this.forgeChains(workstation);
        } else {
          this.createEquipment(workstation, activityType);
        }
      },
      locked: true,
    },

    {
      id: 'Basic Woodworking Bench',
      triggerActivities: [ActivityType.Woodworking],
      power: 0,
      setupCost: 10000,
      maintenanceCost: 100,
      description:
        'A simple woodworking workbench that will let you craft your own equipment when you do Woodworking.<br>You will need to provide your own wood.',
      maxInputs: 1,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        this.createEquipment(workstation, activityType);
      },
    },
    {
      id: 'Advanced Woodworking Bench',
      triggerActivities: [ActivityType.Woodworking],
      power: 1,
      setupCost: 1000000,
      maintenanceCost: 1000,
      description:
        'A fully stocked woodworking workbench that will let you craft more powerful equipment when you do Woodworking.<br>You will need to provide your own wood.',
      maxInputs: 2,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        this.createEquipment(workstation, activityType);
      },
    },
    {
      id: 'Masterwork Woodworking Bench',
      triggerActivities: [ActivityType.Woodworking, ActivityType.MakeScaffold],
      power: 2,
      setupCost: 10000000,
      maintenanceCost: 10000,
      description:
        'An enchanted woodworking workbench that will let you craft extremely powerful equipment when you do Woodworking.<br>You will need to provide your own wood.',
      maxInputs: 3,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        if (activityType === ActivityType.MakeScaffold) {
          this.makeScafold(workstation);
        } else {
          this.createEquipment(workstation, activityType);
        }
      },
    },
    {
      id: 'Basic Leatherworking Station',
      triggerActivities: [ActivityType.Leatherworking],
      power: 0,
      setupCost: 10000,
      maintenanceCost: 100,
      description:
        'A simple leatherworking station that will let you craft your own equipment when you do Leatherworking.<br>You will need to provide your own hides.',
      maxInputs: 1,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        this.createEquipment(workstation, activityType);
      },
    },
    {
      id: 'Advanced Leatherworking Station',
      triggerActivities: [ActivityType.Leatherworking],
      power: 1,
      setupCost: 1000000,
      maintenanceCost: 1000,
      description:
        'A fully stocked leatherworking station that will let you craft more powerful equipment when you do Leatherworking.<br>You will need to provide your own hides.',
      maxInputs: 2,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        this.createEquipment(workstation, activityType);
      },
    },
    {
      id: 'Masterwork Leatherworking Station',
      triggerActivities: [ActivityType.Leatherworking],
      power: 2,
      setupCost: 10000000,
      maintenanceCost: 10000,
      description:
        'An enchanted leatherworking station that will let you craft extremely powerful equipment when you do Leatherworking.<br>You will need to provide your own hides.',
      maxInputs: 3,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        this.createEquipment(workstation, activityType);
      },
    },
    {
      id: 'Basic Cauldron',
      triggerActivities: [ActivityType.Alchemy],
      power: 0,
      setupCost: 10000,
      maintenanceCost: 100,
      description:
        'A simple cauldron for brewing potions and making pills when you do alchemy.<br>You will need to provide your own herbs and other ingredients.',
      maxInputs: 2,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        this.craftAlchemy(workstation, activityType);
      },
      alchemyProduct: 'potions',
    },
    {
      id: 'Large Cauldron',
      triggerActivities: [ActivityType.Alchemy],
      power: 1,
      setupCost: 1000000,
      maintenanceCost: 1000,
      description:
        'A large cauldron for brewing potions and making pills when you do alchemy.<br>You will need to provide your own herbs and other ingredients.',
      maxInputs: 4,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        this.craftAlchemy(workstation, activityType);
      },
      alchemyProduct: 'potions',
    },
    {
      id: 'Enchanted Cauldron',
      triggerActivities: [ActivityType.Alchemy, ActivityType.MakeMortar],
      power: 2,
      setupCost: 10000000,
      maintenanceCost: 10000,
      description:
        'An enchanted cauldron for brewing potions and making pills when you do alchemy.<br>You will need to provide your own herbs and other ingredients.',
      maxInputs: 6,
      inputs: [],
      consequence: (workstation: Workstation, activityType: ActivityType) => {
        if (activityType === ActivityType.MakeMortar && workstation.alchemyProduct === 'mortar') {
          this.makeMortar(workstation);
        } else if (activityType === ActivityType.Alchemy) {
          this.craftAlchemy(workstation, activityType);
        }
      },
      alchemyProduct: 'potions',
    },
    {
      id: 'Cook Pot',
      triggerActivities: [ActivityType.Cooking],
      power: 0,
      setupCost: 100,
      maintenanceCost: 10,
      description: 'A simple cook pot to prepare meals.<br>You will need to provide your own ingredients.',
      maxInputs: 2,
      inputs: [],
      consequence: (workstation: Workstation) => {
        this.cookFood(workstation, 1);
      },
    },
    {
      id: 'Roasting Spit',
      triggerActivities: [ActivityType.Cooking],
      power: 1,
      setupCost: 10000,
      maintenanceCost: 100,
      description:
        'A simple spit to roast your foods, letting you add more variety to your diet.<br>You will need to provide your own ingredients.',
      maxInputs: 3,
      inputs: [],
      consequence: (workstation: Workstation) => {
        this.cookFood(workstation, 2);
      },
    },
    {
      id: 'Chef Kitchen',
      triggerActivities: [ActivityType.Cooking],
      power: 2,
      setupCost: 1000000,
      maintenanceCost: 1000,
      description:
        'A restaurant quality kitchen allowing you to make magnificent meals.<br>You will need to provide your own ingredients.',
      maxInputs: 5,
      inputs: [],
      consequence: (workstation: Workstation) => {
        this.cookFood(workstation, 3);
      },
    },
    {
      id: 'Divine Kitchen',
      triggerActivities: [ActivityType.Cooking],
      power: 3,
      setupCost: 1e24,
      maintenanceCost: 1e20,
      divine: true,
      description: 'A heavenly place for preparing divine meals.<br>You will need to provide your own ingredients.',
      maxInputs: 6,
      inputs: [],
      consequence: (workstation: Workstation) => {
        this.cookFood(workstation, 1);
      },
    },
    {
      id: 'Shopfront Booth',
      triggerActivities: [ActivityType.Merchant],
      power: 0,
      setupCost: 1000,
      maintenanceCost: 5,
      description: 'A simple booth to display wares to sell.',
      maxInputs: 2,
      inputs: [],
      merchantMode: MERCHANT_MODE_BUY_SELL,
      consequence: (workstation: Workstation) => {
        this.merchantWork(workstation);
      },
    },
    {
      id: 'Tiny Shop',
      triggerActivities: [ActivityType.Merchant],
      power: 1,
      setupCost: 10000,
      maintenanceCost: 100,
      description: 'A tiny shop to display wares to sell.',
      maxInputs: 6,
      inputs: [],
      merchantMode: MERCHANT_MODE_BUY_SELL,
      consequence: (workstation: Workstation) => {
        this.merchantWork(workstation);
      },
    },
    {
      id: 'Modest Store',
      triggerActivities: [ActivityType.Merchant],
      power: 2,
      setupCost: 1000000,
      maintenanceCost: 500,
      description: 'A lovely shop to display wares to sell.',
      maxInputs: 10,
      inputs: [],
      merchantMode: MERCHANT_MODE_BUY_SELL,
      consequence: (workstation: Workstation) => {
        this.merchantWork(workstation);
      },
    },
    {
      id: 'Elaborate Emporium',
      triggerActivities: [ActivityType.Merchant],
      power: 3,
      setupCost: 1000000000,
      maintenanceCost: 1000,
      description: 'A massive store to display wares to sell.',
      maxInputs: 16,
      inputs: [],
      merchantMode: MERCHANT_MODE_BUY_SELL,
      consequence: (workstation: Workstation) => {
        this.merchantWork(workstation);
      },
    },
    {
      id: 'Basic Formation Workstation',
      triggerActivities: [ActivityType.FormationCreation],
      power: 1,
      setupCost: 1000000,
      maintenanceCost: 1000,
      description:
        'A simple workspace where you can assemple flags, talismans, arrays, and other items and assemble them into kits that can support you in battle.',
      maxInputs: 3,
      inputs: [],
      consequence: (workstation: Workstation) => {
        this.createFormationKit(workstation);
      },
    },
    {
      id: 'Advanced Formation Workstation',
      triggerActivities: [ActivityType.FormationCreation],
      power: 2,
      setupCost: 100000000,
      maintenanceCost: 10000,
      description:
        'Am advanced workspace where you can assemple flags, talismans, arrays, and other items and assemble them into kits that can support you in battle.',
      maxInputs: 4,
      inputs: [],
      consequence: (workstation: Workstation) => {
        this.createFormationKit(workstation);
      },
      limitable: true,
    },
    {
      id: 'Masterwork Formation Workstation',
      triggerActivities: [ActivityType.FormationCreation],
      power: 3,
      setupCost: 1000000000,
      maintenanceCost: 100000,
      description:
        'A workspace where you can assemple the most powerful flags, talismans, arrays, and other items and assemble them into kits that can support you in battle.',
      maxInputs: 5,
      inputs: [],
      consequence: (workstation: Workstation) => {
        this.createFormationKit(workstation);
      },
      limitable: true,
    },
    {
      id: 'Simple Infusion Station',
      triggerActivities: [ActivityType.InfuseEquipment],
      power: 0,
      setupCost: 100000000,
      maintenanceCost: 10000,
      description: 'A workspace where you can infuse your equipment with the power and attributes of your gems.',
      maxInputs: 1,
      inputs: [],
      equipmentSlot: 'head',
      consequence: (workstation: Workstation) => {
        this.infuseEquipment(workstation);
      },
    },
    {
      id: 'Advanced Infusion Station',
      triggerActivities: [ActivityType.InfuseEquipment],
      power: 1,
      setupCost: 1000000000,
      maintenanceCost: 100000,
      description:
        'A more powerful workspace where you can infuse your equipment with the power and attributes of your gems.',
      maxInputs: 1,
      inputs: [],
      equipmentSlot: 'head',
      consequence: (workstation: Workstation) => {
        this.infuseEquipment(workstation);
      },
    },
    {
      id: 'Masterwork Infusion Station',
      triggerActivities: [ActivityType.InfuseEquipment],
      power: 2,
      setupCost: 10000000000,
      maintenanceCost: 1000000,
      description:
        'A more powerful workspace where you can infuse your equipment with the power and attributes of your gems.',
      maxInputs: 1,
      inputs: [],
      equipmentSlot: 'head',
      consequence: (workstation: Workstation) => {
        this.infuseEquipment(workstation);
      },
    },
    {
      id: WORKSTATION_TRAINING_CHAMBER,
      triggerActivities: [ActivityType.CombatTraining],
      power: 0,
      setupCost: 1e18,
      maintenanceCost: 1e9,
      description: 'A dedicated space for combat training or refining techniques.',
      maxInputs: 0,
      inputs: [],
      consequence: () => {
        this.characterService.increaseAttribute('combatMastery', 0.01);
      },
      techniqueRefinementAspect: TECHNIQUE_REFINEMENT_POWER,
      locked: true,
    },
    {
      id: WORKSTATION_ENERGY_MANIPULATOR,
      triggerActivities: [ActivityType.ManipulateEnergy],
      power: 3,
      setupCost: 1e22,
      maintenanceCost: 1e18,
      description:
        'A workstation to extract and manipulate absorbed energy.<br><br>Can convert raw energy from all five elements into spirit energy or reverse the process.',
      maxInputs: 0,
      inputs: [],
      consequence: (workstation: Workstation) => {
        this.manipulateEnergy(workstation);
      },
      energyManipulation: MANIPULATION_SPIRIT,
      locked: true,
    },
    {
      id: WORKSTATION_GEM_EXTRACTOR,
      triggerActivities: [ActivityType.ExtractGems],
      power: 1,
      setupCost: 1e18,
      maintenanceCost: 1e12,
      description:
        'A workstation that allows you and your gemologists to extract raw Spirit Energy from spirit gems in your inventory.<br><br>This will not extract elemental energy.',
      maxInputs: 0,
      inputs: [],
      consequence: (workstation: Workstation) => {
        this.extractGems(workstation);
      },
      locked: true,
    },
    this.wandererPackWorkstation,
  ];
  availableWorkstationsList: Workstation[] = [];

  //Feng Shui Bagua map:
  baguaMap = [
    //0: Top Left: Wealth, Wood, Purple/Red/Green
    ['books', ELEMENT_WOOD, 'purple', 'red', 'green'],
    //1: Top Center: Fame, Fire, Red/Orange
    ['bed', 'trophy', ELEMENT_FIRE, 'red', 'orange'],
    //2: Top Right: Love/Relationships, Earth, Pink/Red
    ['bed', 'portrait', 'animal', ELEMENT_EARTH, 'red', 'pink'],
    //3: Center Left: Family/Health, Wood, Green/Blue
    ['portrait', 'fitness', 'animal', ELEMENT_WOOD, 'green', 'blue'],
    //4: Center: Health/Wellbeing, Earth, Yellow/Earth tones
    ['fitness', ELEMENT_EARTH, 'yellow', 'brown'],
    //5: Center Right: Children/Creativity, Metal, White/Pastels
    ['portrait', ELEMENT_METAL, 'white', 'pastel'],
    //6: Bottom Left: Knowledge, Water/Earth, Blue/Black/Green
    ['books', 'spiritual', ELEMENT_WATER, ELEMENT_EARTH, 'blue', 'black', 'green'],
    //7: Bottom Center: Career, Water, Black
    [ELEMENT_WATER, 'black'],
    //8: Bottom Right: Helpful People/Travel, Metal, Gray/White/Black
    ['books', 'animal', ELEMENT_METAL, 'gray', 'white', 'black'],
  ];

  homeValue: HomeType = HomeType.SquatterTent;
  home: Home | null = this.homesList[HomeType.SquatterTent];
  displayHome: DisplayHome = {
    name: signal(
      'big, wide world, full of sights to see and places to travel. Homes are not for a free soul like yours.'
    ),
    description: signal(''),
    upgradable: signal(false),
    upgradeTooltip: signal(''),
    nextHomeCost: signal(0),
    nextHomeCostPerDay: signal(0),
    nextHomeLandRequired: signal(0),
    buildTimeYears: signal(''),
    downgradable: signal(false),
    costPerDay: signal(0),
    hasFurniture: signal(false),
    healthRecovery: signal(0),
    staminaRecovery: signal(0),
    qiRecovery: signal(0),
    availableWorkstations: signal(0),
    maxWorkstations: signal(0),
  };
  nextHomeCostReduction = 0;
  nextHomeCost = 0;
  highestLand = 0;
  highestLandPrice = 100;
  bestHome = 0;
  nectarUnlocked = false;
  skipTicks = false;

  constructor(
    private injector: Injector,
    private characterService: CharacterService,
    private inventoryService: InventoryService,
    private logService: LogService,
    private mainLoopService: MainLoopService,
    private itemRepoService: ItemRepoService,
    private contemplationService: ContemplationService,
    private pantheonService: PantheonService,
    private titleCasePipe: TitleCasePipe
  ) {
    this.bigNumberPipe = this.injector.get(BigNumberPipe);
    setTimeout(() => (this.hellService = this.injector.get(HellService)));
    setTimeout(() => (this.farmService = this.injector.get(FarmService)));
    setTimeout(() => (this.activityService = this.injector.get(ActivityService)));
    setTimeout(() => (this.followerService = this.injector.get(FollowersService)));
    setTimeout(() => (this.impossibleTaskService = this.injector.get(ImpossibleTaskService)));
    this.land = 0;
    this.landPrice = 100;
    this.setCurrentHome(this.homesList[0]);

    mainLoopService.homeTickSubject.subscribe(() => {
      if (this.skipTicks) {
        return;
      }

      this.tick();
    });

    mainLoopService.longTickSubject.subscribe(() => {
      if (this.godHomesUnlocked) {
        this.homesList[HomeType.PocketDimension].locked = false;
        this.homesList[HomeType.HandcraftedRealm].locked = false;
      }
      if (this.homeValue === HomeType.None || this.home === null) {
        this.displayHome.maxWorkstations.set(1); // wanderer challenge, backpack workstation
        return;
      }
      if (this.land > this.highestLand) {
        this.highestLand = this.land;
      }
      if (this.landPrice > this.highestLandPrice) {
        this.highestLandPrice = this.landPrice;
      }
      if (this.homeValue > this.bestHome) {
        this.bestHome = this.homeValue;
      }
      let conceptMultiplier = 1;
      const concepts = this.contemplationService.concepts.filter(
        concept => concept.effect.includes(CONCEPT_EFFECT_HOME_RECOVERY) && concept.progress > 0
      );
      for (const concept of concepts) {
        conceptMultiplier *= Math.log10(10 + concept.progress);
      }
      this.home.healthRecovery = this.home.baseHealthRecovery * conceptMultiplier;
      this.home.staminaRecovery = this.home.baseStaminaRecovery * conceptMultiplier;
      if (this.characterService.qiUnlocked) {
        this.home.qiRecovery = this.home.baseQiRecovery * conceptMultiplier;
      } else {
        this.home.qiRecovery = 0;
      }

      const upgradeable = this.homeValue < this.homesList.length - 1 && !this.homesList[this.homeValue + 1].locked;
      let nextHome = null;
      if (upgradeable) {
        nextHome = this.homesList[this.homeValue + 1];
        this.nextHomeCost = nextHome.cost - this.nextHomeCostReduction;
        if (this.nextHomeCost < 0) {
          this.nextHomeCost = 0;
        }
        this.displayHome.upgradeTooltip.set(nextHome.upgradeToTooltip);
        this.displayHome.nextHomeCost.set(this.nextHomeCost);
        this.displayHome.nextHomeCostPerDay.set(nextHome.costPerDay);
        this.displayHome.nextHomeLandRequired.set(nextHome.landRequired);
      } else {
        this.displayHome.upgradeTooltip.set('');
        this.displayHome.nextHomeCost.set(0);
        this.displayHome.nextHomeCostPerDay.set(0);
        this.displayHome.nextHomeLandRequired.set(0);
      }
      let buildTimeYears = '';
      if (this.upgrading() && this.followerService && nextHome) {
        let conceptMultiplier = 1;
        const concept = this.contemplationService.getConcept(CONCEPT_FORTIFICATION);
        if (concept && concept.progress > 10) {
          conceptMultiplier = Math.log10(concept.progress) * 10;
        }

        const builderPower = 1 + this.followerService.jobs['builder'].totalPower;
        buildTimeYears =
          this.bigNumberPipe.transform(
            ((1 - this.houseBuildingProgress) * nextHome.daysToBuild) / (builderPower * conceptMultiplier * 365)
          ) + ' years';
      }

      this.displayHome.name.set(this.home.name);
      this.displayHome.description.set(this.home.description);
      this.displayHome.upgradable.set(upgradeable);
      this.displayHome.buildTimeYears.set(buildTimeYears);
      this.displayHome.downgradable.set(this.homeValue !== 0);
      this.displayHome.costPerDay.set(this.home.costPerDay);
      this.displayHome.hasFurniture.set(this.home.maxFurniture > 0);
      this.displayHome.healthRecovery.set(this.home.healthRecovery);
      this.displayHome.staminaRecovery.set(this.home.staminaRecovery);
      this.displayHome.qiRecovery.set(this.home.qiRecovery);
      this.displayHome.availableWorkstations.set(this.home.maxWorkstations - this.workstations.length);
      this.displayHome.maxWorkstations.set(this.home.maxWorkstations);
      let vaultMultiplier = 1;
      for (const furnitureItem of this.bedroomFurniture) {
        if (furnitureItem?.subtype === 'safe') {
          vaultMultiplier *= 2;
        }
      }
      this.characterService.vaultMaxMoneyBonus = vaultMultiplier;
    });

    mainLoopService.reincarnateSubject.subscribe(() => {
      if (this.homeValue === HomeType.None || this.home === null) {
        return;
      }
      this.reset();
      if (this.keepHome) {
        this.logService.log(
          LogTopic.EVENT,
          'You reincarnate as one of your own descendants, and your family recognizes you as the reborn heir to the family home as you age.'
        );
      } else if (this.homeValue === HomeType.SquatterTent && this.grandfatherTent) {
        this.logService.log(
          LogTopic.EVENT,
          'Your grandfather gives you a bit of land and helps you set up a tent on it.'
        );
        this.setCurrentHome(this.homesList[this.homeValue + 1]);
      }
      if (this.characterService.fatherGift && this.characterService.bloodlineRank < 6) {
        // Skip this at higher bloodline ranks, it's not thematic.
        this.logService.log(
          LogTopic.EVENT,
          'Your father puts some coins in your purse as you begin your grand adventure.'
        );
        this.characterService.updateMoney(2000);
      }

      this.characterService.updateMoney(this.home.costPerDay * 30);
    });
  }

  tick() {
    if (this.homeValue === HomeType.None || this.home === null) {
      return;
    }

    if (this.characterService.dead) {
      return;
    }
    if (this.upgrading()) {
      this.upgradeTick();
    }
    if (!this.hellService?.inHell() || this.hellHome()) {
      for (const furniturePiece of this.bedroomFurniture) {
        if (furniturePiece?.use) {
          furniturePiece?.use();
        }
      }
      this.characterService.status.health.value += this.home.healthRecovery;
      this.characterService.status.stamina.value += this.home.staminaRecovery;
      this.characterService.status.qi.value += this.home.qiRecovery;
      this.characterService.checkOverage();
    }
    if (!this.hellService?.inHell() && !this.characterService.god()) {
      let totalCost = 0;
      for (const workstation of this.workstations) {
        totalCost += workstation.maintenanceCost;
      }
      totalCost += this.home.costPerDay;
      if (!this.characterService.checkMoney(totalCost)) {
        this.logService.injury(
          LogTopic.EVENT,
          "You can't afford the upkeep on your home. Some thugs rough you up over the debt. You'd better start doing activities that make more money, fast, or you'll work yourself to death."
        );
        if (this.thugPause) {
          this.logService.log(LogTopic.EVENT, 'Game paused (you can change this in the schedule options).');
          this.mainLoopService.togglePause(true);
        }
        this.characterService.status.health.value -= 20;
        this.characterService.updateMoney(0, true);
        this.characterService.checkForDeath();
      } else {
        this.characterService.updateMoney(0 - totalCost);
      }
    }
  }

  getProperties(): HomeProperties {
    const unlockedWorkstations = [];
    for (const ws of this.workstationsList) {
      if (ws.locked === false) {
        unlockedWorkstations.push(ws.id);
      }
    }
    return {
      homeValue: this.homeValue,
      bedroomFurniture: this.bedroomFurniture,
      land: this.land,
      landPrice: this.landPrice,
      keepFurniture: this.keepFurniture,
      nextHomeCostReduction: this.nextHomeCostReduction,
      houseBuildingProgress: this.houseBuildingProgress,
      upgrading: this.upgrading(),
      ownedFurniture: this.ownedFurniture,
      highestLand: this.highestLand,
      highestLandPrice: this.highestLandPrice,
      bestHome: this.bestHome,
      thugPause: this.thugPause,
      hellHome: this.hellHome(),
      homeUnlocked: this.homeUnlocked,
      keepHome: this.keepHome,
      seeFurnitureEffects: this.seeFurnitureEffects,
      workstations: this.workstations,
      totalCrafts: this.totalCrafts,
      forgeChainsCounter: this.forgeChainsCounter,
      pillsMade: this.pillsMade,
      merchantAutobuyItem: this.merchantAutobuyItem,
      unlockedWorkstations: unlockedWorkstations,
      nectarUnlocked: this.nectarUnlocked,
      qiAttackRefinementUnlocked: this.qiAttackRefinementUnlocked,
      lifestealRefinementUnlocked: this.lifestealRefinementUnlocked,
      berzerkRefinementUnlocked: this.berzerkRefinementUnlocked,
      infusableSlots: this.infusableSlots,
      godHomesUnlocked: this.godHomesUnlocked,
      inputQuantityBonus: this.inputQuantityBonus,
    };
  }

  setProperties(properties: HomeProperties) {
    this.land = properties.land;
    this.landPrice = properties.landPrice;
    if (properties.homeValue >= HomeType.SquatterTent) {
      this.setCurrentHome(this.homesList[properties.homeValue]);
    } else {
      this.setCurrentHome(null);
    }
    this.keepFurniture = properties.keepFurniture || false;
    this.nextHomeCostReduction = properties.nextHomeCostReduction || 0;
    this.houseBuildingProgress = properties.houseBuildingProgress || 1;
    this.upgrading.set(properties.upgrading || false);
    for (let i = 0; i < properties.bedroomFurniture.length; i++) {
      const furnitureItem = properties.bedroomFurniture[i];
      if (furnitureItem) {
        this.bedroomFurniture[i] = this.itemRepoService.getFurnitureById(furnitureItem.id);
      } else {
        this.bedroomFurniture[i] = null;
      }
    }

    this.ownedFurniture = properties.ownedFurniture || [];
    this.highestLand = properties.highestLand || 0;
    this.highestLandPrice = properties.highestLandPrice || 100;
    this.bestHome = properties.bestHome || 0;
    this.thugPause = properties.thugPause || false;
    this.hellHome.set(properties.hellHome || false);
    this.homeUnlocked = properties.homeUnlocked || false;
    this.keepHome = properties.keepHome;
    this.seeFurnitureEffects = properties.keepHome;
    this.totalCrafts = properties.totalCrafts;
    this.forgeChainsCounter = properties.forgeChainsCounter || 0;
    this.pillsMade = properties.pillsMade;
    this.merchantAutobuyItem = properties.merchantAutobuyItem;
    this.nectarUnlocked = properties.nectarUnlocked;
    this.qiAttackRefinementUnlocked = properties.qiAttackRefinementUnlocked;
    this.lifestealRefinementUnlocked = properties.lifestealRefinementUnlocked;
    this.berzerkRefinementUnlocked = properties.berzerkRefinementUnlocked;
    this.infusableSlots = properties.infusableSlots;
    this.godHomesUnlocked = properties.godHomesUnlocked;
    this.inputQuantityBonus = properties.inputQuantityBonus;

    for (const workstationListEntry of this.workstationsList) {
      if (
        this.defaultLockedWorkstations.includes(workstationListEntry.id) &&
        !properties.unlockedWorkstations.includes(workstationListEntry.id)
      ) {
        workstationListEntry.locked = true;
      } else {
        if (
          workstationListEntry.id === WORKSTATION_DIVINE_ANVIL &&
          this.pantheonService.getGod(GOD_HEPHAESTUS)!.timesDefeated() === 0
        ) {
          // this is a kludge to handle accidentally unlocking the divine anvil for everyone, remove it later
          workstationListEntry.locked = true;
        } else {
          workstationListEntry.locked = false;
        }
      }
    }
    this.workstations = [];
    for (const workstation of properties.workstations) {
      this.addWorkstation(workstation.id, workstation);
    }
    this.recalculateFengShui();
  }

  // gets the specs of the next home, doesn't actually upgrade
  getNextHome() {
    if (this.homeValue < this.homesList.length - 1 && !this.homesList[this.homeValue + 1].locked) {
      return this.homesList[this.homeValue + 1];
    } else {
      return this.homesList[this.homeValue];
    }
  }

  // gets the specs of the previous home, doesn't actually downgrade
  getPreviousHome(): Home {
    if (this.homeValue === HomeType.SquatterTent) {
      return this.homesList[HomeType.SquatterTent];
    } else {
      return this.homesList[this.homeValue - 1];
    }
  }

  upgradeToNextHome() {
    if (this.upgrading()) {
      // currently upgrading, bail out
      return;
    }
    if (this.homeValue >= this.homesList.length - 1 || this.homesList[this.homeValue + 1].locked) {
      return;
    }
    const nextHome = this.homesList[this.homeValue + 1];
    if (this.characterService.checkMoney(this.nextHomeCost) && this.land >= nextHome.landRequired) {
      this.characterService.updateMoney(0 - this.nextHomeCost);
      this.land -= nextHome.landRequired;
      this.nextHomeCostReduction = 0;
      this.houseBuildingProgress = 0;
      this.upgrading.set(true);
      this.upgradeTick();
      this.logService.log(LogTopic.EVENT, 'You start upgrading your home to a ' + nextHome.name);
    }
  }

  downgradeHome() {
    if (this.homeValue <= HomeType.SquatterTent) {
      return;
    }
    if (this.upgrading) {
      this.nextHomeCostReduction = 0;
      this.houseBuildingProgress = 0;
      this.upgrading.set(false);
    }
    while (this.workstations.length > 0) {
      this.removeWorkstation(this.workstations[0]);
    }
    for (let i = 0; i < this.bedroomFurniture.length; i++) {
      this.setFurniture(null, i);
    }
    this.land += this.home!.landRequired;

    this.setCurrentHome(this.homesList[this.homeValue - 1]);
  }

  upgradeTick(quantity = 1) {
    if (quantity < 1) {
      quantity = 1; //handle potential 0 and negatives just in case
    }
    let conceptMultiplier = 1;
    const concept = this.contemplationService.getConcept(CONCEPT_FORTIFICATION);
    if (concept && concept.progress > 10) {
      conceptMultiplier = Math.log10(concept.progress) * 10;
    }

    const nextHome = this.homesList[this.homeValue + 1];
    this.houseBuildingProgress += (1 / nextHome.daysToBuild) * (quantity * conceptMultiplier);
    if (this.houseBuildingProgress >= 1) {
      this.houseBuildingProgress = 1;
      this.upgrading.set(false);
      this.setCurrentHome(nextHome);
      this.logService.log(LogTopic.EVENT, 'You finished upgrading your home. You now live in a ' + this.home!.name);
    }
  }

  reset() {
    if (!this.keepHome) {
      this.setCurrentHome(this.homesList[0]);
    } else if (this.characterService.bloodlineRank < 6) {
      for (const workstation of this.workstations) {
        for (const wsinput of workstation.inputs) {
          wsinput.quantity = 0;
        }
      }
    }
    if (!this.keepFurniture) {
      for (let i = 0; i < this.bedroomFurniture.length; i++) {
        this.bedroomFurniture[i] = null;
      }
      this.recalculateFengShui();
      this.ownedFurniture = [];
    }
    if (this.characterService.bloodlineRank < 7) {
      this.upgrading.set(false);
      this.houseBuildingProgress = 1;
    }
    this.nextHomeCostReduction = 0;
    if (this.keepHome) {
      let totalLandUsed = 0;
      for (let i = 0; i <= this.homeValue; i++) {
        totalLandUsed += this.homesList[i].landRequired;
      }
      totalLandUsed += this.farmService?.getTotalFarmLand() || 0;
      totalLandUsed += this.followerService?.getTotalSectLand() || 0;
      if (this.upgrading()) {
        totalLandUsed += this.homesList[this.homeValue + 1].landRequired;
      }
      this.landPrice = 100 + totalLandUsed * 10;
    } else {
      this.landPrice = 100;
    }
    this.land = 0;
  }

  setCurrentHome(home: Home | null) {
    if (home === null) {
      this.homeValue = HomeType.None;
      this.home = null;
      this.characterService.fengshuiScore = 0;
      this.availableWorkstationsList = [];
      this.inventoryService.changeMaxItems(60);
    } else {
      this.homeValue = home.type;
      this.home = this.homesList[this.homeValue];
      this.inventoryService.changeMaxItems(this.home.maxInventory);
      this.updateAvailableWorkstations();
      this.recalculateFengShui();
    }
  }

  updateAvailableWorkstations() {
    this.availableWorkstationsList = this.workstationsList.filter(ws => {
      if (ws.locked) {
        return false;
      }
      if (ws.unique) {
        return false;
      }
      if (ws.divine && !this.characterService.god()) {
        return false;
      }
      return ws.power <= this.home!.maxWorkstationPower;
    });
  }

  /**
   * @returns count of actual purchase
   */
  buyLand(count: number): number {
    if (this.home === null) {
      this.logService.log(LogTopic.EVENT, 'You are a wanderer and will never own land.');
      return 0;
    }
    const increase = 10 * ((count * (count - 1)) / 2); //mathmatically increase by linear sum n (n + 1) / 2
    const price = this.landPrice * count + increase;
    if (this.characterService.checkMoney(price)) {
      this.characterService.updateMoney(0 - price);
      this.land += count;
      this.landPrice += 10 * count;
    }
    return count;
  }

  /**
   *
   * @param money the money available for use
   * @returns count of affordable land
   */
  calculateAffordableLand(money: number): number {
    const x = money;
    const C = this.landPrice;
    return Math.floor((-C - 5 + Math.sqrt(Math.pow(C, 2) + 10 * C + 20 * x + 25)) / 10); // I know this looks nuts but I tested it on its own ^_^;;
  }

  hasWorkstation(workstationName: string) {
    return this.workstations.find(ws => ws.id.includes(workstationName)) !== undefined;
  }

  setFurniture(item: Item | null, index: number) {
    if (item === null && this.bedroomFurniture[index]) {
      this.bedroomFurniture[index] = null;
      this.openBedroomFurnitureSlots++;
    } else if (item !== null && this.bedroomFurniture[index]) {
      // replace the current item
      this.bedroomFurniture[index] = item;
    } else if (item !== null && !this.bedroomFurniture[index]) {
      if (this.openBedroomFurnitureSlots <= 0) {
        // no room, bail out
        return;
      }
      this.bedroomFurniture[index] = item;
    }
    this.recalculateFengShui();
  }

  recalculateFengShui() {
    if (!this.home) {
      this.characterService.fengshuiScore = 0;
      return;
    }
    this.openBedroomFurnitureSlots = this.home!.maxFurniture;
    let fengshuiScore = 0;
    for (let i = 0; i < this.bedroomFurniture.length; i++) {
      const furnitureItem = this.bedroomFurniture[i];
      if (furnitureItem) {
        let increase = 0;
        this.openBedroomFurnitureSlots--;
        if (this.baguaMap[i].includes(furnitureItem.subtype || '')) {
          increase++;
        }
        if (this.baguaMap[i].includes(furnitureItem.color || '')) {
          increase++;
        }
        if (furnitureItem.elements) {
          for (const element of furnitureItem.elements) {
            if (this.baguaMap[i].includes(element)) {
              increase++;
            }
          }
        }
        let multiplier = 1;
        if (furnitureItem.increaseAmount) {
          multiplier = furnitureItem.increaseAmount;
        }
        fengshuiScore += increase * multiplier;
      }
    }
    this.characterService.fengshuiScore = fengshuiScore;
  }

  unlockWorkstation(id: string) {
    const ws = this.workstationsList.find(ws => ws.id === id);
    if (ws) {
      ws.locked = false;
    }
  }

  removeWorkstation(workstation: Workstation) {
    if (workstation.unique) {
      return; // don't allow removing unique workstations
    }
    for (const inputItemStack of workstation.inputs) {
      if (inputItemStack.item) {
        this.inventoryService.addItem(inputItemStack.item, inputItemStack.quantity, 0, true);
      }
    }
    const index = this.workstations.indexOf(workstation);
    this.workstations.splice(index, 1);
  }

  addWorkstation(workstationId: string, copyWorkstation: Workstation | null = null) {
    const workstationTemplate = this.workstationsList.find(({ id }) => id === workstationId);
    if (!workstationTemplate) {
      // no template found in the list for the id, bail out
      return;
    }
    let existingSameWorkstations = 0;
    for (const ws of this.workstations) {
      if (ws.id === workstationId) {
        existingSameWorkstations++;
      }
    }
    const emptyInputs: ItemStack[] = [];
    for (let i = 0; i < workstationTemplate.maxInputs; i++) {
      emptyInputs.push(this.inventoryService.getEmptyItemStack());
    }

    const newWorkstation = {
      index: this.workstations.length,
      name: workstationId + ' #' + (existingSameWorkstations + 1),
      id: workstationId,
      triggerActivities: workstationTemplate?.triggerActivities,
      power: workstationTemplate.power,
      setupCost: workstationTemplate.setupCost,
      maintenanceCost: workstationTemplate.maintenanceCost,
      description: workstationTemplate.description,
      maxInputs: workstationTemplate.maxInputs,
      inputs: emptyInputs,
      equipmentSlot: workstationTemplate.equipmentSlot,
      consequence: workstationTemplate.consequence,
      alchemyProduct: workstationTemplate.alchemyProduct,
      techniqueRefinementAspect: workstationTemplate.techniqueRefinementAspect,
      energyManipulation: workstationTemplate.energyManipulation,
      merchantMode: workstationTemplate.merchantMode,
      limitable: workstationTemplate.limitable,
      powerLimitEnabled: workstationTemplate.powerLimitEnabled,
      powerLimit: workstationTemplate.powerLimit,
      unique: workstationTemplate.unique,
    };

    if (copyWorkstation) {
      newWorkstation.inputs = copyWorkstation.inputs;
      newWorkstation.equipmentSlot = copyWorkstation.equipmentSlot;
      newWorkstation.alchemyProduct = copyWorkstation.alchemyProduct;
      newWorkstation.techniqueRefinementAspect = copyWorkstation.techniqueRefinementAspect;
      newWorkstation.energyManipulation = copyWorkstation.energyManipulation;
      newWorkstation.merchantMode = copyWorkstation.merchantMode;
      newWorkstation.limitable = copyWorkstation.limitable;
      newWorkstation.powerLimitEnabled = copyWorkstation.powerLimitEnabled;
      newWorkstation.powerLimit = copyWorkstation.powerLimit;
      newWorkstation.unique = copyWorkstation.unique;
    }
    this.workstations.push(newWorkstation);
  }

  triggerWorkstations(activityType: ActivityType, numberOfTriggers: number = 1) {
    for (let i = 0; i < numberOfTriggers; i++) {
      // TODO: optimize this
      for (const workstation of this.workstations) {
        if (workstation.triggerActivities.includes(activityType)) {
          workstation.consequence(workstation, activityType);
          this.inventoryService.checkLowWorstationInputs(workstation.inputs);
        }
      }
    }
  }

  moveItemToWorkstation(itemIndex: number, destinationWorkstationIndex: number, destinationInputIndex: number) {
    if (!this.inventoryService.itemStacks[itemIndex].item) {
      // no item to move, bail out
      return;
    }

    const maxInputStackSize = this.inventoryService.maxStackSize * this.inputQuantityBonus;
    if (this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].item) {
      if (
        this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].item?.name ===
        this.inventoryService.itemStacks[itemIndex].item?.name
      ) {
        // same item type, dump the quantity into the workstation
        const maxAdditionalQuantity =
          maxInputStackSize - this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].quantity;
        if (this.inventoryService.itemStacks[itemIndex].quantity < maxAdditionalQuantity) {
          this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].quantity +=
            this.inventoryService.itemStacks[itemIndex].quantity;
          this.inventoryService.itemStacks[itemIndex] = this.inventoryService.getEmptyItemStack();
        } else {
          this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].quantity +=
            maxAdditionalQuantity;
          this.inventoryService.itemStacks[itemIndex].quantity -= maxAdditionalQuantity;
        }
        return;
      }
      if (this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].quantity === 0) {
        this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex] =
          this.inventoryService.itemStacks[itemIndex];
        this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].id =
          destinationWorkstationIndex +
          '_' +
          destinationInputIndex +
          this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].item!.name +
          this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].quantity;
        this.inventoryService.itemStacks[itemIndex] = this.inventoryService.getEmptyItemStack();
      } else {
        // swap the workstation item with the inventory item
        const temp = this.inventoryService.itemStacks[itemIndex];
        this.inventoryService.itemStacks[itemIndex] =
          this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex];
        this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex] = temp;
        this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].id =
          destinationWorkstationIndex +
          '_' +
          destinationInputIndex +
          this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].item!.name +
          this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].quantity;
        this.inventoryService.fixId(itemIndex);
      }
    } else {
      // nothing there now, just put the inventory item in the workstation
      this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex] =
        this.inventoryService.itemStacks[itemIndex];
      this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].id =
        destinationWorkstationIndex +
        '_' +
        destinationInputIndex +
        this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].item!.name +
        this.workstations[destinationWorkstationIndex].inputs[destinationInputIndex].quantity;
      this.inventoryService.itemStacks[itemIndex] = this.inventoryService.getEmptyItemStack();
    }
  }

  manipulateEnergy(workstation: Workstation) {
    let amount =
      workstation.power *
      (this.characterService.attributes.wisdom.value + this.characterService.attributes.justice.value);
    if (workstation.energyManipulation === MANIPULATION_SPIRIT) {
      if ((this.characterService.energy[ELEMENT_FIRE] || 0) < amount) {
        amount = this.characterService.energy[ELEMENT_FIRE];
      }
      if ((this.characterService.energy[ELEMENT_EARTH] || 0) < amount) {
        amount = this.characterService.energy[ELEMENT_EARTH];
      }
      if ((this.characterService.energy[ELEMENT_WATER] || 0) < amount) {
        amount = this.characterService.energy[ELEMENT_WATER];
      }
      if ((this.characterService.energy[ELEMENT_METAL] || 0) < amount) {
        amount = this.characterService.energy[ELEMENT_METAL];
      }
      if ((this.characterService.energy[ELEMENT_WOOD] || 0) < amount) {
        amount = this.characterService.energy[ELEMENT_WOOD];
      }
      if (amount > 0) {
        this.characterService.energy[ELEMENT_FIRE] -= amount;
        this.characterService.energy[ELEMENT_EARTH] -= amount;
        this.characterService.energy[ELEMENT_WATER] -= amount;
        this.characterService.energy[ELEMENT_METAL] -= amount;
        this.characterService.energy[ELEMENT_WOOD] -= amount;
        this.characterService.energy[ENERGY_SPIRIT] = (this.characterService.energy[ENERGY_SPIRIT] || 0) + amount;
      }
    } else if ((workstation.energyManipulation = MANIPULATION_ELEMENTAL)) {
      if (this.characterService.energy[ENERGY_SPIRIT] < amount) {
        amount = this.characterService.energy[ENERGY_SPIRIT];
      }
      if (amount > 0) {
        this.characterService.energy[ELEMENT_FIRE] += amount;
        this.characterService.energy[ELEMENT_EARTH] += amount;
        this.characterService.energy[ELEMENT_WATER] += amount;
        this.characterService.energy[ELEMENT_METAL] += amount;
        this.characterService.energy[ELEMENT_WOOD] += amount;
        this.characterService.energy[ENERGY_SPIRIT] -= amount;
      }
    }
  }

  extractGems(workstation: Workstation) {
    const gemQuantity = (100 + this.followerService!.jobs['gemologist'].totalPower) * workstation.power * 100;
    this.inventoryService.consumeGemsForEnergy(gemQuantity);
  }

  smeltMetal(workstation: Workstation, fuelCost: number) {
    if (workstation.inputs.length < 2) {
      // inputs array not populated, bail out
      return;
    }
    const fuelStack = workstation.inputs.find(
      itemStack => itemStack.item?.subtype === 'fuel' && itemStack.quantity >= fuelCost
    );
    const oreStack = workstation.inputs.find(itemStack => itemStack.item?.type === 'ore' && itemStack.quantity > 0);

    if (fuelStack && oreStack) {
      this.totalCrafts++;
      this.inventoryService.addItem(this.inventoryService.getBar(oreStack.item?.value || 1));
      oreStack.quantity--;
      fuelStack.quantity -= fuelCost;
    }
  }

  chefsWork(cookAmount: number) {
    if (cookAmount < 1) {
      return;
    }
    const kitchens = this.workstations.filter(ws => ws.triggerActivities.includes(ActivityType.Cooking));
    for (const kitchen of kitchens) {
      this.cookFood(kitchen, cookAmount);
    }
  }

  alchemistsWork(workAmount: number) {
    if (workAmount < 1) {
      return;
    }
    const cauldrons = this.workstations.filter(ws => ws.triggerActivities.includes(ActivityType.Alchemy));
    for (const cauldron of cauldrons) {
      this.craftAlchemy(cauldron, ActivityType.Alchemy, workAmount);
    }
  }

  cookFood(workstation: Workstation, cookAmount: number = 1) {
    if (workstation.inputs.length < 2) {
      // inputs array not populated, bail out
      return;
    }
    let conceptMultiplier = 1;
    const foodIncreasingConcepts = this.contemplationService.concepts.filter(
      concept => concept.effect.includes(CONCEPT_EFFECT_FOOD_YIELD) && concept.progress > 0
    );
    for (const concept of foodIncreasingConcepts) {
      conceptMultiplier += Math.log10(10 + concept.progress);
    }

    const usedIngredients: string[] = [];
    const usedSubtypes: string[] = [];
    let totalValue = 0;
    let hasPomegranate = false;
    for (const itemStack of workstation.inputs) {
      if (
        itemStack.item &&
        itemStack.item.type === 'food' &&
        itemStack.item.subtype !== 'meal' &&
        !usedIngredients.includes(itemStack.item.id) &&
        itemStack.quantity >= cookAmount
      ) {
        usedIngredients.push(itemStack.item.id);
        if (itemStack.item.subtype && !usedSubtypes.includes(itemStack.item.subtype)) {
          usedSubtypes.push(itemStack.item.subtype);
        }
        totalValue += itemStack.item.value;
        itemStack.quantity -= cookAmount;
        if (itemStack.item.id === 'pomegranate') {
          hasPomegranate = true;
        }
      }
    }
    if (totalValue < 1) {
      // didn't find any usable ingredients
      return;
    }

    totalValue *= usedIngredients.length;
    totalValue *= usedSubtypes.length;
    totalValue *= workstation.power + 1;

    const cookingLevel = this.activityService?.getActivityByType(ActivityType.Cooking)?.level || 0;
    let imageFile = 'meal';
    let foodName = 'Menu Special #' + totalValue;
    let fedPart = 'your body';
    if (cookingLevel > 0) {
      totalValue *= 4;
      if (totalValue > 1e6 && this.characterService.god()) {
        if (hasPomegranate) {
          totalValue *= 80;
          imageFile = 'ambrosia';
          foodName = 'Ambrosia #' + totalValue;
          fedPart = 'a celestial appetite';
        } else {
          totalValue *= 4;
          imageFile = 'divinefood';
          foodName = 'Divine Meal #' + totalValue;
          fedPart = 'your divine essence';
        }
      } else {
        imageFile = 'soulfood';
        foodName = 'Soul Food Special #' + totalValue;
        fedPart = 'your body and soul';
      }
    }
    const effect = 'meal' + totalValue;

    this.totalCrafts++;
    this.inventoryService.addItem(
      {
        id: foodName,
        imageFile: imageFile,
        name: foodName,
        type: 'food',
        subtype: 'meal',
        value: totalValue,
        description: 'A home-made meal that can nourish ' + fedPart + ' much more than raw ingredients.',
        useLabel: 'Eat',
        useDescription: 'Fills your belly.',
        useConsumes: true,
        pouchable: true,
        effect: effect,
        shopable: false,
      },
      cookAmount * conceptMultiplier
    );
  }

  forgeChains(workstation: Workstation) {
    const divineChain = workstation.power >= 3;
    const materialStack = workstation.inputs.find(
      itemStack => itemStack.item?.type === ITEM_TYPE_METAL || itemStack.item?.type === ITEM_TYPE_REFINED_METAL
    );

    let valueRequired = 1e9;
    if (divineChain) {
      valueRequired = 1e15;
    }

    if (this.characterService.getAttributeValue('metalLore') < valueRequired) {
      this.logService.injury(LogTopic.EVENT, 'You lack the necessary knowledge and cause a deadly explosion.');
      this.characterService.status.health.value -= this.characterService.status.health.max * 0.6;
      if (this.activityService?.pauseOnImpossibleFail && !divineChain) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }

    valueRequired = 5000;
    if (divineChain) {
      valueRequired = 800000;
    }

    if (!materialStack || materialStack.quantity < 10 || (materialStack.item?.value || 0) < valueRequired) {
      if (divineChain) {
        this.logService.injury(LogTopic.EVENT, "You'll need something even stronger than dreadsteel for this.");
      } else {
        this.logService.injury(LogTopic.EVENT, 'You fumble with the wrong tools and materials and hurt yourself.');
        this.characterService.status.health.value -= this.characterService.status.health.max * 0.05;
      }
      if (this.activityService?.pauseOnImpossibleFail && !divineChain) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }

    valueRequired = 200;
    if (divineChain) {
      valueRequired = 1800;
    }
    const gemStack = workstation.inputs.find(itemStack => itemStack.item?.type === LOOT_TYPE_GEM);
    if (!gemStack || gemStack.quantity < 10 || (gemStack.item?.value || 0) < valueRequired) {
      this.logService.injury(
        LogTopic.EVENT,
        "You think you have the right metal, but you'll need something to imbue it with additional strength."
      );
      if (this.activityService?.pauseOnImpossibleFail && !divineChain) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }

    this.forgeChainsCounter++;
    materialStack.quantity -= 10;
    gemStack.quantity -= 10;

    if (this.forgeChainsCounter >= 10) {
      this.logService.log(
        LogTopic.CRAFTING,
        'Your anvil gives off an ear-splitting ring and echoes endlessly into the depths. The new chain glows with power!'
      );
      if (divineChain) {
        this.inventoryService.addItem(this.itemRepoService.items['divineChain']);
      } else {
        this.inventoryService.addItem(this.itemRepoService.items['unbreakableChain']);
      }
      this.forgeChainsCounter = 0;
    } else {
      this.logService.log(
        LogTopic.CRAFTING,
        'Your anvil rings and weakly echoes into the depths. You throw aside the useless dull chain, but you think you are on the right track.'
      );
    }
  }

  makeMortar(workstation: Workstation) {
    const materialStack = workstation.inputs.find(itemStack => itemStack.item?.type === 'ore');
    if (!materialStack || (materialStack.item?.value || 0) < 10 || materialStack.quantity < 100) {
      this.logService.injury(LogTopic.EVENT, 'You fumble with the wrong materials and hurt yourself.');
      this.characterService.status.health.value -= this.characterService.status.health.max * 0.05;
      if (this.activityService?.pauseOnImpossibleFail) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }

    const hideStack = workstation.inputs.find(itemStack => itemStack.item?.type === 'hide');
    if (!hideStack || hideStack.quantity < 10 || (hideStack.item?.value || 0) < 100) {
      this.logService.injury(
        LogTopic.EVENT,
        "You think you have the right ore to make mortar, but you'll need something to give the mortar additional elasticity. Something strong, yet flexible."
      );
      if (this.activityService?.pauseOnImpossibleFail) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }

    const gemStack = workstation.inputs.find(itemStack => itemStack.item?.type === LOOT_TYPE_GEM);
    if (!gemStack || gemStack.quantity < 10 || (gemStack.item?.value || 0) < 250) {
      this.logService.injury(
        LogTopic.EVENT,
        "You think you have the right materials to make mortar, but you'll need something to imbue the mixture with additional strength."
      );
      if (this.activityService?.pauseOnImpossibleFail) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }
    const builderPower = Math.floor((this.followerService!.jobs['builder'].totalPower + 100) / 100);
    if (builderPower < 10) {
      this.logService.injury(
        LogTopic.EVENT,
        'You try mixing the cauldron of mortar, but lack the required experience with building materials to do it properly. You might need some help.'
      );
      if (this.activityService?.pauseOnImpossibleFail) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }
    materialStack.quantity -= 100;
    hideStack.quantity -= 10;
    gemStack.quantity -= 10;
    this.inventoryService.addItem(this.itemRepoService.items['everlastingMortar'], builderPower);
    this.logService.log(
      LogTopic.CRAFTING,
      'You and your followers made some ' + this.itemRepoService.items['everlastingMortar'].name
    );
  }

  makeBricks(workstation: Workstation) {
    const materialStack = workstation.inputs.find(itemStack => itemStack.item?.type === 'ore');
    if (!materialStack || (materialStack.item?.value || 0) < 10 || materialStack.quantity < 200) {
      this.logService.injury(LogTopic.EVENT, 'You fumble with the wrong materials and hurt yourself.');
      this.characterService.status.health.value -= this.characterService.status.health.max * 0.05;
      if (this.activityService?.pauseOnImpossibleFail) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }

    const fuelStackIndex = workstation.inputs.findIndex(itemStack => itemStack.item?.subtype === 'fuel');
    if (fuelStackIndex === -1) {
      this.logService.injury(LogTopic.EVENT, 'Your brick-making smelter remains inert without fuel.');
      if (this.activityService?.pauseOnImpossibleFail) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }

    const fuelStack = workstation.inputs[fuelStackIndex];
    if (!fuelStack || (fuelStack.item?.value || 0) < 10) {
      this.logService.injury(LogTopic.EVENT, 'You fumble with the wrong fuels and hurt yourself.');
      this.characterService.status.health.value -= this.characterService.status.health.max * 0.05;
      if (this.activityService?.pauseOnImpossibleFail) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }

    if (fuelStack.quantity < 2000) {
      // pull in more fuel of the same id if inventory has it.
      const fuelInventoryIndex = this.inventoryService.itemStacks.findIndex(
        itemStack => itemStack?.item?.id === fuelStack.item?.id
      );
      if (fuelInventoryIndex !== -1) {
        this.moveItemToWorkstation(fuelInventoryIndex, this.workstations.indexOf(workstation), fuelStackIndex);
      }
      if (fuelStack.quantity < 2000) {
        // it's still too low on fuel
        fuelStack.quantity = 0;
        this.logService.injury(LogTopic.EVENT, 'Your smelter sputters out, lacking the vast amounts of fuel it needs.');
        if (this.activityService?.pauseOnImpossibleFail) {
          this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
          this.mainLoopService.togglePause(true);
        }
        return;
      }
    }

    const gemStack = workstation.inputs.find(itemStack => itemStack.item?.type === LOOT_TYPE_GEM);
    if (!gemStack || gemStack.quantity < 10 || (gemStack.item?.value || 0) < 250) {
      this.logService.injury(
        LogTopic.EVENT,
        "You think you have the right ore to make bricks, but you'll need something to imbue the mixture with additional strength."
      );
      if (this.activityService?.pauseOnImpossibleFail) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }

    const builderPower = Math.floor((this.followerService!.jobs['builder'].totalPower + 100) / 100);
    if (builderPower < 10) {
      this.logService.injury(
        LogTopic.EVENT,
        'You try forming the bricks in your smelter, but lack the required experience with building materials to do it properly. You might need some help.'
      );
      if (this.activityService?.pauseOnImpossibleFail) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }

    materialStack.quantity -= 200;
    fuelStack.quantity -= 2000;
    gemStack.quantity -= 10;
    this.inventoryService.addItem(this.itemRepoService.items['everlastingBrick'], builderPower);
    this.logService.log(
      LogTopic.CRAFTING,
      'You and your followers baked a batch of ' + this.itemRepoService.items['everlastingBrick'].name + 's'
    );
  }

  makeScafold(workstation: Workstation) {
    const materialStack = workstation.inputs.find(itemStack => itemStack.item?.type === 'wood');
    if (!materialStack || (materialStack.item?.value || 0) < 12 || materialStack.quantity < 200) {
      this.logService.injury(LogTopic.EVENT, 'You fumble with the wrong materials and hurt yourself.');
      this.characterService.status.health.value -= this.characterService.status.health.max * 0.05;
      if (this.activityService?.pauseOnImpossibleFail) {
        this.logService.log(LogTopic.EVENT, 'An attempt at an impossible task has failed. Game paused.');
        this.mainLoopService.togglePause(true);
      }
      return;
    }
    materialStack.quantity -= 200;
    this.inventoryService.addItem(this.itemRepoService.items['scaffolding']);
    this.logService.log(LogTopic.CRAFTING, 'You made ' + this.itemRepoService.items['scaffolding'].name);
  }

  createEquipment(workstation: Workstation, activityType: ActivityType) {
    if (workstation.inputs.length < 1) {
      // inputs array not populated, bail out
      return;
    }
    let material = ITEM_TYPE_REFINED_METAL;
    if (activityType === ActivityType.Woodworking) {
      material = 'wood';
    } else if (activityType === ActivityType.Leatherworking) {
      material = 'hide';
    }
    const activityLevel = this.activityService?.getActivityByType(activityType)?.level || 0;
    let materialStack = workstation.inputs.find(
      itemStack => itemStack.item?.type === material && itemStack.quantity >= 10
    );
    if (activityType === ActivityType.Blacksmithing && !materialStack) {
      // no refined metal was found, check for regular metal
      material = ITEM_TYPE_METAL;
      materialStack = workstation.inputs.find(
        itemStack => itemStack.item?.type === material && itemStack.quantity >= 10
      );
    }
    // gems can be added for extra power
    const gemStack = workstation.inputs.find(
      itemStack => itemStack.item?.type === LOOT_TYPE_GEM && itemStack.quantity > 0
    );
    // wood or leather can be added for extra power
    const extraStack = workstation.inputs.find(
      itemStack =>
        itemStack.item?.type !== material &&
        (itemStack.item?.type === 'wood' ||
          itemStack.item?.type === ITEM_TYPE_METAL ||
          itemStack.item?.type === ITEM_TYPE_REFINED_METAL ||
          itemStack.item?.type === 'hide') &&
        itemStack.quantity > 0
    );
    let extraStack2 = undefined;
    if (extraStack) {
      extraStack2 = workstation.inputs.find(
        itemStack =>
          itemStack.item?.type !== material &&
          itemStack.item?.type !== extraStack.item?.type &&
          (itemStack.item?.type === 'wood' ||
            itemStack.item?.type === ITEM_TYPE_METAL ||
            itemStack.item?.type === ITEM_TYPE_REFINED_METAL ||
            itemStack.item?.type === 'hide')
      );
    }
    if (materialStack) {
      let grade = (materialStack?.item?.value || 1) + workstation.power * 5;
      if (materialStack.item?.type === 'wood') {
        grade += Math.log10(this.characterService.getAttributeValue('woodLore'));
      } else if (materialStack.item?.type === ITEM_TYPE_METAL || materialStack.item?.type === ITEM_TYPE_REFINED_METAL) {
        grade += Math.log10(this.characterService.getAttributeValue('metalLore'));
      }

      grade += activityLevel;
      if (gemStack && this.inventoryService.useSpiritGemUnlocked) {
        grade += gemStack?.item?.value || 1;
        gemStack.quantity--;
      }
      if (extraStack) {
        grade += extraStack?.item?.value || 1;
        extraStack.quantity--;
        if (extraStack2 && extraStack2.quantity > 0) {
          grade *= extraStack2.item!.value;
          extraStack2.quantity--;
        }
      }
      this.totalCrafts++;
      let item;
      if (activityType === ActivityType.Leatherworking) {
        item = this.inventoryService.generateArmor(grade, this.inventoryService.randomArmorSlot());
      } else {
        item = this.inventoryService.generateWeapon(grade, material);
      }
      this.inventoryService.addItem(item, 1, 0, true, true);
      materialStack.quantity -= 10;
    }
  }

  craftAlchemy(workstation: Workstation, activityType: ActivityType, quantity: number = 1) {
    if (workstation.inputs.length < 1) {
      // inputs array not populated, bail out
      return;
    }
    const alchemyLevel = this.activityService?.getActivityByType(activityType)?.level || 0;
    this.totalCrafts++;
    const herbStacks = workstation.inputs.filter((itemStack, index, array) => {
      for (let i = 0; i < index; i++) {
        if (array[i].item?.subtype === itemStack.item?.subtype) {
          return false;
        }
      }
      return (
        itemStack.item?.type === 'herb' && itemStack.item.subtype && itemStack.item.attribute && itemStack.quantity > 0
      );
    });
    const gemStack = workstation.inputs.find(
      itemStack => itemStack.item?.type === LOOT_TYPE_GEM && itemStack.quantity > 0
    );

    if (workstation.alchemyProduct === 'attribute pills') {
      workstation.productCounter = (workstation.productCounter || 0) + quantity;
      if (workstation.productCounter < this.pillCraftsRequired) {
        return;
      }
      const crafts = Math.floor(workstation.productCounter / this.pillCraftsRequired);
      workstation.productCounter = workstation.productCounter % this.pillCraftsRequired;
      for (let i = 0; i < crafts; i++) {
        for (let j = herbStacks.length - 1; j >= 0; j--) {
          if (herbStacks[j].quantity < 1) {
            herbStacks.splice(j, 1);
          }
        }
        let totalValue = 0;
        const moldStack = workstation.inputs.find(
          itemStack => itemStack.item?.type === 'pillMold' && itemStack.quantity > 0
        );
        const boxStack = workstation.inputs.find(
          itemStack => itemStack.item?.type === 'pillBox' && itemStack.quantity > 0
        );
        const pouchStack = workstation.inputs.find(
          itemStack => itemStack.item?.type === 'pillPouch' && itemStack.quantity > 0
        );

        if (moldStack && boxStack && pouchStack && (gemStack || alchemyLevel > 2)) {
          this.inventoryService.generateEmpowermentPill();
          moldStack.quantity--;
          boxStack.quantity--;
          pouchStack.quantity--;
          if (gemStack) {
            gemStack.quantity--;
          }
        } else {
          const attributeMap: { [key: string]: number } = {};
          let highestAttribute = '';
          let secondHighestAttribute = '';

          for (const itemStack of herbStacks) {
            const attribute = itemStack.item!.attribute!;
            if (attributeMap[attribute]) {
              attributeMap[attribute]++;
            } else {
              attributeMap[attribute] = 1;
            }
            if (
              attribute !== 'any' &&
              (!attributeMap[highestAttribute] ||
                (attribute !== highestAttribute && attributeMap[attribute] >= attributeMap[highestAttribute]))
            ) {
              secondHighestAttribute = highestAttribute;
              highestAttribute = attribute;
            }
          }
          for (const itemStack of herbStacks) {
            if (
              itemStack.item!.attribute === highestAttribute ||
              itemStack.item!.attribute === secondHighestAttribute ||
              itemStack.item!.attribute === 'any'
            ) {
              totalValue += itemStack.item!.value;
              itemStack.quantity--;
            }
          }
          if (totalValue < 1 || highestAttribute === '') {
            // didn't find any usable ingredients
            return;
          }
          let multiplier = 1;
          if (gemStack) {
            gemStack.quantity--;
            multiplier += 1 + Math.log2(gemStack.item!.value / 10);
          }
          multiplier += attributeMap[highestAttribute] * attributeMap[highestAttribute];
          if (secondHighestAttribute === '') {
            multiplier *= Math.max(2.5, attributeMap[highestAttribute]);
          } else {
            multiplier += attributeMap[secondHighestAttribute] * attributeMap[secondHighestAttribute];
          }
          if (attributeMap['any']) {
            multiplier *= attributeMap['any'] * 2;
          }
          totalValue = Math.ceil(totalValue * multiplier);
          const grade = Math.ceil(totalValue / 10);
          const pillNameBase = this.getPillName(highestAttribute, secondHighestAttribute);
          const pillName = this.getPillPrefix(grade) + ' ' + pillNameBase;
          this.logService.log(LogTopic.CRAFTING, 'Alchemy Success! Created a ' + pillName + '. Keep up the good work.');
          let attributesString = highestAttribute;
          let effectString = highestAttribute;
          if (secondHighestAttribute !== '') {
            attributesString += ' and ' + secondHighestAttribute;
            effectString += ',' + secondHighestAttribute;
          }

          this.inventoryService.addItem({
            name: pillName,
            imageFile: pillNameBase,
            id: 'pill' + effectString + grade * 10,
            type: 'pill',
            value: grade * 10,
            description: 'A magical pill that increases your ' + attributesString,
            useLabel: 'Swallow',
            useDescription: 'Use to increase your attributes.',
            useConsumes: true,
            effect: effectString,
            increaseAmount: grade,
            shopable: false,
          });
          this.pillsMade++;
        }
      }
    } else if (workstation.alchemyProduct === 'longevity pills') {
      workstation.productCounter = (workstation.productCounter || 0) + quantity;
      if (workstation.productCounter < this.pillCraftsRequired * 10) {
        return;
      }
      if (alchemyLevel < 3 && !gemStack) {
        return;
      }
      const crafts = Math.floor(workstation.productCounter / (this.pillCraftsRequired * 10));
      workstation.productCounter = workstation.productCounter % (this.pillCraftsRequired * 10);

      for (let i = 0; i < crafts; i++) {
        for (let j = herbStacks.length - 1; j >= 0; j--) {
          if (herbStacks[j].quantity < 1) {
            herbStacks.splice(j, 1);
          }
        }

        let totalValue = 0;

        for (const itemStack of herbStacks) {
          totalValue += itemStack.item!.value;
          itemStack.quantity--;
        }
        if (totalValue < 1) {
          // didn't find any usable ingredients
          return;
        }
        if (alchemyLevel >= 3 && gemStack) {
          totalValue *= gemStack.item!.value;
        }
        if (gemStack) {
          gemStack!.quantity--;
        }

        const grade = Math.ceil(totalValue / 5);
        const pillName = this.getPillPrefix(grade) + ' Everflowing Fountain Pill';
        this.logService.log(LogTopic.CRAFTING, 'Alchemy Success! Created a ' + pillName + '. Keep up the good work.');
        this.inventoryService.addItem({
          name: pillName,
          imageFile: 'longevitypill',
          id: 'pilllongevity' + grade * 10,
          type: 'pill',
          value: grade * 10,
          description: 'A magical pill that increases your lifespan.',
          useLabel: 'Swallow',
          useDescription: 'Use to increase your lifespan',
          useConsumes: true,
          effect: 'longevity',
          increaseAmount: grade,
          shopable: false,
        });
      }
    } else if (workstation.alchemyProduct === 'distilled essences') {
      const divineFruitStack = workstation.inputs.find(
        itemStack => itemStack.item?.subtype === 'divinefruit' && itemStack.quantity > 10
      );
      if (divineFruitStack?.item?.id === 'divinePeach') {
        const outputQuantity = Math.min(Math.floor(divineFruitStack.quantity / 10), quantity);
        divineFruitStack.quantity -= 10 * outputQuantity;
        this.inventoryService.addItem(this.itemRepoService.items['distilledPeachEssence'], outputQuantity);
      } else if (divineFruitStack?.item?.id === 'grapes' && divineFruitStack.quantity > 10000) {
        const outputQuantity = Math.min(Math.floor(divineFruitStack.quantity / 10000), quantity);
        divineFruitStack.quantity -= 10000 * outputQuantity;
        this.inventoryService.addItem(this.itemRepoService.items['wine'], outputQuantity);
      }
      const coalStack = workstation.inputs.find(
        itemStack => itemStack.item?.type === 'coal' && itemStack.quantity >= 100
      );
      if (coalStack) {
        const outputQuantity = Math.min(Math.floor(coalStack.quantity / 100), quantity);
        coalStack.quantity -= 100 * outputQuantity;
        this.inventoryService.addItem(this.itemRepoService.items['coke'], outputQuantity);
      }
      if (this.nectarUnlocked) {
        const wineStack = workstation.inputs.find(
          itemStack => itemStack.item?.id === 'wine' && itemStack.quantity >= 1000
        );
        if (wineStack) {
          const outputQuantity = Math.min(Math.floor(wineStack.quantity / 1000), quantity);
          wineStack.quantity -= 1000 * outputQuantity;
          this.inventoryService.addItem(this.itemRepoService.items['nectar'], outputQuantity);
        }
      }
      const dreadsteelStack = workstation.inputs.find(
        itemStack => itemStack.item?.id === 'dreadsteelBar' && itemStack.quantity >= 100
      );
      if (dreadsteelStack) {
        const outputQuantity = Math.min(Math.floor(dreadsteelStack.quantity / 100), quantity);
        dreadsteelStack.quantity -= 100 * outputQuantity;
        this.inventoryService.addItem(this.itemRepoService.items['refinedDreadsteelBar'], outputQuantity, 0, true);
      }
    } else {
      for (let i = 0; i < quantity; i++) {
        for (let j = herbStacks.length - 1; j >= 0; j--) {
          if (herbStacks[j].quantity < 1) {
            herbStacks.splice(j, 1);
          }
        }

        let totalValue = 0;
        for (const itemStack of herbStacks) {
          totalValue += itemStack.item!.value * 0.5;
          itemStack.quantity--;
        }
        if (totalValue < 1) {
          // didn't find any usable ingredients
          return;
        }

        this.inventoryService.generatePotion(totalValue);
      }
    }
  }

  getPillPrefix(grade: number): string {
    if (grade < 10) {
      return 'Weak';
    } else if (grade < 100) {
      return 'Simple';
    } else if (grade < 1000) {
      return 'Potent';
    } else if (grade < 1e6) {
      return 'Powerful';
    } else if (grade < 1e12) {
      return 'Amazing';
    }
    return 'Heavenly';
  }

  getPillName(attr1: string, attr2: string): string {
    if ((attr1 === 'strength' && attr2 === 'toughness') || (attr2 === 'strength' && attr1 === 'toughness')) {
      return 'Fatty Ox Belly Pill';
    } else if ((attr1 === 'strength' && attr2 === 'speed') || (attr2 === 'strength' && attr1 === 'speed')) {
      return 'Seven Jumping Crickets Pill';
    } else if (
      (attr1 === 'strength' && attr2 === 'intelligence') ||
      (attr2 === 'strength' && attr1 === 'intelligence')
    ) {
      return 'Bulging Root Stem Pill';
    } else if ((attr1 === 'strength' && attr2 === 'charisma') || (attr2 === 'strength' && attr1 === 'charisma')) {
      return 'Glistening Five Oils Pill';
    } else if ((attr1 === 'toughness' && attr2 === 'speed') || (attr2 === 'toughness' && attr1 === 'speed')) {
      return 'Charging Horns Pill';
    } else if (
      (attr1 === 'toughness' && attr2 === 'intelligence') ||
      (attr2 === 'toughness' && attr1 === 'intelligence')
    ) {
      return 'Gleaming Diamond Pill';
    } else if ((attr1 === 'toughness' && attr2 === 'charisma') || (attr2 === 'toughness' && attr1 === 'charisma')) {
      return 'Shining Citadel Pill';
    } else if ((attr1 === 'speed' && attr2 === 'intelligence') || (attr2 === 'speed' && attr1 === 'intelligence')) {
      return 'Racing Viper Pill';
    } else if ((attr1 === 'speed' && attr2 === 'charisma') || (attr2 === 'speed' && attr1 === 'charisma')) {
      return 'Bright Rabbit Tail Pill';
    } else if (
      (attr1 === 'intelligence' && attr2 === 'charisma') ||
      (attr2 === 'intelligence' && attr1 === 'charisma')
    ) {
      return 'Brilliant Jade Owl Pill';
    } else if (attr1 === 'strength') {
      return 'Hulking Gorilla Pill';
    } else if (attr1 === 'toughness') {
      return 'Cantankerous Tortoise Pill';
    } else if (attr1 === 'speed') {
      return 'Six Winds Pill';
    } else if (attr1 === 'intelligence') {
      return 'Amber Dream Pill';
    } else if (attr1 === 'charisma') {
      return 'Glowing Fox Skin Pill';
    }
    return 'Unknown Mystery Pill';
  }

  createFormationKit(workstation: Workstation) {
    const woodStack = workstation.inputs.find(itemStack => itemStack.item?.type === 'wood' && itemStack.quantity >= 10);
    const hideStack = workstation.inputs.find(itemStack => itemStack.item?.type === 'hide' && itemStack.quantity >= 10);
    const gemStack = workstation.inputs.find(
      itemStack => itemStack.item?.type === LOOT_TYPE_GEM && itemStack.quantity >= 10
    );

    if (!woodStack || !hideStack || !gemStack) {
      return;
    }
    const metalStack = workstation.inputs.find(
      itemStack =>
        (itemStack.item?.type === ITEM_TYPE_METAL || itemStack.item?.type === ITEM_TYPE_REFINED_METAL) &&
        itemStack.quantity >= 10
    );
    const alchemyStack = workstation.inputs.find(
      itemStack =>
        (itemStack.item?.type === 'potion' || itemStack.item?.type === 'pill' || itemStack.item?.type === 'herb') &&
        itemStack.quantity >= 10
    );
    let formationPower =
      (woodStack.item?.value || 0) * 0.1 +
      (hideStack.item?.value || 0) * 0.1 +
      (gemStack.item?.value || 0) +
      (metalStack?.item?.value || 0) * 0.1 +
      (alchemyStack?.item?.value || 0);
    formationPower *= workstation.power;
    formationPower = Math.floor(formationPower);
    if (workstation.powerLimitEnabled && workstation.powerLimit) {
      formationPower = Math.min(formationPower, workstation.powerLimit);
    }
    this.inventoryService.addItem(this.inventoryService.generateFormationKit(formationPower), 1, 0, true);
    woodStack.quantity -= 10;
    hideStack.quantity -= 10;
    gemStack.quantity -= 10;
    if (metalStack) {
      metalStack.quantity -= 10;
    }
    if (alchemyStack) {
      alchemyStack.quantity -= 10;
    }
  }

  infuseEquipment(workstation: Workstation) {
    if (!workstation.equipmentSlot) {
      return;
    }
    const equipmentItem = this.characterService.equipment[workstation.equipmentSlot];
    const gemStack = workstation.inputs.find(
      itemStack => itemStack.item?.type === LOOT_TYPE_GEM && itemStack.quantity > 0
    );
    const gemValue = gemStack?.item?.value || 0;
    if (gemValue > 0 && equipmentItem) {
      this.inventoryService.upgradeEquipment(
        equipmentItem,
        Math.pow((gemValue * (1 + workstation.power)) / 10, 2.4),
        gemStack?.item?.subtype
      );
      gemStack!.quantity--;
    }
  }

  merchantWork(workstation: Workstation) {
    const merchantLevel = this.activityService?.getActivityByType(ActivityType.Merchant)?.level || 0;
    if (workstation.merchantMode !== MERCHANT_MODE_BUY) {
      for (const input of workstation.inputs) {
        if (input.item?.value && input.item?.value > 0 && input.item?.value !== Infinity && input.quantity > 0) {
          let moneyMultiplier = 10 - 9 * Math.exp(-0.1 * Math.log10(this.characterService.attributes.haggling.value));
          if (moneyMultiplier < 1) {
            moneyMultiplier = 1;
          }
          moneyMultiplier *= 1 + merchantLevel * 0.2;
          moneyMultiplier *= 1 + workstation.power * 0.3;
          this.characterService.updateMoney(input.item.value * moneyMultiplier);
          input.quantity--;
          if (input.item.shopable) {
            this.inventoryService.soldGoods[input.item.id] = (this.inventoryService.soldGoods[input.item.id] || 0) + 10;
          }
        }
      }
    }
    if (merchantLevel >= 3) {
      // investor level, earn some interest
      this.characterService.updateMoney(this.characterService.money * 0.000000273);
    }

    if (this.merchantAutobuyItem && workstation.merchantMode !== MERCHANT_MODE_SELL) {
      if (this.merchantAutobuyItem === 'land') {
        this.buyLand(1);
      } else {
        const item = this.itemRepoService.getItemById(this.merchantAutobuyItem);
        if (item) {
          const price = item.value * 10;
          if (this.characterService.checkMoney(price)) {
            this.inventoryService.addItem(item, 1);
            this.characterService.updateMoney(0 - price);
          }
        }
      }
    }
  }

  changeWorkstationEquipmentSlot(workstation: Workstation) {
    if (!workstation.equipmentSlot) {
      return;
    }
    const slots: EquipmentPosition[] = this.infusableSlots;
    let index = slots.indexOf(workstation.equipmentSlot);
    index++;
    if (index >= slots.length) {
      index = 0;
    }
    workstation.equipmentSlot = slots[index];
  }

  changeWorkstationAlchemyProduct(workstation: Workstation) {
    if (!workstation.alchemyProduct) {
      return;
    }
    const alchemyLevel = this.activityService?.getActivityByType(ActivityType.Alchemy)?.level || 0;
    if (
      workstation.alchemyProduct === 'potions' &&
      this.impossibleTaskService?.activeTaskIndex === ImpossibleTaskType.BuildTower
    ) {
      workstation.alchemyProduct = 'mortar';
    } else if (workstation.alchemyProduct === 'potions' || workstation.alchemyProduct === 'mortar') {
      workstation.alchemyProduct = 'attribute pills';
    } else if (workstation.alchemyProduct === 'attribute pills' && alchemyLevel >= 2) {
      workstation.alchemyProduct = 'longevity pills';
    } else if (
      workstation.alchemyProduct === 'longevity pills' &&
      alchemyLevel >= 2 &&
      this.inventoryService.divinePeachesUnlocked
    ) {
      workstation.alchemyProduct = 'distilled essences';
    } else {
      workstation.alchemyProduct = 'potions';
    }
  }

  changeWorkstationTechniqueRefinement(workstation: Workstation) {
    const aspects = [TECHNIQUE_REFINEMENT_POWER, TECHNIQUE_REFINEMENT_COOLDOWN, TECHNIQUE_REFINEMENT_WEAPONS];
    if (this.qiAttackRefinementUnlocked) {
      aspects.push(TECHNIQUE_REFINEMENT_QI_USAGE);
    }
    if (this.characterService.god()) {
      aspects.push(TECHNIQUE_REFINEMENT_DIVINITY);
      aspects.push(TECHNIQUE_REFINEMENT_ENERGY_USAGE);
    }
    if (this.lifestealRefinementUnlocked) {
      aspects.push(TECHNIQUE_REFINEMENT_LIFESTEAL);
    }
    if (this.berzerkRefinementUnlocked) {
      aspects.push(TECHNIQUE_REFINEMENT_BERZERK);
      aspects.push(TECHNIQUE_REFINEMENT_CRITICAL_CHANCE);
      aspects.push(TECHNIQUE_REFINEMENT_CRITICAL_DAMAGE);
    }
    const freedomConcept = this.contemplationService.getConcept(CONCEPT_FREEDOM);
    if (freedomConcept && freedomConcept.progress > 0) {
      aspects.push(TECHNIQUE_REFINEMENT_SEVERING);
    }

    let index = aspects.indexOf(workstation.techniqueRefinementAspect || TECHNIQUE_REFINEMENT_POWER);
    if (index === aspects.length - 1) {
      index = 0;
    } else {
      index++;
    }
    workstation.techniqueRefinementAspect = aspects[index];
  }

  changeWorkstationEnergyManipulation(workstation: Workstation) {
    if (workstation.energyManipulation === MANIPULATION_SPIRIT) {
      workstation.energyManipulation = MANIPULATION_ELEMENTAL;
    } else {
      workstation.energyManipulation = MANIPULATION_SPIRIT;
    }
  }

  changeWorkstationMerchantMode(workstation: Workstation) {
    if (workstation.merchantMode === MERCHANT_MODE_BUY) {
      workstation.merchantMode = MERCHANT_MODE_SELL;
    } else if (workstation.merchantMode === MERCHANT_MODE_SELL) {
      workstation.merchantMode = MERCHANT_MODE_BUY_SELL;
    } else {
      workstation.merchantMode = MERCHANT_MODE_BUY;
    }
  }

  getFurnitureSlotTooltip(furnitureIndex: number) {
    let tooltip = '';
    if (this.seeFurnitureEffects) {
      tooltip += 'This space facilitates the Feng Shui of your home when its furniture aligns with:';
      for (const prop of this.baguaMap[furnitureIndex]) {
        tooltip += '<br>' + this.titleCasePipe.transform(prop);
      }
      tooltip += '<br>';
    }
    if (this.openBedroomFurnitureSlots > 0) {
      tooltip += 'Click to set which furniture should be placed here.';
    }
    const furnitureItem = this.bedroomFurniture[furnitureIndex];
    if (furnitureItem) {
      tooltip += '<br><br>' + this.getFurnitureTooltip(furnitureItem);
    }
    return tooltip;
  }

  getFurnitureTooltip(item: Item) {
    let tooltip = '';
    tooltip = item.description;
    if (this.seeFurnitureEffects) {
      tooltip += '<br>Feng Shui Properties:';
      if (item.subtype) {
        tooltip += '<br>' + this.titleCasePipe.transform(item.subtype);
      }
      if (item.color) {
        tooltip += '<br>Color: ' + this.titleCasePipe.transform(item.color);
      }
      if (item.elements) {
        tooltip += '<br>Elements: ';
        for (const element of item.elements) {
          tooltip += this.titleCasePipe.transform(element) + ', ';
        }
        tooltip = tooltip.substring(0, tooltip.length - 2);
      }
    }
    return tooltip;
  }
}
