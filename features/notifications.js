export function initNotifications({
  auth,
  db,
  collection,
  query,
  where,
  onSnapshot,
  onAuthStateChanged,
  doc,
  updateDoc
}) {
  const statusNode = document.getElementById("hkNotificationStatus");
  const listNode = document.getElementById("hkNotificationList");
  const unreadNode = document.getElementById("hkNotificationUnread");

  if (
    !auth || !db || !collection || !query || !where ||
    !onSnapshot || !onAuthStateChanged || !doc || !updateDoc ||
    !statusNode || !listNode || !unreadNode
  ) {
    console.error("Notifications could not start: required services or page elements are missing.");
    return;
  }

  let stopNotifications = null;
  let activeUid = null;

  function clearNotifications() {
    if (stopNotifications) {
      stopNotifications();
      stopNotifications = null;
    }

    activeUid = null;
    listNode.replaceChildren();
    unreadNode.hidden = true;
    unreadNode.textContent = "0 unread";
  }

  function showStatus(message) {
    statusNode.textContent = message;
    statusNode.hidden = false;
  }

  function renderNotifications(items) {
    listNode.replaceChildren();

    const unreadCount = items.filter(item => item.read !== true).length;
    unreadNode.textContent = unreadCount + " unread";
    unreadNode.hidden = unreadCount === 0;

    if (!items.length) {
      showStatus("You're all caught up. New Story activity will appear here.");
      return;
    }

    statusNode.hidden = true;

    for (const item of items) {
      const card = document.createElement("article");
      card.className = "notification-card" + (item.read === true ? "" : " unread");

      const marker = document.createElement("span");
      marker.className = "notification-marker";
      marker.textContent =
        item.type === "friend_request" ? "♟" :
        item.type === "story_reply" ? "↩" :
        item.type === "chat_message" ? "✉" :
        item.type === "post_like" ? "♥" :
        item.type === "post_comment" ? "▤" :
        item.type === "post_reply" ? "↳" :
        "♥";
      marker.setAttribute("aria-hidden", "true");

      const content = document.createElement("div");
      content.className = "notification-content";

      const message = document.createElement("p");
      message.textContent =
        item.type === "friend_request" ? "You received a friend request." :
        item.type === "story_reply" ? "Someone replied to your Story." :
        item.type === "story_reaction" ? "Someone reacted to your Story." :
        item.type === "chat_message" ? "You received a new message." :
        item.type === "post_like" ? "Someone liked your post." :
        item.type === "post_comment" ? "Someone commented on your post." :
        item.type === "post_reply" ? "Someone replied to your comment." :
        "You have a new notification.";

      const date = document.createElement("small");
      const timestamp = Number(item.createdAt);
      date.textContent = Number.isFinite(timestamp) && timestamp > 0
        ? new Date(timestamp).toLocaleString()
        : "Recently";

      content.append(message, date);
      card.append(marker, content);

      if (item.read !== true) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "notification-read-button";
        button.textContent = "Mark as read";
        button.dataset.notificationId = item.id;
        card.append(button);
      } else {
        const readLabel = document.createElement("span");
        readLabel.className = "notification-read-label";
        readLabel.textContent = "Read";
        card.append(readLabel);
      }

      listNode.append(card);
    }
  }

  listNode.addEventListener("click", async event => {
    const button = event.target.closest("[data-notification-id]");
    if (!button || !activeUid) return;

    const notificationId = button.dataset.notificationId;
    button.disabled = true;

    try {
      await updateDoc(
        doc(db, "notifications", notificationId),
        { read: true }
      );
    } catch (error) {
      console.error("Could not mark notification as read:", error);
      button.disabled = false;
      button.textContent = "Try again";
    }
  });

  onAuthStateChanged(auth, user => {
    clearNotifications();

    if (!user) {
      showStatus("Sign in to view your notifications.");
      return;
    }

    activeUid = user.uid;
    showStatus("Loading notifications...");

    const notificationsQuery = query(
      collection(db, "notifications"),
      where("recipientUid", "==", user.uid)
    );

    stopNotifications = onSnapshot(
      notificationsQuery,
      snapshot => {
        if (activeUid !== user.uid || auth.currentUser?.uid !== user.uid) return;

        const items = snapshot.docs.map(item => ({
          id: item.id,
          ...item.data()
        }));

        items.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
        renderNotifications(items);
      },
      error => {
        console.error("Notifications listener failed:", error);
        showStatus("Notifications could not load. Check your connection and try again.");
      }
    );
  });
}
