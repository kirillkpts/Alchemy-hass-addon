import { Injectable } from '@angular/core';

export interface BrowseRouteState {
  scrollTop: number;
  searchValue: string;
  selectedSpirit: string;
}

export interface MyBarRouteState {
  scrollTop: number;
  activeTab: string;
  inventorySearch: string;
  inventoryCategory: string;
  catalogSearch: string;
}

type RouteState = BrowseRouteState | MyBarRouteState | { scrollTop: number };

@Injectable({
  providedIn: 'root',
})
export class RouteStateService {
  private readonly states = new Map<string, RouteState>();
  private scrollContainer?: HTMLElement;

  registerScrollContainer(element: HTMLElement): void {
    this.scrollContainer = element;
  }

  unregisterScrollContainer(element: HTMLElement): void {
    if (this.scrollContainer === element) {
      this.scrollContainer = undefined;
    }
  }

  getScrollTop(): number {
    return this.scrollContainer?.scrollTop ?? 0;
  }

  saveScroll(routeKey: string): void {
    this.patchState(routeKey, { scrollTop: this.getScrollTop() });
  }

  restoreScroll(routeKey: string): void {
    const scrollTop = this.getState(routeKey)?.scrollTop ?? 0;
    this.restoreScrollTop(scrollTop);
  }

  getBrowseState(routeKey: string): BrowseRouteState {
    const state = this.getState(routeKey) as Partial<BrowseRouteState> | undefined;
    return {
      scrollTop: state?.scrollTop ?? 0,
      searchValue: state?.searchValue ?? '',
      selectedSpirit: state?.selectedSpirit ?? 'Все',
    };
  }

  patchBrowseState(routeKey: string, patch: Partial<BrowseRouteState>): void {
    this.patchState(routeKey, patch);
  }

  getMyBarState(): MyBarRouteState {
    const state = this.getState('/my-bar') as Partial<MyBarRouteState> | undefined;
    return {
      scrollTop: state?.scrollTop ?? 0,
      activeTab: state?.activeTab ?? 'match',
      inventorySearch: state?.inventorySearch ?? '',
      inventoryCategory: state?.inventoryCategory ?? 'all',
      catalogSearch: state?.catalogSearch ?? '',
    };
  }

  patchMyBarState(patch: Partial<MyBarRouteState>): void {
    this.patchState('/my-bar', patch);
  }

  routeKeyFromUrl(url: string): string {
    const path = this.pathFromUrl(url);
    if (path === '/browse' || path === '/favourite' || path === '/my-bar') return path;
    return path || '/';
  }

  private getState(routeKey: string): RouteState | undefined {
    return this.states.get(routeKey);
  }

  private patchState(routeKey: string, patch: Partial<RouteState>): void {
    this.states.set(routeKey, {
      scrollTop: 0,
      ...this.states.get(routeKey),
      ...patch,
    } as RouteState);
  }

  private restoreScrollTop(scrollTop: number): void {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (this.scrollContainer) {
          this.scrollContainer.scrollTop = scrollTop;
        }
      });
    });
  }

  private pathFromUrl(url: string): string {
    const hashIndex = url.indexOf('#');
    const rawPath = hashIndex >= 0 ? url.slice(hashIndex + 1) : url;
    const withoutQuery = rawPath.split('?')[0]?.split(';')[0] ?? '/';
    if (!withoutQuery || withoutQuery === '#') return '/';
    return withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
  }
}
