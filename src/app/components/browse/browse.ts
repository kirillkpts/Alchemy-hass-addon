import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { ButtonModule } from 'primeng/button';
import { Router, ActivatedRoute } from '@angular/router';
import { Cocktail } from '../../common/cocktail/cocktail';
import { CocktailService } from '../../services/cocktail.service';
import { RouteStateService } from '../../services/route-state.service';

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

  private baseCocktails = computed(() => {
    const saved = this.saved();
    return this.browse()
      ? this.cocktailService.cocktails()
      : this.cocktailService.cocktails().filter(x => saved.has(x.id));
  });

  cocktails = computed(() => {
    const search = this.searchValue().toLowerCase();
    const spirit = this.selectedSpirit();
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

    return filtered;
  });

  setSearchValue(value: string) {
    this.searchValue.set(value);
    this.routeState.patchBrowseState(this.routeKey(), { searchValue: value });
  }

  setSelectedSpirit(value: string) {
    this.selectedSpirit.set(value);
    this.routeState.patchBrowseState(this.routeKey(), { selectedSpirit: value });
  }

  clearSearch() {
    this.setSearchValue('');
  }

  goToDetails(id: string) {
    this.router.navigate(['browse', id])
  }

  save(id: string) {
    this.cocktailService.toggleSaveCocktail(id)
  }

}
