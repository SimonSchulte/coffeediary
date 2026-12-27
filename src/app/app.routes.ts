import {Routes} from '@angular/router';

const espressos = () => import('./espressos/espressos.component').then((m) => m.EspressosComponent);
const handbrews = () => import('./handbrews/handbrews.component').then((m) => m.HandbrewsComponent);

export const routes: Routes = [
  {path: '', pathMatch: 'full', redirectTo: 'espressos'},
  {path: 'espressos', title: 'Espresso', loadComponent: espressos},
  {
    path: 'espressos/archiv',
    title: 'Espresso-Archiv',
    data: {archived: true},
    loadComponent: espressos,
  },
  {
    path: 'extractions',
    title: 'Bezüge',
    loadComponent: () =>
      import('./espressos/extraction-overview.component').then((m) => m.ExtractionOverviewComponent),
  },
  {path: 'handbrews', title: 'Handbrew', loadComponent: handbrews},
  {
    path: 'handbrews/archiv',
    title: 'Handbrew-Archiv',
    data: {archived: true},
    loadComponent: handbrews,
  },
  {
    path: 'handbrews/pulls',
    title: 'Aufgüsse',
    loadComponent: () =>
      import('./handbrews/handbrew-pulls-overview.component').then(
        (m) => m.HandbrewPullsOverviewComponent,
      ),
  },
  {
    path: 'personen',
    title: 'Personen',
    loadComponent: () => import('./people/people.component').then((m) => m.PeopleComponent),
  },
  {path: '**', redirectTo: 'espressos'},
];
