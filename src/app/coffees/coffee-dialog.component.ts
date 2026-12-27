import {ChangeDetectionStrategy, Component, computed, inject, resource, signal} from '@angular/core';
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
import {MatSelectModule} from '@angular/material/select';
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
    MatSelectModule,
    DecimalInput,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ data.coffee ? 'Kaffee bearbeiten' : 'Neuer Kaffee' }}</h2>
      <mat-dialog-content>
        @if (!data.coffee && (list.isLoading() || choices().length)) {
          <mat-form-field appearance="outline">
            <mat-label>Vorhandenen Kaffee wählen</mat-label>
            <mat-select [formControl]="existing">
              <mat-option [value]="null">Neu eingeben</mat-option>
              @for (c of choices(); track c.coffee_id) {
                <mat-option [value]="c">{{ c.name }} <small>{{ c.vendor }}</small></mat-option>
              }
            </mat-select>
          </mat-form-field>
        }
        @if (!existing.value) {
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
        }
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
            } @else if (coffee(); as c) {
              @if (c.methods.length < methods.length) {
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
  protected readonly data = inject<CoffeeDialogData>(MAT_DIALOG_DATA);
  /** Bearbeiteter oder beim Anlegen ausgewählter Kaffee, `null` bei einem ganz neuen. */
  protected readonly coffee = signal<Coffee | null>(this.data.coffee ?? null);
  protected readonly methods = BREW_METHODS;
  private readonly recipe =
    this.data.method === 'espresso' ? (this.data.coffee as Espresso | undefined) : undefined;

  /** Beim Anlegen stehen alle nicht archivierten Kaffees zur Wahl, die es für diese Zubereitung noch nicht gibt. */
  protected readonly list = resource({
    loader: async () => (this.data.coffee ? [] : this.api.getAll()),
  });
  protected readonly choices = computed(() =>
    // Lädt die Liste nicht, kann man den Kaffee trotzdem eintippen.
    this.list.hasValue()
      ? this.list.value().filter((c) => !c.methods.includes(this.data.method))
      : [],
  );
  protected readonly existing = new FormControl<Coffee | null>(null);

  protected readonly form = new FormGroup({
    name: new FormControl(this.data.coffee?.name ?? '', [Validators.required, Validators.pattern(/\S/)]),
    vendor: new FormControl(this.data.coffee?.vendor ?? '', [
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
    this.existing.valueChanges.pipe(takeUntilDestroyed()).subscribe((c) => this.choose(c));
    this.form.controls.methods.controls.espresso.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.toggleRecipe());
  }

  private methodControl(method: BrewMethod) {
    const exists = this.data.coffee?.methods.includes(method) ?? false;
    return new FormControl(
      {value: exists || method === this.data.method, disabled: exists},
      {nonNullable: true},
    );
  }

  /** Name und Rösterei eines vorhandenen Kaffees stehen fest, seine Zubereitungen sind schon angehakt. */
  private choose(coffee: Coffee | null): void {
    this.coffee.set(coffee);
    const {name, vendor, methods} = this.form.controls;
    for (const control of [name, vendor]) {
      if (coffee) control.disable();
      else control.enable();
    }
    for (const {key} of BREW_METHODS) {
      const exists = coffee?.methods.includes(key) ?? false;
      methods.controls[key].reset({value: exists || key === this.data.method, disabled: exists});
    }
  }

  /** Ein vorhandenes Espresso-Rezept ist nur aus der Espresso-Liste bekannt und nur dort zu bearbeiten. */
  private toggleRecipe(): void {
    const {espresso, methods} = this.form.controls;
    const elsewhere = !this.recipe && this.coffee()?.methods.includes('espresso');
    if (methods.controls.espresso.value && !elsewhere) espresso.enable();
    else espresso.disable();
  }

  protected async persist(): Promise<CoffeeEntries> {
    const {name, vendor, methods, espresso} = this.form.getRawValue();
    const coffee = this.coffee();
    const chosen = this.existing.value;
    const input = {
      name: chosen?.name ?? name!.trim(),
      vendor: chosen?.vendor ?? vendor!.trim(),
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
    return coffee ? this.api.update(coffee.coffee_id, input) : this.api.create(input);
  }
}
