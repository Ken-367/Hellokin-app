import {
  getMessaging,
  isSupported,
  getToken,
  deleteToken
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging.js";

import {
  doc,
  setDoc,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const VAPID_PUBLIC_KEY =
  "BP0ViD3FEHV5rE3T1QFwDjbwJQRA22WZhA-gh9Mz1UFALLFYt_M8XAFUjSUs71nDAY_6T_agigOkMC2nKhL-tGY";

export function initPushNotifications({ auth, app, db }) {
  const button = document.getElementById("hkEnablePush");
  const status = document.getElementById("hkPushStatus");

  if (!auth || !app || !db || !button || !status) {
    console.error("Push notifications could not start: required services or elements are missing.");
    return;
  }

  let messaging = null;
  let activeTokenRef = null;
  let generation = 0;

  function showStatus(message) {
    status.textContent = message;
  }

  async function removePreviousToken() {
    if (activeTokenRef) {
      try {
        await deleteDoc(activeTokenRef);
      } catch (error) {
        console.error("Could not remove the previous push token:", error);
      }
      activeTokenRef = null;
    }

    if (messaging) {
      try {
        await deleteToken(messaging);
      } catch (error) {
        console.warn("Could not unregister the previous messaging token:", error);
      }
      messaging = null;
    }
  }

  onAuthStateChanged(auth, async user => {
    const currentGeneration = ++generation;

    await removePreviousToken();

    if (currentGeneration !== generation) return;

    button.disabled = !user;
    button.textContent = "Enable push notifications";

    showStatus(
      user
        ? "Enable notifications on this device to receive updates."
        : "Sign in to enable push notifications."
    );
  });

  button.addEventListener("click", async () => {
    const user = auth.currentUser;

    if (!user) {
      showStatus("Sign in before enabling push notifications.");
      return;
    }

    if (!window.isSecureContext || !("serviceWorker" in navigator)) {
      showStatus("Push notifications require a secure HTTPS connection and service worker support.");
      return;
    }

    if (!("Notification" in window)) {
      showStatus("This browser does not support web notifications.");
      return;
    }

    button.disabled = true;
    showStatus("Preparing push notifications...");

    const startingUid = user.uid;
    const startingGeneration = generation;

    try {
      if (!await isSupported()) {
        throw new Error("Firebase Messaging is not supported by this browser.");
      }

      if (Notification.permission === "denied") {
        throw new Error("Notifications are blocked in browser settings. Allow them there first.");
      }

      const permission = await Notification.requestPermission();

      if (permission !== "granted") {
        throw new Error("Notification permission was not granted.");
      }

      if (
        auth.currentUser?.uid !== startingUid ||
        generation !== startingGeneration
      ) {
        throw new Error("Your account changed. Please try again.");
      }

      messaging = getMessaging(app);

      const workerUrl = new URL(
        "../firebase-messaging-sw.js",
        import.meta.url
      );

      const workerScope = new URL("../", import.meta.url).pathname;

      const registration = await navigator.serviceWorker.register(
        workerUrl,
        { scope: workerScope }
      );

      await navigator.serviceWorker.ready;

      const token = await getToken(messaging, {
        vapidKey: VAPID_PUBLIC_KEY,
        serviceWorkerRegistration: registration
      });

      if (!token) {
        throw new Error("Firebase did not return a push token.");
      }

      if (
        auth.currentUser?.uid !== startingUid ||
        generation !== startingGeneration
      ) {
        throw new Error("Your account changed before registration finished.");
      }

      const tokenId = encodeURIComponent(token);

      const tokenRef = doc(
        db,
        "users",
        startingUid,
        "pushTokens",
        tokenId
      );

      const now = Date.now();

      await setDoc(tokenRef, {
        token,
        enabled: true,
        platform: navigator.userAgent.slice(0, 100),
        createdAt: now,
        updatedAt: now
      });

      if (
        auth.currentUser?.uid !== startingUid ||
        generation !== startingGeneration
      ) {
        await deleteDoc(tokenRef);
        throw new Error("Your account changed during registration.");
      }

      activeTokenRef = tokenRef;

      button.textContent = "Push notifications enabled";
      showStatus("This device is registered for push notifications.");

    } catch (error) {
      console.error("Push notification registration failed:", error);
      showStatus(error.message || "Push notifications could not be enabled.");
      button.textContent = "Enable push notifications";
    } finally {
      button.disabled = !auth.currentUser;
    }
  });
}
