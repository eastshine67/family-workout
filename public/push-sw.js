/* 알림 받기(서비스 워커에 붙는 파일). iPhone은 받은 알림을 반드시 바로 보여 줘야 한다 */
self.addEventListener('push', (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch (e) {
    d = { body: event.data ? event.data.text() : '' };
  }
  const title = d.title || '우리 가족 운동앱';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: d.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: d.tag || undefined,
      data: { url: d.url || '/' }
    })
  );
});

/* 알림을 누르면: 열려 있는 앱이 있으면 그 화면으로 옮기고, 없으면 새로 연다 */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of wins) {
        if (new URL(c.url).origin === self.location.origin) {
          await c.focus();
          c.postMessage({ type: 'fw-open', url });
          return;
        }
      }
      await self.clients.openWindow(url);
    })()
  );
});
