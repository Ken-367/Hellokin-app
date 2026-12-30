import { initNotifications } from "./features/notifications.js";
import { initPushNotifications } from "./features/push-notifications.js";
import { initChat } from "./features/chat.js";
import { initStoryComposer } from "./features/stories.js";
import { cloudinary } from "./cloudinary-config.js";
import { initStoryExperience } from "./features/story-experience.js";
import { firebaseConfig } from "./firebase-config.js";
import {
  initializeApp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup,
  signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, query, orderBy, onSnapshot, where, Timestamp,
  doc, getDoc, getDocs, setDoc, deleteDoc, addDoc, updateDoc, runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

initStoryComposer({
  auth,
  db,
  cloudinary,
  collection,
  addDoc,
  doc,
  getDoc
});

initStoryExperience({
  auth,
  db,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  addDoc,
  deleteDoc,
  onSnapshot,
  onAuthStateChanged,
  query,
  where
});
initNotifications({
  auth,
  db,
  collection,
  query,
  where,
  onSnapshot,
  onAuthStateChanged,
  doc,
  updateDoc
});

initPushNotifications({ auth, app, db });

const googleProvider = new GoogleAuthProvider();

initChat({
  auth, db, collection, doc, getDoc, setDoc, addDoc,
  onSnapshot, onAuthStateChanged, query, where, orderBy, Timestamp
});

const $ = id => document.getElementById(id);

let stopWatchingPosts = null;
let stopWatchingPeople = null;
let peopleProfiles = [];
let peopleConnections = [];
let peopleFilter = "all";
let peopleUserId = null;
let engagementUnsubscribers = new Map();
let postActionTarget = null;
let postEditorTarget = null;
let postLongPressTimer = null;
let activeProfileUid = null;
let profileReturnScreen = "home";
let stopWatchingProfile = null;
let stopWatchingProfilePosts = null;
let stopWatchingSavedPosts = null;
let savedPostsOwnerUid = null;
let savedPostIdsCache = [];
let savedPostsCache = [];
let savedPostsVersion = 0;

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function stopFeed() {
  stopPeopleDirectory();

  if (stopWatchingPosts) {
    stopWatchingPosts();
    stopWatchingPosts = null;
  }

  engagementUnsubscribers.forEach(listeners => {
    listeners.stopLikes();
    listeners.stopComments();
  });
  engagementUnsubscribers.clear();
}

function startFeed() {
  stopFeed();

  const status = $("feedStatus");
  const empty = $("feedEmptyState");
  const postsContainer = $("feedPosts");

  if (!status || !empty || !postsContainer) return;

  status.hidden = false;
  status.textContent = "Loading posts...";
  empty.hidden = true;
  postsContainer.innerHTML = "";

  const postsQuery = query(
    collection(db, "posts"),
    orderBy("createdAt", "desc")
  );

  stopWatchingPosts = onSnapshot(postsQuery, snapshot => {
    const posts = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    postsContainer.innerHTML = posts.map(post => {
      const username = escapeHTML(post.username || "Hellokin Member");
      const text = escapeHTML(post.text || "");
      const initial = escapeHTML(
        (post.username || "H").charAt(0).toUpperCase()
      );

      const photoURL = typeof post.photoURL === "string" &&
        /^https:\/\//i.test(post.photoURL)
        ? escapeHTML(post.photoURL)
        : "";

      const avatar = photoURL
        ? '<img class="feed-avatar-image" src="' + photoURL +
          '" alt="' + username + '" loading="lazy">'
        : '<span class="feed-avatar-fallback">' + initial + '</span>';

      const date = new Date(Number(post.createdAt));
      const validDate = Number.isFinite(date.getTime());
      const dateText = validDate
        ? escapeHTML(date.toLocaleString())
        : "Recently";

      const dateISO = validDate ? date.toISOString() : "";

      let media = "";
      const mediaURL = typeof post.mediaURL === "string" &&
        /^https:\/\//i.test(post.mediaURL)
        ? escapeHTML(post.mediaURL)
        : "";

      if (mediaURL && post.mediaType === "image") {
        media = '<div class="feed-media"><img src="' + mediaURL +
          '" alt="Post image" loading="lazy"></div>';
      } else if (mediaURL && post.mediaType === "video") {
        media = '<div class="feed-media"><video src="' + mediaURL +
          '" controls playsinline preload="metadata"></video></div>';
      }

      return '<article class="feed-post" data-post-id="' + escapeHTML(post.id) + '" data-post-uid="' + escapeHTML(post.uid || "") + '">' +
        '<div class="feed-post-header">' +
          '<div class="feed-author-avatar">' + avatar + '</div>' +
          '<div class="feed-author-details">' +
            '<strong>' + username + '</strong>' +
            '<time' + (dateISO ? ' datetime="' + dateISO + '"' : '') +
            '>' + dateText + '</time>' +
          '</div>' +
        '</div>' +
        (text ? '<p class="feed-post-text">' + text + '</p>' : '') +
        media +
        '<div class="feed-engagement-summary">' +
          '<span data-engagement-likes="' + escapeHTML(post.id) + '">0 Likes</span>' +
          '<span data-engagement-comments="' + escapeHTML(post.id) + '">0 Comments</span>' +
        '</div>' +
        '<div class="feed-post-actions">' +
          '<button type="button" class="feed-action" data-action="like" data-post-id="' + escapeHTML(post.id) + '">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v12H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h3Zm0 0 5-8a3 3 0 0 1 2 3v5h5a3 3 0 0 1 3 3l-2 7a3 3 0 0 1-3 2H7"/></svg><span>Like</span>' +
          '</button>' +
          '<button type="button" class="feed-action" data-action="comment" data-post-id="' + escapeHTML(post.id) + '">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/></svg><span>Comment</span>' +
          '</button>' +
          '<button type="button" class="feed-action" data-action="share" data-post-id="' + escapeHTML(post.id) + '">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.7 6.8-4.4m-6.8 7.4 6.8 4.4"/></svg><span>Share</span>' +
          '</button>' +
          '<button type="button" class="feed-action" data-action="save" data-post-id="' + escapeHTML(post.id) + '">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-4-6 4V4Z"/></svg><span>Save</span>' +
          '</button>' +
        '</div>' +
      '</article>';
    }).join("");
    updateSavedButtons();
    watchPostEngagement(posts);

    const hasPosts = posts.length > 0;
    empty.hidden = hasPosts;
    status.hidden = hasPosts;

    if (!hasPosts) {
      status.textContent = "No posts yet. Be the first to share something.";
    }
  }, error => {
    console.error("Hellokin feed error:", error);
    status.hidden = false;
    status.textContent =
      "Couldn't load posts. Check your connection and Firebase access.";
    empty.hidden = true;
    postsContainer.innerHTML = "";
  });
}


let stopWatchingComments = null;
let activeCommentPost = null;
let activeReplyComment = null;
let editingCommentTarget = null;
let commentActionTarget = null;
let commentLongPressTimer = null;
let commentLongPressTriggered = false;
let stopWatchingReplies = [];
let commentSnapshotDocs = [];
let commentReplyData = new Map();

function savedPostIds() {
  return [...savedPostIdsCache];
}

function updateSavedButtons() {
  const saved = savedPostIds();

  document.querySelectorAll('[data-action="save"]').forEach(button => {
    const isSaved = saved.includes(button.dataset.postId);
    button.classList.toggle("is-active", isSaved);

    const label = button.querySelector("span");
    if (label) label.textContent = isSaved ? "Saved" : "Save";
  });
}

function stopSavedPostsListener() {
  savedPostsVersion++;

  if (stopWatchingSavedPosts) {
    stopWatchingSavedPosts();
    stopWatchingSavedPosts = null;
  }

  savedPostsOwnerUid = null;
  savedPostIdsCache = [];
  savedPostsCache = [];
  updateSavedButtons();
}

function startWatchingSavedPosts(user) {
  stopSavedPostsListener();

  if (!user) return;

  const uid = user.uid;
  savedPostsOwnerUid = uid;
  const version = savedPostsVersion;

  const savedCollection = collection(db, "users", uid, "savedPosts");

  stopWatchingSavedPosts = onSnapshot(savedCollection, async snapshot => {
    if (
      version !== savedPostsVersion ||
      auth.currentUser?.uid !== uid
    ) return;

    const records = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    savedPostIdsCache = records.map(item => item.id);
    updateSavedButtons();

    try {
      const posts = await Promise.all(records.map(async record => {
        const postSnapshot = await getDoc(doc(db, "posts", record.id));

        if (!postSnapshot.exists()) return null;

        return {
          id: postSnapshot.id,
          ...postSnapshot.data(),
          savedAt: record.savedAt
        };
      }));

      if (
        version !== savedPostsVersion ||
        auth.currentUser?.uid !== uid
      ) return;

      savedPostsCache = posts.filter(Boolean);

      savedPostsCache.sort((a, b) => {
        const time = value =>
          typeof value?.toMillis === "function"
            ? value.toMillis()
            : Number(value || 0);

        return time(b.savedAt) - time(a.savedAt);
      });

      if (
        activeProfileUid === uid &&
        profileFilter === "saved"
      ) {
        renderMemberProfilePosts(uid);
      }
    } catch (error) {
      console.error("Saved posts could not be loaded:", error);
    }
  }, error => {
    console.error("Saved posts listener failed:", error);
  });
}

function watchPostEngagement(posts) {
  engagementUnsubscribers.forEach(listeners => {
    listeners.stopLikes();
    listeners.stopComments();
  });
  engagementUnsubscribers.clear();

  const activeIds = new Set(posts.map(post => post.id));

  engagementUnsubscribers.forEach((listeners, postId) => {
    if (!activeIds.has(postId)) {
      listeners.stopLikes();
      listeners.stopComments();
      engagementUnsubscribers.delete(postId);
    }
  });

  posts.forEach(post => {
    const postId = post.id;
    if (engagementUnsubscribers.has(postId)) return;

    const likesRef = collection(db, "posts", postId, "likes");
    const commentsRef = collection(db, "posts", postId, "comments");

    const stopLikes = onSnapshot(likesRef, snapshot => {
      const card = [...document.querySelectorAll(".feed-post")]
        .find(item => item.dataset.postId === postId);
      if (!card) return;

      const count = snapshot.size;
      const countElement = card.querySelector("[data-engagement-likes]");
      if (countElement) {
        countElement.textContent =
          count + (count === 1 ? " Like" : " Likes");
      }

      const user = auth.currentUser;
      const isLiked = Boolean(
        user && snapshot.docs.some(item => item.id === user.uid)
      );

      const likeButton = card.querySelector('[data-action="like"]');
      if (likeButton) {
        likeButton.classList.toggle("is-active", isLiked);
        likeButton.querySelector("span").textContent =
          isLiked ? "Liked" : "Like";
      }
    }, error => {
      console.warn("Live Like count unavailable:", error);
    });

    let replyGeneration = 0;
    const replyStops = [];

    const stopCommentsParent = onSnapshot(commentsRef, snapshot => {
      const generation = ++replyGeneration;

      replyStops.forEach(stop => stop());
      replyStops.length = 0;

      let replyCount = 0;
      const mainCommentCount = snapshot.size;

      const updateCommentCount = () => {
        const card = [...document.querySelectorAll(".feed-post")]
          .find(item => item.dataset.postId === postId);
        if (!card) return;

        const count = mainCommentCount + replyCount;
        const countElement = card.querySelector("[data-engagement-comments]");

        if (countElement) {
          countElement.textContent =
            count + (count === 1 ? " Comment" : " Comments");
        }
      };

      updateCommentCount();

      snapshot.docs.forEach(comment => {
        const repliesRef = collection(
          db, "posts", postId, "comments", comment.id, "replies"
        );

        const stopReplyCount = onSnapshot(repliesRef, replySnapshot => {
          if (generation !== replyGeneration) return;

          replyCount = 0;

          // Recalculate from the latest reply snapshots.
          replySnapshots.set(comment.id, replySnapshot.size);

          replyCount = [...replySnapshots.values()]
            .reduce((total, value) => total + value, 0);

          updateCommentCount();
        }, error => {
          console.warn("Live Reply count unavailable:", error);
        });

        replyStops.push(stopReplyCount);
      });

      replySnapshots.clear();
    }, error => {
      console.warn("Live Comment count unavailable:", error);
    });

    const replySnapshots = new Map();

    const stopComments = () => {
      replyGeneration++;
      stopCommentsParent();
      replyStops.forEach(stop => stop());
      replyStops.length = 0;
      replySnapshots.clear();
    };

    engagementUnsubscribers.set(postId, {
      stopLikes,
      stopComments
    });
  });
}


function formatCommentTime(timestamp) {
  const date = new Date(Number(timestamp));
  if (!Number.isFinite(date.getTime())) return "Just now";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(date);
}

function commentAvatar(photoURL, username, className) {
  const initial = escapeHTML((username || "H").charAt(0).toUpperCase());
  const photo = photoURL ? escapeHTML(photoURL) : "";
  return '<div class="' + className + '">' +
    (photo ? '<img src="' + photo + '" alt="">' : initial) +
    '</div>';
}

function renderComments() {
  if (!commentSnapshotDocs.length) {
    $("commentList").innerHTML =
      '<p class="muted">No comments yet. Start the conversation.</p>';
    return;
  }

  $("commentList").innerHTML = commentSnapshotDocs.map(item => {
    const comment = item.data();
    const id = item.id;
    const name = escapeHTML(comment.username || "Hellokin Member");
    const body = escapeHTML(comment.text || "");
    const replies = commentReplyData.get(id) || [];

    const replyHTML = replies.map(replyItem => {
      const reply = replyItem.data();
      const replyName = escapeHTML(reply.username || "Hellokin Member");

      return '<article class="feed-reply" data-comment-id="' + escapeHTML(id) +
        '" data-reply-id="' + escapeHTML(replyItem.id) +
        '" data-reply-uid="' + escapeHTML(reply.uid || "") + '">' +
        commentAvatar(reply.photoURL, reply.username, "comment-avatar") +
        '<div class="comment-content">' +
          '<div class="comment-bubble"><strong>' + replyName + '</strong>' +
          '<p>' + escapeHTML(reply.text || "") + '</p></div>' +
          '<div class="comment-meta"><span>' +
          formatCommentTime(reply.createdAt) + '</span></div>' +
        '</div></article>';
    }).join("");

    return '<article class="feed-comment" data-comment-id="' + escapeHTML(id) +
      '" data-comment-uid="' + escapeHTML(comment.uid || "") + '">' +
      commentAvatar(comment.photoURL, comment.username, "comment-avatar") +
      '<div class="comment-content">' +
        '<div class="comment-bubble"><strong>' + name + '</strong>' +
        '<p>' + body + '</p></div>' +
        '<div class="comment-meta"><span>' +
        formatCommentTime(comment.createdAt) + '</span>' +
        '<button type="button" data-reply-comment="' + escapeHTML(id) +
        '" data-reply-username="' + name + '">Reply</button></div>' +
        (replies.length
          ? '<div class="comment-replies">' + replyHTML + '</div>'
          : '') +
      '</div></article>';
  }).join("");
}

function closeCommentActionMenu() {
  $("commentActionMenu").hidden = true;
  commentActionTarget = null;
}

function closePostActionMenu() {
  $("postActionMenu").hidden = true;
  postActionTarget = null;
}

function showPostActionMenu(target) {
  postActionTarget = target;
  $("postActionHeading").textContent = "Post actions";

  const ownPost = auth.currentUser?.uid === target.uid;
  const actions = ownPost
    ? [["edit", "✎", "Edit"], ["copy", "▢", "Copy"], ["delete", "⌫", "Delete"]]
    : [["copy", "▢", "Copy"]];

  $("postActionButtons").innerHTML = actions.map(([action, symbol, label]) =>
    '<button type="button" data-post-action="' + action + '">' +
      '<span aria-hidden="true">' + symbol + '</span>' +
      '<span>' + label + '</span></button>'
  ).join("");

  $("postActionMenu").hidden = false;
}

function getPostTarget(element) {
  return {
    id: element.dataset.postId,
    uid: element.dataset.postUid || "",
    text: element.querySelector(".feed-post-text")?.textContent || ""
  };
}

function postTargetRef(target) {
  return doc(db, "posts", target.id);
}

function openPostEditor(target) {
  postEditorTarget = target;
  $("postEditorInput").value = target.text;
  $("postEditorStatus").textContent = "";
  $("postEditorSave").disabled = false;
  $("postEditorSave").textContent = "Save changes";
  $("postEditorDialog").hidden = false;
  $("postEditorInput").focus();
}

function closePostEditor() {
  $("postEditorDialog").hidden = true;
  postEditorTarget = null;
  $("postEditorInput").value = "";
  $("postEditorStatus").textContent = "";
}

$("postEditorBack").addEventListener("click", closePostEditor);

$("feedPosts").addEventListener("pointerdown", event => {
  const element = event.target.closest(".feed-post");

  if (!element || event.target.closest("button, video, a, input, textarea")) {
    return;
  }

  clearTimeout(postLongPressTimer);

  const target = getPostTarget(element);

  postLongPressTimer = setTimeout(() => {
    showPostActionMenu(target);
  }, 550);
});

["pointerup", "pointercancel", "pointerleave"].forEach(type => {
  $("feedPosts").addEventListener(type, () => {
    clearTimeout(postLongPressTimer);
  });
});

$("feedPosts").addEventListener("contextmenu", event => {
  const element = event.target.closest(".feed-post");

  if (!element || event.target.closest("button, video, a, input, textarea")) {
    return;
  }

  event.preventDefault();
  showPostActionMenu(getPostTarget(element));
});

$("postActionMenu").addEventListener("click", async event => {
  if (event.target.id === "postActionMenu") {
    closePostActionMenu();
    return;
  }

  const button = event.target.closest("[data-post-action]");
  if (!button) return;

  const action = button.dataset.postAction;
  const target = postActionTarget;
  const user = auth.currentUser;

  if (!target || !user) return;

  if (action === "copy") {
    try {
      await navigator.clipboard.writeText(target.text);
      closePostActionMenu();
      alert("Post text copied.");
    } catch (error) {
      alert("Copy is not available on this device right now.");
    }
    return;
  }

  if (user.uid !== target.uid) {
    closePostActionMenu();
    return;
  }

  if (action === "edit") {
    closePostActionMenu();
    openPostEditor(target);
    return;
  }

  if (action === "delete") {
    if (!confirm("Delete this post? This cannot be undone.")) {
      closePostActionMenu();
      return;
    }

    try {
      await deleteDoc(postTargetRef(target));
      closePostActionMenu();
      alert("Post deleted.");
    } catch (error) {
      console.error("Post deletion failed:", error);
      alert("Post could not be deleted. Firestore permissions may need approval.");
    }
  }
});

$("postActionCancel").addEventListener("click", closePostActionMenu);

$("postEditorCancel").addEventListener("click", closePostEditor);

$("postEditorDialog").addEventListener("click", event => {
  if (event.target.id === "postEditorDialog") closePostEditor();
});

$("postEditorForm").addEventListener("submit", async event => {
  event.preventDefault();

  const target = postEditorTarget;
  const user = auth.currentUser;
  const text = $("postEditorInput").value.trim();

  if (!target || !user || user.uid !== target.uid) {
    $("postEditorStatus").textContent = "You cannot edit this post.";
    return;
  }

  if (!text) {
    $("postEditorStatus").textContent = "Post text cannot be empty.";
    return;
  }

  const saveButton = $("postEditorSave");
  saveButton.disabled = true;
  saveButton.textContent = "Saving...";
  $("postEditorStatus").textContent = "";

  try {
    await updateDoc(postTargetRef(target), { text });
    closePostEditor();
    alert("Post updated successfully.");
  } catch (error) {
    console.error("Post edit failed:", error);
    $("postEditorStatus").textContent =
      error.code === "permission-denied"
        ? "Permission denied. The Firebase security rules must allow you to edit your own post."
        : "Your post could not be saved. Check your connection and try again.";

    saveButton.disabled = false;
    saveButton.textContent = "Save changes";
  }
});

function showCommentActionMenu(target) {
  commentActionTarget = target;
  const ownContent = auth.currentUser?.uid === target.uid;
  const heading = target.type === "reply" ? "Reply actions" : "Comment actions";

  $("commentActionHeading").textContent = heading;

  const actions = ownContent
    ? [
        ["edit", "✎", "Edit"],
        ["copy", "▢", "Copy"],
        ["delete", "⌫", "Delete"]
      ]
    : [
        ["reply", "↩", "Reply"],
        ["copy", "▢", "Copy"]
      ];

  $("commentActionButtons").innerHTML = actions.map(([action, symbol, label]) =>
    '<button type="button" data-comment-action="' + action + '">' +
      '<span aria-hidden="true">' + symbol + '</span>' +
      '<span>' + label + '</span></button>'
  ).join("");

  $("commentActionMenu").hidden = false;
}

function getCommentTargetFromElement(element) {
  const replyId = element.dataset.replyId || "";
  const commentId = element.dataset.commentId || "";
  const isReply = Boolean(replyId);
  const textElement = element.querySelector(".comment-bubble p");

  return {
    type: isReply ? "reply" : "comment",
    postId: activeCommentPost,
    commentId,
    replyId,
    uid: isReply
      ? element.dataset.replyUid
      : element.dataset.commentUid,
    text: textElement?.textContent || ""
  };
}

function commentTargetRef(target) {
  if (target.type === "reply") {
    return doc(
      db, "posts", target.postId, "comments",
      target.commentId, "replies", target.replyId
    );
  }

  return doc(db, "posts", target.postId, "comments", target.commentId);
}

function stopReplyListeners() {
  stopWatchingReplies.forEach(stop => stop());
  stopWatchingReplies = [];
  commentReplyData.clear();
}

function closeComments() {
  if (stopWatchingComments) {
    stopWatchingComments();
    stopWatchingComments = null;
  }
  stopReplyListeners();
  commentSnapshotDocs = [];
  activeCommentPost = null;
  activeReplyComment = null;
  editingCommentTarget = null;
  closeCommentActionMenu();
  $("replyingTo").hidden = true;
  $("commentSubmit").querySelector("span").textContent = "Post";
  $("commentDialog").hidden = true;
  $("commentInput").value = "";
  $("commentInput").placeholder = "Write a comment...";
}

function openComments(postId) {
  closeComments();
  const user = auth.currentUser;
  if (!user) return;

  activeCommentPost = postId;
  $("commentDialog").hidden = false;
  $("commentList").innerHTML = '<p class="muted">Loading comments...</p>';
  $("commentInput").value = "";

  $("commentComposerAvatar").innerHTML = user.photoURL
    ? '<img src="' + escapeHTML(user.photoURL) + '" alt="">'
    : escapeHTML((user.displayName || user.email || "H").charAt(0).toUpperCase());

  const commentsQuery = query(
    collection(db, "posts", postId, "comments"),
    orderBy("createdAt", "asc")
  );

  stopWatchingComments = onSnapshot(commentsQuery, snapshot => {
    if (activeCommentPost !== postId) return;

    stopReplyListeners();
    commentSnapshotDocs = snapshot.docs;

    snapshot.docs.forEach(item => {
      const repliesQuery = query(
        collection(db, "posts", postId, "comments", item.id, "replies"),
        orderBy("createdAt", "asc")
      );

      const stop = onSnapshot(repliesQuery, replySnapshot => {
        if (activeCommentPost !== postId) return;
        commentReplyData.set(item.id, replySnapshot.docs);
        renderComments();
      }, error => {
        console.warn("Reply loading error:", error);
      });

      stopWatchingReplies.push(stop);
    });

    renderComments();
  }, error => {
    console.error("Comment loading error:", error);
    $("commentList").innerHTML =
      '<p class="muted">Comments could not be loaded.</p>';
  });
}

$("commentList").addEventListener("pointerdown", event => {
  const element = event.target.closest(".feed-comment, .feed-reply");
  if (!element || event.target.closest("button")) return;

  clearTimeout(commentLongPressTimer);
  commentLongPressTriggered = false;

  const target = getCommentTargetFromElement(element);
  commentLongPressTimer = setTimeout(() => {
    commentLongPressTriggered = true;
    showCommentActionMenu(target);
  }, 550);
});

["pointerup", "pointercancel", "pointerleave"].forEach(type => {
  $("commentList").addEventListener(type, () => {
    clearTimeout(commentLongPressTimer);
  });
});

$("commentList").addEventListener("contextmenu", event => {
  const element = event.target.closest(".feed-comment, .feed-reply");
  if (!element || event.target.closest("button")) return;

  event.preventDefault();
  showCommentActionMenu(getCommentTargetFromElement(element));
});

$("commentActionMenu").addEventListener("click", async event => {
  const button = event.target.closest("[data-comment-action]");
  if (!button) return;

  const action = button.dataset.commentAction;
  const target = commentActionTarget;

  if (action === "cancel") {
    closeCommentActionMenu();
    return;
  }

  if (!target) return;

  if (action === "copy") {
    try {
      await navigator.clipboard.writeText(target.text);
      closeCommentActionMenu();
      alert("Text copied.");
    } catch (error) {
      alert("Copy is not available on this device right now.");
    }
    return;
  }

  if (action === "reply") {
    if (target.type === "comment") {
      activeReplyComment = {
        id: target.commentId,
        username: "member"
      };
      $("replyingTo").hidden = false;
      $("replyingToText").textContent = "Replying to comment";
      $("commentInput").placeholder = "Write a reply...";
      closeCommentActionMenu();
      $("commentInput").focus();
    }
    return;
  }

  if (action === "edit") {
    if (auth.currentUser?.uid !== target.uid) return;

    editingCommentTarget = { ...target };
    activeReplyComment = null;
    $("replyingTo").hidden = false;
    $("replyingToText").textContent =
      target.type === "reply" ? "Editing your reply" : "Editing your comment";
    $("commentInput").value = target.text;
    $("commentInput").placeholder =
      target.type === "reply" ? "Edit your reply..." : "Edit your comment...";
    $("commentSubmit").querySelector("span").textContent = "Save";
    closeCommentActionMenu();
    $("commentInput").focus();
    return;
  }

  if (action === "delete") {
    if (auth.currentUser?.uid !== target.uid) return;

    if (target.type === "comment" &&
        (commentReplyData.get(target.commentId) || []).length > 0) {
      closeCommentActionMenu();
      alert("This comment has replies. Remove its replies first.");
      return;
    }

    if (!confirm("Delete this " + target.type + "? This cannot be undone.")) {
      closeCommentActionMenu();
      return;
    }

    try {
      await deleteDoc(commentTargetRef(target));
      closeCommentActionMenu();
    } catch (error) {
      console.error("Comment deletion failed:", error);
      alert("This item could not be deleted. Please try again.");
    }
  }
});

$("commentActionMenu").addEventListener("click", event => {
  if (event.target.id === "commentActionMenu") closeCommentActionMenu();
});

$("commentList").addEventListener("click", event => {
  if (commentLongPressTriggered) {
    commentLongPressTriggered = false;
    return;
  }
  const button = event.target.closest("[data-reply-comment]");
  if (!button) return;

  activeReplyComment = {
    id: button.dataset.replyComment,
    username: button.dataset.replyUsername || "member"
  };

  $("replyingTo").hidden = false;
  $("replyingToText").textContent =
    "Replying to " + activeReplyComment.username;
  $("commentInput").placeholder = "Write a reply...";
  $("commentInput").focus();
});

$("cancelReply").addEventListener("click", () => {
  activeReplyComment = null;
  editingCommentTarget = null;
  $("replyingTo").hidden = true;
  $("commentInput").placeholder = "Write a comment...";
  $("commentSubmit").querySelector("span").textContent = "Post";
  $("commentInput").value = "";
});

document.addEventListener("click", async event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;

  const action = button.dataset.action;
  const postId = button.dataset.postId;
  const user = auth.currentUser;
  if (!user || !postId) return;

  if (action === "like") {
    button.disabled = true;
    try {
      const likeRef = doc(db, "posts", postId, "likes", user.uid);
      const existing = await getDoc(likeRef);
      if (existing.exists()) {
        await deleteDoc(likeRef);
        button.classList.remove("is-active");
        button.querySelector("span").textContent = "Like";
      } else {
        await setDoc(likeRef, { uid: user.uid, createdAt: Date.now() });
        button.classList.add("is-active");
        button.querySelector("span").textContent = "Liked";

        try {
          const postSnapshot = await getDoc(doc(db, "posts", postId));
          const recipientUid = postSnapshot.exists()
            ? postSnapshot.data().uid
            : null;

          if (recipientUid && recipientUid !== user.uid) {
            await addDoc(collection(db, "notifications"), {
              recipientUid,
              senderUid: user.uid,
              type: "post_like",
              postId,
              createdAt: Date.now(),
              read: false
            });
          }
        } catch (notificationError) {
          console.error(
            "Like saved, but its notification could not be created:",
            notificationError
          );
        }
      }
    } catch (error) {
      console.error("Like action failed:", error);
      alert("Your like could not be saved. Check your connection and try again.");
    } finally {
      button.disabled = false;
    }
  }

  if (action === "comment") openComments(postId);

  if (action === "share") {
    const postUrl = location.href.split("#")[0] + "#post-" + encodeURIComponent(postId);
    const shareData = { title: "Hellokin post", text: "See this post on Hellokin", url: postUrl };
    try {
      if (navigator.share) await navigator.share(shareData);
      else {
        await navigator.clipboard.writeText(postUrl);
        alert("Post link copied.");
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        alert("Sharing is not available on this device right now.");
      }
    }
  }

  if (action === "save") {
    const user = auth.currentUser;

    if (!user) {
      alert("Sign in to save posts.");
      return;
    }

    button.disabled = true;

    try {
      const savedRef = doc(
        db, "users", user.uid, "savedPosts", postId
      );

      const existing = await getDoc(savedRef);

      if (existing.exists()) {
        await deleteDoc(savedRef);
      } else {
        await setDoc(savedRef, {
          postId,
          savedAt: Timestamp.now()
        });
      }
    } catch (error) {
      console.error("Save post action failed:", error);
      alert("This post could not be saved. Check your connection and try again.");
    } finally {
      button.disabled = false;
    }
  }
});

