import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { ActivatedRoute } from '@angular/router';
import { CocktailService } from '../../services/cocktail.service';
import { DialogModule } from 'primeng/dialog';
import { AddCocktailDialog } from '../add-cocktail-dialog/add-cocktail-dialog';

@Component({
  selector: 'app-details',
  imports: [TagModule, DialogModule, ButtonModule, AddCocktailDialog],
  templateUrl: './details.html',
  styles: ``,
})
export class Details implements OnInit {

  activatedRoute = inject(ActivatedRoute)
  id = signal(this.activatedRoute.snapshot.paramMap.get('id'))

  public cocktailService = inject(CocktailService)
  cocktail = computed(() => this.cocktailService.getCocktail(this.id() || ''))
  saved = this.cocktailService.savedCocktails
  inventorySaving = this.cocktailService.barInventorySaving
  inventoryError = this.cocktailService.barInventoryError
  editDialogVisible = signal(false)
  ingredientStatuses = computed(() => {
    const inventory = this.cocktailService.barInventory();
    const statuses = new Map<string, { status: 'exact' | 'substitute' | 'missing'; substitute?: string }>();

    for (const ingredient of this.cocktail().ingredients) {
      const match = this.cocktailService.getInventoryMatch(ingredient.name, inventory);

      if (match.matched && !match.substitute) {
        statuses.set(ingredient.name, { status: 'exact' });
      } else if (match.substitute) {
        statuses.set(ingredient.name, { status: 'substitute', substitute: match.substitute });
      } else {
        statuses.set(ingredient.name, { status: 'missing' });
      }
    }

    return statuses;
  });

  calculate = signal({
    visible: false,
    count: 1
  })

  async ngOnInit(): Promise<void> {
    await this.cocktailService.loadBottleCatalog();
    await this.cocktailService.loadBarInventory();
  }

  openCalculateDialog() {
    this.calculate.update(calc => ({ ...calc, visible: true }))
  }

  toggleSaved() {
    this.cocktailService.toggleSaveCocktail(this.cocktail().id)
  }

  openEditDialog() {
    this.editDialogVisible.set(true)
  }

  incrementCount() {
    this.calculate.update(calc => ({ ...calc, count: calc.count + 1 }))
  }

  decrementCount() {
    this.calculate.update(calc => ({ ...calc, count: calc.count > 1 ? calc.count - 1 : 1 }))
  }

  async toggleIngredient(ingredientName: string): Promise<void> {
    const inventory = this.cocktailService.barInventory();
    const displayName = this.cocktailService.getDisplayIngredientName(ingredientName);

    if (inventory.has(displayName)) {
      await this.cocktailService.setBarInventory([...inventory].filter(item => item !== displayName));
      return;
    }

    await this.cocktailService.addIngredientToInventory(ingredientName);
  }
}
