function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[char]);
}

export function initChat({
  auth, db, collection, doc, getDoc, setDoc, addDoc,
  onSnapshot, onAuthStateChanged, query, where, orderBy, Timestamp
}) {
  const listView = document.getElementById("hkChatListView");
  const conversationView = document.getElementById("hkChatConversationView");
  const conversationsNode = document.getElementById("hkChatConversations");
  const friendsNode = document.getElementById("hkChatFriends");
  const statusNode = document.getElementById("hkChatStatus");
  const messagesNode = document.getElementById("hkChatMessages");
  const messageForm = document.getElementById("hkChatMessageForm");
  const messageInput = document.getElementById("hkChatMessageInput");
  const sendButton = document.getElementById("hkChatSendButton");
  const backButton = document.getElementById("hkChatBack");
  const activeName = document.getElementById("hkChatActiveName");
  const activeAvatar = document.getElementById("hkChatActiveAvatar");

  if (!listView || !conversationView || !conversationsNode ||
      !friendsNode || !statusNode || !messagesNode || !messageForm ||
      !messageInput || !sendButton || !backButton) return;

  let stopChats = null;
  let stopFriends = null;
  let stopMessages = null;
  let currentUser = null;
  let friends = [];
  let activeChatId = null;
  let sending = false;
  let authGeneration = 0;

  function showStatus(message, error = false) {
    statusNode.textContent = message;
    statusNode.dataset.error = error ? "true" : "false";
  }

  function stopMessageListener() {
    if (stopMessages) stopMessages();
    stopMessages = null;
  }

  function stopListeners() {
    if (stopChats) stopChats();
    if (stopFriends) stopFriends();
    stopMessageListener();
    stopChats = null;
    stopFriends = null;
  }

  function showList() {
    stopMessageListener();
    activeChatId = null;
    conversationView.hidden = true;
    listView.hidden = false;
    messageInput.value = "";
    sending = false;
    sendButton.disabled = false;
    showStatus("");
  }

  function renderConversations(snapshot) {
    const chats = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    if (!chats.length) {
      conversationsNode.innerHTML =
        '<div class="hk-chat-empty"><p>No conversations yet.</p>' +
        '<p class="muted">Choose a friend below to start chatting.</p></div>';
      return;
    }

    conversationsNode.innerHTML = chats.map(chat => {
      const otherUid = chat.members?.find(uid => uid !== currentUser?.uid);
      if (!otherUid) return "";
      const name = chat.names?.[otherUid] || "Hellokin Member";
      const photo = typeof chat.photos?.[otherUid] === "string" &&
        /^https:\/\//i.test(chat.photos[otherUid])
        ? chat.photos[otherUid] : "";

      return '<button type="button" class="hk-chat-person" data-chat-open="' +
        escape(chat.id) + '" data-chat-name="' + escape(name) +
        '" data-chat-photo="' + escape(photo) + '">' +
        '<span class="hk-chat-avatar">' +
        (photo ? '<img src="' + escape(photo) + '" alt="">' :
          escape(name.charAt(0).toUpperCase())) +
        '</span><span><strong>' + escape(name) +
        '</strong><small>Open conversation</small></span><b>›</b></button>';
    }).join("");
  }

  async function renderFriends(snapshot, user) {
    const requestGeneration = authGeneration;
    const connections = snapshot.docs.map(item => ({
      id: item.id, ...item.data()
    }));

    const accepted = connections.filter(item =>
      item.status === "accepted" &&
      Array.isArray(item.members) &&
      item.members.includes(user.uid)
    );

    const profiles = await Promise.all(accepted.map(async connection => {
      const uid = connection.members.find(member => member !== user.uid);
      if (!uid) return null;

      try {
        const profileSnapshot = await getDoc(doc(db, "users", uid));
        if (!profileSnapshot.exists()) return null;
        return { uid, ...profileSnapshot.data() };
      } catch (error) {
        console.error("Chat friend profile failed:", error);
        return null;
      }
    }));

    if (authGeneration !== requestGeneration || currentUser?.uid !== user.uid) return;
    friends = profiles.filter(Boolean);

    if (!friends.length) {
      friendsNode.innerHTML =
        '<div class="hk-chat-empty"><p>No accepted friends yet.</p>' +
        '<p class="muted">Accepted friends will appear here.</p></div>';
      return;
    }

    friendsNode.innerHTML = friends.map(friend => {
      const name = friend.displayName || friend.username || "Hellokin Member";
      const photo = typeof friend.photoURL === "string" &&
        /^https:\/\//i.test(friend.photoURL) ? friend.photoURL : "";

      return '<button type="button" class="hk-chat-person" data-chat-start="' +
        escape(friend.uid) + '">' +
        '<span class="hk-chat-avatar">' +
        (photo ? '<img src="' + escape(photo) + '" alt="">' :
          escape(name.charAt(0).toUpperCase())) +
        '</span><span><strong>' + escape(name) +
        '</strong><small>@' + escape(friend.username || "member") +
        '</small></span><b>+</b></button>';
    }).join("");
  }

  function renderMessages(snapshot) {
    if (!activeChatId || !currentUser) return;

    if (snapshot.empty) {
      messagesNode.innerHTML =
        '<div class="hk-chat-message-empty">No messages yet. Start the conversation.</div>';
      return;
    }

    messagesNode.dataset.chat = activeChatId;
    messagesNode.innerHTML = snapshot.docs.map(item => {
      const message = item.data();
      const own = message.from === currentUser.uid;
      const date = message.t?.toDate instanceof Function
        ? message.t.toDate() : null;
      const time = date && !Number.isNaN(date.getTime())
        ? date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : "";

      return '<article data-t="' + (date ? date.getTime() : 0) + '" class="hk-chat-bubble ' + (own ? "own" : "theirs") + '">' +
        '<p>' + escape(message.text) + '</p>' +
        (time ? '<time>' + escape(time) + '</time>' : "") +
        '</article>';
    }).join("");

    messagesNode.scrollTop = messagesNode.scrollHeight;
  }

  async function openConversation(chatId, name, photo = "") {
    if (!currentUser || !chatId) return;
    const sessionUser = currentUser;
    const sessionGeneration = authGeneration;

    try {
      const chatSnapshot = await getDoc(doc(db, "chats", chatId));
      if (authGeneration !== sessionGeneration || currentUser?.uid !== sessionUser.uid) return;
      if (!chatSnapshot.exists()) {
        showStatus("This conversation is no longer available.", true);
        return;
      }

      const chat = chatSnapshot.data();
      if (!Array.isArray(chat.members) || !chat.members.includes(currentUser.uid)) {
        showStatus("You do not have access to this conversation.", true);
        return;
      }

      stopMessageListener();
      activeChatId = chatId;
      activeName.textContent = name || "Hellokin Member";
      activeAvatar.innerHTML = photo
        ? '<img src="' + escape(photo) + '" alt="">'
        : escape((name || "H").charAt(0).toUpperCase());

      listView.hidden = true;
      conversationView.hidden = false;
      messagesNode.innerHTML = '<p class="muted">Loading messages...</p>';
      getDoc(doc(db, "users", chatId.split("_").find(id => id !== sessionUser.uid))).then(found => {
        const url = found.data()?.photoURL || "";
        if (activeChatId === chatId && /^https:/i.test(url)) {
          activeAvatar.innerHTML = '<img src="' + escape(url) + '" alt="" style="width:40px;height:40px;border-radius:50%;object-fit:cover">';
        }
      }).catch(() => {});
      messageInput.value = "";

      const messageQuery = query(
        collection(db, "chats", chatId, "messages"),
        orderBy("t", "asc")
      );

      stopMessages = onSnapshot(
        messageQuery,
        snapshot => {
          if (authGeneration !== sessionGeneration ||
              currentUser?.uid !== sessionUser.uid || activeChatId !== chatId) return;
          renderMessages(snapshot);
        },
        error => {
          console.error("Loading chat messages failed:", error);
          showStatus("Could not load messages: " + error.message, true);
        }
      );

      messageInput.focus();
    } catch (error) {
      console.error("Opening conversation failed:", error);
      showStatus("Could not open conversation: " + error.message, true);
    }
  }

  async function startConversation(targetUid) {
    if (!currentUser || !targetUid || targetUid === currentUser.uid) return;
    const sessionUser = currentUser;
    const sessionGeneration = authGeneration;

    const friend = friends.find(item => item.uid === targetUid);
    if (!friend) {
      showStatus("This friend is no longer available.", true);
      return;
    }

    const members = [currentUser.uid, targetUid].sort();
    const chatId = members.join("_");
    const myProfileSnapshot = await getDoc(doc(db, "users", sessionUser.uid));
    if (authGeneration !== sessionGeneration || currentUser?.uid !== sessionUser.uid) return;
    const myProfile = myProfileSnapshot.exists() ? myProfileSnapshot.data() : {};

    const names = {
      [sessionUser.uid]: myProfile.displayName || myProfile.username ||
        sessionUser.displayName || "Hellokin Member",
      [targetUid]: friend.displayName || friend.username || "Hellokin Member"
    };

    const photos = {
      [sessionUser.uid]: myProfile.photoURL || sessionUser.photoURL || "",
      [targetUid]: friend.photoURL || ""
    };

    await setDoc(doc(db, "chats", chatId), {
      members, names, photos
    }, { merge: true });

    if (authGeneration !== sessionGeneration || currentUser?.uid !== sessionUser.uid) return;

    await openConversation(
      chatId,
      names[targetUid],
      photos[targetUid]
    );
  }

  friendsNode.addEventListener("click", async event => {
    const button = event.target.closest("[data-chat-start]");
    if (!button || button.disabled) return;

    button.disabled = true;
    try {
      await startConversation(button.dataset.chatStart);
    } catch (error) {
      console.error("Starting chat failed:", error);
      showStatus("Could not start conversation: " + error.message, true);
    } finally {
      button.disabled = false;
    }
  });

  conversationsNode.addEventListener("click", event => {
    const button = event.target.closest("[data-chat-open]");
    if (!button) return;

    openConversation(
      button.dataset.chatOpen,
      button.dataset.chatName,
      button.dataset.chatPhoto
    );
  });

  backButton.addEventListener("click", showList);

  messageForm.addEventListener("submit", async event => {
    event.preventDefault();

    const text = messageInput.value.trim();
    if (!currentUser || !activeChatId || !text || sending) return;
    const sessionUser = currentUser;
    const sessionGeneration = authGeneration;
    const chatId = activeChatId;

    if (text.length > 1000) {
      showStatus("Messages must be 1,000 characters or fewer.", true);
      return;
    }

    const recipientUid = chatId.split("_").find(uid => uid !== sessionUser.uid);
    messageInput.value = "";
    messageInput.dispatchEvent(new Event("input", { bubbles: true }));
    showStatus("");

    // Firestore shows the message immediately; the rules still check membership
    addDoc(collection(db, "chats", chatId, "messages"), { from: sessionUser.uid, text, t: Timestamp.now() })
      .then(() => addDoc(collection(db, "notifications"), {
        recipientUid, senderUid: sessionUser.uid, type: "chat_message", chatId, createdAt: Date.now(), read: false
      }).catch(error => console.warn("No notification:", error.message)))
      .catch(error => {
        if (activeChatId === chatId && !messageInput.value) messageInput.value = text;
        showStatus("Message could not be sent: " + error.message, true);
        alert("Not sent: " + text.slice(0, 60));
      });
  });

  onAuthStateChanged(auth, user => {
    authGeneration += 1;
    stopListeners();
    currentUser = user || null;
    friends = [];
    showList();

    if (!user) {
      conversationsNode.innerHTML = '<p class="muted">Sign in to view conversations.</p>';
      friendsNode.innerHTML = '<p class="muted">Sign in to find friends.</p>';
      showStatus("");
      return;
    }

    conversationsNode.innerHTML = '<p class="muted">Loading conversations...</p>';
    friendsNode.innerHTML = '<p class="muted">Loading friends...</p>';

    stopChats = onSnapshot(
      query(collection(db, "chats"), where("members", "array-contains", user.uid)),
      renderConversations,
      error => showStatus("Could not load conversations: " + error.message, true)
    );

    stopFriends = onSnapshot(
      query(
        collection(db, "connections"),
        where("members", "array-contains", user.uid)
      ),
      snapshot => renderFriends(snapshot, user).catch(error => {
        console.error("Loading chat friends failed:", error);
        showStatus("Could not load friends: " + error.message, true);
      }),
      error => showStatus("Could not load friends: " + error.message, true)
    );
  });
}

// Amber look (C)
document.head.insertAdjacentHTML("beforeend", `<style>
#hkChatConversationView{background:#17140f!important;color:#f5efe3}
#hkChatConversationView > :has(#hkChatActiveName){background:#f2a93b!important;color:#211703!important}
#hkChatConversationView > :has(#hkChatActiveName) :is(button,strong,span,small,h2,h3){color:#211703!important}
#hkChatMessages{background:#17140f!important}
#hkChatMessages .hk-chat-bubble{border-radius:22px!important;border:0!important}
#hkChatMessages .hk-chat-bubble.own{background:#f2a93b!important;color:#211703!important}
#hkChatMessages .hk-chat-bubble.theirs{background:#2b261e!important;color:#f5efe3!important}
#hkChatMessages .hk-chat-bubble :is(p,time){color:inherit!important}
#hkChatMessageInput{background:#2b261e!important;color:#f5efe3!important;border:0!important;border-radius:24px!important}
#hkChatSendButton{background:#f2a93b!important;color:#211703!important;border-radius:24px!important}
</style>`);