$("commentClose").addEventListener("click", closeComments);


$("commentForm").addEventListener("submit", async event => {
  event.preventDefault();

  const user = auth.currentUser;
  const text = $("commentInput").value.trim();
  if (!user || !activeCommentPost || !text) return;

  const submitButton = $("commentSubmit");
  submitButton.disabled = true;

  try {
    if (editingCommentTarget) {
      const target = editingCommentTarget;

      if (target.uid !== user.uid) {
        throw new Error("You can only edit your own content.");
      }

      await updateDoc(commentTargetRef(target), { text });

      editingCommentTarget = null;
      $("replyingTo").hidden = true;
      $("commentInput").value = "";
      $("commentInput").placeholder = "Write a comment...";
      $("commentSubmit").querySelector("span").textContent = "Post";
      return;
    }

    const commentData = {
      uid: user.uid,
      username: user.displayName ||
        (user.email || "Hellokin Member").split("@")[0],
      photoURL: user.photoURL || "",
      text,
      createdAt: Date.now()
    };

    const target = activeReplyComment;

    if (target) {
      await addDoc(
        collection(db, "posts", activeCommentPost, "comments", target.id, "replies"),
        commentData
      );

      try {
        const parentComment = await getDoc(
          doc(db, "posts", activeCommentPost, "comments", target.id)
        );
        const recipientUid = parentComment.exists()
          ? parentComment.data().uid
          : null;

        if (recipientUid && recipientUid !== user.uid) {
          await addDoc(collection(db, "notifications"), {
            recipientUid,
            senderUid: user.uid,
            type: "post_reply",
            postId: activeCommentPost,
            commentId: target.id,
            createdAt: Date.now(),
            read: false
          });
        }
      } catch (notificationError) {
        console.error(
          "Reply posted, but its notification could not be created:",
          notificationError
        );
      }

      activeReplyComment = null;
      $("replyingTo").hidden = true;
      $("commentInput").placeholder = "Write a comment...";
    } else {
      await addDoc(
        collection(db, "posts", activeCommentPost, "comments"),
        commentData
      ).then(async () => {
        try {
          const postSnapshot = await getDoc(
            doc(db, "posts", activeCommentPost)
          );
          const recipientUid = postSnapshot.exists()
            ? postSnapshot.data().uid
            : null;

          if (recipientUid && recipientUid !== user.uid) {
            await addDoc(collection(db, "notifications"), {
              recipientUid,
              senderUid: user.uid,
              type: "post_comment",
              postId: activeCommentPost,
              createdAt: Date.now(),
              read: false
            });
          }
        } catch (notificationError) {
          console.error(
            "Comment posted, but its notification could not be created:",
            notificationError
          );
        }
      });
    }

    $("commentInput").value = "";
  } catch (error) {
    console.error("Comment submission failed:", error);
    alert("Your comment or reply could not be posted. Check your connection and try again.");
  } finally {
    submitButton.disabled = false;
  }
});

