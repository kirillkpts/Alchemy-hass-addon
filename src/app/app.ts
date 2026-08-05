import { ApplicationRef, Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { ToastModule } from 'primeng/toast';
import { first, Subscription } from 'rxjs';
import { CocktailService } from './services/cocktail.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastModule],
  templateUrl: './app.html',
  styles: [],
})
export class App implements OnInit, OnDestroy {
  readonly cocktailService = inject(CocktailService);
  private appRef = inject(ApplicationRef);
  private swUpdate = inject(SwUpdate);
  private subscriptions: Subscription[] = [];
  private removeVisibilityListener?: () => void;
  private removeConnectivityListeners?: () => void;

  initializing = signal(true);
  updateAvailable = signal(false);
  updateApplying = signal(false);
  offline = signal(false);
  dataRetrying = signal(false);
  dataError = computed(() => this.cocktailService.cocktailsError()
    || this.cocktailService.barInventoryError()
    || this.cocktailService.bottleCatalogError()
    || this.cocktailService.favoritesError()
      ? 'Не удалось обновить часть данных. Показываем доступный локальный каталог; повторите попытку.'
      : undefined);

  async ngOnInit(): Promise<void> {
    this.setupConnectivity();
    this.setupServiceWorkerUpdates();
    try {
      await Promise.all([
        this.cocktailService.loadCocktails(),
        this.cocktailService.loadBottleCatalog(),
        this.cocktailService.loadFavorites(),
        this.loadCriticalFonts(),
      ]);
      await this.cocktailService.loadBarInventory();
    } finally {
      this.initializing.set(false);
    }
  }

  private async loadCriticalFonts(): Promise<void> {
    if (typeof document === 'undefined') return;
    await document.fonts.load('24px "Material Symbols Rounded"').catch(() => undefined);
  }

  ngOnDestroy(): void {
    for (const subscription of this.subscriptions) subscription.unsubscribe();
    this.removeVisibilityListener?.();
    this.removeConnectivityListeners?.();
  }

  private setupConnectivity(): void {
    if (typeof window === 'undefined') return;

    this.offline.set(!window.navigator.onLine);
    const onOnline = () => this.offline.set(false);
    const onOffline = () => this.offline.set(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    this.removeConnectivityListeners = () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }

  private setupServiceWorkerUpdates(): void {
    if (!this.swUpdate.isEnabled) return;

    this.subscriptions.push(
      this.swUpdate.versionUpdates.subscribe((event) => {
        if (event.type === 'VERSION_READY') {
          this.updateAvailable.set(true);
        }

        if (event.type === 'VERSION_INSTALLATION_FAILED') {
          console.warn('Alchemy update cache failed.', event.error);
        }
      }),
      this.appRef.isStable.pipe(first(Boolean)).subscribe(() => {
        void this.swUpdate.checkForUpdate().catch(() => undefined);
      }),
    );

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void this.swUpdate.checkForUpdate().catch(() => undefined);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    this.removeVisibilityListener = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }

  dismissUpdate(): void {
    this.updateAvailable.set(false);
  }

  async retryData(): Promise<void> {
    if (this.dataRetrying()) return;

    this.dataRetrying.set(true);
    try {
      await Promise.all([
        this.cocktailService.loadCocktails(),
        this.cocktailService.loadBottleCatalog(true),
        this.cocktailService.loadFavorites(true),
        this.cocktailService.loadBarInventory(true),
      ]);
    } finally {
      this.dataRetrying.set(false);
    }
  }

  async applyUpdate(): Promise<void> {
    if (this.updateApplying()) return;

    this.updateApplying.set(true);

    try {
      const activated = await this.swUpdate.activateUpdate();
      if (activated) window.location.reload();
      else this.updateApplying.set(false);
    } catch {
      this.updateApplying.set(false);
    }
  }
}
