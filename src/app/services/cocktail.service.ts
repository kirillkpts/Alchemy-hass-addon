import { Injectable, signal, computed } from '@angular/core';
import cocktails from '../../../public/data/cocktails.json';
import { CocktailModel } from '../models/cocktail.model';
import { IngredientModel } from '../models/ingredient.model';

export interface IngredientGroup {
  key: string;
  label: string;
  ingredients: string[];
}

export interface BottleCatalogItem {
  id: string;
  name: string;
  displayName: string;
  type: string;
  enabled: boolean;
  aliases: string[];
  originalNames: string[];
  brand?: string;
  kind: 'generic' | 'brand' | 'custom';
}

export interface ImportCocktailPayload {
  url?: string;
  text?: string;
}

export interface IngredientSuggestion {
  original: string;
  suggested: string;
  canonicalId: string;
  confidence: 'high' | 'medium';
  reason: string;
}

export interface CatalogReviewItem {
  id: string;
  displayName: string;
  typeLabel: string;
  originals: string[];
  aliases: string[];
}

export interface CocktailAvailability {
  status: 'ready' | 'substitute' | 'missing' | 'incomplete';
  matchedCount: number;
  missingCount: number;
  substitutionCount: number;
  incompleteIngredients: number;
  missingIngredients: string[];
  substitutions: { required: string; substitute: string }[];
}

export interface IngredientCategory {
  key: string;
  label: string;
  order: number;
  substitute: boolean;
  easyBuy: boolean;
  patterns: string[];
}

export const INGREDIENT_CATEGORIES: IngredientCategory[] = [
  { key: 'rum', label: 'Ромы', order: 10, substitute: true, easyBuy: false, patterns: ['rum', 'rhum', 'ron', 'ром', 'рон', 'aguardiente', 'cachaça'] },
  { key: 'whiskey', label: 'Виски', order: 20, substitute: true, easyBuy: false, patterns: ['whiskey', 'whisky', 'bourbon', 'rye', 'scotch', 'lagavulin', 'виски', 'бурбон', 'скотч'] },
  { key: 'gin', label: 'Джины', order: 30, substitute: true, easyBuy: false, patterns: ['gin', 'джин'] },
  { key: 'vodka', label: 'Водки', order: 40, substitute: true, easyBuy: false, patterns: ['vodka', 'водка'] },
  { key: 'tequila', label: 'Текила и мескаль', order: 50, substitute: true, easyBuy: false, patterns: ['tequila', 'mezcal', 'текила', 'мескаль'] },
  { key: 'brandy', label: 'Бренди, коньяк и писко', order: 60, substitute: true, easyBuy: false, patterns: ['brandy', 'cognac', 'calvados', 'pisco', 'grappa', 'бренди', 'коньяк', 'писко', 'кальвадос', 'граппа'] },
  { key: 'vermouth-wine', label: 'Вермуты, вина и игристое', order: 70, substitute: false, easyBuy: false, patterns: ['vermouth', 'wine', 'sherry', 'champagne', 'prosecco', 'sparkling', 'port wine', 'lillet', 'вермут', 'вино', 'херес', 'шампанское', 'просекко'] },
  { key: 'liqueur', label: 'Ликёры и амаро', order: 80, substitute: false, easyBuy: false, patterns: ['liqueur', 'ликер', 'licor', 'amaretto', 'curacao', 'cointreau', 'marnier', 'chartreuse', 'bénédictine', 'bénédictine', 'drambuie', 'kahlúa', 'kahlua', 'campari', 'aperol', 'cynar', 'fernet', 'amaro', 'absinthe', 'pernod', 'maraschino', 'crème', 'крем де', 'falernum'] },
  { key: 'bitters', label: 'Биттеры', order: 90, substitute: false, easyBuy: false, patterns: ['bitters', 'angostura', 'peychaud'] },
  { key: 'mixers', label: 'Миксеры, соки и сиропы', order: 100, substitute: false, easyBuy: true, patterns: ['juice', 'сок', 'сироп', 'syrup', 'nectar', 'cola', 'кола', 'beer', 'ale', 'water', 'вода', 'лимонад', 'coffee', 'кофе', 'cream', 'сливки', 'sugar', 'сахар', 'honey', 'мед'] },
  { key: 'garnish', label: 'Украшения и прочее', order: 110, substitute: false, easyBuy: true, patterns: [] },
];

interface CanonicalIngredient {
  id: string;
  displayName: string;
  type: string;
  aliases: string[];
  kind?: 'generic' | 'brand';
  brand?: string;
}

