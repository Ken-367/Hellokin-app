export function initStoryComposer(services = {}) {
  const {
    auth,
    db,
    cloudinary,
    collection,
    addDoc,
    doc,
    getDoc
  } = services;

  const picker = document.getElementById("storyGalleryPicker");
  const choose = document.getElementById("storyChooseMedia");
  const editor = document.getElementById("storyEditor");
  const stage = document.getElementById("storyEditorStage");
  const textInput = document.getElementById("storyTextInput");
  const addText = document.getElementById("storyAddText");
  const message = document.getElementById("storyEditorMessage");
  const publish = document.getElementById("storyPublish");

  let audienceSelect = document.getElementById("storyAudience");
  if (!audienceSelect && publish) {
    const audienceLabel = document.createElement("label");
    audienceLabel.htmlFor = "storyAudience";
    audienceLabel.textContent = "Who can view this Story?";
    audienceSelect = document.createElement("select");
    audienceSelect.id = "storyAudience";
    audienceSelect.innerHTML =
      '<option value="public">Public</option>' +
      '<option value="friends">Friends</option>' +
      '<option value="onlyMe">Only me</option>';
    audienceLabel.style.display = "block";
    audienceLabel.style.margin = "12px 0 6px";
    audienceLabel.style.color = "inherit";
    audienceSelect.style.display = "block";
    audienceSelect.style.width = "100%";
    audienceSelect.style.padding = "10px";
    audienceSelect.style.marginBottom = "12px";
    publish.before(audienceLabel, audienceSelect);
  }


  if (!picker || !choose || !editor || !stage) return;

  if (!auth || !db || !cloudinary ||
      !collection || !addDoc || !doc || !getDoc) {
    console.error("Story services are not connected.");
    return;
  }

  if (editor.dataset.initialized === "true") return;
  editor.dataset.initialized = "true";

  let selectedFile = null;
  let mediaURL = null;
  let publishing = false;

  function showMessage(text, error = false) {
    if (!message) return;
    message.textContent = text;
    message.dataset.error = error ? "true" : "false";
  }

  function clearMedia() {
    const song = document.getElementById("storyMusic");
    if (song) { song.value = ""; song.dispatchEvent(new Event("change")); }
    if (mediaURL) URL.revokeObjectURL(mediaURL);
    mediaURL = null;
    selectedFile = null;
  }

  const editorOverlays = [];

  function clearOverlays() {
    editorOverlays.length = 0;
    stage.querySelectorAll(
      ".story-overlay-text, .story-overlay-emoji, .story-overlay-sticker"
    ).forEach(item => item.remove());
  }

  function addOverlay(content, type = "text") {
    const classNames = {
      text: "story-overlay-text",
      emoji: "story-overlay-emoji",
      sticker: "story-overlay-sticker"
    };

    if (!classNames[type] || typeof content !== "string") return false;

    if (editorOverlays.length >= 10) {
      showMessage("A Story can contain up to 10 overlays.", true);
      return false;
    }

    const overlay = {
      type,
      content: content.slice(0, 150),
      x: 50,
      y: type === "emoji" ? 35 : type === "sticker" ? 68 : 50
    };

    const item = document.createElement("div");
    item.className = classNames[type];
    item.textContent = overlay.content;
    item.setAttribute("aria-label", overlay.content);
    item.setAttribute("role", "button");
    item.setAttribute("tabindex", "0");
    item.setAttribute("aria-label", overlay.content + ". Drag to move.");

    function updatePosition() {
      item.style.left = overlay.x + "%";
      item.style.top = overlay.y + "%";
    }

    let activePointer = null;

    item.addEventListener("pointerdown", event => {
      if (event.button !== undefined && event.button !== 0) return;

      event.preventDefault();
      activePointer = event.pointerId;
      item.setPointerCapture(event.pointerId);
      item.classList.add("story-overlay-dragging");
    });

    item.addEventListener("pointermove", event => {
      if (activePointer !== event.pointerId) return;

      const bounds = stage.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;

      overlay.x = Math.max(
        5,
        Math.min(95, ((event.clientX - bounds.left) / bounds.width) * 100)
      );

      overlay.y = Math.max(
        5,
        Math.min(95, ((event.clientY - bounds.top) / bounds.height) * 100)
      );

      updatePosition();
    });

    function stopDragging(event) {
      if (activePointer !== event.pointerId) return;
      activePointer = null;
      item.classList.remove("story-overlay-dragging");
    }

    item.addEventListener("pointerup", stopDragging);
    item.addEventListener("pointercancel", stopDragging);
    item.addEventListener("lostpointercapture", () => {
      activePointer = null;
      item.classList.remove("story-overlay-dragging");
    });

    updatePosition();
    editorOverlays.push(overlay);
    stage.appendChild(item);
    return true;
  }

  function openEditor(file) {
    if (!file || (!file.type.startsWith("image/") &&
                  !file.type.startsWith("video/"))) {
      showMessage("Please select a photo or video.", true);
      return;
    }

    const isVideo = file.type.startsWith("video/");
    const maxSize = isVideo ? 50 * 1024 * 1024 : 10 * 1024 * 1024;

    if (file.size > maxSize) {
      showMessage(
        isVideo
          ? "This video exceeds the 50 MB Story limit."
          : "This photo exceeds the 10 MB Story limit.",
        true
      );
      return;
    }

    clearMedia();
    clearOverlays();
    selectedFile = file;
    mediaURL = URL.createObjectURL(file);
    stage.replaceChildren();

    const media = document.createElement(isVideo ? "video" : "img");
    media.src = mediaURL;
    media.className = "story-editor-media";

    if (isVideo) {
      media.controls = true;
      media.playsInline = true;
      media.loop = true;
    } else {
      media.alt = "Your Story preview";
    }

    stage.appendChild(media);
    editor.hidden = false;
    choose.hidden = true;
    showMessage("Your media is ready. Add text or stickers, then publish.");
  }

  choose.addEventListener("click", () => picker.click());

  picker.addEventListener("change", () => {
    const file = picker.files?.[0];
    if (file) openEditor(file);
    picker.value = "";
  });

  addText?.addEventListener("click", () => {
    const value = textInput?.value.trim();
    if (!value) {
      showMessage("Type something before adding text.", true);
      return;
    }

    if (!addOverlay(value, "text")) return;
    textInput.value = "";
    showMessage("Text added to your preview.");
  });

  document.querySelectorAll("[data-story-emoji]").forEach(button => {
    button.addEventListener("click", () => {
      if (!addOverlay(button.dataset.storyEmoji, "emoji")) return;
      showMessage("Emoji added to your preview.");
    });
  });

  document.querySelectorAll("[data-story-sticker]").forEach(button => {
    button.addEventListener("click", () => {
      if (!addOverlay(button.dataset.storySticker, "sticker")) return;
      showMessage("Sticker added to your preview.");
    });
  });

  document.getElementById("storyClearOverlays")?.addEventListener("click", () => {
    clearOverlays();
    showMessage("Added text and stickers cleared.");
  });

  document.getElementById("storyCancelEditor")?.addEventListener("click", () => {
    if (publishing) return;

    clearMedia();
    clearOverlays();
    stage.replaceChildren();
    editor.hidden = true;
    choose.hidden = false;
    showMessage("");
  });

  async function uploadStoryMedia(file) {
    const endpoint =
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudinary.cloudName)}/auto/upload`;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", cloudinary.uploadPreset);
    formData.append("folder", "hellokin/stories");

    const response = await fetch(endpoint, {
      method: "POST",
      body: formData
    });

    const result = await response.json();

    if (!response.ok || !result.secure_url) {
      throw new Error(
        result.error?.message || "Cloudinary could not upload this media."
      );
    }

    return result;
  }

  async function publishStory() {
    const user = auth.currentUser;

    if (!user) {
      showMessage("Please sign in before publishing a Story.", true);
      return;
    }

    if (!selectedFile) {
      showMessage("Choose a photo or video first.", true);
      return;
    }

    const selectedAudience = audienceSelect?.value || "public";
    if (!["public", "friends", "onlyMe"].includes(selectedAudience)) {
      showMessage("Choose a valid Story audience.", true);
      return;
    }

    if (publishing) return;

    publishing = true;
    publish.disabled = true;
    showMessage("Preparing your Story...");

    try {
      const profileSnapshot = await getDoc(doc(db, "users", user.uid));
      const profile = profileSnapshot.exists()
        ? profileSnapshot.data()
        : {};

      const username =
        typeof profile.username === "string" && profile.username.trim()
          ? profile.username.trim()
          : user.displayName || "Hellokin Member";

      const photoURL =
        typeof profile.photoURL === "string" &&
        /^https:\/\//i.test(profile.photoURL)
          ? profile.photoURL
          : /^https:\/\//i.test(user.photoURL || "")
            ? user.photoURL
            : "";

      showMessage("Uploading your Story media...");

      const uploaded = await uploadStoryMedia(selectedFile);
      const now = Date.now();

      const storyData = {
        uid: user.uid,
        username,
        mediaURL: uploaded.secure_url,
        mediaType: selectedFile.type.startsWith("video/")
          ? "video"
          : "image",
        createdAt: now,
        expiresAt: now + 24 * 60 * 60 * 1000,
        audience: selectedAudience,
        overlays: editorOverlays.map(({ type, content, x, y }) => ({
          type,
          content,
          x,
          y
        }))
      };

      if (photoURL) storyData.photoURL = photoURL;

      const song = document.getElementById("storyMusic")?.files[0];
      if (song && storyData.mediaType === "image") {
        if (song.size > 10 * 1024 * 1024) throw new Error("Music must be under 10 MB.");
        showMessage("Uploading your music...");
        storyData.musicURL = (await uploadStoryMedia(song)).secure_url;
        storyData.musicName = song.name.slice(0, 100);
      }

      showMessage("Saving your Story...");

      const storyRef = await addDoc(
        collection(db, "stories"),
        storyData
      );

      clearMedia();
      clearOverlays();
      stage.replaceChildren();
      editor.hidden = true;
      choose.hidden = false;

      showMessage("Your Story was published successfully.");
      console.info("Story published:", storyRef.id);

    } catch (error) {
      console.error("Story publishing failed:", error);
      showMessage(
        error.message || "Story publishing failed. Please try again.",
        true
      );
    } finally {
      publishing = false;
      publish.disabled = false;
    }
  }

  publish?.addEventListener("click", publishStory);

  window.addEventListener("beforeunload", clearMedia);
}
