import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {provideZonelessChangeDetection} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {provideRouter, Router} from '@angular/router';
import {provideIcons} from '../ui/icons';
import {InvitationComponent} from './invitation.component';

describe('InvitationComponent', () => {
  function render() {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideIcons(),
      ],
    });
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(InvitationComponent);
    fixture.componentRef.setInput('token', 'abc');
    fixture.detectChanges();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/invitations/abc');
    return {fixture, navigate, request};
  }

  it('leads to the history of the brew method with the pull marked', async () => {
    const {fixture, navigate, request} = render();
    request.flush({resource: 'aeropresses', entryId: 3, pullId: 7});
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledOnceWith(['/aeropress/pulls'], {
      queryParams: {aeropressId: 3, bezug: 7},
      replaceUrl: true,
    });
  });

  it('says so when the pull is gone instead of offering a retry', async () => {
    const {fixture, navigate, request} = render();
    request.flush({error: 'Nicht gefunden'}, {status: 404, statusText: 'Not Found'});
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('gibt es nicht mehr');
    expect(navigate).not.toHaveBeenCalled();
  });
});
