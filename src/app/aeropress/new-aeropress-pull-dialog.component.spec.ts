import {provideZonelessChangeDetection} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {AeropressesApi} from '../backend/aeropresses.api';
import {SnackBarService} from '../services/snack-bar.service';
import NewAeropressPullDialog from './new-aeropress-pull-dialog.component';

describe('NewAeropressPullDialog', () => {
  const api = {createAeropressPull: jasmine.createSpy()};

  async function save(values: Record<string, string>) {
    api.createAeropressPull.calls.reset();
    api.createAeropressPull.and.resolveTo([{id: 1}]);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {provide: AeropressesApi, useValue: api},
        {provide: MatDialogRef, useValue: {close: () => undefined}},
        {provide: SnackBarService, useValue: {open: () => undefined}},
        {provide: MAT_DIALOG_DATA, useValue: {aeropress: {id: 3, name: 'Kenia'}}},
      ],
    });
    const fixture = TestBed.createComponent(NewAeropressPullDialog);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    for (const [name, text] of Object.entries(values)) {
      const input = el.querySelector<HTMLInputElement>(`[formControlName=${name}]`)!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
    }
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    return el;
  }

  it('speichert Bohnen, Mahlgrad und Blooming mit Komma', async () => {
    await save({beans_g: '15', grinder_setting: '12,5', bloom_min: '0,5'});
    expect(api.createAeropressPull).toHaveBeenCalledOnceWith({
      aeropress_id: 3,
      beans_g: 15,
      grinder_setting: 12.5,
      bloom_min: 0.5,
    });
  });

  it('erlaubt 0 Minuten Blooming, aber kein leeres Feld', async () => {
    await save({beans_g: '15', grinder_setting: '12', bloom_min: '0'});
    expect(api.createAeropressPull).toHaveBeenCalledTimes(1);
    TestBed.resetTestingModule();
    const el = await save({beans_g: '15', grinder_setting: '12'});
    expect(api.createAeropressPull).not.toHaveBeenCalled();
    expect(el.querySelectorAll('mat-error').length).toBe(1);
  });
});
