export function initStoryExperience({
  auth, db, collection, doc, setDoc, getDoc, getDocs, addDoc, deleteDoc, onSnapshot,
  onAuthStateChanged, query, where
}) {
  if (!auth || !db || !collection || !doc || !query || !where ||
      !getDoc || !getDocs || !addDoc || !setDoc || !deleteDoc ||
      !onSnapshot || !onAuthStateChanged) {
    console.error("Story services unavailable.");
    return;
  }

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  }[c]));

  const safeURL = value => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" ? parsed.href : "";
    } catch {
      return "";
    }
  };

  let stories = [];
  let user = null;
  let stops = [];
  const friendStops = new Map();
  let index = 0;
  let displayedStory = null;
  let stopStoryViews = null;
  let stopStoryReactions = null;
  let stopStoryReplies = null;

  const active = () => stories
    .filter(story =>
      Number(story.expiresAt) > Date.now() &&
      safeURL(story.mediaURL)
    )
    .sort((a, b) => Number(a.createdAt) - Number(b.createdAt));

  function viewer() {
    let element = document.getElementById("storyViewer");

    if (element?.querySelector("#hkStoryOwner")) {
      return element;
    }

    if (!element) {
      element = document.createElement("div");
      element.id = "storyViewer";
      document.body.append(element);
    }

    element.className = "hk-story-viewer";
    element.hidden = true;
    element.innerHTML =
      '<div class="hk-story-panel">' +
        '<header><span id="hkStoryOwner"></span>' +
        '<button id="hkStoryDelete" type="button" hidden>Delete Story</button>' +
        '<button id="hkStoryClose" class="hk-back-button" type="button" aria-label="Back" title="Back"><svg class="hk-arrow-big-left" xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6v4h6v4h-6v4L3 12l12-6Z"/></svg></button></header>' +
        '<div id="hkStoryMedia"></div>' +
        '<footer><button id="hkStoryPrev" type="button">Previous</button>' +
        '<button id="hkStoryNext" type="button">Next</button></footer>' +
      '</div>';

    const deleteButton = element.querySelector("#hkStoryDelete");

    deleteButton.onclick = async () => {
      const story = displayedStory;

      if (!user || !story || story.uid !== user.uid) return;

      if (!confirm("Delete this Story? This cannot be undone.")) return;

      deleteButton.disabled = true;

      try {
        await deleteDoc(doc(db, "stories", story.id));

        stories = stories.filter(item => item.id !== story.id);

        if (stopStoryViews) stopStoryViews();
        stopStoryViews = null;
        if (stopStoryReactions) stopStoryReactions();
        stopStoryReactions = null;
        if (stopStoryReplies) stopStoryReplies();
        stopStoryReplies = null;

        const video = element.querySelector("#hkStoryMedia video");
        if (video) video.pause();

        element.querySelector("#hkStoryMedia")?.replaceChildren();
        element.hidden = true;
        displayedStory = null;

        render();
      } catch (error) {
        console.error("Story deletion failed:", error);
        alert("Story could not be deleted. Please check your connection and try again.");
      } finally {
        deleteButton.disabled = false;
      }
    };

    element.querySelector("#hkStoryClose").onclick = () => {
      if (stopStoryViews) stopStoryViews();
      stopStoryViews = null;
      if (stopStoryReactions) stopStoryReactions();
      stopStoryReactions = null;
      if (stopStoryReplies) stopStoryReplies();
      stopStoryReplies = null;
      const video = element.querySelector("#hkStoryMedia video");
      if (video) video.pause();
      element.querySelector("#hkStoryMedia")?.replaceChildren();
      displayedStory = null;
      element.hidden = true;
    };

    element.querySelector("#hkStoryPrev").onclick = () => move(-1);
    element.querySelector("#hkStoryNext").onclick = () => move(1);

    element.onclick = event => {
      if (event.target === element) {
        if (stopStoryViews) stopStoryViews();
        stopStoryViews = null;
        if (stopStoryReactions) stopStoryReactions();
        stopStoryReactions = null;
        if (stopStoryReplies) stopStoryReplies();
        stopStoryReplies = null;
        const video = element.querySelector("#hkStoryMedia video");
        if (video) video.pause();
        element.querySelector("#hkStoryMedia")?.replaceChildren();
        displayedStory = null;
        element.hidden = true;
      }
    };

    return element;
  }

  async function show(story) {
    if (!story || !safeURL(story.mediaURL)) return;

    const element = viewer();
    const media = safeURL(story.mediaURL);

    displayedStory = story;
    element.dispatchEvent(new CustomEvent("hk-show", { bubbles: true, detail: { story, list: active(), open } }));

    const deleteButton = element.querySelector("#hkStoryDelete");
    deleteButton.hidden = !user || story.uid !== user.uid;

    element.querySelector("#hkStoryOwner").textContent =
      story.username || "Member";

    const mediaBox = element.querySelector("#hkStoryMedia");
    mediaBox.replaceChildren();

    const song = safeURL(story.musicURL);
    if (song && story.mediaType === "image") {
      const audio = new Audio(song);
      audio.loop = true;
      mediaBox.append(audio);
      audio.play().catch(() => { audio.controls = true; });
    }

    const item = document.createElement(
      story.mediaType === "video" ? "video" : "img"
    );
    item.src = media;

    if (story.mediaType === "video") {
      item.controls = true;
      item.autoplay = true;
      item.playsInline = true;
    } else {
      item.alt = "Story";
    }

    const overlayLayer = document.createElement("div");
    overlayLayer.className = "hk-story-overlay-layer";
    overlayLayer.setAttribute("aria-label", "Story text and stickers");

    const savedOverlays = Array.isArray(story.overlays)
      ? story.overlays.slice(0, 10)
      : [];

    savedOverlays.forEach(overlay => {
      if (
        !overlay ||
        !["text", "emoji", "sticker"].includes(overlay.type) ||
        typeof overlay.content !== "string" ||
        overlay.content.length > 150 ||
        !Number.isFinite(overlay.x) ||
        !Number.isFinite(overlay.y) ||
        overlay.x < 0 || overlay.x > 100 ||
        overlay.y < 0 || overlay.y > 100
      ) {
        return;
      }

      const node = document.createElement("div");
      node.className = "hk-story-overlay-" + overlay.type;
      node.textContent = overlay.content;
      node.style.left = overlay.x + "%";
      node.style.top = overlay.y + "%";
      overlayLayer.append(node);
    });

    mediaBox.append(item, overlayLayer);

    if (stopStoryViews) stopStoryViews();
    stopStoryViews = null;
    if (stopStoryReactions) stopStoryReactions();
    stopStoryReactions = null;
    if (stopStoryReplies) stopStoryReplies();
    stopStoryReplies = null;

    let viewsBox = element.querySelector("#hkStoryViews");
    if (!viewsBox) {
      viewsBox = document.createElement("section");
      viewsBox.id = "hkStoryViews";
      viewsBox.className = "hk-story-views";
      mediaBox.after(viewsBox);
    }
    viewsBox.replaceChildren();

    if (user && story.uid === user.uid) {
      const heading = document.createElement("strong");
      heading.textContent = "Story viewers";
      viewsBox.append(heading);

      const count = document.createElement("p");
      count.textContent = "Loading viewers...";
      viewsBox.append(count);

      const viewerList = document.createElement("div");
      viewerList.id = "hkStoryViewerList";
      viewsBox.append(viewerList);

      stopStoryViews = onSnapshot(
        query(
          collection(db, "storyViews"),
          where("storyId", "==", story.id),
          where("creatorUid", "==", user.uid)
        ),
        snapshot => {
          const viewers = snapshot.docs.map(view => view.data());
          count.innerHTML = '<svg class="hk-eye" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg> ' + viewers.length;
          viewerList.replaceChildren();

          if (!viewers.length) {
            const empty = document.createElement("p");
            empty.textContent = "No views yet.";
            viewerList.append(empty);
            return;
          }

          viewers.forEach(view => {
            const entry = document.createElement("p");
            entry.textContent = "Hellokin member"; getDoc(doc(db, "users", view.viewerUid)).then(u => { if (u.exists()) entry.textContent = u.data().username; });
            viewerList.append(entry);
          });
        },
        error => {
          console.error("Story viewer list error:", error);
          count.textContent = "Viewer list unavailable.";
        }
      );
    } else {
      viewsBox.remove();
    }

    let reactionsBox = element.querySelector("#hkStoryReactions");
    if (!reactionsBox) {
      reactionsBox = document.createElement("section");
      reactionsBox.id = "hkStoryReactions";
      reactionsBox.className = "hk-story-reactions";
      mediaBox.after(reactionsBox);
    }
    reactionsBox.replaceChildren();

    const reactionTypes = [
      ["like", "Like"],
      ["love", "Love"],
      ["haha", "Haha"],
      ["wow", "Wow"],
      ["sad", "Sad"],
      ["angry", "Angry"]
    ];

    const reactionSummary = document.createElement("p");
    reactionSummary.textContent = "Loading reactions...";
    reactionsBox.append(reactionSummary);

    const reactionButtons = document.createElement("div");
    reactionButtons.className = "hk-story-reaction-buttons";

    if (user && story.uid !== user.uid) {
      reactionTypes.forEach(([type, label]) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.reaction = type;
        button.textContent = label;
        button.setAttribute("aria-label", label + " reaction");

        button.onclick = async () => {
          button.disabled = true;
          try {
            const reactionRef = doc(
              db,
              "storyReactions",
              story.id + "_" + user.uid
            );
            const existing = await getDoc(reactionRef);

            if (existing.exists()) {
              await setDoc(
                reactionRef,
                { reaction: type },
                { merge: true }
              );
              window.hkStoryChat?.(story, "Reacted " + label + " to your story");
            } else {
              await setDoc(reactionRef, {
                storyId: story.id,
                uid: user.uid,
                creatorUid: story.uid,
                reaction: type,
                createdAt: Date.now()
              });
              window.hkStoryChat?.(story, "Reacted " + label + " to your story");

              try {
                await setDoc(
                  doc(
                    db,
                    "notifications",
                    "story_reaction_" + story.id + "_" + user.uid
                  ),
                  {
                    recipientUid: story.uid,
                    senderUid: user.uid,
                    type: "story_reaction",
                    storyId: story.id,
                    createdAt: Date.now(),
                    read: false
                  }
                );
              } catch (notificationError) {
                console.warn(
                  "Reaction saved, but its notification could not be created:",
                  notificationError
                );
                reactionSummary.textContent =
                  "Reaction saved, but its notification could not be created.";
              }
            }
          } catch (error) {
            console.error("Story reaction could not be saved:", error);
            reactionSummary.textContent = "Reaction could not be saved.";
          } finally {
            button.disabled = false;
          }
        };

        reactionButtons.append(button);
      });

      reactionsBox.append(reactionButtons);
    }

    if (user) {
      const isStoryOwner = story.uid === user.uid;

      const reactionQuery = isStoryOwner
        ? query(
            collection(db, "storyReactions"),
            where("storyId", "==", story.id),
            where("creatorUid", "==", user.uid)
          )
        : query(
            collection(db, "storyReactions"),
            where("storyId", "==", story.id),
            where("uid", "==", user.uid)
          );

      stopStoryReactions = onSnapshot(
        reactionQuery,
        snapshot => {
          const counts = {};
          let ownReaction = null;

          snapshot.docs.forEach(item => {
            const data = item.data();
            counts[data.reaction] = (counts[data.reaction] || 0) + 1;
            if (data.uid === user.uid) ownReaction = data.reaction;
          });

          if (isStoryOwner) {
            const summary = reactionTypes
              .filter(([type]) => counts[type])
              .map(([type, label]) => label + ": " + counts[type]);

            reactionSummary.textContent = summary.length
              ? summary.join(" · ")
              : "No reactions yet.";
          } else {
            const ownLabel = reactionTypes.find(
              ([type]) => type === ownReaction
            )?.[1];

            reactionSummary.textContent = ownLabel
              ? "Your reaction: " + ownLabel
              : "You haven't reacted yet.";
          }

          reactionButtons.querySelectorAll("button").forEach(button => {
            const selected = button.dataset.reaction === ownReaction;
            button.classList.toggle("active", selected);
            button.setAttribute("aria-pressed", String(selected));
          });
        },
        error => {
          console.error("Story reaction listener error:", error);
          reactionSummary.textContent = "Reactions unavailable.";
        }
      );
    }


    // Replies are readable only by the Story owner and the individual sender.
    let repliesBox = element.querySelector("#hkStoryReplies");

    if (!repliesBox) {
      repliesBox = document.createElement("section");
      repliesBox.id = "hkStoryReplies";
      repliesBox.className = "hk-story-replies";
      reactionsBox.after(repliesBox);
    }

    repliesBox.replaceChildren();

    const repliesHeading = document.createElement("strong");
    repliesHeading.textContent = "Story replies";
    repliesBox.append(repliesHeading);

    const repliesList = document.createElement("div");
    repliesList.className = "hk-story-reply-list";
    repliesBox.append(repliesList);

    const replyStatus = document.createElement("p");
    replyStatus.className = "hk-story-reply-status";
    repliesBox.append(replyStatus);

    if (user) {
      const isReplyOwner = story.uid === user.uid;

      const repliesQuery = isReplyOwner
        ? query(
            collection(db, "storyReplies"),
            where("storyId", "==", story.id),
            where("creatorUid", "==", user.uid)
          )
        : query(
            collection(db, "storyReplies"),
            where("storyId", "==", story.id),
            where("uid", "==", user.uid)
          );

      stopStoryReplies = onSnapshot(
        repliesQuery,
        snapshot => {
          repliesList.replaceChildren();

          const replyDocs = [...snapshot.docs].sort(
            (a, b) =>
              Number(a.data().createdAt || 0) -
              Number(b.data().createdAt || 0)
          );

          if (!replyDocs.length) {
            const empty = document.createElement("p");
            empty.textContent = isReplyOwner
              ? "No replies to this Story yet."
              : "You haven't replied to this Story.";
            repliesList.append(empty);
            return;
          }

          replyDocs.forEach(replyDoc => {
            const data = replyDoc.data();
            const entry = document.createElement("article");
            entry.className = "hk-story-reply";

            const sender = document.createElement("strong");
            sender.textContent = data.username || "Hellokin member";

            const message = document.createElement("p");
            message.textContent = data.text || "";

            entry.append(sender, message);
            repliesList.append(entry);
          });
        },
        error => {
          console.error("Story replies listener error:", error);
          replyStatus.textContent = "Replies are unavailable.";
        }
      );

      if (!isReplyOwner) {
        const replyForm = document.createElement("form");
        replyForm.className = "hk-story-reply-form";

        const replyInput = document.createElement("textarea");
        replyInput.maxLength = 1000;
        replyInput.required = true;
        replyInput.rows = 2;
        replyInput.placeholder = "Reply";
        replyInput.setAttribute("aria-label", "Story reply");

        const sendButton = document.createElement("button");
        sendButton.type = "submit";
        sendButton.textContent = "➤";

        replyForm.append(replyInput, sendButton);
        repliesBox.append(replyForm);

        replyForm.onsubmit = async event => {
          event.preventDefault();

          const text = replyInput.value.trim();
          if (!text || text.length > 1000 || !user) return;

          const senderUid = user.uid;
          const senderName = String(
            user.displayName || "Hellokin member"
          ).trim().slice(0, 60) || "Hellokin member";

          sendButton.disabled = true;
          replyStatus.textContent = "Sending reply...";

          try {
            const replyRef = await addDoc(
              collection(db, "storyReplies"),
              {
                storyId: story.id,
                creatorUid: story.uid,
                uid: senderUid,
                username: senderName,
                text,
                createdAt: Date.now()
              }
            );

            replyInput.value = "";
            replyStatus.textContent = "Reply sent.";
            window.hkStoryChat?.(story, "Replied to your story: " + text);

            try {
              await setDoc(
                doc(db, "notifications", "story_reply_" + replyRef.id),
                {
                  recipientUid: story.uid,
                  senderUid,
                  type: "story_reply",
                  storyId: story.id,
                  createdAt: Date.now(),
                  read: false
                }
              );
            } catch (notificationError) {
              console.warn(
                "Reply sent, but notification creation failed:",
                notificationError
              );
              replyStatus.textContent =
                "Reply sent, but its notification could not be created.";
            }
          } catch (error) {
            console.error("Story reply could not be sent:", error);
            replyStatus.textContent = "Reply could not be sent.";
          } finally {
            sendButton.disabled = false;
          }
        };
      }
    } else {
      replyStatus.textContent = "Sign in to use Story replies.";
    }

    element.hidden = false;

    if (user && story.uid !== user.uid) {
      try {
        await setDoc(
          doc(db, "storyViews", user.uid + "_" + story.id),
          {
            storyId: story.id,
            viewerUid: user.uid,
            creatorUid: story.uid,
            viewedAt: Date.now()
          },
          { merge: true }
        );
      } catch (error) {
        console.warn("Story view could not be recorded.", error);
      }
    }
  }

  function move(direction) {
    const list = active();
    if (!list.length) return;
    index = (index + direction + list.length) % list.length;
    show(list[index]);
  }

  function open(id) {
    const list = active();
    index = list.findIndex(story => story.id === id);
    if (index >= 0) show(list[index]);
  }

  document.addEventListener("click", event => {
    const button = event.target.closest("[data-open-story]");
    if (button) open(button.dataset.openStory);
  });

  function profile(uid) {
    const box = document.getElementById("profilePosts");
    if (!box || !uid) return;

    const list = active().filter(story => story.uid === uid);
    box.innerHTML = list.length
      ? list.map(story => {
          const url = esc(safeURL(story.mediaURL));
          const media = story.mediaType === "video"
            ? '<video src="' + url + '#t=0.1" preload="metadata" muted playsinline style="display:block;width:100%"></video>'
            : '<img src="' + url + '" alt="Story" style="display:block;width:100%">';
          const overlays = (Array.isArray(story.overlays) ? story.overlays : []).map(o =>
            '<span style="position:absolute;transform:translate(-50%,-50%);color:#fff;font-weight:700;font-size:20px;text-shadow:0 1px 4px #000;left:' +
            (Number(o.x) || 0) + '%;top:' + (Number(o.y) || 0) + '%">' + esc(o.content) + '</span>').join("");
          return '<article class="profile-post-card story-card">' +
            '<button type="button" data-open-story="' + esc(story.id) +
            '" style="display:block;position:relative;width:100%;padding:0;border:0;background:none">' +
            media + overlays + '</button><time class="profile-post-date">' +
            esc(new Date(story.createdAt).toLocaleString()) +
            (story.musicURL ? ' · 🎵' : '') + '</time></article>';
        }).join("")
      : '<p class="muted">No active stories.</p>';
  }

  function render() {
    const list = active();
    const row = document.getElementById("hkCommunityStories");

    if (row) {
      const community = list.filter((s, i) => list.findIndex(o => o.uid === s.uid) === i);
      row.innerHTML = community.map(story =>
        '<button class="hk-story-chip" data-open-story="' +
        esc(story.id) + '">' +
        '<img src="' + esc(safeURL(story.photoURL) ||
          "assets/default-avatar.svg") + '" alt="">' +
        '<span>' + esc(story.username || "Member") + '</span></button>'
      ).join("");
    }

    // hk-segments: one ring piece for each story
    row?.querySelectorAll("[data-open-story]").forEach(chip => {
      const item = list.find(x => x.id === chip.dataset.openStory);
      const total = list.filter(x => x.uid === item?.uid).length;
      if (total < 2) return;
      const step = 360 / total;
      const img = chip.querySelector("img");
      img.style.border = "0";
      img.style.padding = "4px";
      img.style.background = "repeating-conic-gradient(var(--gold) 0 " + (step - 8) + "deg, transparent 0 " + step + "deg)";
    });

    const storyList = document.getElementById("storiesList");
    if (storyList) {
      storyList.innerHTML = list.length
        ? list.map(story =>
            '<button class="hk-story-list-item" data-open-story="' +
            esc(story.id) + '">' +
            '<img src="' + esc(safeURL(story.photoURL) ||
              "assets/default-avatar.svg") + '" alt="">' +
            '<span>' + esc(story.username || "Member") +
            ' · View story</span></button>'
          ).join("")
        : '<p class="muted">No active stories yet.</p>';
    }

    const tab = document.querySelector(
      '[data-profile-filter="stories"]'
    );
    if (tab?.classList.contains("active")) {
      profile(window.hkActiveProfileUid || user?.uid);
    }
  }

  function clearListeners() {
    stops.forEach(stop => {
      try { stop(); } catch {}
    });
    stops = [];
    friendStops.clear();
  }

  async function migrateOwnLegacyStories(uid) {
    try {
      const ownStories = await getDocs(
        query(
          collection(db, "stories"),
          where("uid", "==", uid)
        )
      );

      for (const storyDoc of ownStories.docs) {
        if (auth.currentUser?.uid !== uid) return;

        const data = storyDoc.data();

        if (!("audience" in data)) {
          await setDoc(
            storyDoc.ref,
            { audience: "onlyMe" },
            { merge: true }
          );
        }
      }
    } catch (error) {
      console.warn("Legacy Story migration could not finish:", error);
    }
  }

  function listenStories(constraints, key) {
    const stop = onSnapshot(
      query(collection(db, "stories"), ...constraints),
      snapshot => {
        const received = snapshot.docs.map(item => ({
          id: item.id,
          ...item.data()
        }));

        stories = stories.filter(story => story._source !== key);
        stories.push(...received.map(story => ({
          ...story,
          _source: key
        })));

        const unique = new Map();
        stories.forEach(story => unique.set(story.id, story));
        stories = [...unique.values()];
        render();
      },
      error => console.error("Story listener error:", error)
    );
    stops.push(stop);
  }

  onAuthStateChanged(auth, currentUser => {
    if (stopStoryViews) stopStoryViews();
    stopStoryViews = null;

    if (stopStoryReactions) stopStoryReactions();
    stopStoryReactions = null;
    if (stopStoryReplies) stopStoryReplies();
    stopStoryReplies = null;

    const openViewer = document.getElementById("storyViewer");
    if (openViewer) {
      const video = openViewer.querySelector("#hkStoryMedia video");
      if (video) video.pause();
      openViewer.querySelector("#hkStoryMedia")?.replaceChildren();
      openViewer.hidden = true;
    }

    clearListeners();
    stories = [];
    user = currentUser || null;
    render();

    if (!user) return;

    migrateOwnLegacyStories(user.uid);

    listenStories(
      [where("audience", "==", "public")],
      "public"
    );

    listenStories(
      [where("uid", "==", user.uid)],
      "own"
    );

    const connectionStop = onSnapshot(
      query(
        collection(db, "connections"),
        where("members", "array-contains", user.uid),
        where("status", "==", "accepted")
      ),
      snapshot => {
        const friends = new Set(
          snapshot.docs
            .map(item => item.data().members || [])
            .map(members => members.find(uid => uid !== user.uid))
            .filter(Boolean)
        );

        for (const [friendUid, stop] of friendStops) {
          if (friends.has(friendUid)) continue;

          try { stop(); } catch {}
          friendStops.delete(friendUid);
          stops = stops.filter(item => item !== stop);

          const key = "friend:" + friendUid;
          stories = stories.filter(story => story._source !== key);
        }

        friends.forEach(friendUid => {
          if (friendStops.has(friendUid)) return;

          const key = "friend:" + friendUid;
          const stop = onSnapshot(
            query(
              collection(db, "stories"),
              where("uid", "==", friendUid),
              where("audience", "==", "friends")
            ),
            friendSnapshot => {
              stories = stories.filter(story =>
                story._source !== key
              );
              stories.push(...friendSnapshot.docs.map(item => ({
                id: item.id,
                ...item.data(),
                _source: key
              })));

              const unique = new Map();
              stories.forEach(story => unique.set(story.id, story));
              stories = [...unique.values()];
              render();
            },
            error => console.error("Friend Story listener error:", error)
          );

          friendStops.set(friendUid, stop);
          stops.push(stop);
        });

        render();
      },
      error => console.error("Friend connection listener error:", error)
    );

    stops.push(connectionStop);
  });

  window.hkStories = {
    renderProfileStories: profile,
    refresh: render
  };
}
