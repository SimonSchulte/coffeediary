import {provideZonelessChangeDetection} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {EspressosApi} from '../backend/espressos.api';
import {EspressoPull} from '../models/espresso';
import {SnackBarService} from '../services/snack-bar.service';
import NewExtractionDialog from './new-extraction-dialog.component';

describe('NewExtractionDialog', () => {
  let fixture: ComponentFixture<NewExtractionDialog>;
  let el: HTMLElement;
  const api = {createEspressoPull: jasmine.createSpy()};
  const dialogRef = {close: jasmine.createSpy(), disableClose: false};
  const snackBar = {open: jasmine.createSpy()};

  beforeEach(async () => {
    [api.createEspressoPull, dialogRef.close, snackBar.open].forEach((spy) => spy.calls.reset());
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        {provide: EspressosApi, useValue: api},
        {provide: MatDialogRef, useValue: dialogRef},
        {provide: SnackBarService, useValue: snackBar},
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            espresso: {id: 7, name: 'Cuba', vendor: 'L', gramms: 18, ratio: 2, grinder_setting: 9, runtime: 25},
          },
        },
      ],
    });
    fixture = TestBed.createComponent(NewExtractionDialog);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  function type(name: string, text: string) {
    const input = el.querySelector<HTMLInputElement>(`[formControlName=${name}]`)!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
  }
  const submit = () => el.querySelector('form')!.dispatchEvent(new Event('submit'));

  it('speichert Kommawerte korrekt und trotz Mehrfachtippen nur einmal', async () => {
    const pull = {id: 1} as EspressoPull;
    api.createEspressoPull.and.resolveTo([pull]);
    type('runtime', '28');
    type('output', '38,5');
    submit();
    submit();
    submit();
    await fixture.whenStable();
    expect(api.createEspressoPull).toHaveBeenCalledOnceWith({
      espresso_id: 7,
      runtime: 28,
      output: 38.5,
      grinder_setting: 9,
      gramms: 18,
    });
    expect(dialogRef.close).toHaveBeenCalledOnceWith(pull);
  });

  it('bleibt bei fehlenden Werten offen und zeigt, was fehlt', async () => {
    submit();
    await fixture.whenStable();
    expect(api.createEspressoPull).not.toHaveBeenCalled();
    expect(el.querySelectorAll('mat-error').length).toBe(2);
  });

  it('behält die Eingaben, wenn das Speichern scheitert', async () => {
    api.createEspressoPull.and.rejectWith(new Error('offline'));
    type('runtime', '28');
    type('output', '36');
    submit();
    await fixture.whenStable();
    expect(dialogRef.close).not.toHaveBeenCalled();
    expect(snackBar.open).toHaveBeenCalled();
    expect(el.querySelector<HTMLButtonElement>('[type=submit]')!.disabled).toBeFalse();
  });
});
