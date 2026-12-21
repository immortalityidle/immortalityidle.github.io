import { inject, Injectable, Injector, signal } from '@angular/core';
import { ActivityService, ActivityProperties } from './activity.service';
import { BattleService, BattleProperties, RIGHT_HAND_TECHNIQUE, LEFT_HAND_TECHNIQUE } from './battle.service';
import { LogProperties, LogService } from './log.service';
import { MainLoopProperties, MainLoopService } from './main-loop.service';
import { AchievementProperties, AchievementService, MEMORY_JOIN_THE_GODS } from './achievement.service';
import { AttributeType, CharacterProperties, FORM_HUMAN, INITIAL_AGE } from './character.service';
import { CharacterService } from './character.service';
import { FollowersService, FollowersProperties, HQType, FOLLOWER_TYPE_TECHNIQUE_MASTER } from './followers.service';
import { HomeService, HomeProperties, HomeType, WORKSTATION_TRAINING_CHAMBER } from './home.service';
import { InventoryService, InventoryProperties } from './inventory.service';
import { ItemRepoService } from './item-repo.service';
import { ImpossibleTaskProperties, ImpossibleTaskService, ImpossibleTaskType } from './impossibleTask.service';
import { HellProperties, HellService } from './hell.service';
import { OfflineModalComponent } from '../offline-modal/offline-modal.component';
import { MatDialog } from '@angular/material/dialog';
import { KtdGridLayout } from '@katoid/angular-grid-layout';
import { FarmProperties, FarmService } from './farm.service';
import { LocationProperties, LocationService, LocationType, Realm } from './location.service';
import {
  CONCEPT_CONTENTMENT,
  CONCEPT_FREEDOM,
  CONCEPT_NATURE,
  ContemplationProperties,
  ContemplationService,
} from './contemplation.service';
import { PantheonProperties, PantheonService } from './pantheon.service';
import { BigNumberPipe } from '../pipes';
import { ActivityType } from './activity';
import { AppService } from '../app.service';

const LOCAL_STORAGE_GAME_STATE_KEY = 'immortalityIdle2GameState';

export const AVATAR_BLOODTHIRSTY_BRAWLER = 'Bloodthirsty Brawler';
export const AVATAR_TREE_LOVER = 'Tree Lover';
export const AVATAR_DARK_FEARING = 'Dark Fearing';
export const AVATAR_SWORD_SAINT = 'Sword Saint';
export const AVATAR_DRUG_IMMUNE = 'Drug Immune';
export const AVATAR_WANDERER = 'Wanderer';
export const AVATAR_ASCETIC = 'Ascetic';
export const AVATAR_ALL_NATURAL = 'All Natural';
export const AVATAR_BEAST_MASTER = 'Beast Master';
export const AVATAR_STATE_LOADING = 'Loading';

interface GameState {
  achievements: AchievementProperties;
  character: CharacterProperties;
  inventory: InventoryProperties;
  home: HomeProperties;
  farm: FarmProperties;
  activities: ActivityProperties;
  locations: LocationProperties;
  battles: BattleProperties;
  followers: FollowersProperties;
  logs: LogProperties;
  mainLoop: MainLoopProperties;
  impossibleTasks: ImpossibleTaskProperties;
  contemplations: ContemplationProperties;
  pantheons: PantheonProperties;
  hell: HellProperties;
  darkMode: boolean;
  gameStartTimestamp: number;
  saveInterval: number;
  easyModeEver: boolean;
  lockPanels: boolean;
  layout: KtdGridLayout;
  layoutCustomizations: LayoutCustomization[];
  savedLayouts: SavedLayoutEntry[];
  creditsClicked: boolean;
  supportClicked: boolean;
  divineGameState: string;
  avatarChallenge: string;
  completedAvatarChallenges: string[];
  hiddenPanels: string[];
}

declare global {
  interface Window {
    GameStateService: GameStateService;
  }
}

export interface Panel {
  id: string;
  name: string;
  icon: string;
  panelHelp: string;
  unlocked: boolean;
  hidden?: boolean;
}

export interface SavedLayoutEntry {
  name: string;
  layout: KtdGridLayout;
  layoutCustomizations: LayoutCustomization[];
}

export interface LayoutCustomization {
  customName?: string;
  skipPanels?: string[];
}

@Injectable({
  providedIn: 'root',
})
export class GameStateService {
  private readonly appService = inject(AppService);
  lastSaved = new Date().getTime();
  isDarkMode = false;
  isExperimental = window.location.href.includes('experimental');
  gameStartTimestamp = new Date().getTime();
  easyModeEver = false;
  saveInterval = 300; //In seconds
  lockPanels = false;
  dragging = false;
  layout = signal<KtdGridLayout | undefined>(undefined);
  layoutCustomizations = signal<LayoutCustomization[]>([]);
  savedLayouts: SavedLayoutEntry[] = [];
  allPanelsUsed = false;
  creditsClicked = false;
  supportClicked = false;
  hardResetting = false;
  newPanelAvailable = signal<boolean>(false);
  divineGameState = '';
  avatarChallenge = '';
  avatarChallengeProgress = signal<number>(0);
  avatarChallengeProgressRequired = signal<number>(1);
  avatarChallengeProgressPercent = signal<number>(0);
  avatarProgressDescription = signal<string>('');
  avatarChallengeDisplay = signal<string>('');
  completedAvatarChallenges: string[] = [];
  private bigNumberPipe: BigNumberPipe;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  overlayRefs: any[] = [];
  tooltipTimeoutId = 0;
  ignoreKeyboardEvents = false;

  panels: Panel[] = [
    {
      id: 'timePanel',
      name: 'Time',
      icon: 'timer',
      panelHelp:
        'Control the flow of time, stopping and starting it as you see fit.<br>What an immense power!<br>Time will automatically pause if you have no activities on your schedule that you can perform.',
      unlocked: false,
    },
    {
      id: 'schedulePanel',
      name: 'Schedule',
      icon: 'calendar_month',
      panelHelp:
        'Choose activities to add to your schedule by dragging and dropping them here or pressing the calendar button on activities.<br>When you allow time to move forward, you will perform each activity in your schedule in the order it is listed.<br>You can move scheduled activities around or repeat activities over multiple days.',
      unlocked: false,
    },
    {
      id: 'attributesPanel',
      name: 'Attributes',
      icon: 'bar_chart',
      panelHelp:
        'Your attributes define your growing immortal characteristics.<br>You can grow your attributes through the activities that you choose.<br>Aptitudes that you developed in your past lives can make it easier to develop attributes in your current life.',
      unlocked: true,
    },
    {
      id: 'followersPanel',
      name: 'Followers',
      icon: 'groups',
      panelHelp:
        'Your followers can aid you in many ways.<br>Each has a specific skill that they will use to your benefit.<br>Followers must be taken care of, so having them will cost you some money each day, and more powerful followers will have more expensive needs you will have to take care of.',
      unlocked: false,
    },
    {
      id: 'healthPanel',
      name: 'Status',
      icon: 'favorite',
      panelHelp:
        'Maintaining your health is an important part of becoming immortal.<br>If your health reaches 0, you will die and need to try for immortality once you are reincarnated in your next life.',
      unlocked: true,
    },
    {
      id: 'activityPanel',
      name: 'Activities',
      icon: 'self_improvement',
      panelHelp:
        "Click an activity to spend a day doing it.<br>Achieving immortality doesn't happen overnight.<br>It takes lifetimes of hard work.<br>Choose your activities to take care of your basic needs and develop your immortal potential.<br>At first you'll only know how to do a few things, but as you develop your attributes, more options will become available.<br>Don't forget to schedule some rest too!<br>You'll need to take a break now and then in your journey toward immortality.",
      unlocked: true,
    },
    {
      id: 'battlePanel',
      name: 'Battles',
      icon: 'fort',
      panelHelp:
        "Battling enemies is an essential part of your quest for immortality.<br>You'll need to be strong enough to fight them off if you want to stay alive.",
      unlocked: false,
    },
    {
      id: 'equipmentPanel',
      name: 'Equipment',
      icon: 'colorize',
      panelHelp:
        'You will need to arm yourself with weapons and protective gear if you want to fight through the many battles that await you on your journey to immortality.<br>Legends even speak of extraordinary cultivators who can combine items of the same type to produce even stronger equipment.',
      unlocked: false,
    },
    {
      id: 'homePanel',
      name: 'Home',
      icon: 'home',
      panelHelp:
        'Your home is an essential part of your life.<br>A better home allows you to recover and has room for furniture that can aid your immortal development.',
      unlocked: false,
    },
    {
      id: 'inventoryPanel',
      name: 'Inventory',
      icon: 'shopping_bag',
      panelHelp:
        'The items that you gain during your quest for immortality will appear here.<br>Hover your cursor over an item to learn more about it.',
      unlocked: false,
    },
    {
      id: 'logPanel',
      name: 'Log',
      icon: 'feed',
      panelHelp:
        'A record of the events that lead you to immortality will surely be of interest to those who sing your legend in the ages to come.<br>You can filter out the events that are less interesting to you in the present.',
      unlocked: true,
    },
    {
      id: 'portalPanel',
      name: 'Portals',
      icon: 'radio_button_checked',
      panelHelp: 'Take a portal to a different plane of existence.',
      unlocked: false,
    },
    {
      id: 'petsPanel',
      name: 'Pets',
      icon: 'pets',
      panelHelp: 'Your pets can aid you in many ways.<br>Each has a specific skill that they will use to your benefit.',
      unlocked: false,
    },
    {
      id: 'farmPanel',
      name: 'Farm',
      icon: 'solar_power',
      panelHelp: 'Your farm can grow healthy food that can aid you on your journey to immortality.',
      unlocked: false,
    },
    {
      id: 'locationPanel',
      name: 'Location',
      icon: 'public',
      panelHelp:
        'The locations you have available depend mostly on your speed, and will determine what activities you have available.<br>You can select which locations you would prefer to find monsters in when you look for trouble.',
      unlocked: false,
    },
    {
      id: 'impossibleTasksPanel',
      name: 'Impossible Tasks',
      icon: 'priority_high',
      panelHelp:
        'The path to immortality runs through these impossible tasks.<br>Only by completing them can you find the way to live forever.<br>Accepting these tasks may open up new actvities that only the most powerful cultivators should attempt.',
      unlocked: false,
    },
    {
      id: 'techniquePanel',
      name: 'Combat Techniques',
      icon: 'sports_martial_arts',
      panelHelp:
        'Developing unique family techniques is an essential part of a powerful bloodline and a useful step on your way to immortality.',
      unlocked: false,
    },
    {
      id: 'craftingPanel',
      name: 'Crafting',
      icon: 'carpenter',
      panelHelp: 'Creating weapons, armor, potions, and pills is an essential part of becoming an immortal.',
      unlocked: false,
    },
    {
      id: 'hellStatusPanel',
      name: 'Hell Progress',
      icon: 'local_fire_department',
      panelHelp: 'Your progress through the terrors of hell.',
      unlocked: false,
    },
    {
      id: 'contemplationPanel',
      name: 'Contemplation',
      icon: 'candle',
      panelHelp: 'Your progress in contemplating the fundamental concepts of the universe.',
      unlocked: false,
    },
    {
      id: 'divineDuelsPanel',
      name: 'Divine Duels',
      icon: 'sword_rose',
      panelHelp: 'Prove your worth and become the greatest of all the gods.',
      unlocked: false,
    },
  ];

