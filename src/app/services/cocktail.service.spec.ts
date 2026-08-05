import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CocktailService } from './cocktail.service';

function installBrowserMocks() {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
  });

  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('{}', {
    status: 200,
    headers: { 'content-type': 'application/json' },
  }))));
}

describe('CocktailService ingredient catalog', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    installBrowserMocks();
  });

  it('matches common cognac and brandy variants without exact strings', () => {
    const service = new CocktailService();

    expect(service.getInventoryMatch('Cognac', new Set(['Коньяк'])).matched).toBe(true);
    expect(service.getInventoryMatch('Коньяк', new Set(['Cognac'])).matched).toBe(true);

    const brandyMatch = service.getInventoryMatch('brandy', new Set(['Коньяк']));
    expect(brandyMatch.matched).toBe(true);
    expect(brandyMatch.substitute).toBe('Коньяк');
  });

  it('normalizes imported ingredient names to friendly display names', () => {
    const service = new CocktailService();

    expect(service.getDisplayIngredientName('Bitter Campari')).toBe('Campari');
    expect(service.getDisplayIngredientName('Sweet Red Vermouth')).toBe('Сладкий красный вермут');
    expect(service.getDisplayIngredientName('Свежевыжатый лимонный сок')).toBe('Лимонный сок');
  });

  it('ships the bundled catalog without blank ingredient names', () => {
    const service = new CocktailService();
    const blankIngredients = service.cocktails().flatMap(cocktail =>
      cocktail.ingredients.filter(ingredient => !ingredient.name.trim()),
    );

    expect(service.cocktails()).toHaveLength(109);
    expect(blankIngredients).toEqual([]);
  });

  it('loads old bottle catalog entries into extended canonical records', async () => {
    const service = new CocktailService();

    await service.setBottleCatalog([
      { name: 'Cognac', type: 'brandy', enabled: true, aliases: [] } as any,
      { name: 'Bitter Campari', type: 'liqueur', enabled: true, aliases: ['кампари'] } as any,
    ]);

    expect(service.bottleCatalog().map(item => item.displayName)).toContain('Коньяк');
    expect(service.bottleCatalog().map(item => item.displayName)).toContain('Campari');
    expect(service.availableIngredients()).toContain('Коньяк');
    expect(service.getInventoryMatch('Cognac', new Set(['Коньяк'])).matched).toBe(true);
  });

  it('suggests canonical names for imported drafts without silently rewriting them', () => {
    const service = new CocktailService();

    const suggestions = service.getIngredientSuggestions([
      { name: 'Cognac', amount: 30, unit: 'мл' },
      { name: 'Свежевыжатый лимонный сок', amount: 20, unit: 'мл' },
    ]);

    expect(suggestions).toEqual(expect.arrayContaining([
      expect.objectContaining({ original: 'Cognac', suggested: 'Коньяк' }),
      expect.objectContaining({ original: 'Свежевыжатый лимонный сок', suggested: 'Лимонный сок' }),
    ]));
  });

  it('returns no cocktail for an unknown id', () => {
    const service = new CocktailService();

    expect(service.getCocktail('does-not-exist')).toBeUndefined();
  });

  it('summarizes cocktail availability with missing ingredients and substitutions', () => {
    const service = new CocktailService();
    const cocktail = {
      id: 'test', title: 'Test', description: '', base: 'Brandy',
      ingredients: [
        { name: 'brandy', amount: 30, unit: 'мл' },
        { name: 'лимонный сок', amount: 20, unit: 'мл' },
      ],
      garnish: '', steps: [], img: '', glass: '',
    };

    expect(service.getCocktailAvailability(cocktail, new Set(['Коньяк']))).toEqual({
      status: 'missing',
      matchedCount: 1,
      missingCount: 1,
      substitutionCount: 1,
      incompleteIngredients: 0,
      missingIngredients: ['лимонный сок'],
      substitutions: [{ required: 'brandy', substitute: 'Коньяк' }],
    });
  });

  it('marks recipes with blank source ingredients as incomplete', () => {
    const service = new CocktailService();
    const cocktail = {
      id: 'incomplete', title: 'Incomplete', description: '', base: 'Gin',
      ingredients: [{ name: 'Джин', amount: 30, unit: 'мл' }],
      incompleteIngredients: 2,
      garnish: '', steps: [], img: '', glass: '',
    };

    expect(service.getCocktailAvailability(cocktail, new Set(['Джин']))).toMatchObject({
      status: 'incomplete',
      incompleteIngredients: 2,
      missingCount: 0,
    });
  });

  it('prioritizes a cocktail that is ready now for Today', () => {
    const service = new CocktailService();
    const missing = {
      id: 'missing', title: 'Missing', description: '', base: 'Gin',
      ingredients: [{ name: 'Лимонный сок', amount: 20, unit: 'мл' }],
      garnish: '', steps: [], img: '', glass: '',
    };
    const ready = {
      id: 'ready', title: 'Ready', description: '', base: 'Gin',
      ingredients: [{ name: 'Джин', amount: 30, unit: 'мл' }],
      garnish: '', steps: [], img: '', glass: '',
    };

    expect(service.getTodayCocktail([missing, ready], new Set(['Джин']))).toBe(ready);
  });

  it('does not refetch loaded bottle catalog or inventory on repeated screen entry', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url === 'api/bottles') {
        return Promise.resolve(new Response(JSON.stringify({ bottles: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }));
      }

      if (url === 'api/bar') {
        return Promise.resolve(new Response(JSON.stringify({ ingredients: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }));
      }

      return Promise.resolve(new Response('{}', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const service = new CocktailService();
    await service.loadBottleCatalog();
    await service.loadBottleCatalog();
    await service.loadBarInventory();
    await service.loadBarInventory();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledWith('api/bottles', { headers: { Accept: 'application/json' } });
    expect(fetchMock).toHaveBeenCalledWith('api/bar', { headers: { Accept: 'application/json' } });
  });

  it('syncs favorites through the shared API and merges the old local cache once', async () => {
    localStorage.setItem('saved_cocktails', JSON.stringify(['local']));
    let serverFavorites = ['shared'];
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === 'api/favorites' && !init?.method) {
        return Promise.resolve(new Response(JSON.stringify({ favorites: serverFavorites }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }));
      }

      if (url === 'api/favorites' && init?.method === 'PUT') {
        serverFavorites = JSON.parse(String(init.body)).favorites;
        return Promise.resolve(new Response(JSON.stringify({ favorites: serverFavorites }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }));
      }

      return Promise.resolve(new Response('{}', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const service = new CocktailService();
    await service.loadFavorites();

    expect(service.savedCocktails()).toEqual(new Set(['local', 'shared']));
    expect(serverFavorites).toEqual(['local', 'shared']);
    expect(localStorage.getItem('alchemy-favorites-synced')).toBe('1');

    await service.toggleSaveCocktail('shared');
    expect(service.savedCocktails()).toEqual(new Set(['local']));
    expect(serverFavorites).toEqual(['local']);
  });

  it('serializes inventory writes and preserves the newest optimistic tap after an older failure', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(new Response(JSON.stringify({ ingredients: ['A', 'B'] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }));
    vi.stubGlobal('fetch', fetchMock);

    const service = new CocktailService();
    await Promise.all([
      service.setBarInventory(['Джин']),
      service.setBarInventory(['Джин', 'Campari']),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).ingredients).toEqual(['Джин']);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).ingredients).toEqual(['Джин', 'Campari']);
    expect(service.barInventory()).toEqual(new Set(['Campari', 'Джин']));
    expect(service.barInventoryError()).toBeUndefined();
  });

  it('serializes bottle catalog writes and keeps the newest catalog after an older failure', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(new Response(JSON.stringify({ bottles: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }));
    vi.stubGlobal('fetch', fetchMock);

    const service = new CocktailService();
    const gin = service.createBottleCatalogItem('Джин', 'gin');
    const campari = service.createBottleCatalogItem('Campari', 'liqueur');
    await Promise.all([
      service.setBottleCatalog([gin]),
      service.setBottleCatalog([gin, campari]),
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).bottles).toHaveLength(1);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).bottles).toHaveLength(2);
    expect(service.bottleCatalog().map(item => item.displayName)).toEqual(['Джин', 'Campari']);
    expect(service.bottleCatalogError()).toBeUndefined();
  });
});