const loading = $("loadingScreen");
const authScreen = $("authScreen");
const appScreen = $("appScreen");
const authForm = $("authForm");
let creatingAccount = false;
let currentScreen = "home";

function showMessage(message, error = false) {
  $("authMessage").textContent = message;
  $("authMessage").style.color = error ? "#FF9A86" : "#F59E0B";
}

function showAuth() {
  loading.hidden = true;
  appScreen.hidden = true;
  authScreen.hidden = false;
}

async function ensurePublicProfile(user) {
  if (!user?.uid) return;

  const profileRef = doc(db, "users", user.uid);
  const profileSnapshot = await getDoc(profileRef);

  if (!profileSnapshot.exists()) {
    const username = "member_" + user.uid.slice(0, 8);
    const profile = { username };

    if (user.photoURL) {
      profile.photoURL = user.photoURL;
    }

    await setDoc(profileRef, profile);
    console.log("Hellokin public profile created.");
    return;
  }

  const existingProfile = profileSnapshot.data();

  if (user.photoURL && existingProfile.photoURL !== user.photoURL) {
    await updateDoc(profileRef, { photoURL: user.photoURL });
  }
}

function showApplication(user) {
  loading.hidden = true;
  authScreen.hidden = true;
  appScreen.hidden = false;
  const initial = (user.displayName || "H").charAt(0).toUpperCase();
  $("profileName").textContent = user.displayName || "Hellokin Member";
  $("profileAvatar").textContent = initial;
  $("profileShortcut").textContent = initial;
  showScreen("home");
  startFeed();
}