  constructor(
    private injector: Injector,
    private characterService: CharacterService,
    private homeService: HomeService,
    private farmService: FarmService,
    private inventoryService: InventoryService,
    private logService: LogService,
    private activityService: ActivityService,
    private itemRepoService: ItemRepoService,
    private battleService: BattleService,
    private followersService: FollowersService,
    private mainLoopService: MainLoopService,
    private dialog: MatDialog,
    private achievementService: AchievementService,
    private impossibleTaskService: ImpossibleTaskService,
    private locationService: LocationService,
    private contemplationService: ContemplationService,
    private pantheonService: PantheonService,
    private hellService: HellService
  ) {
    this.bigNumberPipe = this.injector.get(BigNumberPipe);

    window.GameStateService = this;
    mainLoopService.longTickSubject.subscribe(() => {
      const currentTime = new Date().getTime();
      if (currentTime - this.lastSaved >= this.saveInterval * 1000) {
        this.savetoLocalStorage();
      }
      this.checkAvatarProgress();
    });
    this.layout.set([]);
    this.layoutCustomizations.set([]);
    this.resetPanels();
  }

  resetPanels() {
    this.layout.set([
      {
        id: 'healthPanel',
        x: 0,
        y: 0,
        w: 98,
        h: 10,
      },
      {
        id: 'attributesPanel',
        x: 0,
        y: 15,
        w: 30,
        h: 20,
      },
      {
        id: 'activityPanel',
        x: 30,
        y: 15,
        w: 38,
        h: 20,
      },
      {
        id: 'logPanel',
        x: 0,
        y: 30,
        w: 98,
        h: 25,
      },
    ]);
    this.layoutCustomizations.set([{}, {}, {}, {}]);
    this.updateAllPanelsUsed();
  }

  changeLayoutPanel(index: number, backwardSearch: boolean = false) {
    const newLayout = JSON.parse(JSON.stringify(this.layout()));
    let panelIndex = 0;

    const layout = this.layout();
    if (layout) {
      for (let i = 0; i < this.panels.length; i++) {
        if (this.panels[i].id === layout[index].id) {
          panelIndex = i;
        }
      }

      const panelId = this.getNextUnusedPanelId(panelIndex, backwardSearch, index);
      if (panelId === '') {
        // no unused panels, bail out
        return;
      }
      newLayout[index].id = panelId;
      this.layout.set(newLayout);
    }
  }

  changeLayoutPanelbyId(panelId: string, backwardSearch: boolean = false) {
    const index = this.layout()?.findIndex(entry => entry.id === panelId);
    if (index !== undefined && index >= 0) {
      this.changeLayoutPanel(index, backwardSearch);
    }
  }

  removeLayoutPanel(index: number) {
    const newLayout = JSON.parse(JSON.stringify(this.layout()));
    newLayout.splice(index, 1);
    this.layout.set(newLayout);
    const newCustomizations = JSON.parse(JSON.stringify(this.layoutCustomizations()));
    newCustomizations.splice(index, 1);
    this.layoutCustomizations.set(newCustomizations);
    this.updateAllPanelsUsed();
  }

  removeLayoutPanelbyId(panelId: string) {
    const index = this.layout()?.findIndex(entry => entry.id === panelId);
    if (index !== undefined && index >= 0) {
      this.removeLayoutPanel(index);
    }
  }

  addLayoutPanel(newPanelId = '', x = 0, y = 0, w = 30, h = 20, index = -1) {
    const currentLayout = this.layout();
    if (currentLayout && newPanelId === '') {
      // sanity check that the panel getting added isn't already in the layout
      const existingPanel = currentLayout.find(panel => panel.id === newPanelId);
      if (existingPanel) {
        // already there, bail out
        return;
      }
    }
    const newLayout = JSON.parse(JSON.stringify(currentLayout));
    const newCustomization = JSON.parse(JSON.stringify(this.layoutCustomizations()));
    let panelId = newPanelId;
    if (newPanelId === '') {
      panelId = this.getNextUnusedPanelId(0, false, index);
    }

    if (panelId === '') {
      // no unused panels, bail out
      return;
    }
    const newElement = {
      id: panelId,
      x: x,
      y: y,
      w: w,
      h: h,
    };
    if (index === -1) {
      newLayout.push(newElement);
      newCustomization.push({});
    } else {
      newLayout.splice(index, 0, newElement);
      newCustomization.splice(index, 0, {});
    }
    this.layout.set(newLayout);
    this.layoutCustomizations.set(newCustomization);
    this.updateAllPanelsUsed();
    this.newPanelAvailable.set(false);
  }

  shiftLayoutPanel(panelId: string, upwards: boolean) {
    const index = this.layout()?.findIndex(entry => entry.id === panelId);
    if (index === undefined || index < 0) {
      return;
    }
    if (upwards && index === 0) {
      return;
    }
    if (!upwards && index === this.layout()!.length - 1) {
      return;
    }

    const newLayout = JSON.parse(JSON.stringify(this.layout()));
    const newCustomization = JSON.parse(JSON.stringify(this.layoutCustomizations()));
    const [entry] = newLayout.splice(index, 1);
    const [customizationEntry] = newCustomization.splice(index, 1);
    let newIndex = index;
    if (upwards) {
      newIndex--;
    } else {
      newIndex++;
    }
    newLayout.splice(newIndex, 0, entry);
    newCustomization.splice(newIndex, 0, customizationEntry);
    this.layout.set(newLayout);
    this.layoutCustomizations.set(newCustomization);
    this.updateAllPanelsUsed();
  }

  getNextUnusedPanelId(startIndex: number, backwards: boolean = false, layoutIndex: number) {
    const customizations = this.layoutCustomizations()[layoutIndex];
    const layout = this.layout();
    if (!layout) {
      return this.panels[startIndex + 1].id;
    }
    if (backwards) {
      for (let i = startIndex - 1; i >= 0; i--) {
        if (
          !this.panels[i].unlocked ||
          this.panels[i].hidden ||
          customizations?.skipPanels?.includes(this.panels[i].id)
        ) {
          continue;
        }
        if (!layout.find(({ id }) => id === this.panels[i].id)) {
          return this.panels[i].id;
        }
      }
      for (let i = this.panels.length - 1; i >= startIndex; i--) {
        if (
          !this.panels[i].unlocked ||
          this.panels[i].hidden ||
          customizations?.skipPanels?.includes(this.panels[i].id)
        ) {
          continue;
        }
        if (!layout.find(({ id }) => id === this.panels[i].id)) {
          return this.panels[i].id;
        }
      }
    } else {
      for (let i = startIndex + 1; i < this.panels.length; i++) {
        if (
          !this.panels[i].unlocked ||
          this.panels[i].hidden ||
          customizations?.skipPanels?.includes(this.panels[i].id)
        ) {
          continue;
        }
        if (!layout.find(({ id }) => id === this.panels[i].id)) {
          return this.panels[i].id;
        }
      }
      for (let i = 0; i <= startIndex; i++) {
        if (
          !this.panels[i].unlocked ||
          this.panels[i].hidden ||
          customizations?.skipPanels?.includes(this.panels[i].id)
        ) {
          continue;
        }
        if (!layout.find(({ id }) => id === this.panels[i].id)) {
          return this.panels[i].id;
        }
      }
    }
    return '';
  }

  updateAllPanelsUsed() {
    this.allPanelsUsed = true;
    const layout = this.layout();
    if (!layout) {
      return;
    }
    for (let i = 0; i < this.panels.length; i++) {
      if (!this.panels[i].unlocked || this.panels[i].hidden) {
        continue;
      }
      if (!layout.find(({ id }) => id === this.panels[i].id)) {
        this.allPanelsUsed = false;
        return;
      }
    }
  }

  unlockPanel(panelId: string) {
    const panel = this.panels.find(({ id }) => id === panelId);
    if (panel) {
      if (!panel.unlocked) {
        this.newPanelAvailable.set(true);
      }
      panel.unlocked = true;
    }
    this.updateAllPanelsUsed();
  }

  changeAutoSaveInterval(interval: number): void {
    if (!interval || interval < 1) {
      interval = 1;
    } else if (interval > 900) {
      interval = 900;
    }
    this.saveInterval = interval;
    this.savetoLocalStorage();
  }

  savetoLocalStorage(): void {
    if (this.hardResetting || this.avatarChallenge === AVATAR_STATE_LOADING) {
      return;
    }
    window.localStorage.setItem(LOCAL_STORAGE_GAME_STATE_KEY + this.getDeploymentFlavor(), this.getGameExport());
    this.lastSaved = new Date().getTime();
  }

  loadFromLocalStorage(): boolean {
    const gameStateSerialized = window.localStorage.getItem(LOCAL_STORAGE_GAME_STATE_KEY + this.getDeploymentFlavor());
    if (!gameStateSerialized) {
      return false;
    }
    this.importGame(gameStateSerialized);
    this.dialog.open(OfflineModalComponent, {
      width: this.appService.isMobile() ? '100vw' : undefined,
      maxWidth: this.appService.isMobile() ? '100vw' : undefined,
      maxHeight: '100vh',
      data: { earnedTicks: this.mainLoopService.earnedTicks },
      autoFocus: false,
    });
    return true;
  }

  importLayout(value: string) {
    const layoutData = JSON.parse(value) as GameState;
    if (!layoutData || !layoutData.layout) {
      return;
    }
    // clear out layout entries for panels that don't exist or are not unlocked
    for (let i = layoutData.layout.length - 1; i >= 0; i--) {
      const panel = this.panels.find(({ id }) => id === layoutData.layout[i].id);
      if (!panel || !panel.unlocked || panel.hidden) {
        layoutData.layout.splice(i, 1);
        layoutData.layoutCustomizations.splice(i, 1);
      }
    }
    this.layout.set(layoutData.layout);
    this.layoutCustomizations.set(layoutData.layoutCustomizations);
    this.updateAllPanelsUsed();
  }

  importGame(value: string) {
    let gameStateSerialized: string;
    // TODO: stop supporting legacy game file imports
    if (value.substring(0, 3) === 'ii2') {
      gameStateSerialized = decodeURIComponent(atob(value.substring(3)));
    } else {
      // file isn't one this game created, bail out
      this.mainLoopService.toast("That save file didn't look right.");
      return;
    }
    const parsedGameState = JSON.parse(gameStateSerialized) as Partial<GameState>;
    const gameState = this.validateGameState(parsedGameState);
    this.impossibleTaskService.setProperties(gameState.impossibleTasks);
    this.hellService.setProperties(gameState.hell || {});
    this.characterService.setProperties(gameState.character);
    this.homeService.setProperties(gameState.home);
    this.farmService.setProperties(gameState.farm);
    this.inventoryService.setProperties(gameState.inventory);
    // restore functions to itemStacks, because JSON stringification throws them away
    for (const itemStack of this.inventoryService.itemStacks) {
      if (!itemStack.item) {
        continue;
      }
      const item = this.itemRepoService.getItemById(itemStack.item.id);
      if (item) {
        itemStack.item = item;
      }
    }
    this.locationService.setProperties(gameState.locations);
    this.activityService.setProperties(gameState.activities);
    this.battleService.setProperties(gameState.battles);
    this.followersService.setProperties(gameState.followers);
    this.logService.setProperties(gameState.logs);
    this.mainLoopService.setProperties(gameState.mainLoop);
    this.contemplationService.setProperties(gameState.contemplations);
    this.pantheonService.setProperties(gameState.pantheons);
    this.achievementService.setProperties(gameState.achievements);
    this.isDarkMode = gameState.darkMode || false;
    this.gameStartTimestamp = gameState.gameStartTimestamp || new Date().getTime();
    this.easyModeEver = gameState.easyModeEver || false;
    this.saveInterval = gameState.saveInterval || 10;
    // Covers the case of followerCap showing 0 when loading in
    this.followersService.updateFollowerCap();
    if (gameState.layout) {
      this.layout.set(gameState.layout);
    }
    const layout = this.layout();
    if (gameState.layoutCustomizations) {
      while (gameState.layoutCustomizations.length < (layout?.length || 0)) {
        gameState.layoutCustomizations.push({});
      }
      this.layoutCustomizations.set(gameState.layoutCustomizations);
    } else if (layout) {
      const newCustomization: LayoutCustomization[] = [];
      for (let i = 0; i < layout.length; i++) {
        newCustomization.push({});
      }
      this.layoutCustomizations.set(newCustomization);
    }
    this.savedLayouts = gameState.savedLayouts || [];
    this.lockPanels = gameState.lockPanels ?? true;
    this.creditsClicked = gameState.creditsClicked || false;
    this.supportClicked = gameState.supportClicked || false;
    for (const panel of this.panels) {
      panel.hidden = gameState.hiddenPanels.includes(panel.id);
    }
    this.updateAllPanelsUsed();
    this.newPanelAvailable.set(false);
    this.divineGameState = gameState.divineGameState;
    this.avatarChallenge = gameState.avatarChallenge;
    this.completedAvatarChallenges = gameState.completedAvatarChallenges;
  }

