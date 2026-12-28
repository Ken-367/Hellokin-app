// Full-screen editing tools: text, emoji and drawing on a photo, video or colour.
export const FONTS = ["system-ui, sans-serif", "Georgia, serif", "monospace", "cursive", "Impact, sans-serif"];
const COLORS = ["#ffffff", "#000000", "#ffb81c", "#f6ecd9", "#e53935", "#25d366", "#29b6f6", "#ab47bc"];
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const css = document.head.appendChild(el("style"));
css.textContent = `.se{flex:1;min-height:0;display:flex;flex-direction:column}
.se-area{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden}
.se-frame{position:relative;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none}
.se-frame>img,.se-frame>video,.se-frame>canvas{position:absolute;inset:0;width:100%;height:100%}
.se-item{position:absolute;white-space:pre;text-align:center;line-height:1.25;padding:.1em .3em;border-radius:.3em}
.se-item.on{outline:2px dashed #ffb81c}
.se-tools{display:flex;gap:6px;overflow-x:auto;padding:6px 10px;align-items:center;flex:none}
.se-tools button{flex:none}.se-dot{width:28px;height:28px;border-radius:50%!important;padding:0!important;border:2px solid #fff!important}
.se-type{position:fixed;inset:0 0 auto;height:var(--h,100%);z-index:5;background:#000c;display:flex;flex-direction:column;padding:12px;gap:12px}
.se-type textarea{flex:1;background:none;border:0;color:#fff;font-size:30px;text-align:center;outline:0}`;