function stopPeopleDirectory() {
  if (stopWatchingPeople) {
    stopWatchingPeople();
    stopWatchingPeople = null;
  }
  peopleUserId = null;
  peopleProfiles = [];
  peopleConnections = [];
}

function renderPeopleDirectory() {
  const container = $("peopleMembers");
  if (!container || !peopleUserId) return;

  const connections = new Map();
  peopleConnections.forEach(connection => {
    const otherId = connection.members.find(id => id !== peopleUserId);
    if (otherId) connections.set(otherId, connection);
  });

  const incoming = peopleConnections.filter(item =>
    item.status === "pending" && item.from !== peopleUserId
  );

  $("peopleRequestSummary").textContent = incoming.length
    ? incoming.length + " incoming friend request" +
      (incoming.length === 1 ? "" : "s")
    : "No new friend requests";

  let members = peopleProfiles.filter(profile => {
    const username = String(profile.username || "").trim().toLowerCase();

    return profile.id !== peopleUserId &&
      profile.uid !== peopleUserId &&
      username !== "kenhinde_tobiloba02" &&
      username !== "kehinde_tobiloba02";
  });

  if (peopleFilter === "friends") {
    members = members.filter(profile =>
      connections.get(profile.id)?.status === "accepted"
    );
  } else if (peopleFilter === "suggested") {
    members = members.filter(profile =>
      !connections.has(profile.id)
    );
  } else if (peopleFilter === "requests") {
    members = members.filter(profile => {
      const connection = connections.get(profile.id);
      return connection?.status === "pending" &&
        connection.from !== peopleUserId;
    });
  }

  document.querySelectorAll("[data-people-filter]").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.peopleFilter === peopleFilter
    );
  });

  if (!members.length) {
    const messages = {
      all: "No other Hellokin members have registered yet.",
      friends: "You haven't connected with any members yet.",
      suggested: "There are no new suggestions right now.",
      requests: "You don't have any incoming friend requests."
    };

    container.innerHTML =
      '<div class="people-loading"><p>' +
      escapeHTML(messages[peopleFilter]) +
      '</p></div>';
    return;
  }

  container.innerHTML = members.map(profile => {
    const connection = connections.get(profile.id);
    const username = escapeHTML(profile.username || "Hellokin Member");
    const photo = typeof profile.photoURL === "string" &&
      /^https:\/\//i.test(profile.photoURL)
      ? escapeHTML(profile.photoURL)
      : "";
    const initial = escapeHTML(
      (profile.username || "H").charAt(0).toUpperCase()
    );

    const avatar = photo
      ? '<img class="people-avatar-image" src="' + photo +
        '" alt="' + username + '" loading="lazy">'
      : '<span class="people-avatar-fallback">' + initial + '</span>';

    let actions = "";

    if (!connection) {
      actions = '<button class="people-action-button" data-people-action="add" data-uid="' +
        escapeHTML(profile.id) + '">Add Friend</button>';
    } else if (connection.status === "accepted") {
      actions = '<button class="people-action-button is-friend" data-people-action="remove" data-uid="' +
        escapeHTML(profile.id) + '">Friends</button>';
    } else if (connection.from === peopleUserId) {
      actions = '<button class="people-action-button is-friend" data-people-action="cancel" data-uid="' +
        escapeHTML(profile.id) + '">Request Sent</button>';
    } else {
      actions =
        '<button class="people-action-button" data-people-action="accept" data-uid="' +
        escapeHTML(profile.id) + '">Accept</button>' +
        '<button class="people-action-button is-friend" data-people-action="reject" data-uid="' +
        escapeHTML(profile.id) + '">Decline</button>';
    }

    const profileUid = profile.uid || profile.id;
    const openProfileAttribute =
      ' data-open-profile="' + escapeHTML(profileUid) + '"';

    return '<article class="people-member-card">' +
      '<div class="people-member-avatar"' + openProfileAttribute + '>' +
      avatar + '</div>' +
      '<div class="people-member-info"' + openProfileAttribute +
      '><strong>' + username +
      '</strong><span>Hellokin member</span></div>' +
      '<div class="people-member-actions">' + actions + '</div>' +
      '</article>';
  }).join("");
}

