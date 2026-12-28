import { makePlayer } from "./voice-player.js";
const $ = id => document.getElementById(id);
const list = $("hkChatMessages"), input = $("hkChatMessageInput"), send = $("hkChatSendButton");

document.head.insertAdjacentHTML("beforeend", `<style>
#hkChatConversationView:not([hidden]){height:100dvh!important;overflow:hidden}
#hkChatConversationView>header,#hkChatMessageForm{flex:none}
#hkChatMessages{display:block!important;flex:1 1 0!important;overflow-y:scroll!important;touch-action:pan-y;overscroll-behavior:contain}
#hkChatMessages .hk-chat-bubble{width:fit-content;margin-left:0;margin-right:auto}
#hkChatMessages .hk-chat-bubble.own{margin-left:auto;margin-right:0}
.wa-voice{display:flex;align-items:center;gap:8px;width:220px}
.wa-voice button{width:36px;height:36px;border:0;border-radius:50%;background:#29231B;color:#fff;flex:none}
.wa-voice input{flex:1;min-width:0;accent-color:#29231B}
.wa-voice small{font-size:11px;min-width:30px}
</style>`);

const clock = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

function player(audio) {
  const { node, sound } = makePlayer(audio.getAttribute("src"));
  new MutationObserver((_, watcher) => { if (!node.isConnected || !node.getClientRects().length) { sound.pause(); watcher.disconnect(); } })
    .observe($("hkChatConversationView"), { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  audio.replaceWith(node);
}

new MutationObserver(() => list.querySelectorAll("audio").forEach(player)).observe(list, { childList: true, subtree: true });

let timer, seconds = 0;
new MutationObserver(() => {
  const recording = !!send.querySelector("rect");
  if (recording && !timer) {
    seconds = 0;
    input.placeholder = "🔴 Recording 0:00";
    timer = setInterval(() => { input.placeholder = "🔴 Recording " + clock(++seconds); }, 1000);
  } else if (!recording && timer) {
    clearInterval(timer);
    timer = undefined;
    input.placeholder = "Message";
  }
}).observe(send, { childList: true, subtree: true });
