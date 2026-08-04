import { ApplicationRef, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { ToastModule } from 'primeng/toast';
import { first, Subscription } from 'rxjs';
import { CocktailService } from './services/cocktail.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ToastModule],
  templateUrl: './app.html',
  styles: [],
})
export class App implements OnInit, OnDestroy {
  private cocktailService = inject(CocktailService);
  private appRef = inject(ApplicationRef);
  private swUpdate = inject(SwUpdate);
  private subscriptions: Subscription[] = [];
  private removeVisibilityListener?: () => void;

  async ngOnInit(): Promise<void> {
    this.setupServiceWorkerUpdates();
    await this.cocktailService.loadCocktails();
    await this.cocktailService.loadBottleCatalog();
    await this.cocktailService.loadBarInventory();
  }

  ngOnDestroy(): void {
    for (const subscription of this.subscriptions) subscription.unsubscribe();
    this.removeVisibilityListener?.();
  }

  private setupServiceWorkerUpdates(): void {
    if (!this.swUpdate.isEnabled) return;

    this.subscriptions.push(
      this.swUpdate.versionUpdates.subscribe((event) => {
        if (event.type === 'VERSION_READY') {
          console.info('Alchemy update cached. It will be used on the next app reload.');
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
}
