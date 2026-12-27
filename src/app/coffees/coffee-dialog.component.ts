import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MAT_DIALOG_DATA, MatDialogModule} from '@angular/material/dialog';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {CoffeesApi} from '../backend/coffees.api';
import {BREW_METHODS, BrewMethod, Coffee, CoffeeEntries} from '../models/coffee';
import {Espresso} from '../models/espresso';
import {DecimalInput} from '../ui/decimal-input.directive';
import {FormDialog} from '../ui/form-dialog';

export interface CoffeeDialogData {
  /** Zubereitung, aus deren Liste der Dialog geöffnet wurde. */
  method: BrewMethod;
  /** Vorhandener Listeneintrag; fehlt beim Anlegen. */
  coffee?: Coffee;
}

const quantity = (value: number) =>
  new FormControl(value, [Validators.required, Validators.min(0.1)]);

const atLeastOne = (group: AbstractControl) =>
  Object.values((group as FormGroup).getRawValue()).some(Boolean) ? null : {required: true};

/** Legt einen Kaffee für eine oder mehrere Zubereitungen an oder bearbeitet ihn. */
@Component({
  selector: 'app-coffee-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    DecimalInput,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ coffee ? 'Kaffee bearbeiten' : 'Neuer Kaffee' }}</h2>
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" autocomplete="off" enterkeyhint="next" (keydown.enter)="next($event)">
          <mat-error>{{ errorText('name') }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Rösterei</mat-label>
          <input matInput formControlName="vendor" autocomplete="off" enterkeyhint="next" (keydown.enter)="next($event)">
          <mat-error>{{ errorText('vendor') }}</mat-error>
        </mat-form-field>
        <fieldset formGroupName="methods" aria-describedby="methods-hint">
          <legend>Zubereitungen</legend>
          @for (m of methods; track m.key) {
            <label>
              <input type="checkbox" [formControlName]="m.key">
              {{ m.label }}
            </label>
          }
          <p id="methods-hint" aria-live="polite" [class.error]="form.controls.methods.invalid">
            @if (form.controls.methods.invalid) {
              Bitte mindestens eine Zubereitung wählen
            } @else if (coffee) {
              @if (coffee.methods.length < methods.length) {
                Tippe weitere an, um den Kaffee auch dort zu nutzen.
              }
              Entfernen geht über das Archiv.
            } @else {
              Der Kaffee erscheint in jeder gewählten Liste.
            }
          </p>
        </fieldset>
        @if (form.controls.espresso.enabled) {
          <div class="cd-field-row" formGroupName="espresso">
            <mat-form-field appearance="outline">
              <mat-label>Mahlgrad</mat-label>
              <input matInput cdDecimal formControlName="grinder_setting" enterkeyhint="next" (keydown.enter)="next($event)">
              <mat-error>{{ errorText('espresso.grinder_setting') }}</mat-error>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Bohnen</mat-label>
              <input matInput cdDecimal formControlName="gramms" enterkeyhint="next" (keydown.enter)="next($event)">
              <span matTextSuffix>g</span>
              <mat-error>{{ errorText('espresso.gramms') }}</mat-error>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Ratio</mat-label>
              <input matInput cdDecimal formControlName="ratio" enterkeyhint="next" (keydown.enter)="next($event)">
              <span matTextPrefix>1:</span>
              <mat-error>{{ errorText('espresso.ratio') }}</mat-error>
            </mat-form-field>
            <mat-form-field appearance="outline">
              <mat-label>Bezugszeit</mat-label>
              <input matInput cdDecimal formControlName="runtime" enterkeyhint="done">
              <span matTextSuffix>s</span>
              <mat-error>{{ errorText('espresso.runtime') }}</mat-error>
            </mat-form-field>
          </div>
        }
      </mat-dialog-content>
      <mat-dialog-actions>
        <button matButton type="button" mat-dialog-close [disabled]="saving()">Abbrechen</button>
        <button matButton="filled" type="submit" [disabled]="saving()">
          {{ saving() ? 'Speichert…' : 'Speichern' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    fieldset {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      margin: 0 0 18px;
      padding: 0;
      border: 0;
    }

    legend {
      padding: 0 0 6px;
      font-size: 0.875rem;
    }

    label {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 52px;
      padding: 6px 4px;
      border: 1px solid var(--mat-sys-outline);
      border-radius: 14px;
      font-size: 0.9375rem;
      font-weight: 600;
      cursor: pointer;

      &:has(:checked) {
        border-color: var(--cd-crema);
        background: var(--cd-crema);
        color: var(--cd-on-crema);
      }

      &:has(:disabled) {
        cursor: default;
      }

      &:has(:focus-visible) {
        outline: 3px solid var(--cd-accent-text);
        outline-offset: 2px;
      }
    }

    input[type='checkbox'] {
      position: absolute;
      opacity: 0;
      pointer-events: none;
    }

    p {
      grid-column: 1 / -1;
      margin: 0;
      font-size: 0.875rem;
      color: var(--mat-sys-on-surface-variant);

      &.error {
        color: var(--mat-sys-error);
      }
    }
  `,
})
export default class CoffeeDialog extends FormDialog<CoffeeEntries> {
  private readonly api = inject(CoffeesApi);
  private readonly data = inject<CoffeeDialogData>(MAT_DIALOG_DATA);
  protected readonly coffee = this.data.coffee;
  protected readonly methods = BREW_METHODS;
  private readonly recipe =
    this.data.method === 'espresso' ? (this.coffee as Espresso | undefined) : undefined;

  protected readonly form = new FormGroup({
    name: new FormControl(this.coffee?.name ?? '', [Validators.required, Validators.pattern(/\S/)]),
    vendor: new FormControl(this.coffee?.vendor ?? '', [
      Validators.required,
      Validators.pattern(/\S/),
    ]),
    methods: new FormGroup(
      {
        espresso: this.methodControl('espresso'),
        handbrew: this.methodControl('handbrew'),
        aeropress: this.methodControl('aeropress'),
      },
      atLeastOne,
    ),
    espresso: new FormGroup({
      grinder_setting: new FormControl(this.recipe?.grinder_setting ?? null, Validators.required),
      gramms: quantity(this.recipe?.gramms ?? 18),
      ratio: quantity(this.recipe?.ratio ?? 2),
      runtime: quantity(this.recipe?.runtime ?? 25),
    }),
  });

  constructor() {
    super();
    this.toggleRecipe();
    this.form.controls.methods.controls.espresso.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.toggleRecipe());
  }

  private methodControl(method: BrewMethod) {
    const exists = this.coffee?.methods.includes(method) ?? false;
    return new FormControl(
      {value: exists || method === this.data.method, disabled: exists},
      {nonNullable: true},
    );
  }

  /** Ein vorhandenes Espresso-Rezept ist nur aus der Espresso-Liste bekannt und nur dort zu bearbeiten. */
  private toggleRecipe(): void {
    const {espresso, methods} = this.form.controls;
    const elsewhere = !this.recipe && this.coffee?.methods.includes('espresso');
    if (methods.controls.espresso.value && !elsewhere) espresso.enable();
    else espresso.disable();
  }

  protected async persist(): Promise<CoffeeEntries> {
    const {name, vendor, methods, espresso} = this.form.getRawValue();
    const input = {
      name: name!.trim(),
      vendor: vendor!.trim(),
      methods: BREW_METHODS.map((m) => m.key).filter((key) => methods[key]),
      espresso: this.form.controls.espresso.enabled
        ? {
            grinder_setting: espresso.grinder_setting!,
            gramms: espresso.gramms!,
            ratio: espresso.ratio!,
            runtime: espresso.runtime!,
          }
        : null,
    };
    return this.coffee ? this.api.update(this.coffee.coffee_id, input) : this.api.create(input);
  }
}
