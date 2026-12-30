import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {provideZonelessChangeDetection} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {ShareService} from '../services/share.service';
import {provideIcons} from '../ui/icons';
import InviteDialog from './invite-dialog.component';

describe('InviteDialog', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<InviteDialog>;
  const share = jasmine.createSpyObj<ShareService>('ShareService', ['share']);
  const dialogRef = jasmine.createSpyObj<MatDialogRef<unknown>>('MatDialogRef', ['close']);

  beforeEach(() => {
    share.share.calls.reset();
    dialogRef.close.calls.reset();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideIcons(),
        {provide: ShareService, useValue: share},
        {provide: MatDialogRef, useValue: dialogRef},
        {
          provide: MAT_DIALOG_DATA,
          useValue: {name: 'Brazil 60/40', resource: 'espressos', entryId: 3, pullId: 7},
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function render(invitation: object) {
    fixture = TestBed.createComponent(InviteDialog);
    fixture.detectChanges();
    http.expectOne('/api/espressos/3/pulls/7/invitation').flush(invitation);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const button = (el: HTMLElement, label: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(label));

  it('shares the link and says who it lets in', async () => {
    const el = await render({token: 'abc', grantsAccess: true, people: []});
    expect(el.textContent).toContain('24 Stunden');
    expect(button(el, 'Benachrichtigen')).toBeUndefined();
    button(el, 'Link teilen')!.click();
    expect(share.share).toHaveBeenCalledOnceWith(
      `${location.origin}/einladung/abc`,
      'Brazil 60/40 verkosten',
    );
  });

  it('tells members that new people need an admin', async () => {
    const el = await render({token: 'abc', grantsAccess: false, people: []});
    expect(el.textContent).toContain('kann nur ein Admin einladen');
    expect(el.textContent).not.toContain('24 Stunden');
  });

  it('notifies only the chosen people and stays open when nobody was reached', async () => {
    const people = [
      {id: 1, name: 'Mia'},
      {id: 2, name: 'Tom'},
    ];
    const el = await render({token: 'abc', grantsAccess: true, people});
    expect(button(el, 'Benachrichtigen')!.disabled).toBeTrue();
    el.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1].click();
    await fixture.whenStable();

    for (const reached of [0, 1]) {
      button(el, 'Benachrichtigen')!.click();
      const request = http.expectOne('/api/invitations/abc/notify');
      expect(request.request.body).toEqual({people: [2]});
      request.flush({reached});
      await fixture.whenStable();
      expect(dialogRef.close).toHaveBeenCalledTimes(reached);
    }
  });
});
