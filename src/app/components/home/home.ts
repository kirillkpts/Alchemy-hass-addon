import { Component, inject, computed, OnInit, OnDestroy, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { RouterLink } from "@angular/router";
import { CarouselModule } from 'primeng/carousel';
import { CocktailService } from '../../services/cocktail.service';
import { ThemeService } from '../../services/theme.service';

@Component({
  selector: 'app-home',
  imports: [ButtonModule, TagModule, RouterLink, CarouselModule],
  templateUrl: './home.html',
  styles: ``,
})
export class Home implements OnInit, OnDestroy {

  cocktailService = inject(CocktailService)
  cocktails = this.cocktailService.cocktails

  heroImage = signal<string>('old-fashioned.webp');
  private intervalId: any;

  ngOnInit() {
    this.updateHeroImage();
    this.intervalId = setInterval(() => {
      this.updateHeroImage();
    }, 5000); // Change every 5 seconds
  }

  ngOnDestroy() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }

  updateHeroImage() {
    const list = this.cocktails();
    if (list.length > 0) {
      const random = list[Math.floor(Math.random() * list.length)];
      this.heroImage.set(random.img);
    }
  }

  // Theme service
  themeService = inject(ThemeService);

  window = window

  features = [
    {
      icon: 'search',
      title: 'Поиск рецептов',
      description: 'Умный поиск помогает найти напитки по ингредиентам, которые уже есть в вашем баре.',
      link: '/browse'
    },
    {
      icon: 'bookmark',
      title: 'Избранное',
      description: 'Собирайте личный цифровой бар, сохраняйте любимые рецепты и быстро возвращайтесь к ним.',
      link: '/my-bar'
    },
    {
      icon: 'calculate',
      title: 'Калькулятор ингредиентов',
      description: 'Готовитесь к вечеринке? Пересчитайте ингредиенты для любого количества порций.',
      link: '/browse'
    }
  ]

  responsiveOptions = [
    {
      breakpoint: '1400px',
      numVisible: 2,
      numScroll: 1
    },
    {
      breakpoint: '1199px',
      numVisible: 3,
      numScroll: 1
    },
    {
      breakpoint: '767px',
      numVisible: 2,
      numScroll: 1
    },
    {
      breakpoint: '575px',
      numVisible: 1,
      numScroll: 1
    }
  ]

  trending = computed(() => {
    const trendingIds = ['long-island-iced-tea', 'dry-martini', 'margarita', 'old-fashioned', 'sex-on-the-beach', 'mojito']
    return this.cocktails().filter(x => trendingIds.includes(x.id))
  })
}
