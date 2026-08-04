import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { TabsModule } from 'primeng/tabs';
import { ButtonModule } from 'primeng/button';
import { DrawerModule } from 'primeng/drawer';
import { BottleCatalogItem, CocktailService } from '../../services/cocktail.service';
import { Cocktail } from '../../common/cocktail/cocktail';
import { Router, RouterLink } from '@angular/router';
import { RouteStateService } from '../../services/route-state.service';

@Component({
    selector: 'app-my-bar',
    standalone: true,
    imports: [FormsModule, InputTextModule, Cocktail, TabsModule, ButtonModule, DrawerModule, RouterLink],
    templateUrl: './my-bar.html',
})
export class MyBar implements OnInit {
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
    activeTab = signal(this.savedState.activeTab);
    openBuyDetails = signal<string | undefined>(undefined);
    inventorySearch = signal(this.savedState.inventorySearch);
    inventoryCategory = signal(this.savedState.inventoryCategory);
    catalogDrawerVisible = signal(false);
    catalogSearch = signal(this.savedState.catalogSearch);
    newBottleName = signal('');
    newBottleType = signal('rum');
    newBottleAliases = signal('');
    catalogReviewItems = computed(() => this.cocktailService.getCatalogReviewItems());

    savedCocktailsList = computed(() => {
        const savedIds = this.saved();
        if (savedIds.size === 0) return [];
        return this.cocktailService.cocktails().filter(c => savedIds.has(c.id));
    });

    // Cache matchByInventory result to avoid calling it twice
    cachedMatchedCocktails = computed(() => this.matchByInventory());
    readyCocktails = computed(() => this.cachedMatchedCocktails().filter(item => item.shoppingIngredients.length === 0));
    nearCocktails = computed(() => this.cachedMatchedCocktails().filter(item => item.shoppingIngredients.length > 0));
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
            .filter(item => item.missingCount === 0)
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
        void this.cocktailService.setBarInventory([]);
    }

    removeIngredient(ingredient: string) {
        void this.cocktailService.setBarInventory(
            this.selectedIngredients().filter(item => item !== ingredient)
        );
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

    private getBottleType(ingredient: string): string {
        return this.bottleCatalog().find(item => item.displayName === ingredient || item.name === ingredient)?.type || 'garnish';
    }
}
