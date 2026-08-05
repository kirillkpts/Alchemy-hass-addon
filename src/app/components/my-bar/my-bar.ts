import { Component, inject, signal, computed, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { TabsModule } from 'primeng/tabs';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { BottleCatalogItem, CocktailService } from '../../services/cocktail.service';
import { Cocktail } from '../../common/cocktail/cocktail';
import { Router } from '@angular/router';
import { RouteStateService } from '../../services/route-state.service';

interface ShoppingItem {
    name: string;
    recipes: string[];
    checked: boolean;
}

interface InventoryUndo {
    ingredients: string[];
    label: string;
}

@Component({
    selector: 'app-my-bar',
    standalone: true,
    imports: [FormsModule, InputTextModule, Cocktail, TabsModule, ButtonModule, DrawerModule],
    templateUrl: './my-bar.html',
})
export class MyBar implements OnInit, OnDestroy {
    private readonly shoppingStorageKey = 'alchemy-shopping-checked';
    private cocktailService = inject(CocktailService);
    private router = inject(Router);
    private routeState = inject(RouteStateService);
    private savedState = this.routeState.getMyBarState();

    ingredients = this.cocktailService.availableIngredients;
    selectedIngredients = computed(() => [...this.cocktailService.barInventory()].sort());
    selectedIngredientGroups = computed(() => this.cocktailService.groupIngredients(this.selectedIngredients()));
    inventoryError = this.cocktailService.barInventoryError;
    inventorySaving = this.cocktailService.barInventorySaving;
    bottleCatalog = this.cocktailService.bottleCatalog;
    bottleCatalogError = this.cocktailService.bottleCatalogError;
    bottleCatalogSaving = this.cocktailService.bottleCatalogSaving;
    bottleTypeOptions = this.cocktailService.bottleTypeOptions;
    saved = this.cocktailService.savedCocktails;
    activeTab = signal(['match', 'inventory', 'shopping'].includes(this.savedState.activeTab)
        ? this.savedState.activeTab
        : 'match');
    openBuyDetails = signal<string | undefined>(undefined);
    inventorySearch = signal(this.savedState.inventorySearch);
    inventoryCategory = signal(this.savedState.inventoryCategory);
    catalogDrawerVisible = signal(false);
    catalogSearch = signal(this.savedState.catalogSearch);
    newBottleName = signal('');
    newBottleType = signal('rum');
    newBottleAliases = signal('');
    catalogReviewItems = computed(() => this.cocktailService.getCatalogReviewItems());
    shoppingChecked = signal<Set<string>>(this.loadShoppingChecked());
    shoppingNotice = signal<string | undefined>(undefined);
    inventoryUndo = signal<InventoryUndo | undefined>(undefined);
    private inventoryUndoTimer?: ReturnType<typeof setTimeout>;

    // Cache matchByInventory result to avoid calling it twice
    cachedMatchedCocktails = computed(() => this.matchByInventory());
    readyCocktails = computed(() => this.cachedMatchedCocktails().filter(item => item.shoppingIngredients.length === 0));
    nearCocktails = computed(() => this.cachedMatchedCocktails().filter(item => item.shoppingIngredients.length > 0));
    shoppingItems = computed<ShoppingItem[]>(() => {
        const recipesByIngredient = new Map<string, Set<string>>();

        for (const cocktail of this.nearCocktails()) {
            for (const ingredient of cocktail.shoppingIngredients) {
                const name = this.cocktailService.getDisplayIngredientName(ingredient);
                const recipes = recipesByIngredient.get(name) || new Set<string>();
                recipes.add(cocktail.title);
                recipesByIngredient.set(name, recipes);
            }
        }

        return [...recipesByIngredient.entries()]
            .map(([name, recipes]) => ({
                name,
                recipes: [...recipes].sort((a, b) => a.localeCompare(b, 'ru')),
                checked: this.shoppingChecked().has(name),
            }))
            .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    });
    uncheckedShoppingItems = computed(() => this.shoppingItems().filter(item => !item.checked));
    filteredIngredients = computed(() => {
        const search = this.inventorySearch().trim().toLowerCase();
        const category = this.inventoryCategory();

        return this.ingredients()
            .filter(ingredient => category === 'all' || this.getBottleType(ingredient) === category)
            .filter(ingredient => !search || this.cocktailService.searchIngredientText(ingredient).includes(search))
            .slice(0, search ? 80 : 120);
    });
    filteredIngredientGroups = computed(() => this.cocktailService.groupIngredients(this.filteredIngredients()));
    categoryOptions = computed(() => {
        const availableTypes = new Set(this.ingredients().map(ingredient => this.getBottleType(ingredient)));
        return [
            { key: 'all', label: 'Все' },
            ...this.bottleTypeOptions.filter(type => availableTypes.has(type.key)),
        ];
    });
    filteredCatalog = computed(() => {
        const search = this.catalogSearch().trim().toLowerCase();
        return this.bottleCatalog()
            .filter(item => !search ||
                this.cocktailService.searchIngredientText(item.displayName).includes(search) ||
                item.aliases.some(alias => alias.toLowerCase().includes(search)) ||
                item.originalNames.some(original => original.toLowerCase().includes(search)))
            .slice(0, 120);
    });

    async ngOnInit(): Promise<void> {
        await this.cocktailService.loadBottleCatalog();
        await this.cocktailService.loadBarInventory();
    }

    ngOnDestroy(): void {
        if (this.inventoryUndoTimer) clearTimeout(this.inventoryUndoTimer);
    }

    private matchByInventory() {
        const selected = new Set(this.selectedIngredients());
        if (selected.size === 0) return [];

        return this.cocktailService.cocktails().map(cocktail => {
            const blockingMissing: string[] = [];
            const shoppingIngredients: string[] = [];
            const substitutions: { required: string; substitute: string }[] = [];

            for (const ingredient of cocktail.ingredients) {
                const match = this.cocktailService.getInventoryMatch(ingredient.name, selected);
                if (!match.matched) {
                    if (this.cocktailService.isEasyBuyIngredient(ingredient.name)) {
                        shoppingIngredients.push(ingredient.name);
                    } else {
                        blockingMissing.push(ingredient.name);
                    }
                } else if (match.substitute) {
                    substitutions.push({
                        required: ingredient.name,
                        substitute: match.substitute,
                    });
                }
            }

            return {
                ...cocktail,
                missingCount: blockingMissing.length,
                missingIngredients: blockingMissing,
                shoppingIngredients,
                substitutions
            };
        })
            .filter(item => !item.incompleteIngredients && item.missingCount === 0)
            .sort((a, b) => a.shoppingIngredients.length - b.shoppingIngredients.length);
    }

    updateInventory(ingredients: string[]) {
        void this.cocktailService.setBarInventory(ingredients);
    }

    addIngredient(ingredient: string) {
        void this.cocktailService.setBarInventory([...this.selectedIngredients(), ingredient]);
    }

    toggleIngredient(ingredient: string) {
        if (this.cocktailService.barInventory().has(ingredient)) {
            this.removeIngredient(ingredient);
        } else {
            this.addIngredient(ingredient);
        }
    }

    clearInventory() {
        this.offerInventoryUndo(this.selectedIngredients(), 'Бар очищен');
        void this.cocktailService.setBarInventory([]);
    }

    removeIngredient(ingredient: string) {
        this.offerInventoryUndo(this.selectedIngredients(), `${ingredient} убран из бара`);
        void this.cocktailService.setBarInventory(
            this.selectedIngredients().filter(item => item !== ingredient)
        );
    }

    undoInventoryChange(): void {
        const undo = this.inventoryUndo();
        if (!undo) return;

        this.inventoryUndo.set(undefined);
        if (this.inventoryUndoTimer) clearTimeout(this.inventoryUndoTimer);
        void this.cocktailService.setBarInventory(undo.ingredients);
    }

    isIngredientSelected(ingredient: string): boolean {
        return this.cocktailService.barInventory().has(ingredient);
    }

    setInventoryCategory(category: string) {
        this.inventoryCategory.set(category);
        this.routeState.patchMyBarState({ inventoryCategory: category });
    }

    openCatalogDrawer() {
        this.catalogDrawerVisible.set(true);
    }

    setActiveTab(value: string | number | undefined) {
        if (typeof value === 'string') {
            this.activeTab.set(value);
            this.routeState.patchMyBarState({ activeTab: value });
        }
    }

    setInventorySearch(value: string) {
        this.inventorySearch.set(value);
        this.routeState.patchMyBarState({ inventorySearch: value });
    }

    setCatalogSearch(value: string) {
        this.catalogSearch.set(value);
        this.routeState.patchMyBarState({ catalogSearch: value });
    }

    goToDetails(id: string) {
        this.router.navigate(['browse', id]);
    }

    save(id: string) {
        this.cocktailService.toggleSaveCocktail(id);
    }

    toggleBuyDetails(id: string) {
        this.openBuyDetails.update(current => current === id ? undefined : id);
    }

    toggleShoppingItem(name: string): void {
        const next = new Set(this.shoppingChecked());
        if (next.has(name)) next.delete(name);
        else next.add(name);
        this.shoppingChecked.set(next);
        this.persistShoppingChecked(next);
    }

    async addShoppingItemToBar(name: string): Promise<void> {
        await this.cocktailService.addIngredientToInventory(name);
        const next = new Set(this.shoppingChecked());
        next.add(name);
        this.shoppingChecked.set(next);
        this.persistShoppingChecked(next);
    }

    async copyShoppingList(): Promise<void> {
        const lines = this.uncheckedShoppingItems().map(item => `- ${item.name}`);
        if (lines.length === 0) {
            this.shoppingNotice.set('Список покупок уже отмечен');
            return;
        }

        try {
            await navigator.clipboard.writeText(`Купить для домашнего бара:\n${lines.join('\n')}`);
            this.shoppingNotice.set('Список скопирован');
        } catch {
            this.shoppingNotice.set('Не удалось скопировать список');
        }
    }

    async shareShoppingList(): Promise<void> {
        const text = this.uncheckedShoppingItems().map(item => `- ${item.name}`).join('\n');
        if (!text) {
            this.shoppingNotice.set('Список покупок уже отмечен');
            return;
        }

        if (navigator.share) {
            try {
                await navigator.share({ title: 'Покупки для домашнего бара', text });
                this.shoppingNotice.set('Список готов к отправке');
                return;
            } catch (error) {
                if (error instanceof DOMException && error.name === 'AbortError') return;
            }
        }

        await this.copyShoppingList();
    }

    recipeCountLabel(count: number): string {
        const mod10 = count % 10;
        const mod100 = count % 100;
        if (mod10 === 1 && mod100 !== 11) return 'рецепта';
        if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'рецепта';
        return 'рецептов';
    }

    addCatalogBottle() {
        const name = this.newBottleName().trim();
        if (!name) return;

        const aliases = this.parseAliases(this.newBottleAliases());
        const exists = this.bottleCatalog().some(item =>
            this.cocktailService.searchIngredientText(item.displayName).includes(name.toLowerCase())
        );
        if (exists) return;

        void this.cocktailService.setBottleCatalog([
            ...this.bottleCatalog(),
            this.cocktailService.createBottleCatalogItem(name, this.newBottleType(), aliases, true),
        ]);

        this.newBottleName.set('');
        this.newBottleAliases.set('');
    }

    updateCatalogBottle(id: string, patch: Partial<BottleCatalogItem>) {
        const next = this.bottleCatalog().map(item =>
            item.id === id
                ? {
                    ...item,
                    ...patch,
                    name: patch.displayName?.trim() || patch.name?.trim() || item.name,
                    displayName: patch.displayName?.trim() || patch.name?.trim() || item.displayName,
                    aliases: patch.aliases || item.aliases,
                }
                : item
        );

        void this.cocktailService.setBottleCatalog(next);

        const original = this.bottleCatalog().find(item => item.id === id);
        const newName = patch.displayName?.trim() || patch.name?.trim();
        if (original && newName && newName !== original.displayName && this.selectedIngredients().includes(original.displayName)) {
            void this.cocktailService.setBarInventory([
                ...this.selectedIngredients().filter(item => item !== original.displayName),
                newName,
            ]);
        }
    }

    updateCatalogAliases(id: string, aliasesText: string) {
        this.updateCatalogBottle(id, { aliases: this.parseAliases(aliasesText) });
    }

    deleteCatalogBottle(id: string) {
        void this.cocktailService.setBottleCatalog(
            this.bottleCatalog().filter(item => item.id !== id)
        );
    }

    private parseAliases(value: string): string[] {
        return [...new Set(value
            .split(',')
            .map(item => item.trim())
            .filter(Boolean))];
    }

    private loadShoppingChecked(): Set<string> {
        if (typeof localStorage === 'undefined') return new Set();

        try {
            const saved = JSON.parse(localStorage.getItem(this.shoppingStorageKey) || '[]');
            return new Set(Array.isArray(saved) ? saved.filter((item): item is string => typeof item === 'string') : []);
        } catch {
            return new Set();
        }
    }

    private persistShoppingChecked(items: Set<string>): void {
        if (typeof localStorage === 'undefined') return;
        localStorage.setItem(this.shoppingStorageKey, JSON.stringify([...items]));
    }

    private offerInventoryUndo(ingredients: string[], label: string): void {
        if (this.inventoryUndoTimer) clearTimeout(this.inventoryUndoTimer);
        this.inventoryUndo.set({ ingredients: [...ingredients], label });
        this.inventoryUndoTimer = setTimeout(() => this.inventoryUndo.set(undefined), 6000);
    }

    private getBottleType(ingredient: string): string {
        return this.bottleCatalog().find(item => item.displayName === ingredient || item.name === ingredient)?.type || 'garnish';
    }
}
