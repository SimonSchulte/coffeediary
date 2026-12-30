import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {provideZonelessChangeDetection} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {PushService} from './push.service';

describe('PushService', () => {
  const endpoint = 'https://fcm.googleapis.com/fcm/send/x';
  const keys = {p256dh: 'p', auth: 'a'};
  let http: HttpTestingController;
  let service: PushService;
  let subscription: {endpoint: string; toJSON: () => object; unsubscribe: jasmine.Spy} | null;
  let permission: jasmine.Spy;

  beforeEach(() => {
    localStorage.removeItem('push-owner');
    subscription = null;
    const pushManager = {
      getSubscription: async () => subscription,
      subscribe: async () =>
        (subscription = {
          endpoint,
          toJSON: () => ({endpoint, keys}),
          unsubscribe: jasmine.createSpy().and.callFake(async () => ((subscription = null), true)),
        }),
    };
    const registration = {pushManager} as unknown as ServiceWorkerRegistration;
    spyOn(navigator.serviceWorker, 'register').and.resolveTo(registration);
    spyOn(navigator.serviceWorker, 'getRegistration').and.resolveTo(registration);
    spyOnProperty(navigator.serviceWorker, 'ready').and.resolveTo(registration);
    permission = spyOn(Notification, 'requestPermission').and.resolveTo('granted');
    spyOnProperty(Notification, 'permission').and.callFake(() => 'granted');
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(PushService);
  });

  afterEach(() => localStorage.removeItem('push-owner'));

  const tick = () => new Promise((resolve) => setTimeout(resolve));

  async function enable(status = 204) {
    const done = service.enable('mia@example.com');
    await tick();
    http.expectOne('/api/push').flush({publicKey: 'BA'});
    await tick();
    const put = http.expectOne('/api/push');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({endpoint, keys});
    put.flush(null, {status, statusText: 'x'});
    await done;
  }

  it('is on only for the person who switched it on', async () => {
    await enable();
    expect(service.isOn('mia@example.com')).toBeTrue();
    expect(service.isOn('tom@example.com')).toBeFalse();
  });

  it('stays off when the server does not accept the device', async () => {
    await enable(500);
    expect(service.isOn('mia@example.com')).toBeFalse();
    expect(service.busy()).toBeFalse();
  });

  it('stays off when notifications are denied', async () => {
    permission.and.resolveTo('denied');
    await service.enable('mia@example.com');
    http.expectNone('/api/push');
    expect(service.isOn('mia@example.com')).toBeFalse();
  });

  it('removes the subscription here even if the server is unreachable', async () => {
    await enable();
    const done = service.disable();
    await tick();
    const request = http.expectOne('/api/push');
    expect(request.request.method).toBe('DELETE');
    expect(request.request.body).toEqual({endpoint});
    request.error(new ProgressEvent('error'));
    await done;
    expect(subscription).toBeNull();
    expect(service.isOn('mia@example.com')).toBeFalse();
  });
});
