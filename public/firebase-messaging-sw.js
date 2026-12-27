// FCM delivers the notification payload to this worker even with all tabs closed.
self.addEventListener('push', event => {
  if (!event.data) return;
  const notification = event.data.json().notification;
  if (!notification?.body) return;
  event.waitUntil(self.registration.showNotification('Millet Cafe', {
    body: notification.body, tag: 'millet-orders'
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/'));
});