function startPeopleDirectory() {
  const user = auth.currentUser;
  const container = $("peopleMembers");
  if (!user || !container) return;

  if (peopleUserId === user.uid && stopWatchingPeople) return;

  stopPeopleDirectory();
  peopleUserId = user.uid;
  peopleFilter = "all";

  container.innerHTML =
    '<div class="people-loading"><span class="people-loading-dot"></span>' +
    '<p>Loading Hellokin members...</p></div>';

  let profilesReady = false;
  let connectionsReady = false;

  const refresh = () => {
    if (profilesReady && connectionsReady) {
      renderPeopleDirectory();
    }
  };

  const stopProfiles = onSnapshot(
    collection(db, "users"),
    snapshot => {
      peopleProfiles = snapshot.docs.map(item => ({
        ...item.data(),
        id: item.id
      }));
      profilesReady = true;
      refresh();
    },
    error => {
      console.error("People directory profiles failed:", error);
      container.innerHTML =
        '<div class="people-loading"><p>Unable to load members. ' +
        escapeHTML(error.message) + '</p></div>';
    }
  );

  const stopConnections = onSnapshot(
    query(
      collection(db, "connections"),
      where("members", "array-contains", user.uid)
    ),
    snapshot => {
      peopleConnections = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));
      connectionsReady = true;
      refresh();
    },
    error => {
      console.error("People connections failed:", error);
      container.innerHTML =
        '<div class="people-loading"><p>Unable to load friend connections. ' +
        escapeHTML(error.message) + '</p></div>';
    }
  );

  stopWatchingPeople = () => {
    stopProfiles();
    stopConnections();
  };
}

async function handlePeopleAction(action, targetUid, button) {
  const user = auth.currentUser;
  if (!user || !targetUid || targetUid === user.uid) return;

  const members = [user.uid, targetUid].sort();
  const connectionId = members.join("_");
  const connectionRef = doc(db, "connections", connectionId);

  if (action === "cancel") {
    const pendingRequest = peopleConnections.find(
      item => item.id === connectionId
    );

    if (
      !pendingRequest ||
      pendingRequest.status !== "pending" ||
      pendingRequest.from !== user.uid
    ) return;

    if (!confirm("Cancel your friend request?")) return;
  }

  button.disabled = true;

  try {
    if (action === "add") {
      if (peopleConnections.some(item => item.id === connectionId)) return;

      await setDoc(connectionRef, {
        members,
        from: user.uid,
        status: "pending",
        createdAt: Timestamp.now()
      });

      try {
        await addDoc(collection(db, "notifications"), {
          recipientUid: targetUid,
          senderUid: user.uid,
          type: "friend_request",
          connectionId,
          createdAt: Date.now(),
          read: false
        });
      } catch (notificationError) {
        console.error(
          "Friend request was sent, but its notification could not be created:",
          notificationError
        );
      }
    } else if (action === "accept") {
      await updateDoc(connectionRef, { status: "accepted" });
    } else if (action === "cancel") {
      await deleteDoc(connectionRef);
    } else if (action === "reject") {
      await updateDoc(connectionRef, { status: "rejected" });
    } else if (action === "remove") {
      await deleteDoc(connectionRef);
    }
  } catch (error) {
    console.error("People action failed:", error);
    alert("Action could not be completed: " + error.message);
  } finally {
    button.disabled = false;
  }
}

