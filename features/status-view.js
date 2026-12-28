import { makePlayer } from "./voice-player.js";
// WhatsApp-style status list and viewer.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, where, onSnapshot, doc, setDoc, addDoc, getDoc, deleteDoc }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

import { FONTS } from "./status-editor.js";
const app = getApp(), auth = getAuth(app), db = getFirestore(app);
const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || "", textContent: text || "" });
const css = document.head.appendChild(el("style"));
css.textContent = `#wsList,#wsView{position:fixed;inset:0;z-index:99000;background:#111b21;color:#e9edef;overflow:auto}
#wsView{z-index:99500;background:#000;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}
.ws-head{display:flex;gap:12px;align-items:center;padding:14px}
.ws-head span,.ws-row span{flex:1}
#wsList button,#wsView button{background:none;border:0;color:inherit;font:inherit;padding:8px}
.ws-row{display:flex;gap:14px;align-items:center;width:100%;text-align:left}
.ws-ring{width:56px;height:56px;border-radius:50%;padding:3px;flex:none}
.ws-ring img{width:100%;height:100%;border-radius:50%;object-fit:cover;border:2px solid #111b21;box-sizing:border-box}
.ws-row small{display:block;color:#8696a0}
.ws-media,.ws-media img,.ws-media video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.ws-top,.ws-bottom{position:absolute;left:0;right:0;z-index:2;background:#0007}
.ws-top{top:0}.ws-bottom{bottom:0;padding:10px}
.ws-bars{display:flex;gap:4px;padding:8px 8px 0}
.ws-bars i{flex:1;height:3px;background:#fff5;position:relative}
.ws-bars b{position:absolute;inset:0 auto 0 0;background:#fff}
.ws-over{position:absolute;transform:translate(-50%,-50%);text-align:center;text-shadow:0 1px 4px #000}
.ws-bottom input{flex:1;min-width:0;border:0;border-radius:30px;padding:12px;background:#202c33;color:#fff;font:inherit}
.ws-line{display:flex;gap:6px;justify-content:center}`;

let me, stories = {}, seen = new Set(), stops = [], list, view;
const all = () => [...new Map(Object.values(stories).flat().map(s => [s.id, s])).values()]
  .filter(s => s.expiresAt > Date.now()).sort((a, b) => a.createdAt - b.createdAt);
function groups() {
  const map = new Map();
  all().forEach(s => map.set(s.uid, [...(map.get(s.uid) || []), s]));
  return [...map.values()].sort((a, b) => b.at(-1).createdAt - a.at(-1).createdAt);
}
function watch(key, ref, done) {
  stops.push(onSnapshot(ref, snap => done(snap.docs.map(d => ({ id: d.id, ...d.data() })), key),
    e => console.warn(key, e.message)));
}
const keep = (items, key) => { stories[key] = items; renderList(); };

onAuthStateChanged(auth, user => {
  stops.forEach(s => s());
  stops = []; stories = {}; seen = new Set(); me = user;
  if (!user) return;
  const col = collection(db, "stories");
  watch("public", query(col, where("audience", "==", "public")), keep);
  watch("own", query(col, where("uid", "==", user.uid)), keep);
  watch("seen", query(collection(db, "storyViews"), where("viewerUid", "==", user.uid)),
    items => { seen = new Set(items.map(i => i.storyId)); renderList(); });
  const friends = new Set();
  watch("friends", query(collection(db, "connections"), where("members", "array-contains", user.uid), where("status", "==", "accepted")),
    items => items.forEach(c => {
      const id = c.members.find(m => m !== user.uid);
      if (friends.has(id)) return;
      friends.add(id);
      watch("f" + id, query(col, where("uid", "==", id), where("audience", "==", "friends")), keep);
    }));
});

const ago = t => {
  const m = Math.floor((Date.now() - t) / 60000);
  return m < 1 ? "Just now" : m < 60 ? m + " min ago" : Math.floor(m / 60) + " h ago";
};
function row(group, name, note) {
  const b = el("button", "ws-row ws-head"), ring = el("div", "ws-ring"), img = el("img"), text = el("span", "", name);
  const n = group.length, step = 360 / (n || 1), gap = n > 1 ? 5 : 0;
  ring.style.background = n ? "conic-gradient(" + group.map((s, i) => {
    const colour = seen.has(s.id) ? "#667781" : "#25d366";
    return `${colour} ${i * step}deg ${(i + 1) * step - gap}deg, transparent ${(i + 1) * step - gap}deg ${(i + 1) * step}deg`;
  }).join(",") + ")" : "none";
  img.src = group.at(-1)?.photoURL || (group.length && group[0].uid !== me.uid ? "" : me.photoURL) || "assets/default-avatar.png";
  ring.append(img);
  text.append(el("small", "", note));
  b.append(ring, text);
  return b;
}
function renderList() {
  if (!list || !me) return;
  const back = el("button", "", "←");
  back.onclick = () => { list.remove(); list = null; };
  const head = el("div", "ws-head");
  head.append(back, el("span", "", "Status"));
  const everyone = groups(), mine = everyone.find(g => g[0].uid === me.uid) || [];
  const myRow = row(mine, "My status", mine.length ? ago(mine.at(-1).createdAt) : "Tap to add status update");
  if (mine.length) myRow.onclick = () => openViewer([mine], 0);
  else myRow.dataset.screen = "create-story";
  const add = el("button", "ws-row ws-head", "＋ Add status");
  add.dataset.screen = "create-story";
  list.replaceChildren(head, myRow, add);
  const others = everyone.filter(g => g[0].uid !== me.uid);
  [["Recent updates", g => g.some(s => !seen.has(s.id))], ["Viewed updates", g => g.every(s => seen.has(s.id))]]
    .forEach(([title, test]) => {
      const found = others.filter(test);
      if (!found.length) return;
      list.append(el("div", "ws-head", title));
      found.forEach((g, i) => {
        const r = row(g, g[0].username, ago(g.at(-1).createdAt));
        r.onclick = () => openViewer(found, i);
        list.append(r);
      });
    });
}

