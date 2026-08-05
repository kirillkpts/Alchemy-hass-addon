import { Component, effect, inject, signal, computed, OnInit } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { CocktailService } from '../../services/cocktail.service';
import { DialogModule } from 'primeng/dialog';
import { AddCocktailDialog } from '../add-cocktail-dialog/add-cocktail-dialog';
import { CocktailModel } from '../../models/cocktail.model';
import { map } from 'rxjs';

const EMPTY_COCKTAIL: CocktailModel = {
  id: '',
  title: '',
  description: '',
  base: '',
  ingredients: [],
  garnish: '',
  steps: [],
  img: '',
  glass: '',
};

@Component({
  selector: 'app-details',
  imports: [TagModule, DialogModule, ButtonModule, AddCocktailDialog, RouterLink],
  templateUrl: './details.html',
  styles: ``,
})
export class Details implements OnInit {

  activatedRoute = inject(ActivatedRoute)
  private router = inject(Router)
  private title = inject(Title)
  id = toSignal(this.activatedRoute.paramMap.pipe(map(params => params.get('id'))), {
    initialValue: this.activatedRoute.snapshot.paramMap.get('id'),
  });

  public cocktailService = inject(CocktailService)
  cocktail = computed(() => this.cocktailService.getCocktail(this.id() || '') ?? EMPTY_COCKTAIL)
  missing = computed(() => !this.cocktailService.getCocktail(this.id() || ''))
  saved = this.cocktailService.savedCocktails
  inventorySaving = this.cocktailService.barInventorySaving
  inventoryError = this.cocktailService.barInventoryError
  editDialogVisible = signal(false)
  completedSteps = signal<Set<number>>(new Set());
  shareNotice = signal<string | undefined>(undefined);
  private lastStepCocktailId: string | null = null;
  stepsProgress = computed(() => ({
    done: this.completedSteps().size,
    total: this.cocktail().steps.length,
  }));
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
  hasIncompleteIngredients = computed(() => (this.cocktail().incompleteIngredients || 0) > 0);
  readyToMake = computed(() => !this.hasIncompleteIngredients()
    && this.cocktail().ingredients.length > 0
    && [...this.ingredientStatuses().values()].every(item => item.status !== 'missing'));
  hasSubstitutions = computed(() => [...this.ingredientStatuses().values()].some(item => item.status === 'substitute'));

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

  goBack(): void {
    this.router.navigate(['/browse']);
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

  constructor() {
    effect(() => {
      const currentId = this.id();
      if (currentId === this.lastStepCocktailId) return;
      this.lastStepCocktailId = currentId;
      this.completedSteps.set(new Set());
    });

    effect(() => {
      const recipeTitle = this.cocktail().title;
      this.title.setTitle(recipeTitle ? `${recipeTitle} — Alchemy` : 'Рецепт не найден — Alchemy');
    });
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

  toggleStep(index: number): void {
    const next = new Set(this.completedSteps());
    if (next.has(index)) next.delete(index);
    else next.add(index);
    this.completedSteps.set(next);
  }

  isStepComplete(index: number): boolean {
    return this.completedSteps().has(index);
  }

  async copyIngredients(): Promise<void> {
    const text = this.cocktail().ingredients
      .map(item => this.cocktailService.formatIngredient(item))
      .join('\n');
    await this.copyText(text, 'Ингредиенты скопированы');
  }

  async shareRecipe(): Promise<void> {
    const cocktail = this.cocktail();
    const text = `${cocktail.title}\n${cocktail.ingredients.map(item => this.cocktailService.formatIngredient(item)).join('\n')}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: cocktail.title, text, url: window.location.href });
        this.shareNotice.set('Готово к отправке');
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }

    await this.copyText(text, 'Рецепт скопирован');
  }

  private async copyText(text: string, successMessage: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.shareNotice.set(successMessage);
      window.setTimeout(() => this.shareNotice.set(undefined), 2500);
    } catch {
      this.shareNotice.set('Не удалось скопировать');
    }
  }
}