  private validateGameState(gameState: Partial<GameState>): GameState {
    const returnValue = {
      achievements: this.getAchievementProperties(gameState.achievements),
      character: this.getCharacterProperties(gameState.character),
      inventory: this.getInventoryProperties(gameState.inventory),
      home: this.getHomeProperties(gameState.home),
      farm: this.getFarmProperties(gameState.farm),
      activities: this.getActivitiesProperties(gameState.activities),
      locations: this.getLocationsProperties(gameState.locations),
      battles: this.getBattlesProperties(gameState.battles),
      followers: this.getFollowersProperties(gameState.followers),
      logs: this.getLogsProperties(gameState.logs),
      mainLoop: this.getMainLoopProperties(gameState.mainLoop),
      impossibleTasks: this.getImpossibleTasksProperties(gameState.impossibleTasks),
      contemplations: this.getContemplationProperties(gameState.contemplations),
      pantheons: this.getPantheonProperties(gameState.pantheons),
      hell: this.getHellProperties(gameState.hell),
      darkMode: gameState.darkMode ?? false,
      gameStartTimestamp: gameState.gameStartTimestamp || 0,
      saveInterval: gameState.saveInterval || 0,
      easyModeEver: gameState.easyModeEver ?? false,
      lockPanels: gameState.lockPanels ?? false,
      layout: gameState.layout ?? [],
      layoutCustomizations: gameState.layoutCustomizations ?? [],
      savedLayouts: gameState.savedLayouts || [],
      creditsClicked: gameState.creditsClicked || false,
      supportClicked: gameState.supportClicked || false,
      divineGameState: gameState.divineGameState || '',
      avatarChallenge: gameState.avatarChallenge || '',
      completedAvatarChallenges: gameState.completedAvatarChallenges || [],
      hiddenPanels: gameState.hiddenPanels || [],
    };
    return returnValue;
  }

  private getAchievementProperties(props: AchievementProperties | undefined): AchievementProperties {
    return {
      unlockedAchievements: props?.unlockedAchievements || [],
      unlockedMemories: props?.unlockedMemories || [],
      disabledAchievements: props?.disabledAchievements || [],
    };
  }

  private getInventoryProperties(props: InventoryProperties | undefined): InventoryProperties {
    return {
      itemStacks: props?.itemStacks || [],
      stashedItemStacks: props?.stashedItemStacks || [],
      autoSellUnlocked: props?.autoSellUnlocked || false,
      autoSellEntries: props?.autoSellEntries || [],
      autoUseUnlocked: props?.autoUseUnlocked || false,
      autoEatUnlocked: props?.autoEatUnlocked || false,
      autoEatNutrition: props?.autoEatNutrition ?? true,
      autoEatHealth: props?.autoEatHealth || false,
      autoEatStamina: props?.autoEatStamina || false,
      autoEatQi: props?.autoEatQi || false,
      autoEatAll: props?.autoEatAll || false,
      autoEatPouch: props?.autoEatPouch || false,
      autoUseEntries: props?.autoUseEntries || [],
      autoBalanceUnlocked: props?.autoBalanceUnlocked || false,
      autoBalanceItems: props?.autoBalanceItems || [],
      autoPillUnlocked: props?.autoPillUnlocked || false,
      autoPillEnabled: props?.autoPillEnabled || false,
      autoWeaponMergeUnlocked: props?.autoWeaponMergeUnlocked || false,
      autoArmorMergeUnlocked: props?.autoArmorMergeUnlocked || false,
      autoWeaponMergeEnabled: props?.autoWeaponMergeEnabled || props?.autoWeaponMergeUnlocked || false,
      autoArmorMergeEnabled: props?.autoArmorMergeEnabled || props?.autoArmorMergeUnlocked || false,
      useSpiritGemUnlocked: props?.useSpiritGemUnlocked || false,
      useSpiritGemWeapons: props?.useSpiritGemWeapons || false,
      useCheapestSpiritGem: props?.useCheapestSpiritGem || false,
      autoSellOldHerbs: props?.autoSellOldHerbs || false,
      autoSellOldWood: props?.autoSellOldWood || false,
      autoSellOldOre: props?.autoSellOldOre || false,
      autoSellOldHides: props?.autoSellOldHides || false,
      autoSellOldHerbsEnabled: props?.autoSellOldHerbsEnabled || false,
      autoSellOldWoodEnabled: props?.autoSellOldWoodEnabled || false,
      autoSellOldOreEnabled: props?.autoSellOldOreEnabled || false,
      autoSellOldBarsEnabled: props?.autoSellOldBarsEnabled || false,
      autoSellOldHidesEnabled: props?.autoSellOldHidesEnabled || false,
      autoequipBestWeapon: props?.autoequipBestWeapon || false,
      autoequipBestArmor: props?.autoequipBestArmor || false,
      autoequipBestEnabled: props?.autoequipBestEnabled || false,
      maxStackSize: props?.maxStackSize || 100,
      thrownAwayItems: props?.thrownAwayItems || 0,
      autoSellOldGemsUnlocked: props?.autoSellOldGemsUnlocked || false,
      autoSellOldGemsEnabled: props?.autoSellOldGemsEnabled || false,
      autoBuyFood: props?.autoBuyFood ?? true,
      automergeEquipped: props?.automergeEquipped || false,
      autoSort: props?.autoSort || false,
      descendingSort: props?.descendingSort || false,
      divinePeachesUnlocked: props?.divinePeachesUnlocked || false,
      equipmentUnlocked: props?.equipmentUnlocked || false,
      equipmentCreated: props?.equipmentCreated || 0,
      totalItemsReceived: props?.totalItemsReceived || 0,
      autoReloadCraftInputsUnlocked: props?.autoReloadCraftInputsUnlocked || props?.autoReloadCraftInputs || false,
      autoReloadCraftInputs: props?.autoReloadCraftInputs || false,
      autoReloadCraftInputsDistributed: props?.autoReloadCraftInputsDistributed || false,
      autoReloadCraftInputsOnEmpty: props?.autoReloadCraftInputsOnEmpty || false,
      potionCounter: props?.potionCounter || 0,
      herbCounter: props?.herbCounter || 0,
      gemsAcquired: props?.gemsAcquired || 0,
      foodEatenToday: props?.foodEatenToday || 0,
      heirloomSlots: props?.heirloomSlots || 0,
      daysGorged: props?.daysGorged || 0,
      maxFoodPerDay: props?.maxFoodPerDay || 10,
      unlockedFurniture: props?.unlockedFurniture || [],
      herbalUnderstanding: props?.herbalUnderstanding || false,
      lifetimeGemsSold: props?.lifetimeGemsSold || 0,
      lifetimeUsedItems: props?.lifetimeUsedItems || 0,
      lifetimeUsedFood: props?.lifetimeUsedFood || 0,
      lifetimeSoldItems: props?.lifetimeSoldItems || 0,
      lifetimePotionsUsed: props?.lifetimePotionsUsed || 0,
      lifetimePillsUsed: props?.lifetimePillsUsed || 0,
      soldGoods: props?.soldGoods || {},
      noWeapons: props?.noWeapons || false,
      noDrugs: props?.noDrugs || false,
      drugMultiplier: props?.drugMultiplier || 1,
      treeLover: props?.treeLover || false,
      darkMetal: props?.darkMetal || false,
      noArmor: props?.noArmor || false,
      armorAvatarBonus: props?.armorAvatarBonus || false,
      noItems: props?.noItems || false,
    };
  }

  private getHomeProperties(props: HomeProperties | undefined): HomeProperties {
    return {
      land: props?.land || 0,
      homeValue: props?.homeValue || HomeType.SquatterTent,
      bedroomFurniture: props?.bedroomFurniture || [null, null, null, null, null, null, null, null, null],
      landPrice: props?.landPrice || 0,
      keepFurniture: props?.keepFurniture || false,
      nextHomeCostReduction: props?.nextHomeCostReduction || 0,
      houseBuildingProgress: props?.houseBuildingProgress ?? 1,
      upgrading: props?.upgrading || false,
      ownedFurniture: props?.ownedFurniture || [],
      highestLand: props?.highestLand || 0,
      highestLandPrice: props?.highestLandPrice || 100,
      bestHome: props?.bestHome || HomeType.SquatterTent,
      thugPause: props?.thugPause || false,
      hellHome: props?.hellHome || false,
      homeUnlocked: props?.homeUnlocked || false,
      keepHome: props?.keepHome || false,
      seeFurnitureEffects: props?.seeFurnitureEffects || false,
      workstations: props?.workstations || [],
      totalCrafts: props?.totalCrafts || 0,
      forgeChainsCounter: props?.forgeChainsCounter || 0,
      pillsMade: props?.pillsMade || 0,
      merchantAutobuyItem: props?.merchantAutobuyItem || null,
      unlockedWorkstations: props?.unlockedWorkstations || [],
      nectarUnlocked: props?.nectarUnlocked || false,
      qiAttackRefinementUnlocked: props?.qiAttackRefinementUnlocked || false,
      lifestealRefinementUnlocked: props?.lifestealRefinementUnlocked || false,
      berzerkRefinementUnlocked: props?.berzerkRefinementUnlocked || false,
      infusableSlots: props?.infusableSlots || ['head', 'body', 'legs', 'feet', 'rightHand', 'leftHand'],
      godHomesUnlocked: props?.godHomesUnlocked || false,
      inputQuantityBonus: props?.inputQuantityBonus || 1,
    };
  }

