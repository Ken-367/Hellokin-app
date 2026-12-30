// Voice and video calls (WebRTC). Firebase only connects the two phones.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, where, doc, setDoc, updateDoc, onSnapshot }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
const $ = id => document.getElementById(id);
const callDoc = chat => doc(db, "chats", chat, "calls", "current");
let call = null, stops = [];

const ICONS = {
  end: '<path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.8 12.8 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.4 19.4 0 0 1-3.33-2.67m-2.67-3.34a19.8 19.8 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.8 12.8 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><path d="M22 2 2 22"/>',
  answer: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.8 12.8 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.8 12.8 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
  cam: '<path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  flip: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5"/>'
};

function screen(title, video) {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;inset:0;z-index:100001;background:#121212;color:#fff;overflow:hidden";
  box.innerHTML = `
    <video autoplay playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0"></video>
    <div style="position:absolute;top:0;left:0;right:0;padding:48px 16px 16px;text-align:center;text-shadow:0 1px 4px #000">
      <strong style="display:block;font-size:24px"></strong><small style="opacity:.8">Calling…</small></div>
    <div class="face" style="position:absolute;top:32%;left:50%;transform:translateX(-50%);width:140px;height:140px;border-radius:50%;background:#f5a623;color:#121212;display:flex;align-items:center;justify-content:center;font-size:60px"></div>
    <video autoplay playsinline muted style="position:absolute;right:16px;bottom:150px;width:110px;border-radius:14px" ${video ? "" : "hidden"}></video>
    <div class="bar" style="position:absolute;left:12px;right:12px;bottom:24px;padding:14px;border-radius:28px;background:#1f1f1fee;display:flex;justify-content:space-evenly"></div>`;
  box.querySelector("strong").textContent = title;
  box.querySelector(".face").textContent = (title[0] || "?").toUpperCase();
  document.body.append(box);
  return box;
}
function button(icon, label, color, run) {
  const b = Object.assign(document.createElement("button"), { type: "button", ariaLabel: label, onclick: run });
  b.style.cssText = "width:58px;height:58px;border:0;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;background:" + color;
  b.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</svg>`;
  call.box.querySelector(".bar").append(b);
  return b;
}
const note = text => { if (call) call.box.querySelector("small").textContent = text; };

function end(tell = true) {
  if (!call) return;
  const c = call;
  call = null;
  clearTimeout(c.timer);
  clearInterval(c.clock);
  c.stream?.getTracks().forEach(t => t.stop());
  c.peer?.close();
  c.box.remove();
  if (tell) updateDoc(callDoc(c.chat), { state: "ended" }).catch(console.warn);
}

function connected(c) {
  clearTimeout(c.timer);
  if (c.clock) return;
  const began = Date.now();
  const tick = () => {
    const s = Math.floor((Date.now() - began) / 1000);
    note(Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"));
  };
  tick();
  c.clock = setInterval(tick, 1000);
  if (c.video) {
    c.box.querySelector("video").style.opacity = 1;
    c.box.querySelector(".face").hidden = true;
    c.box.querySelector(".face").style.display = "none";
  }
}

function controls(c) {
  const bar = c.box.querySelector(".bar");
  const hangUp = bar.lastElementChild;
  const toggle = (icon, label, track) => {
    const b = button(icon, label, "#333", () => {
      track().enabled = !track().enabled;
      b.style.background = track().enabled ? "#333" : "#fff";
      b.style.color = track().enabled ? "#fff" : "#121212";
    });
    bar.insertBefore(b, hangUp);
  };
  if (c.video) {
    let facing = "user";
    bar.insertBefore(button("flip", "Switch camera", "#333", async () => {
      const old = c.stream.getVideoTracks()[0];
      const next = facing === "user" ? "environment" : "user";
      try {
        old.stop();
        const fresh = (await navigator.mediaDevices.getUserMedia({ video: { facingMode: next } })).getVideoTracks()[0];
        if (call !== c) return fresh.stop();
        fresh.enabled = old.enabled;
        await c.peer.getSenders().find(s => s.track?.kind === "video").replaceTrack(fresh);
        c.stream.removeTrack(old);
        c.stream.addTrack(fresh);
        facing = next;
      } catch (error) { console.warn(error); }
    }), hangUp);
    toggle("cam", "Camera", () => c.stream.getVideoTracks()[0]);
  }
  toggle("mic", "Mute", () => c.stream.getAudioTracks()[0]);
}

async function connect(c) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: c.video });
  if (call !== c) { stream.getTracks().forEach(t => t.stop()); throw new Error("Call ended"); }
  c.stream = stream;
  const [remote, mine] = c.box.querySelectorAll("video");
  mine.srcObject = stream;
  c.peer = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
  stream.getTracks().forEach(t => c.peer.addTrack(t, stream));
  c.peer.ontrack = e => { remote.srcObject = e.streams[0]; };
  c.peer.onconnectionstatechange = () => {
    if (c.peer.connectionState === "connected") connected(c);
    if (c.peer.connectionState === "failed") { alert("Could not connect. Try another network."); end(); }
  };
  controls(c);
}
// Wait until the network addresses are inside the description (up to 3 seconds)
async function describe(peer, description) {
  await peer.setLocalDescription(description);
  if (peer.iceGatheringState !== "complete") await new Promise(done => {
    setTimeout(done, 3000);
    peer.onicegatheringstatechange = () => peer.iceGatheringState === "complete" && done();
  });
  return peer.localDescription.sdp;
}
const fail = c => error => {
  console.warn(error);
  if (call !== c) return;
  alert("Call failed. Check microphone, camera and Firebase rules.");
  end();
};

async function start(video) {
  const chat = $("hkChatMessages").dataset.chat;
  if (!chat) return alert("Send a message first.");
  if (call) return;
  const c = call = { chat, video, t: Date.now(), box: screen($("hkChatActiveName").textContent, video) };
  button("end", "End call", "#e5484d", () => end());
  c.timer = setTimeout(() => end(), 45000);
  try {
    await connect(c);
    const offer = await describe(c.peer, await c.peer.createOffer());
    if (call !== c) return;
    await setDoc(callDoc(chat), { from: auth.currentUser.uid, video, offer, answer: "", state: "ringing", t: c.t });
    note("Ringing…");
  } catch (error) { fail(c)(error); }
}

function ring(chat, data, name) {
  const c = call = { chat, video: data.video, t: data.t, box: screen(name, data.video) };
  note(data.video ? "Incoming video call" : "Incoming voice call");
  c.timer = setTimeout(() => end(false), 45000);
  button("end", "Decline", "#e5484d", () => end());
  button("answer", "Answer", "#25a85a", async () => {
    c.box.querySelector(".bar").innerHTML = "";
    button("end", "End call", "#e5484d", () => end());
    note("Connecting…");
    try {
      await connect(c);
      await c.peer.setRemoteDescription({ type: "offer", sdp: data.offer });
      const answer = await describe(c.peer, await c.peer.createAnswer());
      if (call === c) await updateDoc(callDoc(chat), { answer, state: "answered" });
    } catch (error) { fail(c)(error); }
  });
}

function changed(chat, data, name) {
  if (!data) return;
  const me = auth.currentUser?.uid;
  if (call?.chat === chat && call.t === data.t) {
    if (data.state === "ended") return end(false);
    if (data.answer && data.from === me && call.peer?.signalingState === "have-local-offer")
      call.peer.setRemoteDescription({ type: "answer", sdp: data.answer }).catch(fail(call));
  } else if (!call && data.state === "ringing" && data.from !== me && Date.now() - data.t < 45000) ring(chat, data, name);
}

onAuthStateChanged(auth, user => {
  end(false);
  stops.forEach(stop => stop());
  stops = [];
  if (!user) return;
  const seen = new Set();
  stops.push(onSnapshot(query(collection(db, "chats"), where("members", "array-contains", user.uid)), snapshot => {
    snapshot.docs.filter(d => !seen.has(d.id)).forEach(d => {
      seen.add(d.id);
      const other = d.data().members.find(m => m !== user.uid);
      stops.push(onSnapshot(callDoc(d.id), s => changed(d.id, s.data(), d.data().names[other] || "Friend"),
        e => console.warn("Calls:", e)));
    });
  }));
});

// Take over the call buttons in the chat header
document.addEventListener("click", event => {
  const b = event.target.closest(".wa-call");
  if (!b) return;
  event.stopImmediatePropagation();
  start(b.ariaLabel === "Video call");
}, true);
