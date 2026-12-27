import {Directive, ElementRef, forwardRef, inject, input} from '@angular/core';
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';

/** `'4,25'` und `'4.25'` → 4.25, leer → `null`, alles andere (auch negative Zahlen) → `NaN`. */
export function parseDecimal(text: string, integer = false): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const pattern = integer ? /^\d+$/ : /^\d*[.,]?\d+$/;
  return pattern.test(trimmed) ? Number(trimmed.replace(',', '.')) : NaN;
}

/**
 * Zahlenfeld mit Dezimalkomma. `type="number"` taugt dafür nicht: Chrome verschluckt das Komma (aus „4,25“
 * wird 425). Verwendung: `<input matInput cdDecimal>` bzw. `cdDecimal="integer"`.
 */
@Directive({
  selector: 'input[cdDecimal]',
  host: {
    type: 'text',
    autocomplete: 'off',
    '[attr.inputmode]': "cdDecimal() === 'integer' ? 'numeric' : 'decimal'",
    '(input)': 'onInput()',
    '(blur)': 'onTouched()',
    '(focus)': 'element.select()',
  },
  providers: [
    {provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DecimalInput), multi: true},
    {provide: NG_VALIDATORS, useExisting: forwardRef(() => DecimalInput), multi: true},
  ],
})
export class DecimalInput implements ControlValueAccessor, Validator {
  readonly cdDecimal = input<'' | 'integer'>('');

  protected readonly element = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private onChange: (value: number | null) => void = () => undefined;
  protected onTouched: () => void = () => undefined;

  writeValue(value: number | null): void {
    this.element.value = value == null ? '' : String(value).replace('.', ',');
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.element.disabled = disabled;
  }

  validate(control: AbstractControl): ValidationErrors | null {
    return Number.isNaN(control.value) ? {decimal: true} : null;
  }

  protected onInput(): void {
    this.onChange(parseDecimal(this.element.value, this.cdDecimal() === 'integer'));
  }
}
