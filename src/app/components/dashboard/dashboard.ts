import { Component, inject, signal, computed, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Subscription } from 'rxjs';
import { CocktailService } from '../../services/cocktail.service';
import { Cocktail } from "../../common/cocktail/cocktail";
import { AddCocktailDialog } from '../add-cocktail-dialog/add-cocktail-dialog';
import { RouteStateService } from '../../services/route-state.service';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, Cocktail, AddCocktailDialog],
  templateUrl: './dashboard.html',
  styles: ``,
})
export class Dashboard implements OnDestroy {
  cocktailService = inject(CocktailService)
  private routeState = inject(RouteStateService);
  private activatedRoute = inject(ActivatedRoute);
  router = inject(Router)
  private routeSubscription?: Subscription;
  
  drinkofTheDay = computed(() => this.cocktailService.getTodayCocktail(
    this.cocktailService.cocktails(),
    this.cocktailService.barInventory(),
  ))
  cocktailAvailability = computed(() => {
    const drink = this.drinkofTheDay();
    return drink ? this.cocktailService.getCocktailAvailability(drink) : undefined;
  });
  canMakeDrink = computed(() => {
    return this.cocktailAvailability()?.missingCount === 0;
  });
  missingDrinkIngredients = computed(() => {
    return this.cocktailAvailability()?.missingCount ?? 0;
  });
  heroStatus = computed(() => {
    const availability = this.cocktailAvailability();
    if (!availability) return 'Рецепты недоступны';
    if (availability.status === 'incomplete') return 'Состав проверить';
    if (availability.status === 'ready') return 'Готово сейчас';
    if (availability.status === 'substitute') return 'Готово с заменой';
    if (availability.missingCount === 1) return 'Докупить 1';
    return 'Идея на сегодня';
  });
  shoppingSuggestion = computed(() => {
    const candidates = this.cocktailService.cocktails()
      .map(cocktail => ({ cocktail, availability: this.cocktailService.getCocktailAvailability(cocktail) }))
      .filter(item => item.availability.missingCount === 1
        && item.availability.missingIngredients.every(ingredient => this.cocktailService.isEasyBuyIngredient(ingredient)))
      .sort((a, b) => a.cocktail.title.localeCompare(b.cocktail.title, 'ru'));
    return candidates[0];
  });
  private shuffleSeed = signal(0)
  random = computed(() => {
    this.shuffleSeed();
    const cocktails = [...this.cocktailService.cocktails()];
    return cocktails.sort(() => 0.5 - Math.random()).slice(0, 4);
  })
  saved = this.cocktailService.savedCocktails
  savedList = computed(() => {
    const savedIds = this.saved();
    return this.cocktailService.cocktails().filter(item => savedIds.has(item.id)).slice(0, 4);
  });
  addDialogVisible = signal(false);

  constructor() {
    this.routeSubscription = this.activatedRoute.queryParamMap.subscribe(params => {
      if (params.get('action') !== 'add') return;

      this.addDialogVisible.set(true);
      void this.router.navigate([], {
        relativeTo: this.activatedRoute,
        queryParams: { action: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  greeting = computed(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Доброе утро!';
    if (hour < 18) return 'Добрый день!';
    return 'Добрый вечер!';
  })

  shuffle = () => this.shuffleSeed.update(value => value + 1)

  goToDetails(id: string) {
    this.router.navigate(['browse', id])
  }

  toggleSave(id: string) {
    this.cocktailService.toggleSaveCocktail(id)
  }

  openAddDialog(): void {
    this.addDialogVisible.set(true);
  }

  openInventory(): void {
    this.routeState.patchMyBarState({ activeTab: 'inventory' });
    void this.router.navigate(['/my-bar']);
  }

  ngOnDestroy(): void {
    this.routeSubscription?.unsubscribe();
  }

}
