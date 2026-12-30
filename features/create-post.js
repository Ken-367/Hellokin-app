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
        audience: "public",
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


// Facebook-style composer
const postBox = document.getElementById("postText");
if (postBox) {
  document.head.append(el("style", { textContent: `
  .pc-who{display:flex;align-items:center;gap:10px;margin:10px 0}
  .pc-who img{width:44px;height:44px;border-radius:50%;object-fit:cover}
  #createPostPage textarea{border:0;background:transparent;color:inherit;font-size:20px;min-height:160px}
  #createPostPage input[type=file]::file-selector-button{padding:12px 16px;border:0;border-radius:12px;background:#f2a93b;color:#211703}
  #createPostPage .primary-btn{width:100%;margin-top:10px}` }));
  postBox.placeholder = "What's on your mind?";
  const who = el("div", { className: "pc-who" });
  const face = el("img", { src: "assets/default-avatar.svg", alt: "" });
  const name = el("strong");
  who.append(face, name);
  postBox.before(who);
  onAuthStateChanged(auth, async user => {
    if (!user) return;
    const profile = (await getDoc(doc(db, "users", user.uid))).data() || {};
    name.textContent = profile.displayName || profile.username || "Hellokin Member";
    face.src = profile.photoURL || user.photoURL || "assets/default-avatar.svg";
  });
}
