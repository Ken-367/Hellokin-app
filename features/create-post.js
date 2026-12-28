// Post and Reel publishing, plus the Reels feed. A Reel is a post with a video.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, addDoc, doc, getDoc, query, orderBy, limit, onSnapshot }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { cloudinary } from "../cloudinary-config.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
document.head.append(el("style", { textContent: `
.pc textarea{width:100%;box-sizing:border-box;min-height:110px;font:inherit}
.pc-preview{position:relative;margin:10px 0}.pc-preview img,.pc-preview video{width:100%;max-height:50vh;object-fit:contain;background:#000;border-radius:12px}
.pc-remove{position:absolute;top:8px;right:8px;border:0;border-radius:20px;padding:8px 12px;background:#000b;color:#fff}
.pc progress{width:100%}
.reels{height:75vh;overflow-y:auto;scroll-snap-type:y mandatory;border-radius:14px;background:#000}
.reel{position:relative;height:100%;scroll-snap-align:start}.reel video{width:100%;height:100%;object-fit:contain}
.reel p{position:absolute;left:12px;right:12px;bottom:12px;margin:0;color:#fff;text-shadow:0 1px 4px #000;pointer-events:none}` }));

function upload(file, progress) {
  return new Promise((done, fail) => {
    const data = new FormData();
    data.append("file", file);
    data.append("upload_preset", cloudinary.uploadPreset);
    const request = new XMLHttpRequest();
    request.open("POST", "https://api.cloudinary.com/v1_1/" + cloudinary.cloudName + "/auto/upload");
    request.upload.onprogress = e => progress(e.loaded / e.total * 100);
    request.onload = () => {
      let result = {};
      try { result = JSON.parse(request.responseText); } catch {}
      result.secure_url ? done(result.secure_url) : fail(new Error(result.error?.message || "Upload failed (" + request.status + ")."));
    };
    request.onerror = () => fail(new Error("No connection."));
    request.send(data);
  });
}

function composer(pageId, textBox, media, reel) {
  const page = document.getElementById(pageId);
  if (!page || !textBox || !media) return;
  page.classList.add("pc");
  page.querySelector("p.muted")?.remove();
  const preview = el("div", { className: "pc-preview", hidden: true });
  const bar = el("progress", { max: 100, hidden: true });
  const status = el("p", { className: "message" });
  const publish = el("button", { type: "button", className: "primary-btn", textContent: reel ? "Share Reel" : "Publish" });
  media.after(preview);
  page.append(bar, status, publish);
  let local, uploaded;

  function clear() {
    URL.revokeObjectURL(local);
    preview.replaceChildren();
    preview.hidden = true;
    uploaded = null;
  }
  media.addEventListener("change", () => {
    clear();
    status.textContent = "";
    const file = media.files[0];
    if (!file) return;
    local = URL.createObjectURL(file);
    const video = file.type.startsWith("video/");
    preview.append(el(video ? "video" : "img", { src: local, controls: video, playsInline: true }),
      el("button", { type: "button", className: "pc-remove", textContent: "✕ Remove", onclick: () => { media.value = ""; clear(); } }));
    preview.hidden = false;
  });

  publish.onclick = async () => {
    const user = auth.currentUser, body = textBox.value.trim(), file = media.files[0];
    const say = text => status.textContent = text;
    if (!user) return say("Sign in first.");
    if (reel && !file?.type.startsWith("video/")) return say("Choose a video for your Reel.");
    if (!reel && !body && !file) return say("Write something or choose a file.");
    const video = file?.type.startsWith("video/");
    if (file && file.size > (video ? 100 : 10) * 1048576) return say((video ? "Videos must be under 100 MB." : "Photos must be under 10 MB."));
    publish.disabled = media.disabled = true;
    try {
      if (file && !uploaded) {
        bar.hidden = false;
        uploaded = await upload(file, p => { bar.value = p; say("Uploading " + Math.round(p) + "%"); });
      }
      say("Publishing...");
      const profile = (await getDoc(doc(db, "users", user.uid))).data() || {};
      await addDoc(collection(db, "posts"), {
        uid: user.uid,
        username: profile.username || user.displayName || "Hellokin Member",
        photoURL: profile.photoURL || user.photoURL || "",
        text: body,
        mediaType: file ? (video ? "video" : "image") : "text",
        mediaURL: uploaded || "",
        musicURL: "",
        musicName: "",
        createdAt: Date.now()
      });
      textBox.value = media.value = "";
      clear();
      say(reel ? "Your Reel is live." : "Posted! Check your Home feed.");
    } catch (error) {
      console.error("Publishing failed:", error);
      say("Could not publish: " + error.message + " Tap the button to retry.");
    }
    publish.disabled = media.disabled = false;
    bar.hidden = true;
  };
}
composer("createPostPage", document.getElementById("postText"), document.getElementById("postMedia"), false);
composer("createReelPage", document.querySelector("#createReelPage textarea"), document.getElementById("reelMedia"), true);

// Reels feed: swipe up for the next video
const page = document.getElementById("reelsPage");
const feed = el("div", { className: "reels", hidden: true });
page?.append(feed);
const watcher = new IntersectionObserver(entries => entries.forEach(({ target, intersectionRatio }) => {
  if (intersectionRatio >= 0.7) target.play().catch(() => {});
  else target.pause();
}), { threshold: [0, 0.7] });
let stop;
onAuthStateChanged(auth, user => {
  stop?.();
  feed.replaceChildren();
  if (!user || !page) return;
  stop = onSnapshot(query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(100)), snapshot => {
    const videos = snapshot.docs.map(d => d.data()).filter(p => p.mediaType === "video" && /^https:/.test(p.mediaURL));
    watcher.disconnect();
    feed.replaceChildren(...videos.map(post => {
      const box = el("div", { className: "reel" });
      const video = el("video", { src: post.mediaURL, loop: true, playsInline: true, muted: true, preload: "metadata" });
      video.onclick = () => video.muted = !video.muted;
      box.append(video, el("p", { textContent: "@" + post.username + (post.text ? " · " + post.text : "") + " · tap for sound" }));
      watcher.observe(video);
      return box;
    }));
    feed.hidden = !videos.length;
    const empty = page.querySelector(".empty-state");
    if (empty) empty.hidden = !!videos.length;
  }, error => console.warn("Reels", error.message));
});
