import { Component, computed, inject, input, output } from '@angular/core';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { CocktailModel } from '../../models/cocktail.model';
import { CocktailAvailability, CocktailService } from '../../services/cocktail.service';

@Component({
  selector: 'app-cocktail',
  imports: [TagModule, ButtonModule],
  templateUrl: './cocktail.html',
  styles: ``,
})
export class Cocktail {
  cocktailService = inject(CocktailService);
  cocktail = input<CocktailModel | undefined>()
  saved = input<boolean>(false)
  onOpen = output<void>()
  onSave = output<void>()
  availability = computed<CocktailAvailability | undefined>(() => {
    const item = this.cocktail();
    return item ? this.cocktailService.getCocktailAvailability(item) : undefined;
  });
}
