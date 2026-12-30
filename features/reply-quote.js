// WhatsApp-style tagged replies. Message text: "↪ Name\u2063quote\nreply"
const $ = id => document.getElementById(id);
const list = $("hkChatMessages"), form = $("hkChatMessageForm"), input = $("hkChatMessageInput");
const SEP = "\u2063";
let reply = null;

if (list && form && input) {
  document.head.insertAdjacentHTML("beforeend", `<style>
    .rq{display:block;width:100%;text-align:left;border:0;border-left:4px solid #f5a623;border-radius:8px;
      background:rgba(0,0,0,.2);color:inherit;padding:6px 8px;margin:0 0 4px;font:inherit;overflow:hidden}
    .rq b{display:block;color:#f5a623;font-size:.85em}
    .rq span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;opacity:.8;overflow-wrap:anywhere}
    .rq-bar{display:flex;gap:8px;align-items:center;padding:0 10px}
    .rq-bar .rq{flex:1;min-width:0;margin:0}
    .rq-x{border:0;background:none;color:inherit;font-size:24px}
    .rq-flash{outline:2px solid #f5a623}
  </style>`);

  const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text || "" });
  const card = (name, text) => {
    const box = make("button", "rq");
    box.type = "button";
    box.append(make("b", "", name || "Reply"), make("span", "", text));
    return box;
  };

  const bar = make("div", "rq-bar");
  bar.hidden = true;
  form.before(bar);

  function setReply(value) {
    reply = value;
    bar.replaceChildren();
    bar.hidden = !value;
    bar.style.display = value ? "" : "none";
    if (!value) return;
    const close = make("button", "rq-x", "×");
    close.type = "button";
    close.ariaLabel = "Cancel reply";
    close.onclick = () => setReply(null);
    bar.append(card(value.name, value.quote), close);
  }
  setReply(null);

  const nameFor = bubble => !bubble ? "" :
    bubble.classList.contains("own") ? "You" : $("hkChatActiveName")?.textContent || "";
  const bodyOf = bubble => {
    const p = bubble.querySelector("p");
    return p.querySelector("img,video,audio") ? "Attachment" : p.textContent.replace(/\s+/g, " ").trim().slice(0, 80);
  };

  // The existing "Reply" menu item types "↪ quote" into the box; turn that into the bar.
  input.addEventListener("input", () => {
    if (!input.value.startsWith("↪ ")) return;
    const [quote, ...rest] = input.value.slice(2).split("\n");
    const found = [...list.querySelectorAll(".hk-chat-bubble")].reverse().find(b => bodyOf(b) === quote);
    input.value = rest.join("\n");
    setReply({ name: nameFor(found), quote });
  });

  // Runs before the chat's own send handler.
  document.addEventListener("submit", event => {
    if (event.target !== form || !reply || !input.value.trim()) return;
    input.value = `↪ ${reply.name}${SEP}${reply.quote}\n${input.value.trim()}`.slice(0, 1000);
    setReply(null);
  }, true);

  function paint() {
    list.querySelectorAll(".hk-chat-bubble").forEach(bubble => {
      const p = bubble.querySelector("p");
      if (!p || bubble.querySelector(".rq")) return;
      const first = p.firstChild;
      if (first?.nodeType !== 3) return;
      const match = first.nodeValue.match(/^↪ ([^\n]*)\n/);
      if (!match) return;
      const parts = match[1].split(SEP);
      const quote = parts.pop(), name = parts.pop();
      first.nodeValue = first.nodeValue.slice(match[0].length);
      const box = card(name, quote);
      box.onclick = () => {
        const target = [...list.querySelectorAll(".hk-chat-bubble")]
          .find(b => b !== bubble && bodyOf(b) === quote);
        if (!target) return;
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.add("rq-flash");
        setTimeout(() => target.classList.remove("rq-flash"), 1200);
      };
      p.before(box);
    });
  }
  new MutationObserver(paint).observe(list, { childList: true, subtree: true });
  paint();

  // Swipe a message right to reply.
  let start = null;
  list.addEventListener("touchstart", e => {
    const bubble = e.target.closest(".hk-chat-bubble");
    start = bubble && { bubble, x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  list.addEventListener("touchend", e => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y;
    if (dx > 60 && Math.abs(dy) < 40) {
      setReply({ name: nameFor(start.bubble), quote: bodyOf(start.bubble) });
      input.focus();
    }
    start = null;
  }, { passive: true });

  // Drop a pending reply when leaving the conversation.
  new MutationObserver(() => setReply(null))
    .observe($("hkChatActiveName"), { childList: true, characterData: true, subtree: true });
}
