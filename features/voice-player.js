// One voice and audio player for chat and status.
const clock = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const style = document.head.appendChild(document.createElement("style"));
style.textContent = `.vp{display:flex;align-items:center;gap:8px;width:250px;max-width:100%;margin:auto}
.vp button{flex:none;border:0!important;border-radius:20px!important;background:#29231B!important;color:#fff!important;min-width:36px;height:36px;padding:0 8px!important;font:inherit;font-size:13px}
.vp canvas{flex:1;min-width:0;height:36px;cursor:pointer;touch-action:none}.vp small{font-size:11px;min-width:30px}`;
let playing;

export function makePlayer(source) {
  const url = source.split("#")[0];
  const cloud = url.startsWith("https://res.cloudinary.com/");
  const sound = new Audio(cloud ? url.replace(/\.\w+$/, ".mp3") : url);
  sound.preload = "metadata";
  sound.addEventListener("error", () => { sound.src = url; }, { once: true });
  const node = document.createElement("div");
  node.className = "vp";
  node.innerHTML = '<button type="button" aria-label="Play">▶</button><canvas width="300" height="72"></canvas><small>0:00</small><button type="button" aria-label="Playback speed">1×</button>';
  const [play, wave, time, speed] = node.children;
  let bars = Array(40).fill(0.3), decoded = 0, rate = 1;
  const total = () => Number.isFinite(sound.duration) && sound.duration ? sound.duration : decoded;
  function paint() {
    const g = wave.getContext("2d"), part = total() ? sound.currentTime / total() : 0;
    g.clearRect(0, 0, 300, 72);
    bars.forEach((v, i) => {
      g.fillStyle = i / bars.length < part ? "#ffb81c" : "#9c8f7d";
      const h = Math.max(4, v * 68);
      g.fillRect(i * 7.5, 36 - h / 2, 4, h);
    });
    time.textContent = clock(sound.paused && !sound.currentTime ? total() : sound.currentTime);
    play.textContent = sound.paused ? "▶" : "❚❚";
  }
  ["loadedmetadata", "durationchange", "timeupdate", "play", "pause"].forEach(n => sound.addEventListener(n, paint));
  sound.addEventListener("play", () => { if (playing !== sound) playing?.pause(); playing = sound; sound.playbackRate = rate; });
  sound.addEventListener("ended", () => { sound.currentTime = 0; paint(); });
  play.onclick = () => sound.paused ? sound.play() : sound.pause();
  speed.onclick = () => {
    rate = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    sound.playbackRate = rate;
    speed.textContent = rate + "×";
  };
  wave.onclick = e => {
    const box = wave.getBoundingClientRect();
    if (total()) sound.currentTime = (e.clientX - box.left) / box.width * total();
    paint();
  };
  // Real waveform from the audio itself; plain bars if it cannot be read
  (async () => {
    const data = await (await fetch(sound.src)).arrayBuffer();
    const context = new AudioContext();
    const buffer = await context.decodeAudioData(data);
    context.close();
    const samples = buffer.getChannelData(0), step = Math.floor(samples.length / 40);
    const peaks = bars.map((_, i) => {
      let max = 0;
      for (let n = i * step; n < (i + 1) * step; n += 50) max = Math.max(max, Math.abs(samples[n]));
      return max;
    });
    const top = Math.max(...peaks) || 1;
    bars = peaks.map(p => p / top);
    decoded = buffer.duration;
    paint();
  })().catch(() => {});
  paint();
  return { node, sound, total };
}