function stopMemberProfile() {
  if (stopWatchingProfile) {
    stopWatchingProfile();
    stopWatchingProfile = null;
  }
  if (stopWatchingProfilePosts) {
    stopWatchingProfilePosts();
    stopWatchingProfilePosts = null;
  }
}

function openMemberProfile(uid, returnScreen = currentScreen) {
  if (!auth.currentUser || !uid) return;

  profileReturnScreen = returnScreen || "home";
  activeProfileUid = uid;
  showScreen("profile");
  startMemberProfile(uid);
}

let profilePostsCache = [];
let profileFilter = "posts";

function renderMemberProfilePosts(uid) {
window.hkActiveProfileUid = uid;
if (profileFilter === "stories") { document.querySelectorAll("[data-profile-filter]").forEach(b => b.classList.toggle("selected", b.dataset.profileFilter === "stories")); window.hkStories?.renderProfileStories(uid); return; }

  if (profileFilter === "stories") {
    window.hkStories?.renderProfileStories(uid);
    return;
  }
  const postsNode = $("profilePosts");
  if (!postsNode || activeProfileUid !== uid) return;

  let visiblePosts = [...profilePostsCache];

  if (profileFilter === "reels") {
    visiblePosts = visiblePosts.filter(post =>
      post.mediaType === "video" && post.mediaURL
    );
  } else if (profileFilter === "photos") {
    visiblePosts = visiblePosts.filter(post =>
      post.mediaType === "image" && post.mediaURL
    );
  } else if (profileFilter === "saved") {
    if (uid !== auth.currentUser?.uid) {
      postsNode.innerHTML =
        '<div class="empty-state"><h3>Saved posts are private</h3>' +
        '<p>Only the account owner can view their saved posts.</p></div>';

      document.querySelectorAll("[data-profile-filter]").forEach(button => {
        button.classList.toggle(
          "selected",
          button.dataset.profileFilter === profileFilter
        );
      });
      return;
    }

    visiblePosts = [...savedPostsCache];
  }

  document.querySelectorAll("[data-profile-filter]").forEach(button => {
    button.classList.toggle(
      "selected",
      button.dataset.profileFilter === profileFilter
    );
  });

  if (!visiblePosts.length) {
    const messages = {
      posts: "No posts yet.",
      reels: "No Reels have been published here yet.",
      photos: "No photos have been shared here yet.",
      saved: "No saved posts from this profile are available here."
    };

    postsNode.innerHTML =
      '<div class="empty-state"><h3>' +
      escapeHTML(messages[profileFilter] || messages.posts) +
      '</h3></div>';
    return;
  }

  postsNode.innerHTML = visiblePosts.map(post => {
    const text = escapeHTML(post.text || "");
    const timestamp = Number(post.createdAt);
    const date = Number.isFinite(timestamp) && timestamp > 0
      ? escapeHTML(new Date(timestamp).toLocaleString())
      : "Recently";

    const mediaURL = typeof post.mediaURL === "string" &&
      /^https:\/\//i.test(post.mediaURL)
      ? escapeHTML(post.mediaURL)
      : "";

    let media = "";

    if (mediaURL && post.mediaType === "image") {
      media = '<img src="' + mediaURL +
        '" alt="Post image" loading="lazy">';
    } else if (mediaURL && post.mediaType === "video") {
      media = '<video src="' + mediaURL +
        '" controls playsinline preload="metadata"></video>';
    }

    return '<article class="profile-post-card">' +
      (text ? '<p>' + text + '</p>' : "") +
      media +
      '<time class="profile-post-date">' + date + '</time>' +
      '</article>';
  }).join("");
}

function startMemberProfile(uid) {
  stopMemberProfile();

  const nameNode = $("profileName");
  const usernameNode = $("profileUsername");
  const bioNode = $("profileBio");
  const avatarNode = $("profileAvatar");
  const actionsNode = $("profileActions");
  const postsNode = $("profilePosts");

  if (!nameNode || !usernameNode || !bioNode || !avatarNode || !postsNode) return;

  profilePostsCache = [];
  profileFilter = "posts";

  nameNode.textContent = "Loading profile...";
  usernameNode.textContent = "";
  bioNode.textContent = "";
  avatarNode.textContent = "H";
  actionsNode.textContent = "";
  postsNode.innerHTML =
    '<div class="empty-state"><h3>Loading posts...</h3><p>Please wait.</p></div>';

  stopWatchingProfile = onSnapshot(doc(db, "users", uid), snapshot => {
    if (activeProfileUid !== uid) return;

    if (!snapshot.exists()) {
      nameNode.textContent = "Profile unavailable";
      usernameNode.textContent = "";
      bioNode.textContent = "This member profile could not be found.";
      avatarNode.textContent = "H";
      actionsNode.textContent = "";
      return;
    }

    const profile = snapshot.data();
    const username = typeof profile.username === "string" && profile.username.trim()
      ? profile.username.trim()
      : "member_" + uid.slice(0, 8);

    const displayName = typeof profile.displayName === "string" && profile.displayName.trim()
      ? profile.displayName.trim()
      : username;

    nameNode.textContent = displayName;
    usernameNode.textContent = "@" + username.replace(/^@/, "");
    bioNode.textContent = typeof profile.bio === "string" && profile.bio.trim()
      ? profile.bio.trim()
      : "Welcome to Hellokin.";

    const photoURL = typeof profile.photoURL === "string" &&
      /^https:\/\//i.test(profile.photoURL)
      ? profile.photoURL
      : "";

    if (photoURL) {
      avatarNode.innerHTML =
        '<img src="' + escapeHTML(photoURL) + '" alt="' +
        escapeHTML(username) + '" loading="lazy">';
    } else {
      avatarNode.textContent = displayName.charAt(0).toUpperCase() || "H";
    }

    if (uid === auth.currentUser?.uid) {
      actionsNode.innerHTML =
        '<button type="button" class="primary-btn" data-screen="edit-profile">Edit profile</button>';
    } else {
      actionsNode.textContent = "";
    }
  }, error => {
    console.error("Member profile failed:", error);
    nameNode.textContent = "Unable to load profile";
    bioNode.textContent = "Please check your connection and try again.";
  });

  const memberPostsQuery = query(
    collection(db, "posts"),
    where("uid", "==", uid)
  );

  stopWatchingProfilePosts = onSnapshot(memberPostsQuery, snapshot => {
    if (activeProfileUid !== uid) return;

    profilePostsCache = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    profilePostsCache.sort((a, b) =>
      Number(b.createdAt || 0) - Number(a.createdAt || 0)
    );

    renderMemberProfilePosts(uid);
  }, error => {
    console.error("Member posts failed:", error);
    postsNode.innerHTML =
      '<div class="empty-state"><h3>Posts unavailable</h3>' +
      '<p>We could not load this member\'s posts. Please try again.</p></div>';
  });
}

async function loadEditProfile() {
  const user = auth.currentUser;
  if (!user) return;

  const message = $("editProfileMessage");
  if (message) message.textContent = "Loading your profile...";

  try {
    const snapshot = await getDoc(doc(db, "users", user.uid));
    const profile = snapshot.exists() ? snapshot.data() : {};

    $("editUsername").value =
      (profile.username || "").toLowerCase();

    $("editDisplayName").value =
      profile.displayName || user.displayName || "";

    $("editBio").value = profile.bio || "";

    if (message) message.textContent = "";
  } catch (error) {
    console.error("Edit profile load failed:", error);
    if (message) {
      message.textContent =
        "Your profile details could not be loaded. Please try again.";
    }
  }
}