export function createEditor(file, background) {
  const root = el("div", { className: "se" }), area = el("div", { className: "se-area" }), frame = el("div", { className: "se-frame" });
  const video = file?.type.startsWith("video/");
  const media = file ? el(video ? "video" : "img", { src: URL.createObjectURL(file) }) : null;
  const paper = el("canvas"), items = [], history = [];
  let ratio = 9 / 16, selected = null, drawing = false, color = COLORS[0], brush = 10, strokes = [], bg = background;
  if (video) Object.assign(media, { controls: false, loop: true, autoplay: true, muted: false, playsInline: true });
  if (media) frame.append(media);
  if (!video) frame.append(paper);
  area.append(frame);

  function fit() {
    const w = Math.min(area.clientWidth, area.clientHeight * ratio);
    frame.style.width = w + "px";
    frame.style.height = w / ratio + "px";
    paper.width = 1080; paper.height = Math.round(1080 / ratio);
    frame.style.background = file ? "#000" : bg;
    redraw(); items.forEach(paint);
  }
  new ResizeObserver(fit).observe(area);
  if (media) media[video ? "onloadedmetadata" : "onload"] = () => {
    ratio = (media.videoWidth || media.naturalWidth) / (media.videoHeight || media.naturalHeight) || ratio;
    fit();
  };

  function stroke(g, s) {
    g.strokeStyle = s.color; g.lineWidth = s.brush; g.lineCap = g.lineJoin = "round";
    g.beginPath();
    s.points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.lineTo(...s.points.at(-1));
    g.stroke();
  }
  function redraw() {
    const g = paper.getContext("2d");
    g.clearRect(0, 0, paper.width, paper.height);
    strokes.forEach(s => stroke(g, s));
  }
  function paint(item) {
    Object.assign(item.node.style, {
      left: item.x + "%", top: item.y + "%", color: item.color, background: item.bg || "transparent",
      fontFamily: FONTS[item.font], textAlign: item.align, fontSize: frame.clientWidth * item.size / 100 + "px",
      transform: `translate(-50%,-50%) rotate(${item.rot}deg)`
    });
    item.node.textContent = item.content;
    item.node.classList.toggle("on", item === selected);
  }
  const select = item => { selected = item; items.forEach(paint); panel(); };
  const remember = () => history.push({ strokes: [...strokes], items: items.map(i => ({ ...i })) });
  function undo() {
    const last = history.pop();
    if (!last) return;
    strokes = last.strokes;
    items.splice(0).forEach(i => i.node.remove());
    last.items.forEach(i => { items.push(i); frame.append(i.node); });
    redraw(); select(null);
  }
  function type(item) {
    const box = el("div", { className: "se-type" }), text = el("textarea", { value: item?.content || "", maxLength: 300, placeholder: "Type here" });
    const done = el("button", { textContent: "Done" }), size = () => box.style.setProperty("--h", visualViewport.height + "px");
    size(); visualViewport.addEventListener("resize", size);
    done.onclick = () => {
      visualViewport.removeEventListener("resize", size);
      box.remove();
      const content = text.value.trim();
      if (!content) return;
      remember();
      if (item) item.content = content;
      else add(content, 8);
      select(item || selected);
    };
    box.append(done, text);
    root.append(box);
    text.focus();
  }
  function add(content, size) {
    selected = { content, x: 50, y: 50, size, rot: 0, font: 0, color, bg: "", align: "center", node: el("div", { className: "se-item" }) };
    items.push(selected);
    frame.append(selected.node);
  }

  const pointers = new Map();
  let target, start, moved;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return { d: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY), a: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) * 180 / Math.PI };
  };
  const spot = e => {
    const r = frame.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * paper.width, (e.clientY - r.top) / r.height * paper.height];
  };
  frame.onpointerdown = e => {
    frame.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    if (drawing) { remember(); strokes.push({ color, brush, points: [spot(e)] }); return redraw(); }
    if (pointers.size === 2 && target) { start = { ...spread(), size: target.size, rot: target.rot }; return; }
    target = items.find(i => i.node === e.target) || null;
    if (!target) return select(null);
    remember();
    moved = false;
    start = { px: e.clientX, py: e.clientY, x: target.x, y: target.y };
    select(target);
  };
  frame.onpointermove = e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, e);
    if (drawing) { strokes.at(-1).points.push(spot(e)); return redraw(); }
    if (!target) return;
    if (pointers.size === 2) {
      const now = spread();
      target.size = Math.min(40, Math.max(3, start.size * now.d / (start.d || now.d)));
      target.rot = start.rot + now.a - (start.a ?? now.a);
      moved = true;
    } else if (start.px != null) {
      const dx = e.clientX - start.px, dy = e.clientY - start.py;
      if (Math.hypot(dx, dy) > 6) moved = true;
      target.x = Math.min(100, Math.max(0, start.x + dx / frame.clientWidth * 100));
      target.y = Math.min(100, Math.max(0, start.y + dy / frame.clientHeight * 100));
    }
    paint(target);
  };
  let lastTap = 0;
  frame.onpointerup = frame.onpointercancel = e => {
    pointers.delete(e.pointerId);
    if (pointers.size) { start = {}; return; }
    // Double tap a text to edit it
    if (!drawing && target && !moved) {
      if (Date.now() - lastTap < 350) type(target);
      lastTap = Date.now();
    }
    target = null;
  };

  const tools = el("div", { className: "se-tools" }), options = el("div", { className: "se-tools" });
  const button = (label, run) => el("button", { type: "button", textContent: label, onclick: run });
  function change(run) {
    if (!selected) return;
    remember(); run(selected); paint(selected);
  }
  function panel() {
    options.replaceChildren();
    COLORS.forEach(c => {
      const dot = button("", () => { color = c; change(i => i.color = c); });
      dot.className = "se-dot";
      dot.style.background = c;
      options.append(dot);
    });
    if (drawing) [4, 10, 24].forEach((n, i) => options.append(button(["Thin", "Medium", "Thick"][i], () => brush = n)));
    else if (selected) options.prepend(
      button("Edit", () => type(selected)),
      button("Font", () => change(i => i.font = (i.font + 1) % FONTS.length)),
      button("Fill", () => change(i => i.bg = !i.bg ? "#000000" : i.bg === "#000000" ? "#ffb81c" : "")),
      button("Align", () => change(i => i.align = { center: "left", left: "right", right: "center" }[i.align])),
      button("A−", () => change(i => i.size = Math.max(3, i.size - 1))),
      button("A+", () => change(i => i.size = Math.min(40, i.size + 1))),
      button("⟲", () => change(i => i.rot -= 15)),
      button("⟳", () => change(i => i.rot += 15)),
      button("Delete", () => { remember(); items.splice(items.indexOf(selected), 1); selected.node.remove(); select(null); }));
  }
  tools.append(button("Aa Text", () => type()), button("😀 Emoji", () => {
    options.replaceChildren(...["😀", "😂", "😍", "🥳", "😭", "🙏", "🔥", "❤️", "👍", "🎉", "✨", "💯"].map(e =>
      button(e, () => { remember(); add(e, 18); select(selected); })));
  }));
  if (!video) {
    const pen = button("✏️ Draw", () => { drawing = !drawing; pen.textContent = drawing ? "✓ Drawing" : "✏️ Draw"; select(null); });
    tools.append(pen);
  }
  tools.append(button("↶ Undo", undo));
  root.append(tools, area, options);
  panel();

  return {
    root,
    background(value) { bg = value; frame.style.background = value; },
    async result() {
      // Video keeps its original file; the viewer places the overlays on it
      if (video) return { file, overlays: items.map(({ node, ...i }) => ({ type: "text", ...i })) };
      if (file && !items.length && !strokes.length) return { file, overlays: [] };
      if (!file && !items.length && !strokes.length) throw new Error("Add some text first.");
      if (media && !media.naturalWidth) throw new Error("The photo is still loading.");
      const out = el("canvas", { width: paper.width, height: paper.height }), g = out.getContext("2d");
      g.fillStyle = file ? "#000" : bg;
      g.fillRect(0, 0, out.width, out.height);
      if (media) g.drawImage(media, 0, 0, out.width, out.height);
      g.drawImage(paper, 0, 0);
      items.forEach(i => {
        const size = out.width * i.size / 100, lines = i.content.split("\n");
        g.save();
        g.translate(out.width * i.x / 100, out.height * i.y / 100);
        g.rotate(i.rot * Math.PI / 180);
        g.font = `${size}px ${FONTS[i.font]}`;
        g.textBaseline = "middle";
        g.textAlign = i.align;
        const w = Math.max(...lines.map(l => g.measureText(l).width)), h = lines.length * size * 1.25;
        if (i.bg) { g.fillStyle = i.bg; g.fillRect(-w / 2 - size * .3, -h / 2, w + size * .6, h); }
        g.fillStyle = i.color;
        const at = { left: -w / 2, center: 0, right: w / 2 }[i.align];
        lines.forEach((l, n) => g.fillText(l, at, (n - (lines.length - 1) / 2) * size * 1.25));
        g.restore();
      });
      const blob = await new Promise(done => out.toBlob(done, "image/jpeg", 0.92));
      return { file: new File([blob], "status.jpg", { type: "image/jpeg" }), overlays: [] };
    }
  };
}
