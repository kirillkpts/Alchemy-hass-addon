import { AfterViewInit, Component, ElementRef, signal, model, inject, OnDestroy, PLATFORM_ID, ViewChild } from '@angular/core';
import { NavigationEnd, NavigationStart, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DrawerModule } from 'primeng/drawer';
import { isPlatformBrowser } from '@angular/common';
import { ThemeService } from '../../services/theme.service';
import { AddCocktailDialog } from '../../components/add-cocktail-dialog/add-cocktail-dialog';
import { RouteStateService } from '../../services/route-state.service';
import { Subscription } from 'rxjs';

const MOBILE_BREAKPOINT = 768;

@Component({
  selector: 'app-parent',
  imports: [DrawerModule, RouterLink, RouterLinkActive, RouterOutlet, AddCocktailDialog],
  templateUrl: './parent.html',
  styles: ``,
})
export class Parent implements OnDestroy {
  private platformId = inject(PLATFORM_ID);
  private router = inject(Router);
  private routeState = inject(RouteStateService);
  private resizeListener?: () => void;
  private routerSubscription?: Subscription;

  themeService = inject(ThemeService);

  @ViewChild('contentScroller') private contentScroller?: ElementRef<HTMLElement>;

  isMobile = signal(false);
  drawerVisible = model(false);
  addDialogVisible = model(false);

  routes = [
    { icon: 'dashboard', label: 'Главная', route: '/dashboard' },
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
        }
      });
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
    this.addDialogVisible.set(true);
  }
}