function openViewer(queue, person, storyId) {
  view?.close();
  const root = document.body.appendChild(el("div"));
  root.id = "wsView";
  let p = person, i = 0, timer, done = 0, held = false, paused = false, media, song, story, stopExtra;
  const startAt = () => {
    const at = queue[p].findIndex(s => storyId ? s.id === storyId : !seen.has(s.id));
    storyId = null;
    return Math.max(at, 0);
  };
  const stop = () => { clearInterval(timer); media?.pause?.(); song?.pause(); stopExtra?.(); stopExtra = null; };
  const close = () => { stop(); root.remove(); view = null; renderList(); };
  view = { close };
  const pause = v => {
    paused = v;
    [media, song].forEach(m => m?.play && (v ? m.pause() : m.play().catch(() => {})));
  };
  function move(step) {
    i += step;
    if (i >= queue[p].length) { if (++p >= queue.length) return close(); i = startAt(); }
    else if (i < 0) { p = Math.max(p - 1, 0); i = 0; }
    show();
  }
  function show() {
    stop();
    story = queue[p][i]; done = 0; paused = false;
    const mine = story.uid === me.uid, video = story.mediaType === "video";
    const box = el("div", "ws-media");
    media = el(video ? "video" : "img");
    media.src = story.mediaURL;
    media.playsInline = true;
    box.append(media);
    (story.overlays || []).forEach(o => {
      const t = el("div", "ws-over", o.content);
      t.style.left = o.x + "%"; t.style.top = o.y + "%";
      if (!o.size) return box.append(t);
      // Edited text is placed relative to the video picture, not the whole screen
      const video = media;
      video.addEventListener("loadedmetadata", () => {
        const w = Math.min(box.clientWidth, box.clientHeight * video.videoWidth / video.videoHeight);
        const h = w * video.videoHeight / video.videoWidth;
        Object.assign(t.style, {
          left: (box.clientWidth - w) / 2 + w * o.x / 100 + "px", top: (box.clientHeight - h) / 2 + h * o.y / 100 + "px",
          fontSize: w * o.size / 100 + "px", fontFamily: FONTS[o.font] || FONTS[0], color: o.color, background: o.bg || "transparent",
          textAlign: o.align, whiteSpace: "pre", lineHeight: "1.25", transform: `translate(-50%,-50%) rotate(${Number(o.rot) || 0}deg)`
        });
        box.append(t);
      }, { once: true });
    });
    const voice = story.musicURL ? makePlayer(story.musicURL) : null;
    song = voice?.sound || null;
    const top = el("div", "ws-top"), bars = el("div", "ws-bars"), head = el("div", "ws-head");
    const fills = queue[p].map((s, n) => {
      const bar = el("i"), fill = el("b");
      fill.style.width = n < i ? "100%" : "0";
      bar.append(fill); bars.append(bar);
      return fill;
    });
    const back = el("button", "", "←");
    back.onclick = close;
    const face = el("img");
    face.style.cssText = "width:40px;height:40px;border-radius:50%;object-fit:cover";
    face.src = story.photoURL || "assets/default-avatar.png";
    getDoc(doc(db, "users", story.uid)).then(u => { if (u.data()?.photoURL) face.src = u.data().photoURL; }).catch(() => {});
    head.append(back, face, el("span", "", (mine ? "My status" : story.username) + " · " + ago(story.createdAt)));
    top.append(bars, head);
    const bottom = el("div", "ws-bottom");
    if (mine) ownControls(bottom, story); else replyControls(bottom, story);
    if (voice) bottom.prepend(voice.node);
    root.replaceChildren(box, top, bottom);
    if (video) media.play().catch(() => { media.muted = true; media.play(); });
    song?.play().catch(() => {});
    if (!mine) {
      seen.add(story.id);
      setDoc(doc(db, "storyViews", me.uid + "_" + story.id),
        { viewerUid: me.uid, storyId: story.id, creatorUid: story.uid, viewedAt: Date.now() }).catch(() => {});
    }
    timer = setInterval(() => {
      if (paused || (video ? !media.duration : !media.complete)) return;
      done += 100;
      const length = video ? media.duration * 1000 : song ? 15000 : 5000;
      const audioLength = voice ? Math.min(voice.total(), 60) : 0;
      const part = video ? media.currentTime * 1000 / length
        : audioLength && (song.currentTime || !song.paused) ? song.currentTime / audioLength : done / length;
      fills[i].style.width = Math.min(part, 1) * 100 + "%";
      if (part >= 1 || media.ended) move(1);
    }, 100);
  }
  async function replyControls(bottom, s) {
    const emojis = el("div", "ws-line"), line = el("div", "ws-line"), input = el("input"), send = el("button", "", "Send");
    [["like", "👍"], ["love", "❤️"], ["haha", "😂"], ["wow", "😮"], ["sad", "😢"], ["angry", "😡"]].forEach(([reaction, face]) => {
      const b = el("button", "", face);
      b.onclick = async () => {
        try {
          await setDoc(doc(db, "storyReactions", s.id + "_" + me.uid),
            { storyId: s.id, uid: me.uid, creatorUid: s.uid, reaction, createdAt: Date.now() });
          b.textContent = "✓";
        } catch { b.textContent = "✕"; }
      };
      emojis.append(b);
    });
    input.placeholder = "Reply";
    input.onfocus = () => pause(true);
    input.onblur = () => pause(false);
    send.onclick = async () => {
      const text = input.value.trim();
      if (!text) return;
      try {
        const name = (await getDoc(doc(db, "users", me.uid))).data()?.username || me.displayName || "Member";
        await addDoc(collection(db, "storyReplies"),
          { storyId: s.id, creatorUid: s.uid, uid: me.uid, username: name.slice(0, 60), text: text.slice(0, 1000), createdAt: Date.now() });
        input.value = ""; input.placeholder = "Reply sent"; input.blur();
      } catch (e) { alert("Reply failed: " + e.message); }
    };
    line.append(input, send);
    bottom.append(emojis, line);
  }
  function ownControls(bottom, s) {
    const line = el("div", "ws-line"), eye = el("button", "", "👁 0"), bin = el("button", "", "Delete"), details = el("div");
    details.hidden = true;
    let views = [], replies = [];
    const paint = () => {
      eye.textContent = `👁 ${views.length}  💬 ${replies.length}`;
      details.replaceChildren(...replies.map(r => el("div", "", r.username + ": " + r.text)));
      views.forEach(async v => {
        const who = el("div", "", "Viewer");
        details.append(who);
        const user = (await getDoc(doc(db, "users", v.viewerUid))).data();
        who.textContent = "Seen by " + (user?.username || "member");
      });
    };
    const mineOnly = name => query(collection(db, name), where("creatorUid", "==", me.uid));
    const a = onSnapshot(mineOnly("storyViews"), q => { views = q.docs.map(d => d.data()).filter(v => v.storyId === s.id); paint(); }, () => {});
    const b = onSnapshot(mineOnly("storyReplies"), q => { replies = q.docs.map(d => d.data()).filter(v => v.storyId === s.id); paint(); }, () => {});
    stopExtra = () => { a(); b(); };
    eye.onclick = () => { details.hidden = !details.hidden; pause(!details.hidden); };
    bin.onclick = async () => {
      pause(true);
      if (!confirm("Delete this status update?")) return pause(false);
      await deleteDoc(doc(db, "stories", s.id));
      close();
    };
    line.append(eye, bin);
    bottom.append(details, line);
  }
  // Hold to pause, tap left/right, swipe down to close, swipe sideways for next person
  let x, y, at;
  root.onpointerdown = e => {
    if (e.target.closest(".ws-top,.ws-bottom")) return (x = null);
    x = e.clientX; y = e.clientY; at = Date.now();
    pause(true);
  };
  root.onpointercancel = () => pause(false);
  root.onpointerup = e => {
    if (x == null) return;
    const dx = e.clientX - x, dy = e.clientY - y;
    held = Date.now() - at > 300;
    pause(false);
    if (dy > 80) return close();
    if (Math.abs(dx) > 80) { i = dx < 0 ? queue[p].length - 1 : 0; return move(dx < 0 ? 1 : -1); }
    if (!held) move(e.clientX < innerWidth / 3 ? -1 : 1);
  };
  i = startAt();
  show();
}

document.addEventListener("click", event => {
  const open = event.target.closest("[data-open-story]");
  const tab = event.target.closest('[data-screen="stories"]');
  if (!open && !tab) return;
  if (open) {
    const found = groups(), n = found.findIndex(g => g.some(s => s.id === open.dataset.openStory));
    if (n < 0) return;
    openViewer(found, n, open.dataset.openStory);
  } else {
    list?.remove();
    list = document.body.appendChild(el("div"));
    list.id = "wsList";
    renderList();
  }
  event.preventDefault();
  event.stopPropagation();
}, true);
