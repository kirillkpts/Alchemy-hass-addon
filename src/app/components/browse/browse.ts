import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { ButtonModule } from 'primeng/button';
import { Router, ActivatedRoute } from '@angular/router';
import { Cocktail } from '../../common/cocktail/cocktail';
import { CocktailService } from '../../services/cocktail.service';
import { RouteStateService } from '../../services/route-state.service';

type BrowseIntent = 'all' | 'ready' | 'near' | 'saved' | 'quick';

@Component({
  selector: 'app-browse',
  imports: [InputTextModule, Cocktail, ButtonModule, FormsModule, CommonModule],
  templateUrl: './browse.html',
  styles: ``,
})
export class Browse {
  router = inject(Router)
  activatedRoute = inject(ActivatedRoute)
  browse = computed(() => this.activatedRoute.snapshot.url[0]?.path === 'browse')

  private cocktailService = inject(CocktailService);
  private routeState = inject(RouteStateService);
  private routeKey = computed(() => this.browse() ? '/browse' : '/favourite');
  saved = this.cocktailService.savedCocktails;
  spirits = this.cocktailService.uniqueSpirits;

  searchValue = signal<string>(this.routeState.getBrowseState(this.routeKey()).searchValue);
  selectedSpirit = signal<string>(this.routeState.getBrowseState(this.routeKey()).selectedSpirit);
  selectedIntent = signal<BrowseIntent>('all');
  filtersOpen = signal(false);

  intentOptions: { key: BrowseIntent; label: string; icon: string }[] = [
    { key: 'all', label: 'Все', icon: 'apps' },
    { key: 'ready', label: 'Готово сейчас', icon: 'check_circle' },
    { key: 'near', label: 'Докупить 1', icon: 'shopping_cart' },
    { key: 'saved', label: 'Избранное', icon: 'favorite' },
    { key: 'quick', label: 'Быстро', icon: 'timer' },
  ];

  private baseCocktails = computed(() => {
    const saved = this.saved();
    return this.browse()
      ? this.cocktailService.cocktails()
      : this.cocktailService.cocktails().filter(x => saved.has(x.id));
  });

  cocktails = computed(() => {
    const search = this.searchValue().toLowerCase();
    const spirit = this.selectedSpirit();
    const saved = this.saved();
    let filtered = this.baseCocktails();

    if (spirit !== 'Все') {
      filtered = filtered.filter(x => x.base === spirit);
    }

    if (search) {
      filtered = filtered.filter(x =>
        x.title.toLowerCase().includes(search) ||
        x.ingredients.some(ing => ing.name.toLowerCase().includes(search))
      );
    }

    const intent = this.selectedIntent();
    if (intent !== 'all') {
      filtered = filtered.filter(item => {
        const availability = this.cocktailService.getCocktailAvailability(item);
        if (intent === 'ready') return availability.status !== 'missing'
            && availability.status !== 'incomplete'
            && availability.missingCount === 0;
        if (intent === 'near') {
          return availability.missingCount === 1
            && availability.missingIngredients.every(ingredient => this.cocktailService.isEasyBuyIngredient(ingredient));
        }
        if (intent === 'saved') return saved.has(item.id);
        return item.steps.length > 0 && item.steps.length <= 3;
      });
    }

    return filtered;
  });

  selectedIntentLabel = computed(() => this.intentOptions.find(item => item.key === this.selectedIntent())?.label || 'Все');

  setSearchValue(value: string) {
    this.searchValue.set(value);
    this.routeState.patchBrowseState(this.routeKey(), { searchValue: value });
  }

  setSelectedSpirit(value: string) {
    this.selectedSpirit.set(value);
    this.routeState.patchBrowseState(this.routeKey(), { selectedSpirit: value });
    this.filtersOpen.set(false);
  }

  clearSearch() {
    this.setSearchValue('');
  }

  setIntent(value: BrowseIntent): void {
    this.selectedIntent.set(value);
  }

  resetFilters(): void {
    this.setSearchValue('');
    this.setSelectedSpirit('Все');
    this.setIntent('all');
  }

  toggleFilters(): void {
    this.filtersOpen.update(value => !value);
  }

  goToDetails(id: string) {
    this.router.navigate(['browse', id])
  }

  save(id: string) {
    this.cocktailService.toggleSaveCocktail(id)
  }

}
