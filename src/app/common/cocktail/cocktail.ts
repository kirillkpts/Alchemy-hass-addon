import { Component, inject, input, output } from '@angular/core';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { CocktailModel } from '../../models/cocktail.model';
import { CocktailService } from '../../services/cocktail.service';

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
}
