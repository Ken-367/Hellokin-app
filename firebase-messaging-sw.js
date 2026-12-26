/* Hellokin Firebase background messaging service worker. */

importScripts(
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"
);

importScripts(
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js"
);

firebase.initializeApp({
  apiKey: "AIzaSyB3g7ZzIAph_0ettMXXQMiy7JaPAA-daNM",
  authDomain: "hellokin-5eeb5.firebaseapp.com",
  projectId: "hellokin-5eeb5",
  storageBucket: "hellokin-5eeb5.firebasestorage.app",
  messagingSenderId: "861456030071",
  appId: "1:861456030071:web:c5640d75fa4e22c5d7e972"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage(payload => {
  const data = payload.data || {};
  const notification = payload.notification || {};

  const title = notification.title || data.title || "Hellokin";

  const options = {
    body: notification.body || data.body || "You have a new update.",
    icon: "./hellokin-icons/icons/icon-192.png",
    badge: "./hellokin-icons/icons/icon-192.png",
    data: {
      url: data.url || "./"
    },
    tag: data.notificationId || "hellokin-notification"
  };

  return self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", event => {
  event.notification.close();

  const target = new URL(
    event.notification.data?.url || "./",
    self.location.href
  ).href;

  event.waitUntil(
    clients.matchAll({
      type: "window",
      includeUncontrolled: true
    }).then(windowClients => {
      for (const client of windowClients) {
        if ("focus" in client) {
          return client.navigate(target).then(() => client.focus());
        }
      }

      if (clients.openWindow) {
        return clients.openWindow(target);
      }
    })
  );
});
