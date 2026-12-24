const gallery = document.querySelector("#gallery");
const noteModal = document.querySelector("#note-modal");
const menuButton = document.querySelector(".menu-button");
const navLinks = document.querySelector(".nav-links");
const backToTop = document.querySelector(".back-to-top");
const slideshowControls = document.querySelector("#slideshow-controls");
const slideCount = document.querySelector("#slide-count");
const toggleSlideshowButton = document.querySelector("#toggle-slideshow");
const musicStatus = document.querySelector("#music-status");
const celebrationLayer = document.querySelector("#celebration-layer");
const openShareCardButton = document.querySelector("[data-open-share-card]");
const shareCardDialog = document.querySelector("#share-card-dialog");
const shareCardPreview = document.querySelector("#share-card-preview");
const shareCardStatus = document.querySelector("#share-card-status");
const downloadShareCardButton = document.querySelector("#download-share-card");
const shareShareCardButton = document.querySelector("#share-share-card");

let slides = [];
let activeSlide = 0;
let slideshowTimer;
let slideshowPlaying = true;
let celebrationTimer;
let celebrationStartsLeft = Math.random() < 0.5;
let birthdayAudio;
const preloadedPhotoUrls = new Set();
const preloadedVideoUrls = new Set();
let featuredPhoto;
let shareCardBlob;
let shareCardPreviewUrl;

async function loadBirthdayData() {
  try {
    const response = await fetch("/api/birthday");
    if (!response.ok) {
      throw new Error(`API returned ${response.status}`);
    }

    const data = await response.json();
    document.querySelector("#headline").textContent = data.headline;
    document.querySelector("#message").textContent = data.message;
    document.querySelector("#secret-note").textContent = data.secret_note;

    const photos = (data.photos || []).map((photo) => ({ ...photo, type: "photo" }));
    const videos = (data.videos || []).map((video) => ({ ...video, type: "video" }));
    featuredPhoto = photos[0];
    openShareCardButton.disabled = !featuredPhoto;
    slides = [];
    if (!photos.length) {
      slides.push(...videos);
    } else {
      let nextVideo = 0;
      photos.forEach((photo, index) => {
        slides.push(photo);
        const videosToInsert = Math.floor(((index + 1) * videos.length) / photos.length);
        while (nextVideo < videosToInsert) {
          slides.push(videos[nextVideo]);
          nextVideo += 1;
        }
      });
    }
    renderSlideshow();
    renderSong(data.song);
  } catch (error) {
    gallery.innerHTML = '<p class="loading">The memories could not be loaded.</p>';
    console.error(error);
  }
}

function renderSlideshow() {
  if (!slides.length) {
    gallery.innerHTML = '<p class="loading">No photos have been added yet.</p>';
    return;
  }

  slideshowControls.hidden = false;
  showSlide(0);
}

function preloadUpcomingPhotos() {
  let preloadedCount = 0;
  for (let distance = 1; distance < slides.length && preloadedCount < 2; distance += 1) {
    const upcoming = slides[(activeSlide + distance) % slides.length];
    if (upcoming.type !== "photo" || preloadedPhotoUrls.has(upcoming.url)) {
      continue;
    }

    const image = new Image();
    image.decoding = "async";
    image.fetchPriority = "low";
    image.addEventListener("error", () => {
      preloadedPhotoUrls.delete(upcoming.url);
      console.warn("Could not preload a slideshow photo.", upcoming.url);
    }, { once: true });
    preloadedPhotoUrls.add(upcoming.url);
    image.src = upcoming.url;
    preloadedCount += 1;
  }
}

function preloadUpcomingVideo() {
  const upcoming = slides
    .slice(activeSlide + 1)
    .concat(slides.slice(0, activeSlide))
    .find((slide) => slide.type === "video" && !preloadedVideoUrls.has(slide.url));
  if (!upcoming) return;

  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  video.fetchPriority = "low";
  video.addEventListener("error", () => {
    preloadedVideoUrls.delete(upcoming.url);
    console.warn("Could not preload slideshow video metadata.", upcoming.url);
  }, { once: true });
  preloadedVideoUrls.add(upcoming.url);
  video.src = upcoming.url;
  video.load();
}

