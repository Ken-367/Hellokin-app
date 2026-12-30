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
  const viewerProfileCache = new Map();
  let index = 0;
  let displayedStory = null;
  let stopStoryViews = null;
  let stopStoryReactions = null;
  let stopStoryReplies = null;
  let storyAdvanceTimer = null;

  function clearStoryAdvanceTimer() {
    if (storyAdvanceTimer !== null) {
      clearTimeout(storyAdvanceTimer);
      storyAdvanceTimer = null;
    }
  }

  function stopStoryMedia(element) {
    if (!element) return;

    element.querySelectorAll("#hkStoryMedia video, #hkStoryMedia audio")
      .forEach(media => {
        media.pause();
        try { media.currentTime = 0; } catch {}
      });
  }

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
        '<div id="hkStoryProgress" class="hk-story-progress" aria-label="Story progress"></div>' +
        '<header class="hk-story-topbar">' +
          '<img id="hkStoryOwnerAvatar" class="hk-story-owner-avatar" src="assets/default-avatar.png" alt="">' +
          '<div class="hk-story-owner-details">' +
            '<span id="hkStoryOwner"></span>' +
            '<small id="hkStoryTime"></small>' +
          '</div>' +

          '<button id="hkStoryDelete" class="hk-story-icon-button" type="button" aria-label="Delete story" title="Delete story" hidden>⋮</button>' +
          '<button id="hkStoryClose" class="hk-story-icon-button" type="button" aria-label="Close story" title="Close"><svg class="hk-arrow-big-left" xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6v4h6v4h-6v4L3 12l12-6Z"/></svg></button>' +
        '</header>' +
        '<div id="hkStoryMedia"></div>' +
        '<button id="hkStoryTapPrev" class="hk-story-tap-zone hk-story-tap-prev" type="button" aria-label="Previous story"></button>' +
        '<button id="hkStoryTapNext" class="hk-story-tap-zone hk-story-tap-next" type="button" aria-label="Next story"></button>' +
        '<div id="hkStoryBottom" class="hk-story-bottom">' +
          '<div class="hk-story-actions" aria-label="Story actions">' +
            '<button id="hkStoryReplyToggle" class="hk-story-action-button" type="button" aria-label="Reply to story" aria-expanded="false">' +
              '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"></path></svg>' +
            '</button>' +
            '<button id="hkStoryReactionToggle" class="hk-story-action-button" type="button" aria-label="React to story" aria-expanded="false">' +
              '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M8 14s1.5 2 4 2 4-2 4-2"></path><path d="M9 9h.01M15 9h.01"></path></svg>' +
            '</button>' +
            '<button id="hkStoryViewersToggle" class="hk-story-action-button" type="button" aria-label="View story viewers" title="Story viewers" hidden>' +
              '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"></path><circle cx="12" cy="12" r="3"></circle></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    const deleteButton = element.querySelector("#hkStoryDelete");

    deleteButton.onclick = async () => {
      clearStoryAdvanceTimer();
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

        stopStoryMedia(element);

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
      clearStoryAdvanceTimer();
      if (stopStoryViews) stopStoryViews();
      stopStoryViews = null;
      if (stopStoryReactions) stopStoryReactions();
      stopStoryReactions = null;
      if (stopStoryReplies) stopStoryReplies();
      stopStoryReplies = null;
      stopStoryMedia(element);
      element.querySelector("#hkStoryMedia")?.replaceChildren();
      displayedStory = null;
      element.hidden = true;
    };

    element.querySelector("#hkStoryTapPrev").onclick = () => move(-1);
    element.querySelector("#hkStoryTapNext").onclick = () => move(1);

    element.querySelector("#hkStoryViewersToggle").onclick = () => {
      const button = element.querySelector("#hkStoryViewersToggle");
      const panel = element.querySelector("#hkStoryViews");
      if (!panel) return;
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded", String(!panel.hidden));
    };

    element.querySelector("#hkStoryReactionToggle").onclick = () => {
      const button = element.querySelector("#hkStoryReactionToggle");
      const panel = element.querySelector("#hkStoryReactions");
      if (!panel) return;
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded", String(!panel.hidden));
    };

    element.querySelector("#hkStoryReplyToggle").onclick = () => {
      const button = element.querySelector("#hkStoryReplyToggle");
      const panel = element.querySelector("#hkStoryReplies");
      if (!panel) return;
      panel.hidden = !panel.hidden;
      button.setAttribute("aria-expanded", String(!panel.hidden));
      if (!panel.hidden) {
        panel.querySelector("textarea")?.focus();
      }
    };

    element.onclick = event => {
      if (event.target === element) {
        clearStoryAdvanceTimer();
        if (stopStoryViews) stopStoryViews();
        stopStoryViews = null;
        if (stopStoryReactions) stopStoryReactions();
        stopStoryReactions = null;
        if (stopStoryReplies) stopStoryReplies();
        stopStoryReplies = null;
        stopStoryMedia(element);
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

    const deleteButton = element.querySelector("#hkStoryDelete");
    deleteButton.hidden = !user || story.uid !== user.uid;

    element.querySelector("#hkStoryOwner").textContent =
      story.username || "Member";

    const avatar = element.querySelector("#hkStoryOwnerAvatar");
    avatar.src = safeURL(story.photoURL) || "assets/default-avatar.png";
    avatar.dataset.uid = story.uid || "";

    const timeNode = element.querySelector("#hkStoryTime");
    const createdAt = Number(story.createdAt || 0);
    if (createdAt > 0) {
      const elapsed = Math.max(0, Date.now() - createdAt);
      const minutes = Math.floor(elapsed / 60000);
      timeNode.textContent = minutes < 1 ? "Just now" :
        minutes < 60 ? minutes + "m ago" :
        Math.floor(minutes / 60) < 24
          ? Math.floor(minutes / 60) + "h ago"
          : Math.floor(minutes / 1440) + "d ago";
    } else {
      timeNode.textContent = "Story";
    }

    clearStoryAdvanceTimer();

    const progressTrack = element.querySelector("#hkStoryProgress");
    progressTrack.replaceChildren();

    const ownerStories = active().filter(item => item.uid === story.uid);
    const storyPosition = ownerStories.findIndex(item => item.id === story.id);

    ownerStories.forEach((ownerStory, position) => {
      const segment = document.createElement("span");
      segment.className = "hk-story-progress-segment";

      const fill = document.createElement("span");
      fill.className = "hk-story-progress-fill";

      if (position < storyPosition) fill.classList.add("complete");
      if (position === storyPosition) fill.classList.add("current");

      segment.append(fill);
      progressTrack.append(segment);
    });

    const viewerToggle = element.querySelector("#hkStoryViewersToggle");
    viewerToggle.hidden = !user || story.uid !== user.uid;
    viewerToggle.setAttribute("aria-label", "Story viewers");
    viewerToggle.title = "Story viewers";
    viewerToggle.setAttribute("aria-expanded", "false");

    const mediaBox = element.querySelector("#hkStoryMedia");
    stopStoryMedia(element);
    mediaBox.replaceChildren();

    const item = document.createElement(
      story.mediaType === "video" ? "video" : "img"
    );
    item.src = media;

    if (story.mediaType === "video") {
      item.controls = false;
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

    // Image-story background music
    const musicURL = story.mediaType !== "video"
      ? safeURL(story.musicURL)
      : "";

    if (musicURL) {
      const audio = document.createElement("audio");
      audio.id = "hkStoryMusicPlayer";
      audio.className = "hk-story-music-player";
      audio.src = musicURL;
      audio.controls = true;
      audio.autoplay = true;
      audio.preload = "auto";
      audio.playsInline = true;
      audio.setAttribute("aria-label", story.musicName
        ? "Story music: " + String(story.musicName).slice(0, 100)
        : "Story music");

      mediaBox.append(audio);

      const playback = audio.play();
      if (playback && typeof playback.catch === "function") {
        playback.catch(error => {
          console.info("Story music needs a tap to play:", error);
        });
      }
    }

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
      viewsBox.hidden = true;
      element.querySelector(".hk-story-panel").append(viewsBox);
    }
    viewsBox.replaceChildren();
    viewsBox.hidden = true;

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
          count.textContent = viewers.length === 1
            ? "1 view"
            : viewers.length + " views";
          viewerToggle.setAttribute("aria-label", viewers.length + (viewers.length === 1 ? " story view" : " story views"));
          viewerToggle.title = viewers.length + (viewers.length === 1 ? " view" : " views");
          viewerList.replaceChildren();

          if (!viewers.length) {
            const empty = document.createElement("p");
            empty.textContent = "No views yet.";
            viewerList.append(empty);
            return;
          }

          viewers.forEach(view => {
            const viewerUid = String(view.viewerUid || "");
            const entry = document.createElement("div");
            entry.className = "hk-story-viewer-entry";

            const photo = document.createElement("img");
            photo.src = "assets/default-avatar.png";
            photo.alt = "";
            photo.className = "hk-story-viewer-avatar";

            const details = document.createElement("div");
            details.className = "hk-story-viewer-details";

            const displayName = document.createElement("strong");
            displayName.textContent = "Hellokin member";

            const username = document.createElement("small");
            username.textContent = "@member";

            details.append(displayName, username);
            entry.append(photo, details);
            viewerList.append(entry);

            if (!viewerUid) return;

            (async () => {
              try {
                let profile = viewerProfileCache.get(viewerUid);

                if (!profile) {
                  const profileSnapshot = await getDoc(
                    doc(db, "users", viewerUid)
                  );
                  profile = profileSnapshot.exists()
                    ? profileSnapshot.data()
                    : {};
                  viewerProfileCache.set(viewerUid, profile);
                }

                displayName.textContent =
                  profile.displayName || profile.username || "Hellokin member";

                username.textContent = profile.username
                  ? "@" + String(profile.username).replace(/^@/, "")
                  : "@member";

                photo.src =
                  safeURL(profile.photoURL) || "assets/default-avatar.png";
              } catch (error) {
                console.warn("Could not load a story viewer profile:", error);
              }
            })();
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
      element.querySelector("#hkStoryBottom").append(reactionsBox);
    }
    reactionsBox.replaceChildren();
    const canReact = Boolean(user && story.uid !== user.uid);

    const reactionToggle = element.querySelector("#hkStoryReactionToggle");
    const replyToggle = element.querySelector("#hkStoryReplyToggle");

    if (reactionToggle) {
      reactionToggle.hidden = !canReact;
      reactionToggle.setAttribute("aria-expanded", "false");
    }

    if (replyToggle) {
      replyToggle.hidden = !canReact;
      replyToggle.setAttribute("aria-expanded", "false");
    }

    reactionsBox.hidden = true;
    element.querySelector("#hkStoryReactionToggle")
      ?.setAttribute("aria-expanded", "false");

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
        button.textContent = ({
          like: "👍",
          love: "❤️",
          haha: "😂",
          wow: "😮",
          sad: "😢",
          angry: "😡"
        })[type] || label;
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
            } else {
              await setDoc(reactionRef, {
                storyId: story.id,
                uid: user.uid,
                creatorUid: story.uid,
                reaction: type,
                createdAt: Date.now()
              });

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
            reactionSummary.textContent =
              "Reaction failed: " + (error.code || "check connection or permissions") + ".";
          } finally {
            button.disabled = false;
            reactionsBox.hidden = true;
            element.querySelector("#hkStoryReactionToggle")
              ?.setAttribute("aria-expanded", "false");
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
      element.querySelector("#hkStoryBottom").append(repliesBox);
    }

    repliesBox.replaceChildren();
    const canReply = Boolean(user && story.uid !== user.uid);
    repliesBox.hidden = !canReply;
    element.querySelector("#hkStoryReplyToggle")
      ?.setAttribute("aria-expanded", String(canReply));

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
        replyInput.placeholder = "Reply privately to this Story...";
        replyInput.setAttribute("aria-label", "Story reply");

        const sendButton = document.createElement("button");
        sendButton.type = "submit";
        sendButton.textContent = "Send reply";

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
            replyStatus.textContent =
              "Reply failed: " + (error.code || "check connection or permissions") + ".";
          } finally {
            sendButton.disabled = false;
          }
        };
      }
    } else {
      replyStatus.textContent = "Sign in to use Story replies.";
    }

    element.hidden = false;

    const currentFill = progressTrack.querySelector(
      ".hk-story-progress-fill.current"
    );

    if (story.mediaType === "video") {
      item.addEventListener("loadedmetadata", () => {
        const duration = Number.isFinite(item.duration) && item.duration > 0
          ? Math.min(item.duration * 1000, 120000)
          : 5000;

        if (currentFill) {
          currentFill.style.animationDuration = duration + "ms";
          currentFill.classList.add("running");
        }
      }, { once: true });

      item.addEventListener("ended", () => move(1), { once: true });

      if (currentFill) {
        currentFill.style.animationDuration = "5s";
        currentFill.classList.add("running");
      }
    } else {
      if (currentFill) {
        currentFill.style.animationDuration = "5s";
        currentFill.classList.add("running");
      }
      storyAdvanceTimer = setTimeout(() => move(1), 5000);
    }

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
      ? list.map(story =>
          '<button class="hk-profile-story" data-open-story="' +
          esc(story.id) + '">' +
          '<img src="' + esc(safeURL(story.mediaURL)) +
          '" alt="Story"></button>'
        ).join("")
      : '<p class="muted">No active stories.</p>';
  }

  function render() {
    const list = active();
    const row = document.getElementById("hkCommunityStories");

    if (row) {
      const byOwner = new Map();
      list.forEach(story => byOwner.set(story.uid, story));

      const community = [...byOwner.values()].sort((a, b) =>
        Number(b.uid === user?.uid) - Number(a.uid === user?.uid)
      );

      row.innerHTML = community.map(story =>
        '<button class="hk-story-chip" data-open-story="' +
        esc(story.id) + '">' +
        '<img src="' + esc(safeURL(story.photoURL) ||
          "assets/default-avatar.png") + '" alt="">' +
        '<span>' + esc(story.username || "Member") + '</span></button>'
      ).join("");
    }

    const storyList = document.getElementById("storiesList");
    if (storyList) {
      storyList.innerHTML = list.length
        ? list.map(story =>
            '<button class="hk-story-list-item" data-open-story="' +
            esc(story.id) + '">' +
            '<img src="' + esc(safeURL(story.photoURL) ||
              "assets/default-avatar.png") + '" alt="">' +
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
    clearStoryAdvanceTimer();
    if (stopStoryViews) stopStoryViews();
    stopStoryViews = null;

    if (stopStoryReactions) stopStoryReactions();
    stopStoryReactions = null;
    if (stopStoryReplies) stopStoryReplies();
    stopStoryReplies = null;

    const openViewer = document.getElementById("storyViewer");
    if (openViewer) {
      stopStoryMedia(openViewer);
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
