// "Your posts" and "Your likes" under Your activity.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, where, orderBy, limit, getDocs, getDoc, doc, deleteDoc }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const el = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text || "", className: cls || "" });

function card(snapshot, mine) {
  const post = snapshot.data();
  const box = el("article", "", "settings-row");
  box.style.cssText = "display:block;margin-bottom:10px";
  const when = new Date(Number(post.createdAt));
  box.append(el("strong", post.username || "Hellokin member"),
    el("p", when.getTime() ? when.toLocaleString() : "", "muted"),
    el("p", post.text || post.caption || ""));
  if (/^https:\/\//i.test(post.mediaURL || "")) {
    const media = el(post.mediaType === "video" ? "video" : "img");
    media.src = post.mediaURL;
    media.controls = true;
    media.style.cssText = "max-width:100%;border-radius:12px";
    box.append(media);
  }
  if (mine) {
    const remove = el("button", "Delete post");
    remove.type = "button";
    remove.onclick = async () => {
      if (!confirm("Delete this post? This can't be undone.")) return;
      try { await deleteDoc(snapshot.ref); box.remove(); }
      catch (error) { alert("Could not delete: " + error.message); }
    };
    box.append(remove);
  }
  return box;
}

async function show(pageId, title, mine) {
  const page = document.getElementById(pageId);
  const db = getFirestore(getApp()), user = getAuth(getApp()).currentUser;
  if (!page || !user) return;
  [...page.children].forEach(c => { if (!c.matches(".hk-back-button, h1")) c.remove(); });
  if (!page.querySelector("h1")) page.append(el("h1", title));
  const status = el("p", "Loading...", "muted");
  const list = el("div");
  page.append(status, list);
  try {
    let found;
    if (mine) {
      const result = await getDocs(query(collection(db, "posts"), where("uid", "==", user.uid)));
      found = result.docs.sort((a, b) => Number(b.data().createdAt) - Number(a.data().createdAt));
    } else {
      // Checks the 50 newest posts for your like
      const result = await getDocs(query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(50)));
      const liked = await Promise.all(result.docs.map(async p =>
        (await getDoc(doc(db, "posts", p.id, "likes", user.uid))).exists() ? p : null));
      found = liked.filter(Boolean);
    }
    list.replaceChildren(...found.map(p => card(p, mine)));
    status.textContent = found.length ? "" :
      mine ? "You haven't posted yet." : "No likes among the 50 newest posts.";
  } catch (error) {
    status.textContent = "Could not load: " + error.message;
  }
}

document.addEventListener("click", event => {
  const screen = event.target.closest("[data-screen]")?.dataset.screen;
  if (screen === "manage-posts") show("managePostsPage", "Your posts", true);
  if (screen === "manage-likes") show("manageLikesPage", "Your likes", false);
});