  private getFarmProperties(props: FarmProperties | undefined): FarmProperties {
    return {
      fields: props?.fields || [],
      autoFieldLimit: props?.autoFieldLimit || 0,
      mostFields: props?.mostFields || 0,
      hellFood: props?.hellFood || false,
      fallowPlots: props?.fallowPlots || 0,
      unlockedCrops: props?.unlockedCrops || ['rice'],
      consecutiveHarvests: props?.consecutiveHarvests || 0,
      secludedDays: props?.secludedDays || 0,
      fieldWork: props?.fieldWork || 0,
      defaultCropType: props?.defaultCropType || 'rice',
      autoStaggerUnlocked: props?.autoStaggerUnlocked || false,
      autoStaggerEnabled: props?.autoStaggerEnabled || false,
      autoStaggerLimit: props?.autoStaggerLimit ?? 1,
      autoStaggerInterval: props?.autoStaggerInterval ?? 7,
    };
  }

  private getActivitiesProperties(props: ActivityProperties | undefined): ActivityProperties {
    return {
      autoRestart: props?.autoRestart || false,
      pauseOnDeath: props?.pauseOnDeath ?? true,
      pauseBeforeDeath: props?.pauseBeforeDeath || false,
      activityLoop: props?.activityLoop || [],
      unlockedActivities: props?.unlockedActivities || [],
      discoveredActivities: props?.discoveredActivities || [],
      openApprenticeships: props?.openApprenticeships ?? 1,
      spiritActivity: props?.spiritActivity || null,
      completedApprenticeships: props?.completedApprenticeships || [],
      currentApprenticeship: props?.currentApprenticeship || undefined,
      savedActivityLoops: props?.savedActivityLoops || [],
      loopChangeTriggers: props?.loopChangeTriggers || [],
      triggerIndex: props?.triggerIndex || 0,
      autoPauseUnlocked: props?.autoPauseUnlocked || false,
      autoRestUnlocked: props?.autoRestUnlocked || false,
      pauseOnImpossibleFail: props?.pauseOnImpossibleFail || false,
      totalExhaustedDays: props?.totalExhaustedDays || 0,
      purifyGemsUnlocked: props?.purifyGemsUnlocked || false,
      lifeActivities: props?.lifeActivities || {},
      familySpecialty: props?.familySpecialty || null,
      miningCounter: props?.miningCounter || 0,
      huntingCounter: props?.huntingCounter || 0,
      fishingCounter: props?.fishingCounter || 0,
      tauntCounter: props?.tauntCounter || 0,
      recruitingCounter: props?.recruitingCounter || 0,
      petRecruitingCounter: props?.petRecruitingCounter || 0,
      coreCultivationCounter: props?.coreCultivationCounter || 0,
      pillMoldCounter: props?.pillMoldCounter || 0,
      pillBoxCounter: props?.pillBoxCounter || 0,
      pillPouchCounter: props?.pillPouchCounter || 0,
      researchWindCounter: props?.researchWindCounter || 0,
      beforeDeathPauseUsed: props?.beforeDeathPauseUsed || false,
      beggingDays: props?.beggingDays || 0,
      oddJobDays: props?.oddJobDays || 0,
      incomeMultiplier: props?.incomeMultiplier ?? 1,
      hiddenActivities: props?.hiddenActivities || [],
      forbiddenActivities: props?.forbiddenActivities || [],
      unpaidActivities: props?.unpaidActivities || [],
      activityOptionsUnlocked: props?.activityOptionsUnlocked || false,
      openPortals: props?.openPortals || [],
      hideLockedActivities: props?.hideLockedActivities || false,
      ignoreRequirements: props?.ignoreRequirements || {},
    };
  }

  private getLocationsProperties(props: LocationProperties | undefined): LocationProperties {
    return {
      unlockedLocations: props?.unlockedLocations || [],
      notifiedLocations: props?.notifiedLocations || [],
      location: props?.location || LocationType.SmallTown,
      currentRealm: props?.currentRealm ?? Realm.MortalRealm,
      locationLocked: props?.locationLocked || false,
      distanceMultiplier: props?.distanceMultiplier || 1,
      forbiddenLocations: props?.forbiddenLocations || [],
    };
  }

  private getBattlesProperties(props: BattleProperties | undefined): BattleProperties {
    return {
      enemies: props?.enemies || [],
      currentEnemy: props?.currentEnemy || null,
      kills: props?.kills || 0,
      killsByLocation: props?.killsByLocation || {},
      killsByMonster: props?.killsByMonster || {},
      godSlayerKills: props?.godSlayerKills || 0,
      totalKills: props?.totalKills || 0,
      autoTroubleUnlocked: props?.autoTroubleUnlocked || false,
      yearlyMonsterDay: props?.yearlyMonsterDay || 0,
      extraMonsterCounter: props?.extraMonsterCounter || 0,
      highestDamageTaken: props?.highestDamageTaken || 0,
      highestDamageDealt: props?.highestDamageDealt || 0,
      godSlayersUnlocked: props?.godSlayersUnlocked || false,
      godSlayersEnabled: props?.godSlayersEnabled || false,
      totalEnemies: props?.totalEnemies || 0,
      battleMessageDismissed: props?.battleMessageDismissed || false,
      techniques: props?.techniques || [
        {
          name: 'Basic Strike',
          description: 'A very simple strike that even the weakest mortal could perform.',
          ticksRequired: 10,
          ticks: 0,
          baseDamage: 1,
          unlocked: true,
          attribute: 'strength',
          staminaCost: 1,
        },
        {
          // don't mess with the index on this
          name: RIGHT_HAND_TECHNIQUE,
          description: 'A strike from the weapon in your right hand.',
          ticksRequired: 6,
          ticks: 0,
          baseDamage: 2,
          unlocked: false,
          attribute: 'strength',
          staminaCost: 10,
        },
        {
          // don't mess with the index on this
          name: LEFT_HAND_TECHNIQUE,
          description: 'A strike from the weapon in your left hand.',
          ticksRequired: 8,
          ticks: 0,
          baseDamage: 2,
          unlocked: false,
          attribute: 'strength',
          staminaCost: 10,
        },
      ],
      techniqueLibrary: props?.techniqueLibrary || [],
      techniqueDevelopmentCounter: props?.techniqueDevelopmentCounter || 0,
      maxFamilyTechniques: props?.maxFamilyTechniques || 0,
      statusEffects: props?.statusEffects || [],
      potionCooldown: props?.potionCooldown || 20,
      potionThreshold: props?.potionThreshold || 50,
      foodCooldown: props?.foodCooldown || 60,
      foodThresholdStatusType: props?.foodThresholdStatusType || 'health',
      foodThreshold: props?.foodThreshold || 50,
      activeFormation: props?.activeFormation || '',
      formationCooldown: props?.formationCooldown || 0,
      formationDuration: props?.formationDuration || 0,
      formationPower: props?.formationPower || 0,
      battlesUnlocked: props?.battlesUnlocked || false,
      pouchPotionsUsed: props?.pouchPotionsUsed || 0,
      pouchFoodUsed: props?.pouchFoodUsed || 0,
      timesFled: props?.timesFled || 0,
      discoveredTechniquePrefixes: props?.discoveredTechniquePrefixes || [],
      blockedTechniquePrefixes: props?.blockedTechniquePrefixes || [],
      hiddenTechniquePrefixes: props?.hiddenTechniquePrefixes || ['Expensive'],
      discoveredTechniqueEffects: props?.discoveredTechniqueEffects || [],
      blockedTechniqueEffects: props?.blockedTechniqueEffects || [],
      dicoveredTechniqueAttributes: props?.dicoveredTechniqueAttributes || [],
      blockedTechniqueAttributes: props?.blockedTechniqueAttributes || [],
      voidSkipCounter: props?.voidSkipCounter || 0,
      pauseOnBattle: props?.pauseOnBattle || false,
      maximumTechniqueQiUsage: props?.maximumTechniqueQiUsage || 1000,
      qiAttacksUnlocked: props?.qiAttacksUnlocked || false,
      skipKillCountReset: props?.skipKillCountReset || false,
      eradicatedMonsterTypes: props?.eradicatedMonsterTypes || [],
      uneradicableMonsterTypes: props?.uneradicableMonsterTypes || [],
      instakillEnabled: props?.instakillEnabled || false,
      techniqueDisassemblyUnlocked: props?.techniqueDisassemblyUnlocked || false,
    };
  }

  private getFollowersProperties(props: FollowersProperties | undefined): FollowersProperties {
    return {
      followersUnlocked: props?.followersUnlocked || false,
      followers: props?.followers || [],
      autoDismissUnlocked: props?.autoDismissUnlocked || false,
      maxFollowerByType: props?.maxFollowerByType || {},
      maxPetsByType: props?.maxPetsByType || {},
      savedFollowerAssignments: props?.savedFollowerAssignments || [],
      savedPetAssignments: props?.savedPetAssignments || [],
      followerTriggers: props?.followerTriggers || [],
      petTriggers: props?.petTriggers || [],
      followerTriggerIndex: props?.followerTriggerIndex || 0,
      petTriggerIndex: props?.petTriggerIndex || 0,
      sortField: props?.sortField || 'Job',
      sortAscending: props?.sortAscending ?? true,
      totalRecruited: props?.totalRecruited || 0,
      totalDied: props?.totalDied || 0,
      totalDismissed: props?.totalDismissed || 0,
      highestLevel: props?.highestLevel || 0,
      stashedFollowers: props?.stashedFollowers || [],
      stashedPets: props?.stashedPets || [],
      unlockedHiddenJobs: props?.unlockedHiddenJobs || [],
      autoReplaceUnlocked: props?.autoReplaceUnlocked || false,
      petsBoosted: props?.petsBoosted || false,
      onlyWantedFollowers: props?.onlyWantedFollowers || false,
      pets: props?.pets || [],
      leftoverWork: props?.leftoverWork || {},
      followerTrainingIndex: props?.followerTrainingIndex || 0,
      petTrainingIndex: props?.petTrainingIndex || 0,
      maxFollowerLevel: props?.maxFollowerLevel || 100,
      maxPetLevel: props?.maxPetLevel || 100,
      sectName: props?.sectName || 'Verdant Waters Sect',
      hq: props?.hq || HQType.GatheringField,
      hqInputs: props?.hqInputs || [],
      hqUnlocked: props?.hqUnlocked || false,
      giftRecipientCounter: props?.giftRecipientCounter || 0,
      followersRecruited: props?.followersRecruited || 0,
      leftoverHQCostGemValue: props?.leftoverHQCostGemValue || 0,
      disabledJobs: props?.disabledJobs || [],
      forbiddenJobs: props?.forbiddenJobs || [],
      forbiddenSlots: props?.forbiddenSlots || [],
      huntingBonus: props?.huntingBonus || false,
      noHumans: props?.noHumans || false,
      menagerieUnlocked: props?.menagerieUnlocked || false,
      menagerie: props?.menagerie || {
        energyPerDay: 1e6,
        maxPetIncrease: 1,
        maxLevelIncrease: 1,
        experiencePerDay: 1,
      },
    };
  }

  private getLogsProperties(props: LogProperties | undefined): LogProperties {
    return {
      logTopics: props?.logTopics || [],
      storyLog: props?.storyLog || [],
      startingStoryLogEntries: props?.startingStoryLogEntries || [],
    };
  }

