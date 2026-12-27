import {provideZonelessChangeDetection} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {CoffeesApi} from '../backend/coffees.api';
import {SnackBarService} from '../services/snack-bar.service';
import CoffeeDialog, {CoffeeDialogData} from './coffee-dialog.component';

describe('CoffeeDialog', () => {
  const api = {create: jasmine.createSpy(), update: jasmine.createSpy()};
  const entries = {espresso: null, handbrew: null, aeropress: null};

  beforeEach(() => {
    api.create.calls.reset();
    api.update.calls.reset();
    api.create.and.resolveTo(entries);
    api.update.and.resolveTo(entries);
  });

  async function render(data: CoffeeDialogData) {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {provide: CoffeesApi, useValue: api},
        {provide: MatDialogRef, useValue: {close: () => undefined}},
        {provide: SnackBarService, useValue: {open: () => undefined}},
        {provide: MAT_DIALOG_DATA, useValue: data},
      ],
    });
    const fixture = TestBed.createComponent(CoffeeDialog);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const field = (name: string) => el.querySelector<HTMLInputElement>(`[formControlName=${name}]`);
    return {
      el,
      field,
      method: (index: number) => el.querySelectorAll<HTMLInputElement>('[type=checkbox]')[index],
      type: (name: string, text: string) => {
        field(name)!.value = text;
        field(name)!.dispatchEvent(new Event('input'));
      },
      submit: () => el.querySelector('form')!.dispatchEvent(new Event('submit')),
      stable: () => fixture.whenStable(),
    };
  }

  it('legt einen Kaffee für alle drei Zubereitungen an', async () => {
    const d = await render({method: 'handbrew'});
    expect([0, 1, 2].map((i) => d.method(i).checked)).toEqual([false, true, false]);
    expect(d.field('ratio')).toBeNull();
    d.type('name', ' Cuba ');
    d.type('vendor', 'Rösterei');
    d.method(0).click();
    d.method(2).click();
    await d.stable();
    d.type('grinder_setting', '4,25');
    d.submit();
    await d.stable();
    expect(api.create).toHaveBeenCalledOnceWith({
      name: 'Cuba',
      vendor: 'Rösterei',
      methods: ['espresso', 'handbrew', 'aeropress'],
      espresso: {grinder_setting: 4.25, gramms: 18, ratio: 2, runtime: 25},
    });
  });

  it('speichert nicht ohne Zubereitung', async () => {
    const d = await render({method: 'aeropress'});
    d.type('name', 'Cuba');
    d.type('vendor', 'Rösterei');
    d.method(2).click();
    d.submit();
    await d.stable();
    expect(api.create).not.toHaveBeenCalled();
    expect(d.el.textContent).toContain('mindestens eine Zubereitung');
  });

  it('lässt vorhandene Zubereitungen und das Espresso-Rezept aus anderen Listen unangetastet', async () => {
    const coffee = {coffee_id: 7, name: 'Cuba', vendor: 'R', methods: ['espresso', 'handbrew']};
    const d = await render({method: 'handbrew', coffee} as CoffeeDialogData);
    expect([0, 1, 2].map((i) => d.method(i).disabled)).toEqual([true, true, false]);
    expect(d.field('ratio')).toBeNull();
    d.method(2).click();
    d.submit();
    await d.stable();
    expect(api.update).toHaveBeenCalledOnceWith(7, {
      name: 'Cuba',
      vendor: 'R',
      methods: ['espresso', 'handbrew', 'aeropress'],
      espresso: null,
    });
  });
});