const CANONICAL_INGREDIENTS: CanonicalIngredient[] = [
  { id: 'rum', displayName: 'Ром', type: 'rum', aliases: ['rum', 'rhum', 'ron', 'ром', 'рон'] },
  { id: 'white-rum', displayName: 'Белый ром', type: 'rum', aliases: ['white rum', 'light rum', 'silver rum', 'белый ром', 'светлый ром', 'белый кубинец рон'] },
  { id: 'dark-rum', displayName: 'Темный ром', type: 'rum', aliases: ['dark rum', 'black rum', 'blackstrap rum', 'темный ром', 'темный рон'] },
  { id: 'aged-rum', displayName: 'Выдержанный ром', type: 'rum', aliases: ['aged rum', 'amber rum', 'gold rum', 'amber jamaican rum', 'выдержанный ром', 'золотой ром', 'янтарный ром'] },
  { id: 'jamaican-rum', displayName: 'Ямайский ром', type: 'rum', aliases: ['jamaican rum', 'ямайский ром', 'ямайский рон'] },
  { id: 'cachaca', displayName: 'Кашаса', type: 'rum', aliases: ['cachaca', 'cachaça', 'кашаса'] },
  { id: 'gin', displayName: 'Джин', type: 'gin', aliases: ['gin', 'джин', 'london dry gin', 'dry gin'] },
  { id: 'vodka', displayName: 'Водка', type: 'vodka', aliases: ['vodka', 'водка'] },
  { id: 'tequila', displayName: 'Текила', type: 'tequila', aliases: ['tequila', 'текила'] },
  { id: 'mezcal', displayName: 'Мескаль', type: 'tequila', aliases: ['mezcal', 'мескаль'] },
  { id: 'cognac', displayName: 'Коньяк', type: 'brandy', aliases: ['cognac', 'коньяк'] },
  { id: 'brandy', displayName: 'Бренди', type: 'brandy', aliases: ['brandy', 'бренди'] },
  { id: 'pisco', displayName: 'Писко', type: 'brandy', aliases: ['pisco', 'писко'] },
  { id: 'whiskey', displayName: 'Виски', type: 'whiskey', aliases: ['whiskey', 'whisky', 'bourbon', 'rye whiskey', 'scotch', 'виски', 'бурбон', 'скотч'] },
  { id: 'campari', displayName: 'Campari', type: 'liqueur', kind: 'brand', brand: 'Campari', aliases: ['campari', 'bitter campari', 'кампари', 'биттер кампари'] },
  { id: 'aperol', displayName: 'Aperol', type: 'liqueur', kind: 'brand', brand: 'Aperol', aliases: ['aperol', 'апероль'] },
  { id: 'cointreau', displayName: 'Cointreau', type: 'liqueur', kind: 'brand', brand: 'Cointreau', aliases: ['cointreau', 'куантро', 'triple sec', 'трипл сек', 'orange liqueur', 'апельсиновый ликер'] },
  { id: 'amaretto', displayName: 'Amaretto', type: 'liqueur', kind: 'brand', aliases: ['amaretto', 'амаретто'] },
  { id: 'maraschino-liqueur', displayName: 'Ликер мараскино', type: 'liqueur', aliases: ['maraschino', 'maraschino liqueur', 'ликер мараскино', 'мараскино'] },
  { id: 'vermouth-sweet-red', displayName: 'Сладкий красный вермут', type: 'vermouth-wine', aliases: ['sweet red vermouth', 'sweet vermouth', 'red vermouth', 'rosso vermouth', 'сладкий красный вермут', 'красный вермут'] },
  { id: 'vermouth-dry', displayName: 'Сухой вермут', type: 'vermouth-wine', aliases: ['dry vermouth', 'сухой вермут'] },
  { id: 'prosecco', displayName: 'Просекко', type: 'vermouth-wine', aliases: ['prosecco', 'просекко'] },
  { id: 'champagne', displayName: 'Шампанское', type: 'vermouth-wine', aliases: ['champagne', 'sparkling wine', 'шампанское', 'игристое вино'] },
  { id: 'angostura-bitters', displayName: 'Ангостура', type: 'bitters', kind: 'brand', brand: 'Angostura', aliases: ['angostura', 'angostura bitters', 'ангостура', 'биттер ангостура'] },
  { id: 'peychauds-bitters', displayName: "Peychaud's Bitters", type: 'bitters', kind: 'brand', brand: "Peychaud's", aliases: ['peychaud', "peychaud's bitters", 'peychauds bitters'] },
  { id: 'lemon-juice', displayName: 'Лимонный сок', type: 'mixers', aliases: ['lemon juice', 'fresh lemon juice', 'freshly squeezed lemon juice', 'лимонный сок', 'свежий лимонный сок', 'свежевыжатый лимонный сок'] },
  { id: 'lime-juice', displayName: 'Лаймовый сок', type: 'mixers', aliases: ['lime juice', 'fresh lime juice', 'freshly squeezed lime juice', 'лаймовый сок', 'сок лайма', 'свежевыжатый сок лайма'] },
  { id: 'orange-juice', displayName: 'Апельсиновый сок', type: 'mixers', aliases: ['orange juice', 'апельсиновый сок'] },
  { id: 'grapefruit-juice', displayName: 'Грейпфрутовый сок', type: 'mixers', aliases: ['grapefruit juice', 'грейпфрутовый сок'] },
  { id: 'simple-syrup', displayName: 'Сахарный сироп', type: 'mixers', aliases: ['simple syrup', 'sugar syrup', 'сахарный сироп', 'простой сироп'] },
  { id: 'honey-syrup', displayName: 'Медовый сироп', type: 'mixers', aliases: ['honey syrup', 'медовый сироп', 'сироп меда'] },
  { id: 'grenadine', displayName: 'Гренадин', type: 'mixers', aliases: ['grenadine', 'гренадин'] },
  { id: 'soda-water', displayName: 'Содовая', type: 'mixers', aliases: ['soda water', 'club soda', 'sparkling water', 'содовая', 'газированная вода'] },
  { id: 'cola', displayName: 'Кола', type: 'mixers', aliases: ['cola', 'coca cola', 'кока-кола', 'кола'] },
  { id: 'cream', displayName: 'Сливки', type: 'mixers', aliases: ['cream', 'fresh cream', 'heavy cream', 'сливки', 'свежие сливки'] },
  { id: 'egg-white', displayName: 'Яичный белок', type: 'mixers', aliases: ['egg white', 'яичный белок', 'белок яйца'] },
  { id: 'mint', displayName: 'Мята', type: 'garnish', aliases: ['mint', 'mint leaves', 'мята', 'листья мяты'] },
  { id: 'ice', displayName: 'Лед', type: 'garnish', aliases: ['ice', 'лед', 'кубики льда'] },
  { id: 'lemon', displayName: 'Лимон', type: 'garnish', aliases: ['lemon', 'лимон'] },
  { id: 'lime', displayName: 'Лайм', type: 'garnish', aliases: ['lime', 'лайм'] },
  { id: 'orange', displayName: 'Апельсин', type: 'garnish', aliases: ['orange', 'апельсин'] },
  { id: 'cherry', displayName: 'Коктейльная вишня', type: 'garnish', aliases: ['maraschino cherry', 'cocktail cherry', 'вишня мараскино', 'коктейльная вишня'] },
];

@Injectable({
  providedIn: 'root',
})
export class CocktailService {
  private readonly cocktailsData = signal<CocktailModel[]>(this.normalizeCocktails(cocktails as unknown[]));
  private readonly cocktailsErrorData = signal<string | undefined>(undefined);
  private readonly cocktailsSavingData = signal(false);
  private readonly barInventoryData = signal<Set<string>>(new Set<string>());
  private readonly barInventoryErrorData = signal<string | undefined>(undefined);
  private readonly barInventorySavingData = signal(false);
  private readonly bottleCatalogData = signal<BottleCatalogItem[]>([]);
  private readonly bottleCatalogErrorData = signal<string | undefined>(undefined);
  private readonly bottleCatalogSavingData = signal(false);
  private readonly favoritesErrorData = signal<string | undefined>(undefined);
  private readonly favoritesSavingData = signal(false);
  private bottleCatalogLoaded = false;
  private bottleCatalogLoadPromise?: Promise<void>;
  private barInventoryLoaded = false;
  private barInventoryLoadPromise?: Promise<void>;
  private favoritesLoaded = false;
  private favoritesLoadPromise?: Promise<void>;
  private barInventoryWriteQueue: Promise<void> = Promise.resolve();
  private barInventoryWriteRevision = 0;
  private barInventoryPendingWrites = 0;
  private bottleCatalogWriteQueue: Promise<void> = Promise.resolve();
  private bottleCatalogWriteRevision = 0;
  private bottleCatalogPendingWrites = 0;
  private favoritesWriteQueue: Promise<void> = Promise.resolve();
  private favoritesWriteRevision = 0;
  private favoritesPendingWrites = 0;

