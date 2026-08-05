import { CommonModule } from '@angular/common';
import { Component, computed, effect, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { DialogModule } from 'primeng/dialog';
import { CocktailModel } from '../../models/cocktail.model';
import { CocktailService } from '../../services/cocktail.service';

type AddMode = 'manual' | 'link-manual' | 'link-ai';
type FlowStep = 1 | 2 | 3;

const emptyDraft = (): CocktailModel => ({
  id: '',
  title: '',
  description: '',
  base: '',
  ingredients: [{ name: '', amount: 0, unit: 'мл' }],
  garnish: '',
  steps: [''],
  img: '',
  glass: '',
});

@Component({
  selector: 'app-add-cocktail-dialog',
  imports: [CommonModule, DialogModule, FormsModule],
  templateUrl: './add-cocktail-dialog.html',
})
export class AddCocktailDialog {
  private cocktailService = inject(CocktailService);
  private router = inject(Router);

  visible = model(false);
  editCocktail = input<CocktailModel | undefined>(undefined);
  mode = signal<AddMode>('manual');
  flowStep = signal<FlowStep>(1);
  flowSteps: FlowStep[] = [1, 2, 3];
  draft = signal<CocktailModel>(emptyDraft());
  importUrl = signal('');
  importText = signal('');
  imageDataUrl = signal<string | undefined>(undefined);
  busy = signal(false);
  error = signal<string | undefined>(undefined);
  ingredientSuggestions = computed(() => this.cocktailService.getIngredientSuggestions(this.draft().ingredients));
  private opener?: HTMLElement;

  constructor() {
    effect(() => {
      if (!this.visible()) {
        this.restoreFocus();
        return;
      }

      if (!this.opener && typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
        this.opener = document.activeElement;
      }

      void this.cocktailService.loadBottleCatalog();
      const cocktail = this.editCocktail();
      if (cocktail) {
        this.loadDraft(cocktail);
      } else {
        this.reset();
      }
    });
  }

  private restoreFocus(): void {
    const opener = this.opener;
    if (!opener) return;

    this.opener = undefined;
    queueMicrotask(() => {
      if (opener.isConnected) {
        opener.focus();
        return;
      }

      document.querySelector<HTMLElement>('button[aria-label="Добавить коктейль"]')?.focus();
    });
  }

  header(): string {
    return this.editCocktail() ? 'Редактировать коктейль' : 'Добавить коктейль';
  }

  imagePreview(): string {
    return this.imageDataUrl() || this.cocktailService.imageUrl(this.draft().img);
  }

  reset(): void {
    this.mode.set('manual');
    this.flowStep.set(1);
    this.draft.set(emptyDraft());
    this.importUrl.set('');
    this.importText.set('');
    this.imageDataUrl.set(undefined);
    this.error.set(undefined);
    this.busy.set(false);
  }

  clearImport(): void {
    this.importUrl.set('');
    this.importText.set('');
    this.draft.set(emptyDraft());
    this.imageDataUrl.set(undefined);
    this.error.set(undefined);
    this.flowStep.set(1);
  }

  private loadDraft(cocktail: CocktailModel): void {
    this.mode.set('manual');
    this.flowStep.set(2);
    this.draft.set({
      ...emptyDraft(),
      ...cocktail,
      ingredients: cocktail.ingredients.length
        ? cocktail.ingredients.map(item => ({ ...item }))
        : emptyDraft().ingredients,
      steps: cocktail.steps.length ? [...cocktail.steps] : emptyDraft().steps,
    });
    this.importUrl.set('');
    this.importText.set('');
    this.imageDataUrl.set(undefined);
    this.error.set(undefined);
    this.busy.set(false);
  }

  setMode(mode: AddMode): void {
    this.mode.set(mode);
    this.error.set(undefined);
  }

  updateDraft(patch: Partial<CocktailModel>): void {
    this.draft.update(current => ({ ...current, ...patch }));
  }

  updateIngredient(index: number, key: 'name' | 'amount' | 'unit', value: string | number): void {
    this.draft.update(current => ({
      ...current,
      ingredients: current.ingredients.map((item, itemIndex) => itemIndex === index
        ? { ...item, [key]: key === 'amount' ? Number(value) || 0 : String(value) }
        : item),
    }));
  }

  ingredientAutocomplete(value: string) {
    return this.cocktailService.getIngredientAutocompleteOptions(value);
  }

  applyIngredientSuggestion(original: string, suggested: string): void {
    this.draft.update(current => ({
      ...current,
      ingredients: current.ingredients.map(item => item.name.trim() === original
        ? { ...item, name: suggested }
        : item),
    }));
  }

  applyAllIngredientSuggestions(): void {
    const suggestions = new Map(this.ingredientSuggestions().map(item => [item.original, item.suggested]));
    this.draft.update(current => ({
      ...current,
      ingredients: current.ingredients.map(item => suggestions.has(item.name.trim())
        ? { ...item, name: suggestions.get(item.name.trim()) || item.name }
        : item),
    }));
  }

  addIngredient(): void {
    this.draft.update(current => ({
      ...current,
      ingredients: [...current.ingredients, { name: '', amount: 0, unit: 'мл' }],
    }));
  }

  removeIngredient(index: number): void {
    this.draft.update(current => ({
      ...current,
      ingredients: current.ingredients.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  updateStep(index: number, value: string): void {
    this.draft.update(current => ({
      ...current,
      steps: current.steps.map((item, itemIndex) => itemIndex === index ? value : item),
    }));
  }

  addStep(): void {
    this.draft.update(current => ({ ...current, steps: [...current.steps, ''] }));
  }

  removeStep(index: number): void {
    this.draft.update(current => ({
      ...current,
      steps: current.steps.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  async parseImport(): Promise<void> {
    this.busy.set(true);
    this.error.set(undefined);

    try {
      const useAi = this.mode() === 'link-ai';
      await this.cocktailService.loadBottleCatalog();
      const result = await this.cocktailService.importCocktail({
        url: this.importUrl().trim() || undefined,
        text: this.importText().trim() || undefined,
      }, useAi);
      
      this.draft.set({
        ...emptyDraft(),
        ...result.cocktail,
        ingredients: result.cocktail.ingredients.length ? result.cocktail.ingredients : emptyDraft().ingredients,
        steps: result.cocktail.steps.length ? result.cocktail.steps : emptyDraft().steps,
      });
      this.flowStep.set(2);
      
      // Set image from import if available
      if (result.imageDataUrl) {
        this.imageDataUrl.set(result.imageDataUrl);
      }
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Не удалось разобрать рецепт.');
    } finally {
      this.busy.set(false);
    }
  }

  stepTitle(step: FlowStep): string {
    return step === 1 ? 'Источник' : step === 2 ? 'Проверка' : 'Сохранение';
  }

  nextStep(): void {
    if (this.flowStep() === 1) {
      if (this.mode() === 'manual') {
        this.flowStep.set(2);
      } else {
        void this.parseImport();
      }
      return;
    }

    if (this.flowStep() === 2) this.flowStep.set(3);
  }

  previousStep(): void {
    if (this.flowStep() === 3) {
      this.flowStep.set(2);
    } else if (this.flowStep() === 2) {
      this.flowStep.set(1);
    }
  }

  onPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => this.imageDataUrl.set(typeof reader.result === 'string' ? reader.result : undefined);
    reader.readAsDataURL(file);
  }

  async save(): Promise<void> {
    this.busy.set(true);
    this.error.set(undefined);

    try {
      const cleanDraft = {
        ...this.draft(),
        ingredients: this.draft().ingredients.filter(item => item.name.trim()),
        steps: this.draft().steps.map(item => item.trim()).filter(Boolean),
      };

      const saved = this.editCocktail()
        ? await this.cocktailService.updateCocktail(cleanDraft, this.imageDataUrl())
        : await this.cocktailService.saveCocktail(cleanDraft, this.imageDataUrl());
      this.visible.set(false);
      this.reset();
      await this.router.navigate(['browse', saved.id]);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'Не удалось сохранить коктейль.');
    } finally {
      this.busy.set(false);
    }
  }
}