function renderSong(song) {
  if (!song.preview_url) {
    musicStatus.textContent = "Birthday music is unavailable.";
    musicStatus.hidden = false;
    console.error("Birthday song is unavailable.");
    return;
  }

  const audio = document.createElement("audio");
  birthdayAudio = audio;
  audio.src = song.preview_url;
  audio.autoplay = true;
  audio.loop = true;
  audio.preload = "auto";
  audio.hidden = true;
  audio.setAttribute("aria-label", `Background music: ${song.title}`);
  audio.addEventListener("play", () => {
    musicStatus.hidden = true;
    removeMusicRetryListeners();
  });
  audio.addEventListener("error", () => {
    musicStatus.textContent = "Birthday music could not load. Please check your connection.";
    musicStatus.hidden = false;
    console.error("Birthday music failed to load.", audio.error);
  });

  document.body.append(audio);
  playBirthdayMusic();
}

function retryBirthdayMusic() {
  if (!birthdayAudio || !birthdayAudio.paused) return;
  playBirthdayMusic();
}

function playBirthdayMusic() {
  birthdayAudio.play().catch((error) => {
    if (error.name === "NotAllowedError") {
      musicStatus.textContent = "Tap anywhere to start the birthday music.";
      musicStatus.hidden = false;
      console.info("Autoplay was blocked; waiting for a tap or key press.", error);
      return;
    }
    musicStatus.textContent = "Birthday music could not start. Please check your connection.";
    musicStatus.hidden = false;
    console.error("Birthday music could not start.", error);
  });
}

function removeMusicRetryListeners() {
  document.removeEventListener("pointerdown", retryBirthdayMusic);
  document.removeEventListener("touchend", retryBirthdayMusic);
  document.removeEventListener("click", retryBirthdayMusic);
  document.removeEventListener("keydown", retryBirthdayMusic);
}

document.addEventListener("pointerdown", retryBirthdayMusic);
document.addEventListener("touchend", retryBirthdayMusic, { passive: true });
document.addEventListener("click", retryBirthdayMusic);
document.addEventListener("keydown", retryBirthdayMusic);

async function createStoryCard(photo) {
  const image = new Image();
  image.src = photo.url;
  await image.decode();
  await document.fonts.ready;

  const canvas = document.createElement("canvas");
  const width = 1080;
  const height = 1920;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("The browser could not create the birthday card.");
  }

  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const imageWidth = image.naturalWidth * scale;
  const imageHeight = image.naturalHeight * scale;
  context.drawImage(image, (width - imageWidth) / 2, (height - imageHeight) / 2, imageWidth, imageHeight);

  const shade = context.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "rgba(23, 10, 32, 0.48)");
  shade.addColorStop(0.42, "rgba(23, 10, 32, 0.05)");
  shade.addColorStop(0.66, "rgba(23, 10, 32, 0.22)");
  shade.addColorStop(1, "rgba(23, 10, 32, 0.9)");
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = "rgba(255, 250, 246, 0.72)";
  context.lineWidth = 3;
  context.strokeRect(42, 42, width - 84, height - 84);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#fffaf6";
  context.font = '600 30px "DM Sans", sans-serif';
  context.fillText("A VERY SPECIAL BIRTHDAY EDITION", width / 2, 132);

  context.fillStyle = "#f4c1ce";
  context.font = '700 38px "DM Sans", sans-serif';
  context.fillText("BREAKING NEWS", width / 2, 1260);
  context.fillStyle = "#fffaf6";
  context.font = '700 72px "Cormorant Garamond", serif';
  context.fillText("LOCAL BIRTHDAY QUEEN", width / 2, 1360);
  context.fillText("GETS MORE FABULOUS", width / 2, 1445);
  context.fillStyle = "#fce8ed";
  context.font = '500 38px "DM Sans", sans-serif';
  context.fillText("Scientists remain confused.", width / 2, 1535);
  context.fillStyle = "#fffaf6";
  context.font = '700 42px "Cormorant Garamond", serif';
  context.fillText("HAPPY BIRTHDAY, BEAUTIFUL!", width / 2, 1720);
  context.fillStyle = "#f4c1ce";
  context.font = '500 24px "DM Sans", sans-serif';
  context.fillText("MADE WITH LOVE", width / 2, 1790);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("The birthday card image could not be exported."));
    }, "image/png");
  });
}

