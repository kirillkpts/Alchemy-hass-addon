import { Routes } from '@angular/router';
import { Parent } from './common/parent/parent';

export const routes: Routes = [
    { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    {
        path: '', component: Parent, children: [
            {
                path: 'dashboard',
                loadComponent: () => import('./components/dashboard/dashboard').then(module => module.Dashboard),
            },
            {
                path: 'my-bar',
                loadComponent: () => import('./components/my-bar/my-bar').then(module => module.MyBar),
            },
            {
                path: 'browse',
                loadComponent: () => import('./components/browse/browse').then(module => module.Browse),
                data: { type: 'favourite' },
            },
            {
                path: 'browse/:id',
                loadComponent: () => import('./components/details/details').then(module => module.Details),
            },
            {
                path: 'favourite',
                loadComponent: () => import('./components/browse/browse').then(module => module.Browse),
                data: { type: 'favourite' },
            },
            { path: '**', redirectTo: 'browse' }
        ]
    }
];