  // Performance caches
  private catalogMatchCache = new Map<string, { item: BottleCatalogItem; score: number } | undefined>();
  private ingredientCategoryCache = new Map<string, IngredientCategory>();
  private inventoryMatchCache = new Map<string, { matched: boolean; substitute?: string }>();
  private lastCatalogVersion = 0;

  cocktails = this.cocktailsData.asReadonly();
  cocktailsError = computed(() => this.cocktailsErrorData());
  cocktailsSaving = computed(() => this.cocktailsSavingData());
  barInventory = computed(() => this.barInventoryData());
  barInventoryError = computed(() => this.barInventoryErrorData());
  barInventorySaving = computed(() => this.barInventorySavingData());
  bottleCatalog = computed(() => this.bottleCatalogData());
  bottleCatalogError = computed(() => this.bottleCatalogErrorData());
  bottleCatalogSaving = computed(() => this.bottleCatalogSavingData());
  favoritesError = computed(() => this.favoritesErrorData());
  favoritesSaving = computed(() => this.favoritesSavingData());
  bottleTypeOptions = INGREDIENT_CATEGORIES.map(category => ({
    key: category.key,
    label: category.label,
  }));

  uniqueSpirits = computed(() => {
    const spirits = this.cocktailsData().map(x => x.base).filter(x => !!x);
    return [...new Set(spirits)].sort();
  });

  async loadCocktails(): Promise<void> {
    try {
      this.cocktailsErrorData.set(undefined);
      const response = await fetch('api/cocktails', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Cocktails load failed: ${response.status}`);
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Cocktails load returned non-JSON response');
      }

      const data = await response.json() as { cocktails?: unknown };
      if (Array.isArray(data.cocktails)) {
        this.cocktailsData.set(this.normalizeCocktails(data.cocktails));
      }
    } catch {
      this.cocktailsData.set(this.normalizeCocktails(cocktails as unknown[]));
      this.cocktailsErrorData.set('Не удалось загрузить пользовательские коктейли с сервера.');
    }
  }

  async saveCocktail(cocktail: CocktailModel, imageDataUrl?: string): Promise<CocktailModel> {
    this.cocktailsSavingData.set(true);
    this.cocktailsErrorData.set(undefined);

    try {
      const response = await fetch('api/cocktails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ cocktail, imageDataUrl }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || `Cocktail save failed: ${response.status}`);
      }

      const data = await response.json() as { cocktail?: unknown };
      const saved = this.normalizeCocktail(data.cocktail);
      if (!saved) throw new Error('Cocktail save returned invalid payload');

      this.cocktailsData.update(items => [...items, saved].sort((a, b) => a.title.localeCompare(b.title, 'ru')));
      return saved;
    } catch (error) {
      this.cocktailsErrorData.set(error instanceof Error ? error.message : 'Не удалось сохранить коктейль.');
      throw error;
    } finally {
      this.cocktailsSavingData.set(false);
    }
  }

  async updateCocktail(cocktail: CocktailModel, imageDataUrl?: string): Promise<CocktailModel> {
    this.cocktailsSavingData.set(true);
    this.cocktailsErrorData.set(undefined);

    try {
      const response = await fetch(`api/cocktails/${encodeURIComponent(cocktail.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ cocktail, imageDataUrl }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || `Cocktail update failed: ${response.status}`);
      }

      const data = await response.json() as { cocktail?: unknown };
      const saved = this.normalizeCocktail(data.cocktail);
      if (!saved) throw new Error('Cocktail update returned invalid payload');

      this.cocktailsData.update(items => {
        const next = items.map(item => item.id === saved.id ? saved : item);
        if (!next.some(item => item.id === saved.id)) next.push(saved);
        return next.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
      });
      return saved;
    } catch (error) {
      this.cocktailsErrorData.set(error instanceof Error ? error.message : 'Не удалось обновить коктейль.');
      throw error;
    } finally {
      this.cocktailsSavingData.set(false);
    }
  }

  async importCocktail(payload: ImportCocktailPayload, useAi: boolean): Promise<{ cocktail: CocktailModel; imageDataUrl?: string }> {
    const response = await fetch(useAi ? 'api/import/ai' : 'api/import/manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Не удалось разобрать рецепт.');
    }

