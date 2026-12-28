import {afterNextRender, booleanAttribute, Directive, ElementRef, inject, input} from '@angular/core';

/** Hebt den Bezug hervor, zu dem man eingeladen wurde, und scrollt zu ihm. */
@Directive({
  selector: '[cdInvited]',
  host: {'[class.cd-invited]': 'cdInvited()'},
})
export class InvitedPull {
  readonly cdInvited = input.required({transform: booleanAttribute});

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      if (this.cdInvited()) element.scrollIntoView({block: 'center'});
    });
  }
}
