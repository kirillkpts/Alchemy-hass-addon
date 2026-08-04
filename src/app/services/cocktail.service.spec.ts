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
});