$("editProfileForm").addEventListener("submit", async event => {
  event.preventDefault();

  const user = auth.currentUser;
  if (!user) return;

  const username = $("editUsername").value.trim().toLowerCase();
  const displayName = $("editDisplayName").value.trim();
  const bio = $("editBio").value.trim();
  const message = $("editProfileMessage");
  const saveButton = $("saveProfileButton");

  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    message.textContent =
      "Username must be 3–20 characters using lowercase letters, numbers or underscores.";
    return;
  }

  if (!displayName) {
    message.textContent = "Please enter a display name.";
    return;
  }

  saveButton.disabled = true;
  saveButton.textContent = "Saving...";
  message.textContent = "";

  try {
    const profileRef = doc(db, "users", user.uid);
    const newUsernameRef = doc(db, "usernames", username);

    await runTransaction(db, async transaction => {
      const profileSnapshot = await transaction.get(profileRef);

      if (!profileSnapshot.exists()) {
        throw new Error("PROFILE_NOT_FOUND");
      }

      const profile = profileSnapshot.data();
      const oldUsername = (profile.username || "").toLowerCase();

      const newUsernameSnapshot =
        await transaction.get(newUsernameRef);

      let oldUsernameRef = null;
      let oldUsernameSnapshot = null;

      if (
        oldUsername &&
        oldUsername !== username &&
        /^[a-z0-9_]{3,20}$/.test(oldUsername)
      ) {
        oldUsernameRef = doc(db, "usernames", oldUsername);
        oldUsernameSnapshot =
          await transaction.get(oldUsernameRef);
      }

      if (
        newUsernameSnapshot.exists() &&
        newUsernameSnapshot.data().uid !== user.uid
      ) {
        throw new Error("USERNAME_TAKEN");
      }

      transaction.set(newUsernameRef, { uid: user.uid });

      if (
        oldUsernameRef &&
        oldUsernameSnapshot?.exists() &&
        oldUsernameSnapshot.data().uid === user.uid
      ) {
        transaction.delete(oldUsernameRef);
      }

      transaction.update(profileRef, {
        username,
        displayName,
        bio
      });
    });

    try {
      await updateProfile(user, { displayName });
    } catch (authError) {
      console.warn("Auth display name sync failed:", authError);
    }

    $("profileName").textContent = displayName;
    $("profileBio").textContent = bio || "Welcome to Hellokin.";
    $("profileShortcut").textContent =
      displayName.charAt(0).toUpperCase();

    if ($("profileUsername")) {
      $("profileUsername").textContent = "@" + username;
    }

    message.textContent = "Your profile has been updated.";
    showScreen("profile");

  } catch (error) {
    console.error("Profile update failed:", error);

    if (error.message === "USERNAME_TAKEN") {
      message.textContent = "This username is already taken.";
    } else if (error.message === "PROFILE_NOT_FOUND") {
      message.textContent =
        "Your profile is not ready. Please refresh and try again.";
    } else {
      message.textContent =
        "Your changes could not be saved. Please try again.";
    }
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save changes";
  }
});

const hkRootScreens = new Set([
  "home", "reels", "people", "chat", "settings"
]);

const hkScreenHistory = [];

function showScreen(name, options = {}) {
  const pageId = name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()) + "Page";
  const page = $(pageId);
  if (!page) return;

  if (name !== currentScreen && !options.fromBack) {
    if (hkRootScreens.has(name)) {
      hkScreenHistory.length = 0;
    } else if (currentScreen) {
      hkScreenHistory.push(currentScreen);
    }
  }

  document.querySelectorAll(".page").forEach(item => item.classList.remove("active"));
  page.classList.add("active");
  currentScreen = name;

  if (name === "edit-profile") loadEditProfile();

  if (name === "people") {
    startPeopleDirectory();
  } else {
    stopPeopleDirectory();
  }

  if (name !== "profile" && name !== "edit-profile") {
    activeProfileUid = null;
    stopMemberProfile();
  }

  document.querySelectorAll(".nav-item").forEach(item => {
    item.classList.toggle("selected", item.dataset.screen === name);
  });

  window.scrollTo({top: 0, behavior: "instant"});
}

function goBackScreen() {
  const previous = hkScreenHistory.pop()
    || (currentScreen === "profile" ? profileReturnScreen : "home");

  if (previous && previous !== currentScreen) {
    showScreen(previous, {fromBack: true});
  }
}

document.addEventListener("click", event => {
  const profileFilterButton = event.target.closest("[data-profile-filter]");
  if (profileFilterButton) {
    profileFilter = profileFilterButton.dataset.profileFilter;
    if (activeProfileUid) renderMemberProfilePosts(activeProfileUid);
    return;
  }

  const profileTarget = event.target.closest("[data-open-profile]");
  if (profileTarget) {
    openMemberProfile(profileTarget.dataset.openProfile, currentScreen);
    return;
  }

  const filterButton = event.target.closest("[data-people-filter]");
  if (filterButton) {
    peopleFilter = filterButton.dataset.peopleFilter;
    renderPeopleDirectory();
    return;
  }

  const actionButton = event.target.closest("[data-people-action]");
  if (actionButton) {
    handlePeopleAction(
      actionButton.dataset.peopleAction,
      actionButton.dataset.uid,
      actionButton
    );
    return;
  }

  const requestCard = event.target.closest("#peopleRequestsButton");
  if (requestCard) {
    peopleFilter = "requests";
    renderPeopleDirectory();
    return;
  }

  const backControl = event.target.closest("[data-settings-back], [data-back]");
  if (backControl) {
    goBackScreen();
    return;
  }

  const button = event.target.closest("[data-screen]");
  if (!button) return;
  showScreen(button.dataset.screen);
});

$("profileShortcut").addEventListener("click", () => {
  const user = auth.currentUser;
  if (user) openMemberProfile(user.uid, currentScreen);
});

$("profileBackButton").addEventListener("click", goBackScreen);

$("switchAuth").addEventListener("click", () => {
  creatingAccount = !creatingAccount;
  $("authHeading").textContent = creatingAccount ? "Create your account" : "Welcome to Hellokin";
  $("authDescription").textContent = creatingAccount
    ? "Join the community and start connecting."
    : "Connect with people, share moments and discover something new.";
  $("authSubmit").textContent = creatingAccount ? "Create account" : "Sign in";
  $("switchText").textContent = creatingAccount ? "Already have an account?" : "New to Hellokin?";
  $("switchAuth").textContent = creatingAccount ? "Sign in" : "Create account";
  $("authPassword").autocomplete = creatingAccount ? "new-password" : "current-password";
  showMessage("");
});

authForm.addEventListener("submit", async event => {
  event.preventDefault();
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  const button = $("authSubmit");
  button.disabled = true;
  button.textContent = "Please wait...";
  showMessage("");

  try {
    if (creatingAccount) {
      await createUserWithEmailAndPassword(auth,email,password);
    } else {
      await signInWithEmailAndPassword(auth,email,password);
    }
  } catch (error) {
    const messages = {
      "auth/email-already-in-use":"This email already has an account. Please sign in.",
      "auth/invalid-email":"Please enter a valid email address.",
      "auth/invalid-credential":"Email or password is incorrect.",
      "auth/weak-password":"Please choose a stronger password.",
      "auth/network-request-failed":"Network error. Check your connection."
    };
    showMessage(messages[error.code] || error.message,true);
  } finally {
    button.disabled = false;
    button.textContent = creatingAccount ? "Create account" : "Sign in";
  }
});

$("googleSignIn").addEventListener("click", async () => {
  try {
    await signInWithPopup(auth,googleProvider);
  } catch (error) {
    showMessage(error.message,true);
  }
});

$("signOutButton").addEventListener("click", () => {
  $("signOutDialog").hidden = false;
});
$("cancelSignOut").addEventListener("click", () => {
  $("signOutDialog").hidden = true;
});
$("confirmSignOut").addEventListener("click", async () => {
  try {
    await signOut(auth);
    $("signOutDialog").hidden = true;
  } catch (error) {
    alert("Could not sign out: " + error.message);
  }
});

function applyTheme(theme) {
  const effective = theme === "system"
    ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : theme;
  document.documentElement.dataset.theme = effective;
  document.querySelector('meta[name="theme-color"]')
    ?.setAttribute("content",effective === "dark" ? "#29231B" : "#FFF8EB");
}

let authStateVersion = 0;