function downloadStoryCard() {
  if (!shareCardBlob) return;

  const url = URL.createObjectURL(shareCardBlob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "birthday-story.png";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showSlide(index) {
  stopCelebration();
  activeSlide = (index + slides.length) % slides.length;
  const slide = slides[activeSlide];
  const media = slide.type === "video"
    ? document.createElement("video")
    : document.createElement("img");

  media.className = "slide-media";
  media.alt = slide.type === "photo" ? slide.caption : "";

  if (slide.type === "video") {
    media.controls = true;
    media.muted = true;
    media.playsInline = true;
    media.preload = "auto";
    media.setAttribute("aria-label", slide.title || "Birthday memory video");
    media.addEventListener("ended", () => {
      if (!gallery.contains(media)) {
        return;
      }
      stopCelebration();
      if (slideshowPlaying) showSlide(activeSlide + 1);
    });
    media.addEventListener("playing", () => {
      if (gallery.contains(media)) {
        gallery.classList.remove("is-loading");
        startCelebration();
      }
    });
    media.addEventListener("pause", () => {
      if (gallery.contains(media)) stopCelebration();
    });
    media.addEventListener("error", () => {
      if (!gallery.contains(media)) return;
      stopCelebration();
      gallery.classList.remove("is-loading");
      const errorMessage = document.createElement("p");
      errorMessage.className = "loading media-error";
      errorMessage.textContent = "This video could not load. Use the arrows to view another memory.";
      gallery.replaceChildren(errorMessage, kind, caption);
      console.error("Could not load slideshow video.", slide.url, media.error);
      if (slideshowPlaying) {
        slideshowTimer = window.setTimeout(() => showSlide(activeSlide + 1), 4000);
      }
    });
    media.addEventListener("loadeddata", () => {
      if (gallery.contains(media)) gallery.classList.remove("is-loading");
    }, { once: true });
    media.addEventListener("play", stopSlideshowTimer, { once: true });
  } else {
    media.loading = "eager";
    media.decoding = "async";
    media.fetchPriority = "high";
    media.addEventListener("click", () => openImage(slide.url, slide.caption));
    media.setAttribute("role", "button");
    media.setAttribute("tabindex", "0");
    media.setAttribute("aria-label", `Open photo: ${slide.caption}`);
    media.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openImage(slide.url, slide.caption);
      }
    });
    media.addEventListener("error", () => {
      if (!gallery.contains(media)) return;
      const errorMessage = document.createElement("p");
      errorMessage.className = "loading media-error";
      errorMessage.textContent = "This photo could not load. Use the arrows to view another memory.";
      gallery.classList.remove("is-loading");
      gallery.replaceChildren(errorMessage, kind, caption);
      console.error("Could not load slideshow photo.", slide.url);
      if (slideshowPlaying) {
        slideshowTimer = window.setTimeout(() => showSlide(activeSlide + 1), 4000);
      }
    }, { once: true });
    media.addEventListener("load", () => {
      media.decode().then(() => {
        if (!gallery.contains(media)) return;
        gallery.classList.remove("is-loading");
        updateSlideshowTimer();
      }).catch((error) => {
        if (!gallery.contains(media)) return;
        gallery.classList.remove("is-loading");
        console.error("Could not decode slideshow photo.", slide.url, error);
        updateSlideshowTimer();
      });
    }, { once: true });
  }

  const caption = document.createElement("p");
  caption.className = "memory-caption";
  caption.textContent = slide.type === "video" ? slide.title : slide.caption;

  const kind = document.createElement("span");
  kind.className = "slide-kind";
  kind.textContent = slide.type === "video" ? "Video memory" : "Photo memory";

  gallery.classList.add("is-loading");
  gallery.replaceChildren(media, kind, caption);
  media.src = slide.url;
  if (slide.type === "video") {
    media.play().catch((error) => {
      if (error.name !== "NotAllowedError" && error.name !== "AbortError") {
        console.error("Video playback could not start.", error);
      }
    });
  }
  if (slide.type === "photo") {
    startCelebration();
  }
  slideCount.textContent = `${String(activeSlide + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`;
  preloadUpcomingPhotos();
  preloadUpcomingVideo();
  updateSlideshowTimer();
}

function updateSlideshowTimer() {
  stopSlideshowTimer();
  toggleSlideshowButton.textContent = slideshowPlaying ? "Pause" : "Play";
  toggleSlideshowButton.setAttribute(
    "aria-label",
    slideshowPlaying ? "Pause slideshow" : "Play slideshow",
  );

  if (slideshowPlaying && slides[activeSlide]?.type === "photo" && !gallery.classList.contains("is-loading")) {
    slideshowTimer = window.setTimeout(() => showSlide(activeSlide + 1), 5000);
  }
}

function stopSlideshowTimer() {
  window.clearTimeout(slideshowTimer);
}

