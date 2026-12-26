const read = () => { try { return JSON.parse(localStorage.getItem("hkSeen")) || []; } catch { return []; } };
const seen = new Set(read());
let current, group = [], openStory, elapsed = 0, last = 0, frame, fromCircle = false;
document.head.insertAdjacentHTML("beforeend", "<style>#hkStoryPrev,#hkStoryNext{display:none}.hk-bars{display:flex;gap:4px;padding:6px}.hk-bars i{flex:1;height:3px;background:#8886}.hk-bars b{display:block;height:100%;width:0;background:#f59e0b}.hk-story-chip.hk-seen img{border:3px solid #999!important;background:none!important;padding:2px!important}</style>");
const paint = () => document.querySelectorAll(".hk-story-chip").forEach(c => c.classList.toggle("hk-seen", seen.has(c.dataset.openStory)));
new MutationObserver(paint).observe(document.body, { childList: true, subtree: true });
document.addEventListener("click", e => { if (e.target.closest(".hk-story-chip")) fromCircle = true; }, true);
function go(step) {
  const next = group[group.findIndex(x => x.id === current.id) + step];
  if (next) openStory(next.id);
  else if (step > 0) document.getElementById("hkStoryClose").click();
  else elapsed = 0;
}
function tick(now) {
  const media = document.querySelector("#hkStoryMedia video, #hkStoryMedia img");
  if (!media || media.closest("[hidden]")) return;
  const typing = document.activeElement?.matches("input, textarea") || document.querySelector("#hkStoryViews.open");
  if (!typing && !document.hidden) elapsed += now - last;
  last = now;
  const part = media.tagName === "VIDEO" ? media.currentTime / (media.duration || 1) : elapsed / 6000;
  const bar = document.querySelectorAll(".hk-bars b")[group.findIndex(x => x.id === current.id)];
  if (bar) bar.style.width = Math.min(part, 1) * 100 + "%";
  if (part >= 1 || media.ended) go(1);
  else frame = requestAnimationFrame(tick);
}
document.addEventListener("hk-show", e => {
  const { story, list, open } = e.detail;
  current = story;
  openStory = open;
  group = list.filter(x => x.uid === story.uid).sort((a, b) => a.createdAt - b.createdAt);
  if (fromCircle) {
    fromCircle = false;
    const first = group.find(x => !seen.has(x.id)) || group[0];
    if (first.id !== story.id) { setTimeout(() => open(first.id)); return; }
  }
  seen.add(story.id);
  try { localStorage.setItem("hkSeen", JSON.stringify([...seen].slice(-500))); } catch {}
  paint();
  cancelAnimationFrame(frame);
  elapsed = 0;
  setTimeout(() => {
    const box = document.getElementById("hkStoryMedia");
    document.querySelector(".hk-bars")?.remove();
    const bars = document.createElement("div");
    bars.className = "hk-bars";
    bars.innerHTML = group.map(x => "<i><b></b></i>").join("");
    box.before(bars);
    bars.querySelectorAll("b").forEach((b, i) => { if (group[i].createdAt < story.createdAt) b.style.width = "100%"; });
    box.onclick = ev => {
      const r = box.getBoundingClientRect();
      go(ev.clientX - r.left < r.width / 3 ? -1 : 1);
    };
    const video = box.querySelector("video");
    if (video) {
      video.controls = false;
      video.play().catch(() => { video.controls = true; });
    }
    last = performance.now();
    frame = requestAnimationFrame(tick);
  });
});

// hk-whatsapp layout
document.head.insertAdjacentHTML("beforeend", `<style>
#storyViewer:not([hidden]){position:fixed;inset:0;z-index:200;background:#000;padding:0;display:block}
#storyViewer .hk-story-panel{display:flex;flex-direction:column;width:100%;max-width:none;height:100%;max-height:none;margin:0;border:0;border-radius:0;background:#000;color:#fff;overflow:hidden}
#storyViewer header{order:1}
#storyViewer .hk-bars{order:0}
#hkStoryMedia{order:2;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;position:relative}
#hkStoryMedia img,#hkStoryMedia video{width:100%;height:100%;max-height:100%;object-fit:contain}
#storyViewer footer{display:none}
#hkStoryReplies{order:3;max-height:28vh;overflow:auto;padding:0 12px;border:0}
#hkStoryReplies>strong,#hkStoryReplies>h3,#hkStoryReplies>h4{display:none}
.hk-story-reply-form{display:flex;gap:8px;align-items:center}
.hk-story-reply-form textarea{flex:1;height:44px;border-radius:22px;border:1px solid #555;background:#1f1f1f;color:#fff;padding:11px 16px;resize:none}
.hk-story-reply-form button{width:44px;height:44px;border-radius:50%;border:0;background:#f59e0b;color:#111;font-size:18px}
#hkStoryReactions{order:4;display:flex;justify-content:center;padding:8px;border:0}
#hkStoryViews{order:5;text-align:center;padding:4px 12px 14px;max-height:40vh;overflow:auto}
#hkStoryViews>strong{display:none}
#hkStoryViewerList{display:none}
#hkStoryViews.open #hkStoryViewerList{display:block}
</style>`);
document.addEventListener("click", e => {
  const views = e.target.closest("#hkStoryViews");
  if (views) views.classList.toggle("open");
});
