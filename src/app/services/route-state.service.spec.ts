import { describe, expect, it } from 'vitest';
import { RouteStateService } from './route-state.service';

describe('RouteStateService', () => {
  it('stores browse filters and scroll by route key', () => {
    const service = new RouteStateService();

    service.patchBrowseState('/browse', {
      scrollTop: 740,
      searchValue: 'martini',
      selectedSpirit: 'Джин',
    });

    expect(service.getBrowseState('/browse')).toEqual({
      scrollTop: 740,
      searchValue: 'martini',
      selectedSpirit: 'Джин',
    });
    expect(service.getBrowseState('/favourite')).toEqual({
      scrollTop: 0,
      searchValue: '',
      selectedSpirit: 'Все',
    });
  });

  it('stores my bar view state', () => {
    const service = new RouteStateService();

    service.patchMyBarState({
      scrollTop: 320,
      activeTab: 'inventory',
      inventorySearch: 'ром',
      inventoryCategory: 'rum',
      catalogSearch: 'campari',
    });

    expect(service.getMyBarState()).toEqual({
      scrollTop: 320,
      activeTab: 'inventory',
      inventorySearch: 'ром',
      inventoryCategory: 'rum',
      catalogSearch: 'campari',
    });
  });

  it('keeps detail urls separate from the browse list state', () => {
    const service = new RouteStateService();

    expect(service.routeKeyFromUrl('/browse/negroni')).toBe('/browse/negroni');
    expect(service.routeKeyFromUrl('/#/browse/negroni')).toBe('/browse/negroni');
    expect(service.routeKeyFromUrl('/my-bar?tab=inventory')).toBe('/my-bar');
  });
});