onAuthStateChanged(auth, async user => {
  const version = ++authStateVersion;

  if (!user) {
    stopFeed();
    stopSavedPostsListener();
    stopMemberProfile();
    showAuth();
    return;
  }

  loading.hidden = false;
  authScreen.hidden = true;
  appScreen.hidden = true;

  try {
    await ensurePublicProfile(user);

    if (
      version !== authStateVersion ||
      auth.currentUser?.uid !== user.uid
    ) {
      return;
    }

    showApplication(user);
    startWatchingSavedPosts(user);
  } catch (error) {
    console.error("Public profile setup failed:", error);

    if (
      version !== authStateVersion ||
      auth.currentUser?.uid !== user.uid
    ) {
      return;
    }

    loading.hidden = true;
    appScreen.hidden = true;
    authScreen.hidden = false;

    showMessage(
      "Your account is signed in, but profile setup could not finish. Check your connection and refresh.",
      true
    );
  }
});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  // Service worker will be added after the first application tests.
}

const savedTheme = localStorage.getItem("hellokin-redesign-theme") || "system";
document.querySelector(`input[name="theme"][value="${savedTheme}"]`).checked = true;
applyTheme(savedTheme);

$("saveTheme").addEventListener("click", () => {
  const theme = document.querySelector('input[name="theme"]:checked').value;
  localStorage.setItem("hellokin-redesign-theme",theme);
  applyTheme(theme);
  $("themeMessage").textContent = "Appearance saved on this device.";
});



// Forgot password and privacy link
import { sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
{
  const forgot = document.createElement("button");
  forgot.type = "button";
  forgot.textContent = "Forgot password?";
  forgot.style.cssText = "background:none;border:0;color:inherit;font:inherit;text-decoration:underline;padding:8px 0";
  forgot.onclick = async () => {
    const email = document.querySelector('input[type="email"]').value.trim();
    if (!email) return alert("Type your email first.");
    try {
      await sendPasswordResetEmail(auth, email);
      alert("If that email has an account, a reset link is on its way. Check spam too.");
    } catch { alert("Could not send the link. Check the email and try again."); }
  };
  const note = document.createElement("p");
  note.innerHTML = 'By continuing you accept our <a href="privacy.html" style="color:inherit">Privacy Policy</a>.';
  document.getElementById("authPassword").after(forgot, note);
}

// Swipe between the bottom tabs
{
  let start = null;
  const skip = el => {
    if (el.closest("input, textarea, select, #hkChatConversationView")) return true;
    for (; el && el !== document.body; el = el.parentElement)
      if (el.scrollWidth > el.clientWidth + 5 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
    return false;
  };
  document.addEventListener("touchstart", e => {
    const t = e.touches[0];
    start = e.touches.length === 1 && e.target.closest(".page.active") && !skip(e.target)
      ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  document.addEventListener("touchend", e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y;
    start = null;
    if (Math.abs(dx) < 80 || Math.abs(dx) < Math.abs(dy) * 2) return;
    const tabs = [...document.querySelectorAll(".bottom-nav .nav-item")];
    const now = tabs.findIndex(t => t.classList.contains("selected"));
    if (now >= 0) tabs[now + (dx < 0 ? 1 : -1)]?.click();
  }, { passive: true });
}

// Report a post
{
  const base = showPostActionMenu;
  showPostActionMenu = function (target) {
    base(target);
    const user = auth.currentUser;
    if (!user || user.uid === target.uid) return;
    const button = document.createElement("button");
    button.type = "button";
    button.innerHTML = '<span aria-hidden="true">⚑</span><span>Report</span>';
    button.onclick = async event => {
      event.stopPropagation();
      closePostActionMenu();
      const reason = prompt("What is wrong with this post?")?.trim();
      if (!reason) return;
      try {
        await addDoc(collection(db, "reports"), {
          uid: user.uid, postId: target.id, postUid: target.uid,
          reason: reason.slice(0, 500), createdAt: Date.now()
        });
        alert("Report sent. Thank you.");
      } catch (error) {
        console.error("Report failed:", error);
        alert("Could not send the report.");
      }
    };
    $("postActionButtons").append(button);
  };
}

// Report a profile
{
  let uid = "";
  const back = document.getElementById("profileBackButton");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "⚑ Report this profile";
  button.hidden = true;
  button.style.cssText = "display:block;margin:8px 0 8px auto;padding:8px 14px;border:1px solid #f2a93b;border-radius:20px;background:none;color:inherit;font:inherit";
  back.closest(".page").append(button);
  document.addEventListener("click", event => {
    const opened = event.target.closest("[data-open-profile]");
    if (opened) uid = opened.dataset.openProfile;
    else if (event.target.closest("[data-screen]")) uid = "";
    else return;
    button.hidden = !uid || uid === auth.currentUser?.uid;
  }, true);
  button.onclick = async () => {
    const reason = prompt("What is wrong with this profile?")?.trim();
    if (!reason) return;
    try {
      await addDoc(collection(db, "reports"), {
        uid: auth.currentUser.uid, profileUid: uid,
        reason: reason.slice(0, 500), createdAt: Date.now()
      });
      alert("Report sent. Thank you.");
    } catch (error) {
      console.error("Report failed:", error);
      alert("Could not send the report.");
    }
  };
}

// Show or hide password (Lucide eye icons)
{
  const field = document.getElementById("authPassword");
  const icon = paths => '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>';
  const eye = icon('<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>');
  const eyeOff = icon('<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>');
  const wrap = document.createElement("div");
  wrap.style.cssText = "position:relative;width:100%";
  wrap.style.marginBottom = getComputedStyle(field).marginBottom;
  field.before(wrap);
  wrap.append(field);
  field.style.cssText += ";width:100%;box-sizing:border-box;margin:0;padding-right:52px";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.style.cssText = "position:absolute;right:4px;top:0;bottom:0;width:44px;border:0;background:none;color:inherit;display:grid;place-items:center";
  const set = show => {
    field.type = show ? "text" : "password";
    toggle.innerHTML = show ? eyeOff : eye;
    toggle.ariaLabel = show ? "Hide password" : "Show password";
  };
  toggle.onclick = () => set(field.type === "password");
  set(false);
  wrap.append(toggle);
}

// Profile cover photo and amber ring
{
  document.head.insertAdjacentHTML("beforeend", `<style>
  #profilePage .profile-cover{position:relative;height:180px;background-size:cover;background-position:center}
  #profilePage #profileAvatar{border:4px solid #f2a93b;box-shadow:0 0 0 4px #f2a93b44}
  .hk-cover-btn{position:absolute;right:10px;top:10px;padding:8px 12px;border:0;border-radius:20px;background:#000a;color:#fff;font:inherit}</style>`);
  const cover = document.querySelector("#profilePage .profile-cover");
  const file = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", hidden: true });
  const change = Object.assign(document.createElement("button"), { type: "button", className: "hk-cover-btn", textContent: "Change cover", hidden: true });
  change.onclick = () => file.click();
  cover.append(change, file);
  file.onchange = async () => {
    if (!file.files[0]) return;
    change.disabled = true;
    change.textContent = "Uploading...";
    try {
      const image = await createImageBitmap(file.files[0]);
      const scale = Math.min(1, 1280 / image.width);
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width * scale, height: image.height * scale });
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = new FormData();
      const { cloudinary } = await import("./cloudinary-config.js");
      data.append("file", await new Promise(done => canvas.toBlob(done, "image/jpeg", 0.8)));
      data.append("upload_preset", cloudinary.uploadPreset);
      const result = await (await fetch("https://api.cloudinary.com/v1_1/" + cloudinary.cloudName + "/image/upload", { method: "POST", body: data })).json();
      if (!result.secure_url) throw new Error("Upload failed");
      const { updateDoc } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");
      await updateDoc(doc(db, "users", auth.currentUser.uid), { coverURL: result.secure_url });
    } catch (error) {
      console.error(error);
      alert("Could not change your cover.");
    }
    change.disabled = false;
    change.textContent = "Change cover";
    file.value = "";
  };
  let stop;
  const base = startMemberProfile;
  startMemberProfile = function (uid) {
    base(uid);
    stop?.();
    cover.style.backgroundImage = "";
    change.hidden = uid !== auth.currentUser?.uid;
    stop = onSnapshot(doc(db, "users", uid), found => {
      const url = found.data()?.coverURL || "";
      cover.style.backgroundImage = /^https:\/\/[^"]+$/.test(url) ? 'url("' + url + '")' : "";
    });
  };
}
