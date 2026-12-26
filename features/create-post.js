import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, addDoc, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { cloudinary } from "../cloudinary-config.js";

const page = document.getElementById("createPostPage");
const text = document.getElementById("postText");
const media = document.getElementById("postMedia");
page.querySelector("p.muted")?.remove();

const button = document.createElement("button");
button.type = "button";
button.className = "primary-btn";
button.textContent = "Publish";
const status = document.createElement("p");
status.className = "message";
page.append(button, status);

button.addEventListener("click", async () => {
  const user = getAuth(getApp()).currentUser;
  const db = getFirestore(getApp());
  const body = text.value.trim();
  const file = media.files[0];
  if (!user) { status.textContent = "Sign in first."; return; }
  if (!body && !file) { status.textContent = "Write something or choose a file."; return; }

  button.disabled = true;
  status.textContent = "Publishing...";
  try {
    let mediaType = "text";
    let mediaURL = "";
    if (file) {
      const form = new FormData();
      form.append("file", file);
      form.append("upload_preset", cloudinary.uploadPreset);
      const response = await fetch(
        "https://api.cloudinary.com/v1_1/" + cloudinary.cloudName + "/auto/upload",
        { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok || !result.secure_url) {
        throw new Error(result.error?.message || "Upload failed.");
      }
      mediaURL = result.secure_url;
      mediaType = file.type.startsWith("video/") ? "video" : "image";
    }
    const snapshot = await getDoc(doc(db, "users", user.uid));
    const profile = snapshot.exists() ? snapshot.data() : {};
    await addDoc(collection(db, "posts"), {
      uid: user.uid,
      username: profile.username || user.displayName || "Hellokin Member",
      photoURL: profile.photoURL || user.photoURL || "",
      text: body,
      mediaType,
      mediaURL,
      musicURL: "",
      musicName: "",
      createdAt: Date.now()
    });
    text.value = "";
    media.value = "";
    status.textContent = "Posted! Check your Home feed.";
  } catch (error) {
    console.error("Publishing failed:", error);
    status.textContent = "Could not publish: " + error.message;
  } finally {
    button.disabled = false;
  }
});