  private getMainLoopProperties(props: MainLoopProperties | undefined): MainLoopProperties {
    return {
      unlockFastSpeed: props?.unlockFastSpeed || false,
      unlockFasterSpeed: props?.unlockFasterSpeed || false,
      unlockFastestSpeed: props?.unlockFastestSpeed || false,
      unlockAgeSpeed: props?.unlockAgeSpeed || false,
      unlockPlaytimeSpeed: props?.unlockPlaytimeSpeed || false,
      lastTime: props?.lastTime || new Date().getTime(),
      tickDivider: props?.tickDivider || 0,
      offlineDivider: props?.offlineDivider || 10,
      pause: props?.pause || false,
      bankedTicks: props?.bankedTicks || 0,
      totalTicks: props?.totalTicks || 0,
      useBankedTicks: props?.useBankedTicks ?? true,
      scientificNotation: props?.scientificNotation || false,
      playMusic: props?.playMusic || false,
      timeUnlocked: props?.timeUnlocked || false,
      daysSinceLongTick: props?.daysSinceLongTick || 0,
      daysSinceYearOrLongTick: props?.daysSinceYearOrLongTick || 0,
      audioTrack: props?.audioTrack || 0,
      audioVolume: props?.audioVolume || 0.2,
      hyperSpeed: props?.hyperSpeed || 1,
    };
  }

  private getImpossibleTasksProperties(props: ImpossibleTaskProperties | undefined): ImpossibleTaskProperties {
    return {
      taskProgress: props?.taskProgress || [
        {
          progress: 0,
          complete: false,
        },
        {
          progress: 0,
          complete: false,
        },
        {
          progress: 0,
          complete: false,
        },
        {
          progress: 0,
          complete: false,
        },
        {
          progress: 0,
          complete: false,
        },
        {
          progress: 0,
          complete: false,
        },
        {
          progress: 0,
          complete: false,
        },
        {
          progress: 0,
          complete: false,
        },
        {
          progress: 0,
          complete: false,
        },
      ],
      impossibleTasksUnlocked: props?.impossibleTasksUnlocked || false,
      activeTaskIndex: props?.activeTaskIndex || 0,
    };
  }

  private getPantheonProperties(props: PantheonProperties | undefined): PantheonProperties {
    return {
      pantheons: props?.pantheons || [],
      identityResets: props?.identityResets || 0,
    };
  }

  private getContemplationProperties(props: ContemplationProperties | undefined): ContemplationProperties {
    return {
      contemplationStarted: props?.contemplationStarted || false,
      conceptProgress: props?.conceptProgress || {},
      discoveredConcepts: props?.discoveredConcepts || [],
      currentConcept: props?.currentConcept || '',
    };
  }

  private getHellProperties(props: HellProperties | undefined): HellProperties {
    return {
      inHell: props?.inHell || false,
      hellUnlocked: props?.hellUnlocked || false,
      completedHellTasks: props?.completedHellTasks || [],
      completedHellBosses: props?.completedHellBosses || [],
      mountainSteps: props?.mountainSteps || 0,
      animalsHealed: props?.animalsHealed || 0,
      boulderHeight: props?.boulderHeight || 0,
      daysFasted: props?.daysFasted || 0,
      swimDepth: props?.swimDepth || 0,
      exitFound: props?.exitFound || false,
      soulsEscaped: props?.soulsEscaped || 0,
      relicsReturned: props?.relicsReturned || 0,
      timesCrushed: props?.timesCrushed || 0,
      contractsExamined: props?.contractsExamined || 0,
      atonedKills: props?.atonedKills || 0,
      fasterHellMoney: props?.fasterHellMoney || false,
      burnedMoney: props?.burnedMoney || 0,
    };
  }

  private getCharacterProperties(props: CharacterProperties | undefined): CharacterProperties {
    return {
      attributes: {
        strength: {
          value: props?.attributes?.strength?.value || 1,
          lifeStartValue: props?.attributes?.strength?.lifeStartValue || 1,
          aptitude: props?.attributes?.strength?.aptitude || 1,
          aptitudeMult: props?.attributes?.strength?.aptitudeMult || 1,
        },
        toughness: {
          value: props?.attributes?.toughness?.value || 1,
          lifeStartValue: props?.attributes?.toughness?.lifeStartValue || 1,
          aptitude: props?.attributes?.toughness?.aptitude || 1,
          aptitudeMult: props?.attributes?.toughness?.aptitudeMult || 1,
        },
        speed: {
          value: props?.attributes?.speed?.value || 1,
          lifeStartValue: props?.attributes?.speed?.lifeStartValue || 1,
          aptitude: props?.attributes?.speed?.aptitude || 1,
          aptitudeMult: props?.attributes?.speed?.aptitudeMult || 1,
        },
        intelligence: {
          value: props?.attributes?.intelligence?.value || 1,
          lifeStartValue: props?.attributes?.intelligence?.lifeStartValue || 1,
          aptitude: props?.attributes?.intelligence?.aptitude || 1,
          aptitudeMult: props?.attributes?.intelligence?.aptitudeMult || 1,
        },
        charisma: {
          value: props?.attributes?.charisma?.value || 1,
          lifeStartValue: props?.attributes?.charisma?.lifeStartValue || 1,
          aptitude: props?.attributes?.charisma?.aptitude || 1,
          aptitudeMult: props?.attributes?.charisma?.aptitudeMult || 1,
        },
        spirituality: {
          value: props?.attributes?.spirituality?.value || 0,
          lifeStartValue: props?.attributes?.spirituality?.lifeStartValue || 0,
          aptitude: props?.attributes?.spirituality?.aptitude || 1,
          aptitudeMult: props?.attributes?.spirituality?.aptitudeMult || 1,
        },
        wisdom: {
          value: props?.attributes?.wisdom?.value || 0,
          lifeStartValue: props?.attributes?.wisdom?.lifeStartValue || 0,
          aptitude: props?.attributes?.wisdom?.aptitude || 1,
          aptitudeMult: props?.attributes?.wisdom?.aptitudeMult || 1,
        },
        justice: {
          value: props?.attributes?.justice?.value || 0,
          lifeStartValue: props?.attributes?.justice?.lifeStartValue || 0,
          aptitude: props?.attributes?.justice?.aptitude || 1,
          aptitudeMult: props?.attributes?.justice?.aptitudeMult || 1,
        },
        mercy: {
          value: props?.attributes?.mercy?.value || 0,
          lifeStartValue: props?.attributes?.mercy?.lifeStartValue || 0,
          aptitude: props?.attributes?.mercy?.aptitude || 1,
          aptitudeMult: props?.attributes?.mercy?.aptitudeMult || 1,
        },
        wrath: {
          value: props?.attributes?.wrath?.value || 0,
          lifeStartValue: props?.attributes?.wrath?.lifeStartValue || 0,
          aptitude: props?.attributes?.wrath?.aptitude || 1,
          aptitudeMult: props?.attributes?.wrath?.aptitudeMult || 1,
        },
        presence: {
          value: props?.attributes?.presence?.value || 0,
          lifeStartValue: props?.attributes?.presence?.lifeStartValue || 0,
          aptitude: props?.attributes?.presence?.aptitude || 1,
          aptitudeMult: props?.attributes?.presence?.aptitudeMult || 1,
        },
        earthLore: {
          value: props?.attributes?.earthLore?.value || 0,
          lifeStartValue: props?.attributes?.earthLore?.lifeStartValue || 0,
          aptitude: props?.attributes?.earthLore?.aptitude || 1,
          aptitudeMult: props?.attributes?.earthLore?.aptitudeMult || 1,
        },
        metalLore: {
          value: props?.attributes?.metalLore?.value || 0,
          lifeStartValue: props?.attributes?.metalLore?.lifeStartValue || 0,
          aptitude: props?.attributes?.metalLore?.aptitude || 1,
          aptitudeMult: props?.attributes?.metalLore?.aptitudeMult || 1,
        },
        woodLore: {
          value: props?.attributes?.woodLore?.value || 0,
          lifeStartValue: props?.attributes?.woodLore?.lifeStartValue || 0,
          aptitude: props?.attributes?.woodLore?.aptitude || 1,
          aptitudeMult: props?.attributes?.woodLore?.aptitudeMult || 1,
        },
        waterLore: {
          value: props?.attributes?.waterLore?.value || 0,
          lifeStartValue: props?.attributes?.waterLore?.lifeStartValue || 0,
          aptitude: props?.attributes?.waterLore?.aptitude || 1,
          aptitudeMult: props?.attributes?.waterLore?.aptitudeMult || 1,
        },
        fireLore: {
          value: props?.attributes?.fireLore?.value || 0,
          lifeStartValue: props?.attributes?.fireLore?.lifeStartValue || 0,
          aptitude: props?.attributes?.fireLore?.aptitude || 1,
          aptitudeMult: props?.attributes?.fireLore?.aptitudeMult || 1,
        },
        combatMastery: {
          value: props?.attributes?.combatMastery?.value || 0,
          lifeStartValue: props?.attributes?.combatMastery?.lifeStartValue || 0,
          aptitude: props?.attributes?.combatMastery?.aptitude || 1,
          aptitudeMult: props?.attributes?.combatMastery?.aptitudeMult || 1,
        },
        magicMastery: {
          value: props?.attributes?.magicMastery?.value || 0,
          lifeStartValue: props?.attributes?.magicMastery?.lifeStartValue || 0,
          aptitude: props?.attributes?.magicMastery?.aptitude || 1,
          aptitudeMult: props?.attributes?.magicMastery?.aptitudeMult || 1,
        },
        animalHandling: {
          value: props?.attributes?.animalHandling?.value || 0,
          lifeStartValue: props?.attributes?.animalHandling?.lifeStartValue || 0,
          aptitude: props?.attributes?.animalHandling?.aptitude || 1,
          aptitudeMult: props?.attributes?.animalHandling?.aptitudeMult || 1,
        },
        performance: {
          value: props?.attributes?.performance?.value || 0,
          lifeStartValue: props?.attributes?.performance?.lifeStartValue || 0,
          aptitude: props?.attributes?.performance?.aptitude || 1,
          aptitudeMult: props?.attributes?.performance?.aptitudeMult || 1,
        },
        smithing: {
          value: props?.attributes?.smithing?.value || 0,
          lifeStartValue: props?.attributes?.smithing?.lifeStartValue || 0,
          aptitude: props?.attributes?.smithing?.aptitude || 1,
          aptitudeMult: props?.attributes?.smithing?.aptitudeMult || 1,
        },
        alchemy: {
          value: props?.attributes?.alchemy?.value || 0,
          lifeStartValue: props?.attributes?.alchemy?.lifeStartValue || 0,
          aptitude: props?.attributes?.alchemy?.aptitude || 1,
          aptitudeMult: props?.attributes?.alchemy?.aptitudeMult || 1,
        },
        woodwork: {
          value: props?.attributes?.woodwork?.value || 0,
          lifeStartValue: props?.attributes?.woodwork?.lifeStartValue || 0,
          aptitude: props?.attributes?.woodwork?.aptitude || 1,
          aptitudeMult: props?.attributes?.woodwork?.aptitudeMult || 1,
        },
        leatherwork: {
          value: props?.attributes?.leatherwork?.value || 0,
          lifeStartValue: props?.attributes?.leatherwork?.lifeStartValue || 0,
          aptitude: props?.attributes?.leatherwork?.aptitude || 1,
          aptitudeMult: props?.attributes?.leatherwork?.aptitudeMult || 1,
        },
        formationMastery: {
          value: props?.attributes?.formationMastery?.value || 0,
          lifeStartValue: props?.attributes?.formationMastery?.lifeStartValue || 0,
          aptitude: props?.attributes?.formationMastery?.aptitude || 1,
          aptitudeMult: props?.attributes?.formationMastery?.aptitudeMult || 1,
        },
        cooking: {
          value: props?.attributes?.cooking?.value || 0,
          lifeStartValue: props?.attributes?.cooking?.lifeStartValue || 0,
          aptitude: props?.attributes?.cooking?.aptitude || 1,
          aptitudeMult: props?.attributes?.cooking?.aptitudeMult || 1,
        },
        haggling: {
          value: props?.attributes?.haggling?.value || 0,
          lifeStartValue: props?.attributes?.haggling?.lifeStartValue || 0,
          aptitude: props?.attributes?.haggling?.aptitude || 1,
          aptitudeMult: props?.attributes?.haggling?.aptitudeMult || 1,
        },
        metalFist: {
          value: props?.attributes?.metalFist?.value || 0,
          lifeStartValue: props?.attributes?.metalFist?.lifeStartValue || 0,
          aptitude: props?.attributes?.metalFist?.aptitude || 1,
          aptitudeMult: props?.attributes?.metalFist?.aptitudeMult || 1,
        },
      },
      status: {
        health: {
          description: 'Physical well-being. Take too much damage and you will die.',
          value: props?.status.health.value || 100,
          displayValue: signal<number>(props?.status.health.value || 100),
          max: props?.status.health.max || 100,
          displayMax: signal<number>(props?.status.health.value || 100),
          battleTickRecovery: props?.status.health.battleTickRecovery || 0,
        },
        stamina: {
          description:
            'Physical energy to accomplish tasks. Most activities use stamina, and if you let yourself run down you could get sick and have to stay in bed for a few days.',
          value: props?.status.stamina.value || 100,
          displayValue: signal<number>(props?.status.stamina.value || 100),
          max: props?.status.stamina.max || 100,
          displayMax: signal<number>(props?.status.stamina.value || 100),
          battleTickRecovery: props?.status.stamina.battleTickRecovery || 1,
        },
        qi: {
          description: 'Magical energy required for mysterious spiritual activities.',
          value: props?.status?.qi?.value || 0,
          displayValue: signal<number>(props?.status.qi?.value || 0),
          max: props?.status?.qi?.max || 0,
          displayMax: signal<number>(props?.status.qi?.value || 0),
          battleTickRecovery: props?.status?.qi?.battleTickRecovery || 0,
        },
        nutrition: {
          description:
            'Eating is essential to life. You will automatically eat whatever food you have available when you are hungry. If you run out of food, you will automatically spend some money on cheap scraps each day.',
          value: props?.status?.nutrition?.value || 30,
          displayValue: signal<number>(props?.status.nutrition?.value || 30),
          max: props?.status?.nutrition?.max || 30,
          displayMax: signal<number>(props?.status.nutrition?.value || 30),
          battleTickRecovery: props?.status?.nutrition?.battleTickRecovery || 0,
        },
      },
      vaultMaxMoneyBonus: props?.vaultMaxMoneyBonus || 1,
      bankerMaxMoneyBonus: props?.bankerMaxMoneyBonus || 1,
      money: props?.money || 0,
      stashedMoney: props?.stashedMoney || 0,
      hellMoney: props?.hellMoney || 0,
      equipment: {
        head: props?.equipment.head || null,
        feet: props?.equipment.feet || null,
        body: props?.equipment.body || null,
        legs: props?.equipment.legs || null,
        leftHand: props?.equipment.leftHand || null,
        rightHand: props?.equipment.rightHand || null,
      },
      stashedEquipment: {
        head: props?.stashedEquipment.head || null,
        feet: props?.stashedEquipment.feet || null,
        body: props?.stashedEquipment.body || null,
        legs: props?.stashedEquipment.legs || null,
        leftHand: props?.stashedEquipment.leftHand || null,
        rightHand: props?.stashedEquipment.rightHand || null,
      },
      itemPouches: props?.itemPouches || [],
      age: props?.age || INITIAL_AGE,
      baseLifespan: props?.baseLifespan || 30 * 365,
      foodLifespan: props?.foodLifespan || 0,
      alchemyLifespan: props?.alchemyLifespan || 0,
      statLifespan: props?.statLifespan || 0,
      spiritualityLifespan: props?.spiritualityLifespan || 0,
      magicLifespan: props?.magicLifespan || 0,
      hygieneLifespan: props?.hygieneLifespan || 0,
      attributeScalingLimit: props?.attributeScalingLimit || 10,
      attributeSoftCap: props?.attributeSoftCap || 100000,
      aptitudeGainDivider: props?.aptitudeGainDivider || 5 * Math.pow(1.5, 9),
      condenseSoulCoreCost: props?.condenseSoulCoreCost || 10,
      reinforceMeridiansCost: props?.reinforceMeridiansCost || 1000,
      bloodlineRank: props?.bloodlineRank || 0,
      qiUnlocked: props?.qiUnlocked || false,
      qiCompressionLevel: props?.qiCompressionLevel || 0,
      totalLives: props?.totalLives || 1,
      healthBonusFood: props?.healthBonusFood || 0,
      healthBonusBath: props?.healthBonusBath || 0,
      healthBonusMagic: props?.healthBonusMagic || 0,
      healthBonusSoul: props?.healthBonusSoul || 0,
      healthBonusDivine: props?.healthBonusDivine || 0,
      empowermentPillsTaken: props?.empowermentPillsTaken || 0,
      empowermentMax: props?.empowermentMax || 99,
      immortal: props?.immortal || false,
      god: props?.god || false,
      easyMode: props?.easyMode || false,
      highestMoney: props?.highestMoney || 0,
      highestAge: props?.highestAge || 0,
      highestHealth: props?.highestHealth || 0,
      highestStamina: props?.highestStamina || 0,
      highestQi: props?.highestQi || 0,
      highestAttributeValues: props?.highestAttributeValues || {},
      yinYangBoosted: props?.yinYangBoosted || false,
      yin: props?.yin || 1,
      yang: props?.yang || 1,
      righteousWrathUnlocked: props?.righteousWrathUnlocked || false,
      bonusMuscles: props?.bonusMuscles || false,
      bonusBrains: props?.bonusBrains || false,
      bonusHealth: props?.bonusHealth || false,
      showLifeSummary: props?.showLifeSummary ?? true,
      showTips: props?.showTips || false,
      showUpdateAnimations: props?.showUpdateAnimations ?? true,
      startingStaminaBoost: props?.startingStaminaBoost || false,
      keepPouchItems: props?.keepPouchItems || false,
      energy: props?.energy || {},
      staminaCap: props?.staminaCap || 1000000,
      inSeclusion: props?.inSeclusion || false,
      daysInSeclusion: props?.daysInSeclusion || 0,
      seclusionEnabled: props?.seclusionEnabled || false,
      healthBonusPets: props?.healthBonusPets || 1,
      defenseBonusPets: props?.defenseBonusPets || 1,
      healthBonusFoodCap: props?.healthBonusFoodCap || 19000,
      shapeshiftingUnlocked: props?.shapeshiftingUnlocked || false,
      availableForms: props?.availableForms || [FORM_HUMAN],
      currentForm: props?.currentForm || FORM_HUMAN,
    };
  }

