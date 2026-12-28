import {provideZonelessChangeDetection} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {HandbrewsApi} from '../backend/handbrews.api';
import {SnackBarService} from '../services/snack-bar.service';
import NewHandbrewPullDialog from './new-handbrew-pull-dialog.component';

describe('NewHandbrewPullDialog', () => {
  const api = {createHandbrewPull: jasmine.createSpy(), updatePull: jasmine.createSpy()};

  async function render(pulls: object[], pull?: object) {
    api.updatePull.calls.reset();
    api.updatePull.and.resolveTo(pull);
    api.createHandbrewPull.calls.reset();
    api.createHandbrewPull.and.resolveTo([{id: 1}]);
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {provide: HandbrewsApi, useValue: api},
        {provide: MatDialogRef, useValue: {close: () => undefined}},
        {provide: SnackBarService, useValue: {open: () => undefined}},
        {provide: MAT_DIALOG_DATA, useValue: {handbrew: {id: 3, name: 'Kenia', handbrew_pulls: pulls}, pull}},
      ],
    });
    const fixture = TestBed.createComponent(NewHandbrewPullDialog);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const field = (name: string) => el.querySelector<HTMLInputElement>(`[formControlName=${name}]`)!;
    const type = (name: string, text: string) => {
      field(name).value = text;
      field(name).dispatchEvent(new Event('input'));
    };
    const submit = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
    };
    return {field, type, submit};
  }

  it('speichert frei gewählte Bohnen- und Wassermengen', async () => {
    const d = await render([]);
    expect(d.field('beans_g').value).toBe('18');
    expect(d.field('output_ml').value).toBe('300');
    d.type('beans_g', '22,5');
    d.type('output_ml', '375');
    d.type('grinder_setting', '21');
    d.type('infusions', '5');
    d.type('infusion_ml', '75');
    await d.submit();
    expect(api.createHandbrewPull).toHaveBeenCalledOnceWith({
      handbrew_id: 3,
      beans_g: 22.5,
      output_ml: 375,
      grinder_setting: 21,
      infusions: 5,
      infusion_ml: 75,
    });
  });

  it('korrigiert einen vorhandenen Aufguss, statt einen neuen anzulegen', async () => {
    const values = {handbrew_id: 3, beans_g: 180, output_ml: 300, grinder_setting: 21, infusions: 5, infusion_ml: 60};
    const pull = {id: 9, created_at: '2026-01-01', ...values};
    const d = await render([], pull);
    expect(d.field('infusions').value).toBe('5');
    d.type('beans_g', '18');
    await d.submit();
    expect(api.updatePull).toHaveBeenCalledOnceWith(pull, {...values, beans_g: 18});
    expect(api.createHandbrewPull).not.toHaveBeenCalled();
  });

  it('übernimmt die Mengen des letzten Aufgusses', async () => {
    const d = await render([{id: 1, created_at: '2026-01-01', beans_g: 30, output_ml: 500}]);
    expect(d.field('beans_g').value).toBe('30');
    expect(d.field('output_ml').value).toBe('500');
  });
});
