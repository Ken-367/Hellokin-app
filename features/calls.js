// Voice and video calls (WebRTC). Firebase only connects the two phones.
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, query, where, doc, setDoc, updateDoc, getDoc, onSnapshot }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const auth = getAuth(getApp()), db = getFirestore(getApp());
const $ = id => document.getElementById(id);
const callDoc = chat => doc(db, "chats", chat, "calls", "current");
let call = null, stops = [];

function screen(title, video) {
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;inset:0;z-index:100001;background:#0b141a;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:16px";
  box.innerHTML = `<strong></strong><small>Connecting...</small>
    <video autoplay playsinline style="width:100%;flex:1;min-height:0;object-fit:cover"></video>
    <video autoplay playsinline muted style="width:110px;border-radius:12px" ${video ? "" : "hidden"}></video><div></div>`;
  box.querySelector("strong").textContent = title;
  document.body.append(box);
  return box;
}
function button(label, color, run) {
  const b = Object.assign(document.createElement("button"), { type: "button", textContent: label, onclick: run });
  b.style.cssText = "margin:6px;padding:14px 26px;border:0;border-radius:30px;color:#fff;font:inherit;background:" + color;
  call.box.querySelector("div").append(b);
}
const note = text => { if (call) call.box.querySelector("small").textContent = text; };

function end(tell = true) {
  if (!call) return;
  const c = call;
  call = null;
  clearTimeout(c.timer);
  c.stream?.getTracks().forEach(t => t.stop());
  c.peer?.close();
  c.box.remove();
  if (tell) updateDoc(callDoc(c.chat), { state: "ended" }).catch(console.warn);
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
    if (c.peer.connectionState === "connected") { clearTimeout(c.timer); note("Connected"); }
    if (c.peer.connectionState === "failed") { alert("Could not connect. Try another network."); end(); }
  };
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
  button("End", "#e5484d", () => end());
  c.timer = setTimeout(() => { note("No answer"); end(); }, 45000);
  try {
    await connect(c);
    const offer = await describe(c.peer, await c.peer.createOffer());
    if (call !== c) return;
    await setDoc(callDoc(chat), { from: auth.currentUser.uid, video, offer, answer: "", state: "ringing", t: c.t });
    note("Ringing...");
  } catch (error) { fail(c)(error); }
}

function ring(chat, data, name) {
  const c = call = { chat, video: data.video, t: data.t, box: screen(name + " is calling", data.video) };
  note(data.video ? "Video call" : "Voice call");
  c.timer = setTimeout(() => end(false), 45000);
  button("Decline", "#e5484d", () => end());
  button("Answer", "#25a85a", async event => {
    event.target.remove();
    note("Connecting...");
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

// Mute and camera buttons
const connectBase = connect;
connect = async function (c) {
  await connectBase(c);
  if (call !== c) return;
  const toggle = (track, on, off) => track && button(on, "#3b4a54", e => {
    track.enabled = !track.enabled;
    e.target.textContent = track.enabled ? on : off;
  });
  toggle(c.stream.getAudioTracks()[0], "Mute", "Unmute");
  toggle(c.stream.getVideoTracks()[0], "Camera off", "Camera on");
};