  getLayoutExport(): string {
    const layoutData = {
      layout: this.layout() ?? [],
      lockPanels: this.lockPanels,
    };
    return JSON.stringify(layoutData);
  }

  getGameExport(): string {
    const hiddenPanels = [];
    for (const panel of this.panels) {
      if (panel.hidden) {
        hiddenPanels.push(panel.id);
      }
    }
    const gameState: GameState = {
      achievements: this.achievementService.getProperties(),
      impossibleTasks: this.impossibleTaskService.getProperties(),
      hell: this.hellService.getProperties(),
      character: this.characterService.getProperties(),
      inventory: this.inventoryService.getProperties(),
      home: this.homeService.getProperties(),
      farm: this.farmService.getProperties(),
      locations: this.locationService.getProperties(),
      activities: this.activityService.getProperties(),
      battles: this.battleService.getProperties(),
      followers: this.followersService.getProperties(),
      logs: this.logService.getProperties(),
      contemplations: this.contemplationService.getProperties(),
      pantheons: this.pantheonService.getProperties(),
      mainLoop: this.mainLoopService.getProperties(),
      darkMode: this.isDarkMode,
      gameStartTimestamp: this.gameStartTimestamp,
      saveInterval: this.saveInterval || 300,
      easyModeEver: this.easyModeEver,
      lockPanels: this.lockPanels,
      layout: this.layout() ?? [],
      layoutCustomizations: this.layoutCustomizations() ?? [],
      savedLayouts: this.savedLayouts,
      creditsClicked: this.creditsClicked,
      supportClicked: this.supportClicked,
      divineGameState: this.divineGameState,
      avatarChallenge: this.avatarChallenge,
      completedAvatarChallenges: this.completedAvatarChallenges,
      hiddenPanels: hiddenPanels,
    };
    let gameStateString = JSON.stringify(gameState);
    gameStateString = 'ii2' + btoa(encodeURIComponent(gameStateString));
    return gameStateString;
  }

  hardReset(): void {
    this.hardResetting = true;
    window.localStorage.removeItem(LOCAL_STORAGE_GAME_STATE_KEY + this.getDeploymentFlavor());
    const gameStateSerialized = window.localStorage.getItem(LOCAL_STORAGE_GAME_STATE_KEY + this.getDeploymentFlavor());
    if (gameStateSerialized) {
      console.error("Game state didn't clear");
    }
    setTimeout(() => (window.window.location.href = window.location.href), 500);
  }

  rebirth(): void {
    this.characterService.forceRebirth = true;
    this.mainLoopService.togglePause(true);
    this.mainLoopService.tick();
  }