    const data = await response.json() as { cocktail?: unknown; imageDataUrl?: string };
    const cocktail = this.normalizeCocktail(data.cocktail);
    if (!cocktail) throw new Error('Импорт вернул некорректный черновик.');
    return { cocktail, imageDataUrl: data.imageDataUrl };
  }

  imageUrl(img: string | undefined): string {
    if (!img) return 'logo.png';
    if (/^(https?:|data:|\/)/i.test(img)) return img;
    if (img.startsWith('api/')) return img;
    return `imgs/${img}`;
  }

  allIngredients = computed(() => {
    const all = new Set<string>();
    this.cocktailsData().forEach(cocktail => {
      cocktail.ingredients.forEach(ing => {
        all.add(ing.name);
      });
    });
    return [...all].sort();
  });

  availableIngredients = computed(() => this.bottleCatalog()
    .filter(item => item.enabled)
    .map(item => item.displayName)
    .sort((a, b) => a.localeCompare(b, 'ru')));

  groupedIngredients = computed(() => this.groupIngredients(this.availableIngredients()));

  private savedCocktailsData = signal<Set<string>>(this.loadSavedCocktails());

  savedCocktails = computed(() => this.savedCocktailsData());

  async loadBottleCatalog(force = false): Promise<void> {
    if (!force && this.bottleCatalogLoaded) return;
    if (!force && this.bottleCatalogLoadPromise) return this.bottleCatalogLoadPromise;

    this.bottleCatalogLoadPromise = this.loadBottleCatalogFromServer();
    try {
      await this.bottleCatalogLoadPromise;
    } finally {
      this.bottleCatalogLoadPromise = undefined;
    }
  }

  async loadFavorites(force = false): Promise<void> {
    if (!force && this.favoritesLoaded) return;
    if (!force && this.favoritesLoadPromise) return this.favoritesLoadPromise;

    this.favoritesLoadPromise = this.loadFavoritesFromServer();
    try {
      await this.favoritesLoadPromise;
    } finally {
      this.favoritesLoadPromise = undefined;
    }
  }

  private async loadFavoritesFromServer(): Promise<void> {
    try {
      this.favoritesErrorData.set(undefined);
      const response = await fetch('api/favorites', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Favorites load failed: ${response.status}`);
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Favorites load returned non-JSON response');
      }

      const data = await response.json() as { favorites?: unknown };
      const serverFavorites = new Set(
        Array.isArray(data.favorites)
          ? data.favorites.filter((item): item is string => typeof item === 'string' && !!item.trim())
          : [],
      );
      const localFavorites = new Set(this.savedCocktailsData());
      const migrationKey = 'alchemy-favorites-synced';

      if (localStorage.getItem(migrationKey) !== '1' && localFavorites.size > 0) {
        const merged = new Set([...serverFavorites, ...localFavorites]);
        this.setLocalFavorites(merged);
        await this.enqueueFavoritesWrite(merged);
        localStorage.setItem(migrationKey, '1');
      } else {
        this.setLocalFavorites(serverFavorites);
        localStorage.setItem(migrationKey, '1');
      }
    } catch {
      this.favoritesErrorData.set('Не удалось синхронизировать избранные рецепты. Оставляем локальный список.');
    } finally {
      this.favoritesLoaded = true;
    }
  }

  private async loadBottleCatalogFromServer(): Promise<void> {
    try {
      this.bottleCatalogErrorData.set(undefined);
      const response = await fetch('api/bottles', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Bottle catalog load failed: ${response.status}`);
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Bottle catalog load returned non-JSON response');
      }

      const data = await response.json() as { bottles?: unknown };
      const loaded = Array.isArray(data.bottles)
        ? this.normalizeBottleCatalog(data.bottles)
        : this.createDefaultBottleCatalog();

      this.bottleCatalogData.set(loaded);
      // Invalidate caches on load
      this.catalogMatchCache.clear();
      this.ingredientCategoryCache.clear();
      this.inventoryMatchCache.clear();
      this.lastCatalogVersion++;
    } catch {
      this.bottleCatalogData.set(this.createDefaultBottleCatalog());
      this.bottleCatalogErrorData.set('Не удалось загрузить каталог бутылок с сервера.');
    } finally {
      this.bottleCatalogLoaded = true;
    }
  }

  async loadBarInventory(force = false): Promise<void> {
    if (!force && this.barInventoryLoaded) return;
    if (!force && this.barInventoryLoadPromise) return this.barInventoryLoadPromise;

    this.barInventoryLoadPromise = this.loadBarInventoryFromServer();
    try {
      await this.barInventoryLoadPromise;
    } finally {
      this.barInventoryLoadPromise = undefined;
    }
  }

  private async loadBarInventoryFromServer(): Promise<void> {
    try {
      this.barInventoryErrorData.set(undefined);
      const response = await fetch('api/bar', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Bar inventory load failed: ${response.status}`);
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Bar inventory load returned non-JSON response');
      }

      const data = await response.json() as { ingredients?: unknown };
      if (!Array.isArray(data.ingredients)) return;

      const ingredients = data.ingredients
        .filter((item): item is string => typeof item === 'string' && !!item.trim())
        .map(item => this.resolveInventoryName(item))
        .filter(Boolean);

      this.barInventoryData.set(new Set(ingredients));
    } catch {
      this.barInventoryData.set(new Set<string>());
      this.barInventoryErrorData.set('Не удалось загрузить инвентарь с сервера.');
    } finally {
      this.barInventoryLoaded = true;
    }
  }

  async setBarInventory(ingredients: string[]): Promise<void> {
    const next = [...new Set(ingredients
      .filter(item => typeof item === 'string' && !!item.trim())
      .map(item => this.resolveInventoryName(item))
      .filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
    const previous = new Set(this.barInventoryData());

    this.barInventoryData.set(new Set(next));
    this.barInventoryLoaded = true;
    this.barInventoryErrorData.set(undefined);
    this.barInventorySavingData.set(true);
    const revision = ++this.barInventoryWriteRevision;
    this.barInventoryPendingWrites++;

    const request = this.barInventoryWriteQueue.then(async () => {
      const response = await fetch('api/bar', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ingredients: next }),
      });
      if (!response.ok) throw new Error(`Bar inventory save failed: ${response.status}`);
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Bar inventory save returned non-JSON response');
      }
    });
    this.barInventoryWriteQueue = request.then(() => undefined, () => undefined);

    try {
      await request;
      if (revision === this.barInventoryWriteRevision) {
        this.barInventoryErrorData.set(undefined);
      }
    } catch {
      if (revision === this.barInventoryWriteRevision) {
        const current = this.barInventoryData();
        const stillCurrent = current.size === next.length && next.every(item => current.has(item));
        if (stillCurrent) this.barInventoryData.set(previous);
        this.barInventoryErrorData.set('Не удалось сохранить на сервере. Проверьте, что add-on запущен с новым API.');
      }
    } finally {
      this.barInventoryPendingWrites--;
      if (this.barInventoryPendingWrites === 0) this.barInventorySavingData.set(false);
    }
  }

  async setBottleCatalog(bottles: BottleCatalogItem[]): Promise<void> {
    const next = this.normalizeBottleCatalog(bottles);
    const previousCatalog = this.bottleCatalogData();
    const previousInventory = new Set(this.barInventoryData());

    this.bottleCatalogData.set(next);
    this.bottleCatalogLoaded = true;
    this.bottleCatalogErrorData.set(undefined);
    this.bottleCatalogSavingData.set(true);

    // Invalidate caches on catalog change
    this.catalogMatchCache.clear();
    this.ingredientCategoryCache.clear();
    this.inventoryMatchCache.clear();
    this.lastCatalogVersion++;

    const cleanedInventory = [...this.barInventoryData()]
      .map(item => this.resolveInventoryName(item))
      .filter(Boolean);
    this.barInventoryData.set(new Set(cleanedInventory));
    const inventoryChanged = previousInventory.size !== cleanedInventory.length
      || [...previousInventory].some(item => !cleanedInventory.includes(item));
    const revision = ++this.bottleCatalogWriteRevision;
    this.bottleCatalogPendingWrites++;

    const request = this.bottleCatalogWriteQueue.then(async () => {
      const response = await fetch('api/bottles', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ bottles: next }),
      });
      if (!response.ok) throw new Error(`Bottle catalog save failed: ${response.status}`);
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Bottle catalog save returned non-JSON response');
      }

      if (inventoryChanged) await this.setBarInventory(cleanedInventory);
    });
    this.bottleCatalogWriteQueue = request.then(() => undefined, () => undefined);

    try {
      await request;
      if (revision === this.bottleCatalogWriteRevision) this.bottleCatalogErrorData.set(undefined);
    } catch {
      if (revision === this.bottleCatalogWriteRevision) {
        this.bottleCatalogData.set(previousCatalog);
        this.barInventoryData.set(previousInventory);
        this.bottleCatalogErrorData.set('Не удалось сохранить каталог бутылок на сервере.');
      }
    } finally {
      this.bottleCatalogPendingWrites--;
      if (this.bottleCatalogPendingWrites === 0) this.bottleCatalogSavingData.set(false);
    }
  }

  async ensureIngredientInCatalog(ingredient: string): Promise<string> {
    const name = ingredient.trim();
    if (!name) return name;

    const existing = this.findBottleCatalogItem(name);
    if (existing?.enabled) return existing.displayName;

    const next = existing
      ? this.bottleCatalog().map(item => item.id === existing.id ? { ...item, enabled: true } : item)
      : [
        ...this.bottleCatalog(),
        this.createCatalogItem(name, true),
      ];

    await this.setBottleCatalog(next);
    return existing?.displayName || this.createCatalogItem(name, true).displayName;
  }

  async addIngredientToInventory(ingredient: string): Promise<void> {
    const name = await this.ensureIngredientInCatalog(ingredient);
    if (!name) return;
    await this.setBarInventory([...this.barInventoryData(), name]);
  }

  getIngredientCategory(ingredient: string): IngredientCategory {
    const key = ingredient.toLowerCase();
    const cached = this.ingredientCategoryCache.get(key);
    if (cached) return cached;

    const catalogItem = this.findBottleCatalogItem(ingredient);
    let result: IngredientCategory;
    
    if (catalogItem) {
      result = INGREDIENT_CATEGORIES.find(category => category.key === catalogItem.type) || INGREDIENT_CATEGORIES[INGREDIENT_CATEGORIES.length - 1];
    } else {
      const normalized = this.foldIngredient(ingredient);
      result = INGREDIENT_CATEGORIES.find(category =>
        category.patterns.some(pattern => this.matchesCategoryPattern(normalized, pattern))
      ) || INGREDIENT_CATEGORIES[INGREDIENT_CATEGORIES.length - 1];
    }

    this.ingredientCategoryCache.set(key, result);
    return result;
  }

  getSubstituteFamily(ingredient: string): string | undefined {
    const category = this.getIngredientCategory(ingredient);
    return category.substitute ? category.key : undefined;
  }

  isEasyBuyIngredient(ingredient: string): boolean {
    return this.getIngredientCategory(ingredient).easyBuy;
  }

  groupIngredients(ingredients: string[]): IngredientGroup[] {
    const byGroup = new Map<string, IngredientGroup>();

    for (const ingredient of ingredients) {
      const category = this.getIngredientCategory(ingredient);
      const group = byGroup.get(category.key) || {
        key: category.key,
        label: category.label,
        ingredients: [],
      };

      group.ingredients.push(ingredient);
      byGroup.set(category.key, group);
    }

    return [...byGroup.values()]
      .map(group => ({
        ...group,
        ingredients: group.ingredients.sort((a, b) => a.localeCompare(b, 'ru')),
      }))
      .sort((a, b) => {
        const aCategory = INGREDIENT_CATEGORIES.find(category => category.key === a.key);
        const bCategory = INGREDIENT_CATEGORIES.find(category => category.key === b.key);
        return (aCategory?.order || 999) - (bCategory?.order || 999);
      });
  }

  private normalizeCocktails(raw: unknown[]): CocktailModel[] {
    return raw
      .map(item => this.normalizeCocktail(item))
      .filter((item): item is CocktailModel => !!item)
      .sort((a, b) => a.title.localeCompare(b.title, 'ru'));
  }

  private normalizeCocktail(raw: unknown): CocktailModel | undefined {
    if (!raw || typeof raw !== 'object') return undefined;
    const source = raw as Partial<CocktailModel>;
    const title = typeof source.title === 'string' ? source.title.trim() : '';
    if (!title) return undefined;

    const rawIngredients = Array.isArray(source.ingredients) ? source.ingredients : [];
    const ingredients = rawIngredients
      .filter(item => item && typeof item === 'object' && typeof item.name === 'string')
      .map(item => ({
        name: item.name.trim(),
        amount: Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0,
        unit: typeof item.unit === 'string' ? item.unit.trim() : '',
      }))
      .filter(item => item.name);
    const declaredIncomplete = Number(source.incompleteIngredients);
    const incompleteIngredients = Math.max(
      Number.isFinite(declaredIncomplete) ? declaredIncomplete : 0,
      rawIngredients.length - ingredients.length,
    );

    return {
      id: typeof source.id === 'string' && source.id.trim()
        ? source.id.trim()
        : title.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '-').replace(/^-+|-+$/g, ''),
      title,
      description: typeof source.description === 'string' ? source.description.trim() : '',
      base: typeof source.base === 'string' ? source.base.trim() : '',
      ingredients,
      garnish: typeof source.garnish === 'string' ? source.garnish.trim() : '',
      steps: Array.isArray(source.steps)
        ? source.steps.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean)
        : [],
      img: typeof source.img === 'string' ? source.img.trim() : '',
      glass: typeof source.glass === 'string' ? source.glass.trim() : '',
      incompleteIngredients: incompleteIngredients || undefined,
      source: typeof source.source === 'string' ? source.source.trim() : undefined,
    };
  }

  getInventoryMatch(ingredient: string, inventory: Set<string>): { matched: boolean; substitute?: string } {
    // Create cache key from ingredient and inventory hash
    const inventoryKey = [...inventory].sort().join('|');
    const cacheKey = `${ingredient}::${inventoryKey}`;
    const cached = this.inventoryMatchCache.get(cacheKey);
    if (cached) return cached;

    const required = this.resolveCatalogItem(ingredient);
    const exact = [...inventory].find(item => {
      const available = this.resolveCatalogItem(item);
      return available.id === required.id || this.catalogItemsMatch(required, available);
    });

    let result: { matched: boolean; substitute?: string };
    if (exact) {
      result = { matched: true, substitute: exact === required.displayName ? undefined : exact };
    } else {
      const family = this.getSubstituteFamily(required.displayName);
      if (!family) {
        result = { matched: false };
      } else {
        const substitute = [...inventory].find(item => {
          const available = this.resolveCatalogItem(item);
          return available.id !== required.id && this.getSubstituteFamily(available.displayName) === family;
        });
        result = substitute ? { matched: true, substitute } : { matched: false };
      }
    }

    this.inventoryMatchCache.set(cacheKey, result);
    return result;
  }

  getCocktailAvailability(cocktail: CocktailModel, inventory = this.barInventoryData()): CocktailAvailability {
    let matchedCount = 0;
    const missingIngredients: string[] = [];
    const substitutions: { required: string; substitute: string }[] = [];

    for (const ingredient of cocktail.ingredients) {
      const match = this.getInventoryMatch(ingredient.name, inventory);
      if (!match.matched) {
        missingIngredients.push(ingredient.name);
      } else {
        matchedCount++;
        if (match.substitute) {
          substitutions.push({ required: ingredient.name, substitute: match.substitute });
        }
      }
    }

    return {
      status: cocktail.incompleteIngredients
        ? 'incomplete'
        : missingIngredients.length > 0
          ? 'missing'
          : substitutions.length > 0 ? 'substitute' : 'ready',
      matchedCount,
      missingCount: missingIngredients.length,
      substitutionCount: substitutions.length,
      incompleteIngredients: cocktail.incompleteIngredients || 0,
      missingIngredients,
      substitutions,
    };
  }

  getTodayCocktail(cocktails: CocktailModel[], inventory = this.barInventoryData()): CocktailModel | undefined {
    if (cocktails.length === 0) return undefined;

    const ready = cocktails.filter(cocktail => {
      const availability = this.getCocktailAvailability(cocktail, inventory);
      return availability.status !== 'missing'
        && availability.status !== 'incomplete'
        && availability.missingCount === 0;
    });
    const near = cocktails.filter(cocktail => {
      const availability = this.getCocktailAvailability(cocktail, inventory);
      return availability.status === 'missing'
        && availability.missingCount === 1
        && availability.missingIngredients.every(ingredient => this.isEasyBuyIngredient(ingredient));
    });
    const candidates = ready.length > 0 ? ready : near.length > 0 ? near : cocktails;
    const today = new Date().toISOString().slice(0, 10);
    let hash = 0;
    for (const character of today) hash = Math.imul(31, hash) + character.charCodeAt(0);
    return candidates[(hash >>> 0) % candidates.length];
  }

  getDisplayIngredientName(ingredient: string): string {
    return this.resolveCatalogItem(ingredient).displayName;
  }

  searchIngredientText(ingredient: string): string {
    const item = this.resolveCatalogItem(ingredient);
    return [item.displayName, item.name, item.brand, ...item.aliases, ...item.originalNames]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }

  getIngredientSuggestion(ingredient: string): IngredientSuggestion | undefined {
    const name = ingredient.trim();
    if (!name) return undefined;

    const item = this.resolveCatalogItem(name);
    const sameDisplay = this.foldIngredient(name) === this.foldIngredient(item.displayName);
    if (sameDisplay) return undefined;

    const strong = this.catalogItemsMatch(item, this.createCatalogItem(name, true));
    return {
      original: name,
      suggested: item.displayName,
      canonicalId: item.id,
      confidence: strong ? 'high' : 'medium',
      reason: strong ? 'Найдено в словаре или алиасах' : 'Похоже на существующий ингредиент',
    };
  }

  getIngredientSuggestions(ingredients: IngredientModel[]): IngredientSuggestion[] {
    const byOriginal = new Map<string, IngredientSuggestion>();
    for (const ingredient of ingredients) {
      const suggestion = this.getIngredientSuggestion(ingredient.name);
      if (suggestion) byOriginal.set(suggestion.original, suggestion);
    }
    return [...byOriginal.values()];
  }

  getIngredientAutocompleteOptions(value: string, limit = 8): BottleCatalogItem[] {
    const search = this.foldIngredient(value);
    if (!search) return [];

    return this.bottleCatalog()
      .filter(item => this.catalogSearchText(item).includes(search))
      .slice(0, limit);
  }

  getCatalogReviewItems(): CatalogReviewItem[] {
    return this.bottleCatalog()
      .filter(item => item.originalNames.some(name => this.foldIngredient(name) !== this.foldIngredient(item.displayName)) || item.aliases.length > 2)
      .map(item => ({
        id: item.id,
        displayName: item.displayName,
        typeLabel: INGREDIENT_CATEGORIES.find(category => category.key === item.type)?.label || 'Прочее',
        originals: item.originalNames.filter(name => this.foldIngredient(name) !== this.foldIngredient(item.displayName)).slice(0, 5),
        aliases: item.aliases.slice(0, 6),
      }))
      .filter(item => item.originals.length || item.aliases.length)
      .slice(0, 40);
  }

  createBottleCatalogItem(name: string, type?: string, aliases: string[] = [], enabled = true): BottleCatalogItem {
    const item = this.createCatalogItem(name, enabled);
    const validTypes = new Set(INGREDIENT_CATEGORIES.map(category => category.key));
    return {
      ...item,
      type: type && validTypes.has(type) ? type : item.type,
      aliases: this.uniqueSorted([...item.aliases, ...aliases]),
      kind: item.kind === 'brand' ? 'brand' : 'custom',
    };
  }

  private createDefaultBottleCatalog(): BottleCatalogItem[] {
    return this.normalizeBottleCatalog([
      ...CANONICAL_INGREDIENTS.map(item => ({
        id: item.id,
        name: item.displayName,
        displayName: item.displayName,
        type: item.type,
        enabled: true,
        aliases: item.aliases,
        originalNames: [],
        brand: item.brand,
        kind: item.kind || 'generic',
      })),
      ...this.allIngredients().map(ingredient => ({ name: ingredient, enabled: true })),
    ]);
  }

  private normalizeBottleCatalog(raw: unknown[]): BottleCatalogItem[] {
    const byId = new Map<string, BottleCatalogItem>();
    const validTypes = new Set(INGREDIENT_CATEGORIES.map(category => category.key));

    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;

      const source = item as Partial<BottleCatalogItem>;
      const name = typeof source.name === 'string' ? source.name.trim() : '';
      const displayName = typeof source.displayName === 'string' && source.displayName.trim()
        ? source.displayName.trim()
        : name;
      if (!name) continue;

      const created = this.createCatalogItem(displayName || name, source.enabled !== false);
      const id = typeof source.id === 'string' && source.id.trim()
        ? this.createIngredientId(source.id)
        : created.id;
      const canonical = CANONICAL_INGREDIENTS.find(entry => entry.id === id);
      const aliases = [
        ...(canonical?.aliases || []),
        ...(Array.isArray(source.aliases) ? source.aliases : []),
        name,
        displayName,
      ].filter((alias): alias is string => typeof alias === 'string' && !!alias.trim());
      const originalNames = [
        ...(Array.isArray(source.originalNames) ? source.originalNames : []),
        name,
      ].filter((original): original is string => typeof original === 'string' && !!original.trim());

      const next: BottleCatalogItem = {
        id,
        name,
        displayName: canonical?.displayName || created.displayName,
        type: typeof source.type === 'string' && validTypes.has(source.type)
          ? source.type
          : canonical?.type || created.type,
        enabled: source.enabled !== false,
        aliases: this.uniqueSorted(aliases.filter(alias => this.foldIngredient(alias) !== this.foldIngredient(canonical?.displayName || created.displayName))),
        originalNames: this.uniqueSorted(originalNames),
        brand: typeof source.brand === 'string' && source.brand.trim() ? source.brand.trim() : canonical?.brand || created.brand,
        kind: source.kind === 'brand' || canonical?.kind === 'brand' || created.kind === 'brand' ? 'brand' : source.kind === 'custom' ? 'custom' : 'generic',
      };

      const existing = byId.get(next.id);
      if (!existing) {
        byId.set(next.id, next);
        continue;
      }

      byId.set(next.id, {
        ...existing,
        enabled: existing.enabled || next.enabled,
        aliases: this.uniqueSorted([...existing.aliases, ...next.aliases]),
        originalNames: this.uniqueSorted([...existing.originalNames, ...next.originalNames]),
      });
    }

    return [...byId.values()].sort((a, b) => {
      const aCategory = INGREDIENT_CATEGORIES.find(category => category.key === a.type);
      const bCategory = INGREDIENT_CATEGORIES.find(category => category.key === b.type);
      const order = (aCategory?.order || 999) - (bCategory?.order || 999);
      return order || a.displayName.localeCompare(b.displayName, 'ru');
    });
  }

  private findBottleCatalogItem(ingredient: string): BottleCatalogItem | undefined {
    return this.findCatalogMatch(ingredient, this.bottleCatalog())?.item;
  }

  private getIngredientCategoryFromPatterns(ingredient: string): IngredientCategory {
    const normalized = this.foldIngredient(ingredient);
    return INGREDIENT_CATEGORIES.find(category =>
      category.patterns.some(pattern => this.matchesCategoryPattern(normalized, pattern))
    ) || INGREDIENT_CATEGORIES[INGREDIENT_CATEGORIES.length - 1];
  }

  private matchesCategoryPattern(normalizedIngredient: string, pattern: string): boolean {
    const normalizedPattern = this.foldIngredient(pattern);
    const escapedPattern = normalizedPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const boundary = '[^a-zа-яё0-9]';
    const matcher = new RegExp(`(^|${boundary})${escapedPattern}(${boundary}|$)`, 'i');
    return matcher.test(normalizedIngredient);
  }

  private resolveInventoryName(ingredient: string): string {
    const item = this.resolveCatalogItem(ingredient);
    return item.displayName || ingredient.trim();
  }

  private resolveCatalogItem(ingredient: string): BottleCatalogItem {
    const match = this.findCatalogMatch(ingredient, this.bottleCatalog());
    return match?.item || this.createCatalogItem(ingredient, true);
  }

  private createCatalogItem(ingredient: string, enabled: boolean): BottleCatalogItem {
    const sourceName = ingredient.trim();
    const canonical = this.findCanonicalIngredient(sourceName);
    const category = canonical
      ? INGREDIENT_CATEGORIES.find(item => item.key === canonical.type) || INGREDIENT_CATEGORIES[INGREDIENT_CATEGORIES.length - 1]
      : this.getIngredientCategoryFromPatterns(sourceName);
    const isKnownBrand = canonical?.kind === 'brand';
    const displayName = canonical?.displayName || this.toFriendlyDisplayName(sourceName, category.key);

    return {
      id: canonical?.id || this.createIngredientId(displayName || sourceName),
      name: displayName || sourceName,
      displayName: displayName || sourceName,
      type: canonical?.type || category.key,
      enabled,
      aliases: this.uniqueSorted([
        ...(canonical?.aliases || []),
        sourceName,
      ].filter(alias => this.foldIngredient(alias) !== this.foldIngredient(displayName || sourceName))),
      originalNames: sourceName ? [sourceName] : [],
      brand: canonical?.brand || (isKnownBrand ? displayName : undefined),
      kind: canonical?.kind || (this.looksLikeBrand(sourceName) ? 'brand' : 'custom'),
    };
  }

  private findCatalogMatch(ingredient: string, catalog: BottleCatalogItem[]): { item: BottleCatalogItem; score: number } | undefined {
    const key = ingredient.toLowerCase();
    const cached = this.catalogMatchCache.get(key);
    if (cached !== undefined) return cached;

    const keys = this.searchKeys(ingredient);
    if (!keys.length) {
      this.catalogMatchCache.set(key, undefined);
      return undefined;
    }

    for (const item of catalog) {
      const itemKeys = this.catalogKeys(item);
      if (keys.some(key => itemKeys.has(key))) {
        const result = { item, score: 1 };
        this.catalogMatchCache.set(key, result);
        return result;
      }
    }

    const canonical = this.findCanonicalIngredient(ingredient);
    if (canonical) {
      const item = catalog.find(entry => entry.id === canonical.id);
      if (item) {
        const result = { item, score: 1 };
        this.catalogMatchCache.set(key, result);
        return result;
      }
    }

    let best: { item: BottleCatalogItem; score: number } | undefined;
    for (const item of catalog) {
      const itemKeys = [...this.catalogKeys(item)];
      const score = Math.max(...keys.flatMap(key => itemKeys.map(itemKey => this.similarity(key, itemKey))), 0);
      if (score >= 0.86 && (!best || score > best.score)) {
        best = { item, score };
      }
    }

    this.catalogMatchCache.set(key, best);
    return best;
  }

  private findCanonicalIngredient(ingredient: string): CanonicalIngredient | undefined {
    const keys = this.searchKeys(ingredient);
    if (!keys.length) return undefined;

    const exact = CANONICAL_INGREDIENTS.find(item =>
      [item.displayName, ...item.aliases].some(alias => {
        const aliasKeys = this.searchKeys(alias);
        return keys.some(key => aliasKeys.includes(key));
      })
    );
    if (exact) return exact;

    const byContainedAlias = CANONICAL_INGREDIENTS
      .map(item => ({
        item,
        alias: [item.displayName, ...item.aliases]
          .map(alias => this.foldIngredient(alias))
          .filter(alias => alias.length >= 4)
          .find(alias => keys.some(key => key.includes(alias) || alias.includes(key))),
      }))
      .filter(match => match.alias)
      .sort((a, b) => (b.alias?.length || 0) - (a.alias?.length || 0))[0];

    return byContainedAlias?.item;
  }

  private catalogItemsMatch(a: BottleCatalogItem, b: BottleCatalogItem): boolean {
    if (a.id === b.id) return true;
    const aKeys = this.catalogKeys(a);
    return [...this.catalogKeys(b)].some(key => aKeys.has(key));
  }

  private catalogKeys(item: BottleCatalogItem): Set<string> {
    return new Set([
      item.id,
      item.name,
      item.displayName,
      item.brand || '',
      ...item.aliases,
      ...item.originalNames,
    ].flatMap(value => this.searchKeys(value)).filter(Boolean));
  }

  private catalogSearchText(item: BottleCatalogItem): string {
    return [...this.catalogKeys(item)].join(' ');
  }

  private searchKeys(value: string | undefined): string[] {
    const folded = this.foldIngredient(value || '');
    const translit = this.transliterateCyrillic(folded);
    return this.uniqueSorted([folded, translit].filter(Boolean));
  }

  private foldIngredient(value: string): string {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/&/g, ' and ')
      .replace(/[()[\]{}"'`«»]/g, ' ')
      .replace(/[.,;:!?/\\|_+*=~]/g, ' ')
      .replace(/[-–—]+/g, ' ')
      .replace(/\b(freshly squeezed|fresh squeezed|fresh|свежевыжатыи|свежевыжатый|свежии|свежий)\b/gi, ' ')
      .replace(/\b(juice of|сок из)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private transliterateCyrillic(value: string): string {
    const map: Record<string, string> = {
      а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ж: 'zh', з: 'z', и: 'i',
      й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's',
      т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh',
      ы: 'y', э: 'e', ю: 'yu', я: 'ya', ь: '', ъ: '',
    };
    return value.replace(/[а-яё]/g, char => map[char] ?? char);
  }

  private toFriendlyDisplayName(value: string, type: string): string {
    const canonical = this.findCanonicalIngredient(value);
    if (canonical) return canonical.displayName;
    if (this.looksLikeBrand(value)) return value.trim();

    const folded = this.foldIngredient(value);
    if (type === 'mixers' || type === 'garnish') {
      const cleaned = folded
        .replace(/\b(ml|мл|g|гр|г|шт|dash|дэш)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : value.trim();
    }

    return value.trim();
  }

  private looksLikeBrand(value: string): boolean {
    const trimmed = value.trim();
    if (!trimmed) return false;
    if (/^[A-Z][A-Za-z'’.-]+(?:\s+[A-Z][A-Za-z'’.-]+){0,3}$/.test(trimmed)) return true;
    return CANONICAL_INGREDIENTS.some(item => item.kind === 'brand' && item.aliases.some(alias => this.foldIngredient(alias) === this.foldIngredient(trimmed)));
  }

  private createIngredientId(value: string): string {
    const canonical = this.findCanonicalIngredient(value);
    if (canonical) return canonical.id;

    const translit = this.transliterateCyrillic(this.foldIngredient(value))
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return translit || `ingredient-${Date.now()}`;
  }

  private similarity(a: string, b: string): number {
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (a.includes(b) || b.includes(a)) {
      const min = Math.min(a.length, b.length);
      const max = Math.max(a.length, b.length);
      return min >= 4 ? min / max : 0;
    }

    const distance = this.levenshtein(a, b);
    return 1 - distance / Math.max(a.length, b.length);
  }

  private levenshtein(a: string, b: string): number {
    const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 0; i < a.length; i++) {
      let last = i;
      previous[0] = i + 1;
      for (let j = 0; j < b.length; j++) {
        const old = previous[j + 1];
        previous[j + 1] = a[i] === b[j]
          ? last
          : Math.min(last, previous[j], previous[j + 1]) + 1;
        last = old;
      }
    }
    return previous[b.length];
  }

  private uniqueSorted(values: string[]): string[] {
    const byKey = new Map<string, string>();
    for (const value of values) {
      const cleaned = String(value || '').trim();
      const key = this.foldIngredient(cleaned);
      if (cleaned && key && !byKey.has(key)) byKey.set(key, cleaned);
    }
    return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'ru'));
  }

  private loadSavedCocktails(): Set<string> {
    const str = localStorage.getItem('saved_cocktails') || "[]"
    const ar = JSON.parse(str)
    return new Set(ar)
  }

  getCocktail(id: string): CocktailModel | undefined {
    return this.cocktailsData().find(x => x.id === id);
  }

  async toggleSaveCocktail(id: string): Promise<void> {
    const previous = new Set(this.savedCocktailsData());
    const next = new Set(previous);
    if (next.has(id)) next.delete(id);
    else next.add(id);

    this.setLocalFavorites(next);
    this.favoritesSavingData.set(true);
    const revision = ++this.favoritesWriteRevision;
    this.favoritesPendingWrites++;
    const request = this.enqueueFavoritesWrite(next);

    try {
      await request;
      if (revision === this.favoritesWriteRevision) this.favoritesErrorData.set(undefined);
    } catch {
      if (revision === this.favoritesWriteRevision) {
        this.setLocalFavorites(previous);
        this.favoritesErrorData.set('Не удалось сохранить избранное на сервере.');
      }
    } finally {
      this.favoritesPendingWrites--;
      if (this.favoritesPendingWrites === 0) this.favoritesSavingData.set(false);
    }
  }

  private setLocalFavorites(favorites: Set<string>): void {
    this.savedCocktailsData.set(new Set(favorites));
    localStorage.setItem('saved_cocktails', JSON.stringify([...favorites]));
  }

  private enqueueFavoritesWrite(favorites: Set<string>): Promise<void> {
    const request = this.favoritesWriteQueue.then(async () => {
      const response = await fetch('api/favorites', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ favorites: [...favorites].sort((a, b) => a.localeCompare(b, 'ru')) }),
      });
      if (!response.ok) throw new Error(`Favorites save failed: ${response.status}`);
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Favorites save returned non-JSON response');
      }
    });
    this.favoritesWriteQueue = request.then(() => undefined, () => undefined);
    return request;
  }

  formatIngredient(ing: IngredientModel): string {
    if (!ing.amount && !ing.unit) return ing.name;
    const amountStr = ing.amount > 0 ? ing.amount.toString() : '';
    const unitStr = ing.unit ? ` ${ing.unit}` : '';
    return `${amountStr}${unitStr} ${ing.name}`.trim();
  }


}
