// Line icons in place of the text symbols.
const P = {
  home: "M3 11l9-8 9 8M5 10v10h14V10", reels: "M4 4h16v16H4zM4 9h16M10 12l5 3-5 3z",
  people: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 7M18 15a7 7 0 0 1 4 6",
  chat: "M21 12a8 8 0 0 1-12 7l-6 2 2-5a8 8 0 1 1 16-4",
  settings: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5", plus: "M12 5v14M5 12h14",
  user: "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0",
  shield: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z", lock: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4", moon: "M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9 9a3 3 0 1 1 3 4v1M12 17h.01",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 11v6M12 7h.01"
};
const svg = name => `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[name]}"/></svg>`;
const put = (selector, name) => document.querySelectorAll(selector).forEach(n => { n.innerHTML = svg(name); });

["home", "reels", "people", "chat", "settings"].forEach(n => put(`.nav-item[data-screen="${n}"] > span`, n));
put('.icon-btn[data-screen="search"]', "search");
put('.icon-btn[data-screen="create"]', "plus");
put(".add-story .story-circle", "plus");

const rows = {
  "account-settings": "user", security: "shield", privacy: "lock", notifications: "bell",
  appearance: "moon", "chat-settings": "chat", "friends-settings": "people",
  activity: "list", help: "help", about: "info"
};
const extra = { "Share my profile": "user", "Default audience": "people",
  "Device permissions": "lock", "Community rules": "list",
  "Profile details": "user", "Posts and Reels": "reels", Stories: "plus", Blocking: "shield" };
document.querySelectorAll("#settingsPage .settings-list button").forEach(row => {
  const name = rows[row.dataset.screen] || extra[row.querySelector("span")?.textContent];
  const symbol = row.firstChild;
  if (!name || symbol?.nodeType !== 3) return;
  const icon = document.createElement("i");
  icon.style.cssText = "display:inline-flex;vertical-align:middle;margin-right:12px";
  icon.innerHTML = svg(name);
  symbol.replaceWith(icon);
});
