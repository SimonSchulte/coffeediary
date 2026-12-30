// Nur für Push-Nachrichten; die App selbst wird nicht zwischengespeichert.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  const {title = 'Coffee Diary', body = '', url = '/'} = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      lang: 'de',
      data: {url},
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin).href;
  event.waitUntil(open(url));
});

async function open(url) {
  const [client] = await self.clients.matchAll({type: 'window'});
  if (client) {
    try {
      await client.focus();
      await client.navigate(url);
      return;
    } catch {
      // Dieses Fenster lässt sich nicht steuern: neues öffnen.
    }
  }
  await self.clients.openWindow(url);
}