  avatarRebirth(avatarType: string) {
    if (
      confirm(
        'If you continue through this portal you will be reborn again as a mortal with drastic limitations until you achieve the goal of the avatar challenge. Are you sure you want to proceed?'
      )
    ) {
      const value = prompt(
        'If you\'re really sure, type "REBIRTH" to proceed through the portal and return to mortal infancy.'
      );
      if (value?.toLowerCase() === 'rebirth') {
        this.divineGameState = ''; // just to make sure we're not nesting gamestates
        const divineGameStateString = this.getGameExport();
        // create a fresh game state
        const newGameState = this.validateGameState({});
        newGameState.divineGameState = divineGameStateString;

        // preserve selected properties

        newGameState.achievements.unlockedAchievements = this.achievementService.getProperties().unlockedAchievements;
        newGameState.achievements.disabledAchievements.push('A Sect of Your Own');
        newGameState.achievements.disabledAchievements.push('First Disciple');
        newGameState.achievements.disabledAchievements.push("You're a wizard now.");
        newGameState.achievements.disabledAchievements.push("Grandma's Stick");
        newGameState.achievements.disabledAchievements.push('Maternal Love');
        newGameState.achievements.disabledAchievements.push('Paternal Pride');
        newGameState.achievements.disabledAchievements.push("Grandpa's Old Tent");
        newGameState.achievements.disabledAchievements.push('Real Housewives of Immortality');
        newGameState.achievements.disabledAchievements.push('Ascension');
        newGameState.achievements.disabledAchievements.push('Eternal Nation');
        newGameState.achievements.disabledAchievements.push('Bigger on the Inside');
        newGameState.achievements.disabledAchievements.push('Storage Ring');
        newGameState.achievements.disabledAchievements.push('Unity of Spirit, Mind, and Body');
        newGameState.achievements.disabledAchievements.push('Animal Friend');
        newGameState.achievements.disabledAchievements.push('Preserved Ingredients');
        newGameState.achievements.disabledAchievements.push('Almost Eating Like an Immortal');
        newGameState.achievements.disabledAchievements.push('Sweeter Still');
        newGameState.achievements.disabledAchievements.push('What a Strange Vine');

        newGameState.contemplations = this.contemplationService.getProperties();

        newGameState.mainLoop = this.mainLoopService.getProperties();

        newGameState.impossibleTasks = this.impossibleTaskService.getProperties();

        newGameState.battles.autoTroubleUnlocked = this.battleService.autoTroubleUnlocked;
        newGameState.battles.skipKillCountReset = true;
        const blockedPrefixes: string[] = [];
        const blockedEffects: string[] = [];
        const blockedAttributes: string[] = [];
        const discoveredPrefixes: string[] = [];
        const discoveredEffects: string[] = [];
        const discoveredAttributes: string[] = [];
        const hiddenPrefixes: string[] = [];

        for (const prefix of this.battleService.techniquePrefixAdjectiveList) {
          if (!prefix.allowed) {
            blockedPrefixes.push(prefix.value);
          }
          if (prefix.discovered) {
            discoveredPrefixes.push(prefix.value);
          }
          if (prefix.hidden) {
            hiddenPrefixes.push(prefix.value);
          }
        }
        for (const prefix of this.battleService.techniqueEffectsList) {
          if (!prefix.allowed) {
            blockedEffects.push(prefix.value);
          }
          if (prefix.discovered) {
            discoveredEffects.push(prefix.value);
          }
        }
        for (const prefix of this.battleService.techniqueAttributeList) {
          if (!prefix.allowed) {
            blockedAttributes.push(prefix.value);
          }
          if (prefix.discovered) {
            discoveredAttributes.push(prefix.value);
          }
        }
        newGameState.battles.blockedTechniquePrefixes = blockedPrefixes;
        newGameState.battles.blockedTechniqueEffects = blockedEffects;
        newGameState.battles.blockedTechniqueAttributes = blockedAttributes;
        newGameState.battles.discoveredTechniquePrefixes = discoveredPrefixes;
        newGameState.battles.discoveredTechniqueEffects = discoveredEffects;
        newGameState.battles.dicoveredTechniqueAttributes = discoveredAttributes;
        newGameState.battles.hiddenTechniquePrefixes = hiddenPrefixes;

        newGameState.followers.autoDismissUnlocked = this.followersService.autoDismissUnlocked;

        newGameState.activities.autoPauseUnlocked = this.activityService.autoPauseUnlocked;
        newGameState.activities.autoRestUnlocked = this.activityService.autoRestUnlocked;
        newGameState.activities.autoRestart = this.activityService.autoRestart;
        newGameState.activities.pauseOnDeath = this.activityService.pauseOnDeath;
        newGameState.activities.pauseBeforeDeath = this.activityService.pauseBeforeDeath;

        newGameState.home.thugPause = this.homeService.thugPause;

        newGameState.inventory.maxFoodPerDay = this.inventoryService.maxFoodPerDay;
        newGameState.inventory.autoPillUnlocked = this.inventoryService.autoPillUnlocked;
        newGameState.inventory.herbalUnderstanding = this.inventoryService.herbalUnderstanding;
        newGameState.inventory.autoWeaponMergeUnlocked = this.inventoryService.autoWeaponMergeUnlocked;
        newGameState.inventory.autoArmorMergeUnlocked = this.inventoryService.autoArmorMergeUnlocked;
        newGameState.inventory.autoWeaponMergeEnabled = this.inventoryService.autoWeaponMergeEnabled;
        newGameState.inventory.autoArmorMergeEnabled = this.inventoryService.autoArmorMergeEnabled;
        newGameState.inventory.useSpiritGemUnlocked = this.inventoryService.useSpiritGemUnlocked;
        newGameState.inventory.autoSellOldHerbs = this.inventoryService.autoSellOldHerbs;
        newGameState.inventory.autoSellOldWood = this.inventoryService.autoSellOldWood;
        newGameState.inventory.autoSellOldOre = this.inventoryService.autoSellOldOre;
        newGameState.inventory.autoSellOldHides = this.inventoryService.autoSellOldHides;
        newGameState.inventory.autoequipBestWeapon = this.inventoryService.autoequipBestWeapon;
        newGameState.inventory.autoequipBestArmor = this.inventoryService.autoequipBestArmor;
        newGameState.inventory.autoSellOldGemsUnlocked = this.inventoryService.autoSellOldGemsUnlocked;
        newGameState.inventory.autoReloadCraftInputsUnlocked = this.inventoryService.autoReloadCraftInputsUnlocked;
        newGameState.inventory.autoReloadCraftInputs = this.inventoryService.autoReloadCraftInputs;
        newGameState.inventory.autoSellUnlocked = this.inventoryService.autoSellUnlocked();
        newGameState.inventory.autoEatUnlocked = this.inventoryService.autoEatUnlocked();
        newGameState.inventory.autoUseUnlocked = this.inventoryService.autoUseUnlocked();
        newGameState.inventory.autoBalanceUnlocked = this.inventoryService.autoBalanceUnlocked();

        newGameState.hell.completedHellTasks = this.hellService.completedHellTasks;

        newGameState.darkMode = this.isDarkMode;
        newGameState.gameStartTimestamp = this.gameStartTimestamp;
        newGameState.saveInterval = this.saveInterval || 300;
        newGameState.easyModeEver = this.easyModeEver;
        newGameState.lockPanels = this.lockPanels;
        newGameState.creditsClicked = this.creditsClicked;
        newGameState.supportClicked = this.supportClicked;

        newGameState.layout = this.layout() ?? [];
        newGameState.savedLayouts = this.savedLayouts;

        if (avatarType === AVATAR_BLOODTHIRSTY_BRAWLER) {
          newGameState.character.attributes.combatMastery.value = 1;
          newGameState.character.attributes.metalFist.value = 1;
          newGameState.inventory.noWeapons = true;
        } else if (avatarType === AVATAR_DRUG_IMMUNE) {
          newGameState.inventory.noDrugs = true;
          newGameState.battles.uneradicableMonsterTypes.push('rat');
        } else if (avatarType === AVATAR_TREE_LOVER) {
          newGameState.activities.forbiddenActivities.push(ActivityType.ChopWood);
          newGameState.followers.forbiddenJobs.push('lumberjack');
          newGameState.followers.forbiddenSlots.push('leftHand');
          newGameState.battles.uneradicableMonsterTypes.push('leshy');
          newGameState.home.infusableSlots = ['head', 'body', 'legs', 'feet', 'rightHand'];
          newGameState.inventory.treeLover = true;
          newGameState.battles.uneradicableMonsterTypes.push('rat');
        } else if (avatarType === AVATAR_DARK_FEARING) {
          newGameState.activities.forbiddenActivities.push(ActivityType.Mining);
          newGameState.followers.forbiddenJobs.push('miner');
          newGameState.followers.forbiddenJobs.push('coalDigger');
          newGameState.followers.forbiddenSlots.push('rightHand');
          newGameState.locations.forbiddenLocations.push(LocationType.Mine);
          newGameState.battles.uneradicableMonsterTypes.push('rat');
          newGameState.battles.uneradicableMonsterTypes.push('golem');
          newGameState.battles.uneradicableMonsterTypes.push('sphinx');
          newGameState.battles.uneradicableMonsterTypes.push('doomworm');
          newGameState.battles.uneradicableMonsterTypes.push('titan');
          newGameState.battles.uneradicableMonsterTypes.push('magmaGolem');
          newGameState.home.infusableSlots = ['head', 'body', 'legs', 'feet', 'leftHand'];
        } else if (avatarType === AVATAR_SWORD_SAINT) {
          newGameState.inventory.noArmor = true;
          newGameState.battles.uneradicableMonsterTypes.push('rat');
          newGameState.impossibleTasks.taskProgress[ImpossibleTaskType.OvercomeDeath].progress = 0;
          newGameState.impossibleTasks.taskProgress[ImpossibleTaskType.OvercomeDeath].complete = false;
        } else if (avatarType === AVATAR_WANDERER) {
          newGameState.home.homeValue = HomeType.None;
          newGameState.home.workstations.push(this.homeService.wandererPackWorkstation);
          newGameState.battles.uneradicableMonsterTypes.push('rat');
          newGameState.impossibleTasks.taskProgress[ImpossibleTaskType.OvercomeDeath].progress = 0;
          newGameState.impossibleTasks.taskProgress[ImpossibleTaskType.OvercomeDeath].complete = false;
        } else if (avatarType === AVATAR_ALL_NATURAL) {
          newGameState.inventory.noArmor = true;
          newGameState.followers.forbiddenSlots.push('leftHand');
          newGameState.followers.forbiddenSlots.push('rightHand');
          newGameState.activities.forbiddenActivities.push(ActivityType.Blacksmithing);
          newGameState.activities.forbiddenActivities.push(ActivityType.Woodworking);
          newGameState.activities.forbiddenActivities.push(ActivityType.Leatherworking);
          newGameState.activities.forbiddenActivities.push(ActivityType.Merchant);
          newGameState.activities.unpaidActivities.push(ActivityType.Alchemy);
          newGameState.activities.unpaidActivities.push(ActivityType.FormationCreation);
          newGameState.activities.unpaidActivities.push(ActivityType.Cooking);
          newGameState.activities.ignoreRequirements[ActivityType.FormationCreation] = [
            'smithing',
            'cooking',
            'woodwork',
            'leatherwork',
          ];
          newGameState.battles.uneradicableMonsterTypes.push('rat');
          newGameState.impossibleTasks.taskProgress[ImpossibleTaskType.OvercomeDeath].progress = 0;
          newGameState.impossibleTasks.taskProgress[ImpossibleTaskType.OvercomeDeath].complete = false;
          newGameState.home.berzerkRefinementUnlocked = true;
          newGameState.home.unlockedWorkstations.push(WORKSTATION_TRAINING_CHAMBER);
          newGameState.contemplations.discoveredConcepts.push(CONCEPT_NATURE);
          newGameState.character.seclusionEnabled = true;
          newGameState.character.attributes.combatMastery.value = 1;
          newGameState.character.attributes.metalFist.value = 1;
          newGameState.followers.unlockedHiddenJobs.push(FOLLOWER_TYPE_TECHNIQUE_MASTER);
        } else if (avatarType === AVATAR_BEAST_MASTER) {
          newGameState.activities.unpaidActivities.push(ActivityType.Alchemy);
          newGameState.activities.unpaidActivities.push(ActivityType.Blacksmithing);
          newGameState.activities.unpaidActivities.push(ActivityType.Leatherworking);
          newGameState.activities.unpaidActivities.push(ActivityType.Woodworking);
          newGameState.activities.unpaidActivities.push(ActivityType.FormationCreation);
          newGameState.activities.unpaidActivities.push(ActivityType.Cooking);
          newGameState.activities.forbiddenActivities.push(ActivityType.Begging);
          newGameState.activities.forbiddenActivities.push(ActivityType.Recruiting);
          newGameState.activities.forbiddenActivities.push(ActivityType.TrainingFollowers);
          newGameState.activities.completedApprenticeships.push(ActivityType.Alchemy);
          newGameState.activities.completedApprenticeships.push(ActivityType.Blacksmithing);
          newGameState.activities.completedApprenticeships.push(ActivityType.Leatherworking);
          newGameState.activities.completedApprenticeships.push(ActivityType.Woodworking);
          newGameState.activities.completedApprenticeships.push(ActivityType.FormationCreation);
          newGameState.battles.uneradicableMonsterTypes.push('rat');
          newGameState.impossibleTasks.taskProgress[ImpossibleTaskType.OvercomeDeath].progress = 0;
          newGameState.impossibleTasks.taskProgress[ImpossibleTaskType.OvercomeDeath].complete = false;
          newGameState.followers.noHumans = true;
          newGameState.followers.followersUnlocked = true;
          newGameState.followers.unlockedHiddenJobs.push('elephant');
          newGameState.followers.unlockedHiddenJobs.push('turtle');
          newGameState.followers.unlockedHiddenJobs.push('gorilla');
          newGameState.followers.unlockedHiddenJobs.push('rhinoceros');
          newGameState.followers.unlockedHiddenJobs.push('panda');
          newGameState.followers.unlockedHiddenJobs.push('owl');
          newGameState.followers.unlockedHiddenJobs.push('falcon');
          newGameState.character.seclusionEnabled = true;
        } else if (avatarType === AVATAR_ASCETIC) {
          newGameState.home.homeValue = HomeType.None;
          newGameState.inventory.noItems = true;
          newGameState.battles.uneradicableMonsterTypes.push('rat');
          newGameState.impossibleTasks.taskProgress[ImpossibleTaskType.OvercomeDeath].progress = 0;
          newGameState.impossibleTasks.taskProgress[ImpossibleTaskType.OvercomeDeath].complete = false;
          newGameState.character.seclusionEnabled = true;
        }

        newGameState.avatarChallenge = avatarType;

        this.mainLoopService.importing = true;
        let gameStateString = JSON.stringify(newGameState);
        gameStateString = 'ii2' + btoa(encodeURIComponent(gameStateString));
        this.importGame(gameStateString);
        this.savetoLocalStorage();
        this.avatarChallenge = AVATAR_STATE_LOADING;
        // refresh the page
        setTimeout(() => {
          window.location.reload();
        }, 10);
      }
    }
  }