function startCelebration() {
  if (celebrationTimer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  const createBurst = () => {
    addCelebrationBurst();
    celebrationTimer = window.setTimeout(createBurst, 2600 + Math.random() * 1200);
  };
  createBurst();
}

function addCelebrationBurst() {
  const burst = document.createElement("div");
  const layerWidth = celebrationLayer.clientWidth;
  const layerHeight = celebrationLayer.clientHeight;
  const startsLeft = celebrationStartsLeft;
  celebrationStartsLeft = !celebrationStartsLeft;
  const cornerInset = Math.min(layerWidth / 2, 100 + Math.random() * Math.min(120, layerWidth * 0.12));
  const burstX = startsLeft ? cornerInset : layerWidth - cornerInset;
  const burstY = layerHeight - 24 - Math.random() * 70;
  burst.className = "celebration-burst";
  burst.style.left = `${burstX}px`;
  burst.style.top = `${burstY}px`;

  const emojis = ["🎉", "🥳", "🎂", "💕", "💕", "🩷", "💕"];
  const emojiMargin = Math.min(140, Math.max(70, layerWidth * 0.1));

  for (const [index, emoji] of emojis.entries()) {
    const item = document.createElement("span");
    const glyph = document.createElement("span");
    const startX = emojiMargin + Math.random() * (layerWidth - emojiMargin * 2);
    const startY = layerHeight - 24 - Math.random() * 90;
    item.className = "emoji-particle";
    glyph.className = "emoji-glyph";
    glyph.textContent = emoji;
    if (emoji === "🎉") {
      item.classList.add("party-popper");
    }
    if (index === 0) {
      item.classList.add("burst-launcher");
    }
    item.style.left = `${index === 0 ? 0 : startX - burstX}px`;
    item.style.top = `${index === 0 ? 0 : startY - burstY}px`;
    item.style.setProperty("--rise", `${layerHeight + 120 + Math.random() * 180}px`);
    item.style.setProperty("--pop-delay", `${index === 0 ? 0 : Math.random() * 550}ms`);
    item.style.setProperty("--float-duration", `${1.8 + Math.random() * 0.7}s`);
    item.append(glyph);
    burst.append(item);
  }

  const confettiColors = ["#ffcf4a", "#ff678d", "#52d7c2", "#6da4ff", "#b577ff", "#fff3df"];
  const confettiRadius = Math.min(450, Math.max(180, layerWidth * 0.3));
  for (let index = 0; index < 28; index += 1) {
    const particle = document.createElement("i");
    const angle = Math.random() * Math.PI * 2;
    const distance = confettiRadius * (0.35 + Math.random() * 0.8);
    particle.className = "confetti-fragment";
    particle.style.setProperty("--burst-x", `${Math.cos(angle) * distance}px`);
    particle.style.setProperty("--burst-y", `${Math.sin(angle) * distance}px`);
    particle.style.setProperty("--rise", `${50 + Math.random() * 190}px`);
    particle.style.setProperty("--drift-x", `${Math.round((Math.random() - 0.5) * 150)}px`);
    particle.style.setProperty("--float-duration", `${2.8 + Math.random() * 1.4}s`);
    particle.style.setProperty("--pop-delay", `${Math.random() * 350}ms`);
    particle.style.setProperty("--end-spin", `${Math.round((Math.random() - 0.5) * 720)}deg`);
    particle.style.setProperty(
      "--confetti-color",
      confettiColors[Math.floor(Math.random() * confettiColors.length)],
    );
    particle.style.setProperty("--confetti-width", `${5 + Math.random() * 7}px`);
    particle.style.setProperty("--confetti-height", `${8 + Math.random() * 12}px`);
    particle.classList.toggle("confetti-dot", Math.random() < 0.3);
    burst.append(particle);
  }

  celebrationLayer.append(burst);
  window.setTimeout(() => burst.remove(), 5200);
}

function stopCelebration() {
  window.clearTimeout(celebrationTimer);
  celebrationTimer = undefined;
  celebrationLayer.replaceChildren();
}

function moveSlide(direction) {
  slideshowPlaying = false;
  stopSlideshowTimer();
  showSlide(activeSlide + direction);
}

document.querySelector("#previous-slide").addEventListener("click", () => moveSlide(-1));
document.querySelector("#next-slide").addEventListener("click", () => moveSlide(1));

const giftStatus = document.querySelector("#gift-status");
document.querySelectorAll("[data-copy-value]").forEach((button) => {
  button.addEventListener("click", async () => {
    if (!navigator.clipboard?.writeText) {
      giftStatus.textContent = "Copy is unavailable in this browser. You can select and copy the displayed value.";
      return;
    }

    try {
      await navigator.clipboard.writeText(button.dataset.copyValue);
      giftStatus.textContent = `${button.dataset.copyLabel} copied.`;
    } catch (error) {
      giftStatus.textContent = `Could not copy the ${button.dataset.copyLabel.toLowerCase()}. Please select and copy it manually.`;
      console.error("Could not copy birthday gift details.", error);
    }
  });
});

toggleSlideshowButton.addEventListener("click", () => {
  slideshowPlaying = !slideshowPlaying;
  updateSlideshowTimer();
  const video = gallery.querySelector("video");
  if (video && slideshowPlaying) video.play().catch(() => {});
  else if (video) video.pause();
});

openShareCardButton.addEventListener("click", async () => {
  shareCardDialog.showModal();
  shareCardStatus.textContent = "Creating your birthday story card…";
  shareCardPreview.hidden = true;
  downloadShareCardButton.disabled = true;
  shareShareCardButton.disabled = true;

  try {
    shareCardBlob = await createStoryCard(featuredPhoto);
    if (shareCardPreviewUrl) URL.revokeObjectURL(shareCardPreviewUrl);
    shareCardPreviewUrl = URL.createObjectURL(shareCardBlob);
    shareCardPreview.src = shareCardPreviewUrl;
    shareCardPreview.hidden = false;
    downloadShareCardButton.disabled = false;
    shareShareCardButton.disabled = false;
    shareCardStatus.textContent = "Your card is ready to download or share.";
  } catch (error) {
    shareCardStatus.textContent = "The story card could not be created. Please try again.";
    console.error("Could not create the birthday story card.", error);
  }
});

downloadShareCardButton.addEventListener("click", downloadStoryCard);

shareShareCardButton.addEventListener("click", async () => {
  if (!shareCardBlob) return;

  const file = new File([shareCardBlob], "birthday-story.png", { type: "image/png" });
  try {
    if (
      typeof navigator.share !== "function"
      || typeof navigator.canShare !== "function"
      || !navigator.canShare({ files: [file] })
    ) {
      downloadStoryCard();
      shareCardStatus.textContent = "The card was downloaded so you can attach it to your social post.";
      return;
    }

    await navigator.share({
      files: [file],
      title: "Happy Birthday, Beautiful!",
      text: "Local birthday queen gets more fabulous. Scientists remain confused.",
    });
    shareCardStatus.textContent = "Your birthday card was shared.";
  } catch (error) {
    if (error?.name === "AbortError") return;
    shareCardStatus.textContent = "Sharing failed. Download the card and attach it to your post.";
    console.error("Could not share the birthday story card.", error);
  }
});

shareCardDialog.querySelector("[data-close-share-card]").addEventListener("click", () => {
  shareCardDialog.close();
});

shareCardDialog.addEventListener("click", (event) => {
  if (event.target === shareCardDialog) shareCardDialog.close();
});

function openImage(url, caption) {
  const modal = document.createElement("dialog");
  modal.className = "image-modal";

  const close = document.createElement("button");
  close.className = "modal-close";
  close.type = "button";
  close.textContent = "×";
  close.setAttribute("aria-label", "Close photo");

  const image = document.createElement("img");
  image.src = url;
  image.alt = caption;

  modal.append(close, image);
  document.body.append(modal);
  modal.showModal();

  close.addEventListener("click", () => modal.close());
  modal.addEventListener("close", () => modal.remove());
  modal.addEventListener("click", (event) => {
    if (event.target === modal) modal.close();
  });
}

document.querySelectorAll("[data-open-note]").forEach((button) => {
  button.addEventListener("click", () => noteModal.showModal());
});

document.querySelectorAll("[data-close-note]").forEach((button) => {
  button.addEventListener("click", () => noteModal.close());
});

noteModal.addEventListener("click", (event) => {
  if (event.target === noteModal) noteModal.close();
});

menuButton.addEventListener("click", () => {
  const isOpen = navLinks.classList.toggle("open");
  menuButton.setAttribute("aria-expanded", String(isOpen));
});

navLinks.addEventListener("click", () => {
  navLinks.classList.remove("open");
  menuButton.setAttribute("aria-expanded", "false");
});

window.addEventListener("scroll", () => {
  backToTop.classList.toggle("visible", window.scrollY > 600);
});

backToTop.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

loadBirthdayData();
