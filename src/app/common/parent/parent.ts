import { AfterViewInit, Component, ElementRef, signal, model, inject, OnDestroy, PLATFORM_ID, ViewChild } from '@angular/core';
import { NavigationEnd, NavigationStart, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { DrawerModule } from 'primeng/drawer';
import { DialogModule } from 'primeng/dialog';
import { isPlatformBrowser } from '@angular/common';
import { ThemeService } from '../../services/theme.service';
import { RouteStateService } from '../../services/route-state.service';
import { Subscription } from 'rxjs';

const MOBILE_BREAKPOINT = 900;

@Component({
  selector: 'app-parent',
  imports: [DrawerModule, DialogModule, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './parent.html',
  styles: ``,
})
export class Parent implements OnDestroy {
  private platformId = inject(PLATFORM_ID);
  private router = inject(Router);
  private routeState = inject(RouteStateService);
  private title = inject(Title);
  private resizeListener?: () => void;
  private routerSubscription?: Subscription;

  themeService = inject(ThemeService);

  @ViewChild('contentScroller') private contentScroller?: ElementRef<HTMLElement>;

  isMobile = signal(false);
  drawerVisible = model(false);
  installHelpVisible = signal(false);

  routes = [
    { icon: 'today', label: 'Сегодня', route: '/dashboard' },
    { icon: 'inventory_2', label: 'Мой бар', route: '/my-bar' },
    { icon: 'explore', label: 'Рецепты', route: '/browse' },
    { icon: 'favorite', label: 'Избранное', route: '/favourite' },
  ];

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const initialMobile = window.innerWidth < MOBILE_BREAKPOINT;
      this.isMobile.set(initialMobile);
      this.drawerVisible.set(!initialMobile);

      this.resizeListener = () => this.updateMobileState();
      window.addEventListener('resize', this.resizeListener);

      this.routerSubscription = this.router.events.subscribe(event => {
        if (event instanceof NavigationStart) {
          this.routeState.saveScroll(this.routeState.routeKeyFromUrl(this.router.url));
        }

        if (event instanceof NavigationEnd) {
          this.routeState.restoreScroll(this.routeState.routeKeyFromUrl(event.urlAfterRedirects));
          this.updateTitle(event.urlAfterRedirects);
        }
      });
      this.updateTitle(this.router.url);
    }
  }

  ngAfterViewInit(): void {
    const element = this.contentScroller?.nativeElement;
    if (!element) return;

    this.routeState.registerScrollContainer(element);
    this.routeState.restoreScroll(this.routeState.routeKeyFromUrl(this.router.url));
  }

  ngOnDestroy(): void {
    if (isPlatformBrowser(this.platformId) && this.resizeListener) {
      window.removeEventListener('resize', this.resizeListener);
    }
    this.routerSubscription?.unsubscribe();

    const element = this.contentScroller?.nativeElement;
    if (element) this.routeState.unregisterScrollContainer(element);
  }

  private updateMobileState(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const wasMobile = this.isMobile();
    const isNowMobile = window.innerWidth < MOBILE_BREAKPOINT;

    this.isMobile.set(isNowMobile);

    if (wasMobile !== isNowMobile) {
      this.drawerVisible.set(!isNowMobile);
    }
  }

  toggleDrawer(): void {
    this.drawerVisible.update(v => !v);
  }

  closeDrawerOnMobile(): void {
    if (this.isMobile()) {
      this.drawerVisible.set(false);
    }
  }

  openAddDialog(): void {
    void this.router.navigate(['/dashboard'], { queryParams: { action: 'add' } });
    this.closeDrawerOnMobile();
  }

  openInstallHelp(): void {
    this.installHelpVisible.set(true);
    this.closeDrawerOnMobile();
  }

  closeInstallHelp(visible: boolean): void {
    this.installHelpVisible.set(visible);
    if (visible || !isPlatformBrowser(this.platformId)) return;

    window.setTimeout(() => {
      const selector = this.isMobile()
        ? 'button[aria-label="Открыть меню"]'
        : 'button[aria-label="Как установить на iPhone"]';
      document.querySelector<HTMLElement>(selector)?.focus();
    });
  }

  skipToContent(event: Event): void {
    event.preventDefault();
    this.contentScroller?.nativeElement.focus({ preventScroll: true });
  }

  private updateTitle(url: string): void {
    const path = url.split('?')[0];
    const pageTitle = path.startsWith('/my-bar')
      ? 'Мой бар'
      : path === '/browse'
        ? 'Рецепты'
        : path.startsWith('/browse/')
          ? 'Рецепт'
        : path.startsWith('/favourite')
          ? 'Избранное'
          : 'Сегодня';

    this.title.setTitle(`${pageTitle} — Alchemy`);
  }
}