  returnToGodhood() {
    const attributes = this.characterService.attributes;
    const attributeValues: Partial<{ [key in AttributeType]: number }> = {};
    for (const keystring in attributes) {
      const key = keystring as AttributeType;
      attributeValues[key] = attributes[key].value;
    }
    const conceptValues: { [key: string]: number } = {};
    for (const concept of this.contemplationService.concepts) {
      conceptValues[concept.name] = concept.progress;
    }
    const avatarChallenge = this.avatarChallenge;

    this.importGame(this.divineGameState);

    this.pantheonService.identityResets++;

    // add any attribute gains
    for (const keystring in attributes) {
      const key = keystring as AttributeType;
      this.characterService.attributes[key].value += attributeValues[key] || 0;
    }
    // take the better of pre-avater values vs any concepts gained
    for (const concept of this.contemplationService.concepts) {
      if (concept.progress < conceptValues[concept.name]) {
        concept.progress = conceptValues[concept.name];
      }
    }

    if (avatarChallenge === AVATAR_BLOODTHIRSTY_BRAWLER) {
      this.homeService.lifestealRefinementUnlocked = true;
    } else if (avatarChallenge === AVATAR_DRUG_IMMUNE) {
      this.inventoryService.drugMultiplier = 100;
    } else if (avatarChallenge === AVATAR_TREE_LOVER) {
      this.inventoryService.treeLover = true;
    } else if (avatarChallenge === AVATAR_DARK_FEARING) {
      this.inventoryService.darkMetal = true;
    } else if (avatarChallenge === AVATAR_SWORD_SAINT) {
      this.inventoryService.armorAvatarBonus = true;
    } else if (avatarChallenge === AVATAR_WANDERER) {
      this.homeService.godHomesUnlocked = true;
    } else if (avatarChallenge === AVATAR_ALL_NATURAL) {
      this.homeService.berzerkRefinementUnlocked = true;
      this.contemplationService.discoverConcept(CONCEPT_NATURE);
    } else if (avatarChallenge === AVATAR_BEAST_MASTER) {
      this.followersService.unlockJob('elephant');
      this.followersService.unlockJob('turtle');
      this.followersService.unlockJob('gorilla');
      this.followersService.unlockJob('rhinoceros');
      this.followersService.unlockJob('panda');
      this.followersService.unlockJob('owl');
      this.followersService.unlockJob('falcon');
      this.followersService.menagerieUnlocked = true;
    } else if (avatarChallenge === AVATAR_ASCETIC) {
      this.contemplationService.discoverConcept(CONCEPT_FREEDOM);
      this.contemplationService.discoverConcept(CONCEPT_CONTENTMENT);
    }
    this.completedAvatarChallenges.push(avatarChallenge);
    this.savetoLocalStorage();
    this.avatarChallenge = AVATAR_STATE_LOADING;
    setTimeout(() => {
      window.location.reload();
    }, 10);
  }

  getDeploymentFlavor() {
    let href = window.location.href;
    if (href === 'http://localhost:4200/' || href.includes('devtunnels.ms')) {
      // development, use the standard save
      return '';
    } else if (href === 'https://immortalityidle.github.io/' || href === 'https://immortalityidle.github.io/old/') {
      // main game branch or old branch, use the standard save
      return '';
    } else if (href.includes('https://immortalityidle.github.io/')) {
      href = href.substring(0, href.length - 1); // trim the trailing slash
      return href.substring(href.lastIndexOf('/') + 1); //return the deployed branch so that the saves can be different for each branch
    }
    throw new Error('Hey, someone stole this game!'); // mess with whoever is hosting the game somewhere else and doesn't know enough javascript to fix this.
  }

  public joinTheGodsClick() {
    if (
      !confirm(
        'Are you sure you are ready for this? You will need to leave all your money and most of your followers and possessions behind as you leave this mortal realm.'
      )
    ) {
      return;
    }
    this.achievementService.triggerMemory(MEMORY_JOIN_THE_GODS, () => {
      this.hellService.enterTheHells();
    });
  }

  checkAvatarProgress() {
    if (this.avatarChallenge === '') {
      return;
    }
    this.avatarChallengeDisplay.set(this.avatarChallenge);
    if (this.avatarChallenge === AVATAR_BLOODTHIRSTY_BRAWLER) {
      this.avatarProgressDescription.set('Avatar Challenge Goal: Eradicate all enemies in the Mortal Realm');
      this.avatarChallengeProgressRequired.set(12);
      let eradicationCount = 0;
      for (const keyString in this.locationService.locationMap) {
        const key = keyString as LocationType;
        const entry = this.locationService.locationMap[key];
        if (entry.realm === Realm.MortalRealm && entry.eradicated) {
          eradicationCount++;
        }
      }
      this.avatarChallengeProgress.set(eradicationCount);
    } else if (this.avatarChallenge === AVATAR_DRUG_IMMUNE) {
      const targetAttributeValue = 2e17;
      this.avatarProgressDescription.set(
        'Avatar Challenge Goal: Raise basic attributes to ' + this.bigNumberPipe.transform(targetAttributeValue)
      );
      this.avatarChallengeProgressRequired.set(5);
      let valuesAtLevel = 0;
      const basicAttributes = ['strength', 'toughness', 'speed', 'intelligence', 'charisma'];
      for (const attribute of basicAttributes) {
        if (this.characterService.highestAttributes[attribute as AttributeType]() >= targetAttributeValue) {
          valuesAtLevel++;
        }
      }
      this.avatarChallengeProgress.set(valuesAtLevel);
    } else if (this.avatarChallenge === AVATAR_TREE_LOVER) {
      this.avatarProgressDescription.set('Avatar Challenge Goal: Wield a powerful wooden weapon.');
      this.avatarChallengeProgress.set(this.characterService.equipment.leftHand?.weaponStats?.baseDamage || 0);
      this.avatarChallengeProgressRequired.set(8e11);
    } else if (this.avatarChallenge === AVATAR_DARK_FEARING) {
      this.avatarProgressDescription.set('Avatar Challenge Goal: Wield a powerful metal weapon.');
      this.avatarChallengeProgress.set(this.characterService.equipment.rightHand?.weaponStats?.baseDamage || 0);
      this.avatarChallengeProgressRequired.set(8e11);
    } else if (
      this.avatarChallenge === AVATAR_SWORD_SAINT ||
      this.avatarChallenge === AVATAR_WANDERER ||
      this.avatarChallenge === AVATAR_ALL_NATURAL ||
      this.avatarChallenge === AVATAR_BEAST_MASTER ||
      this.avatarChallenge === AVATAR_ASCETIC
    ) {
      this.avatarProgressDescription.set('Avatar Challenge Goal: Defeat Death Itself.');
      this.avatarChallengeProgress.set(this.battleService.killsByMonster['death'] || 0);
      this.avatarChallengeProgressRequired.set(1);
    }
    this.avatarChallengeProgressPercent.set(
      (this.avatarChallengeProgress() / this.avatarChallengeProgressRequired()) * 100
    );
    if (this.avatarChallengeProgress() >= this.avatarChallengeProgressRequired()) {
      if (!this.activityService.ReturnToGodhoodPortal.unlocked) {
        this.mainLoopService.toast('A portal opens to return you to your divine state.');
      }
      this.activityService.ReturnToGodhoodPortal.unlocked = true;
    }
  }

  getPanel(panelId: string): Panel {
    for (const panel of this.panels) {
      if (panel.id === panelId) {
        return panel;
      }
    }
    return {
      id: 'undefinedPanel',
      name: '',
      icon: '',
      panelHelp: '',
      unlocked: false,
    };
  }

  saveLayout(layoutName: string) {
    const layoutEntry = this.savedLayouts.find(entry => entry.name === layoutName);
    if (layoutEntry) {
      layoutEntry.layout = JSON.parse(JSON.stringify(this.layout()));
    } else {
      this.savedLayouts.push({
        name: layoutName,
        layout: JSON.parse(JSON.stringify(this.layout())),
        layoutCustomizations: JSON.parse(JSON.stringify(this.layoutCustomizations())),
      });
    }
  }

  removeLayout(layoutName: string) {
    const index = this.savedLayouts.findIndex(entry => entry.name === layoutName);
    if (index !== -1) {
      this.savedLayouts.splice(index, 1);
    }
  }

  loadLayout(layoutName: string) {
    const layoutEntry = this.savedLayouts.find(entry => entry.name === layoutName);
    if (layoutEntry) {
      this.layout.set(layoutEntry.layout);
      this.layoutCustomizations.set(layoutEntry.layoutCustomizations);
    }
  }

  changeCustomLabel(panelIndex: number, newValue: string) {
    const layoutCustomizations = this.layoutCustomizations();
    layoutCustomizations[panelIndex].customName = newValue;
    this.layoutCustomizations.set(layoutCustomizations);
  }

  toggleCustomPanelAllowed(panelIndex: number, panelId: string) {
    const layoutCustomizations = this.layoutCustomizations();
    if (!layoutCustomizations[panelIndex].skipPanels) {
      layoutCustomizations[panelIndex].skipPanels = [];
    }
    const index = layoutCustomizations[panelIndex].skipPanels.indexOf(panelId);
    if (index === -1) {
      layoutCustomizations[panelIndex].skipPanels.push(panelId);
    } else {
      layoutCustomizations[panelIndex].skipPanels.splice(index, 1);
    }
    this.layoutCustomizations.set(layoutCustomizations);
  }

  resetCustomizations(panelIndex: number) {
    const layoutCustomizations = this.layoutCustomizations();
    layoutCustomizations[panelIndex] = {};
    this.layoutCustomizations.set(layoutCustomizations);
  }
}
