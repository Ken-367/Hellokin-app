// Tap a profile picture (or post name) to open that person's profile.
const style = document.createElement("style");
style.textContent = ".feed-author-avatar,.feed-author-details strong,.comment-avatar,#hkStoryOwnerAvatar{cursor:pointer}";
document.head.append(style);

document.addEventListener("click", event => {
  const hit = event.target.closest(".feed-author-avatar, .feed-author-details strong, .comment-avatar, #hkStoryOwnerAvatar");
  if (!hit) return;
  const uid = hit.id === "hkStoryOwnerAvatar"
    ? hit.dataset.uid
    : hit.classList.contains("comment-avatar")
      ? (hit.closest("[data-reply-uid]")?.dataset.replyUid || hit.closest("[data-comment-uid]")?.dataset.commentUid)
      : hit.closest("[data-post-uid]")?.dataset.postUid;
  if (!uid) return;
  event.preventDefault();
  event.stopPropagation();
  if (hit.classList.contains("comment-avatar")) document.getElementById("commentClose")?.click();
  if (hit.id === "hkStoryOwnerAvatar") document.getElementById("hkStoryClose")?.click();
  // app.js already opens profiles for anything marked data-open-profile
  const link = document.createElement("span");
  link.dataset.openProfile = uid;
  document.body.append(link);
  link.click();
  link.remove();
}, true);
