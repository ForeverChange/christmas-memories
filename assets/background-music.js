const music = document.getElementById("background-music");
const button = document.querySelector("[data-music]");
const sourceLink = document.querySelector("[data-music-source]");
const preferenceKey = "christmas-tree-music-paused";
const backgroundVolume = 0.28;
let enabled = true;
let waitingForClick = false;
let playRequest = 0;
let liveAudioListeners;

try {
  enabled = localStorage.getItem(preferenceKey) !== "yes";
} catch {
  // Playback still works when the browser blocks storage.
}

function updateButton() {
  button.textContent = music.paused ? "播放音乐" : "暂停音乐";
}

async function playMusic() {
  const request = ++playRequest;
  waitingForClick = false;
  try {
    await music.play();
    sourceLink.hidden = true;
  } catch (error) {
    if (request === playRequest) {
      waitingForClick = enabled && error.name === "NotAllowedError";
      if (!waitingForClick && error.name !== "AbortError") sourceLink.hidden = false;
      updateButton();
    }
  }
}

button.addEventListener("click", () => {
  enabled = music.paused;
  try {
    localStorage.setItem(preferenceKey, enabled ? "no" : "yes");
  } catch {
    // Keep the selection for the current visit.
  }

  if (enabled) {
    playMusic();
  } else {
    ++playRequest;
    waitingForClick = false;
    music.pause();
  }
});

document.addEventListener("click", (event) => {
  if (event.isTrusted && waitingForClick && !button.contains(event.target)) {
    playMusic();
  }
});

document.addEventListener("photo-live-video", ({ detail: video }) => {
  liveAudioListeners?.abort();
  liveAudioListeners = new AbortController();

  function setVolume() {
    const liveSound = video && !video.muted && !video.paused && !video.ended;
    music.volume = liveSound ? 0.02 : backgroundVolume;
  }

  for (const event of ["play", "pause", "ended", "volumechange"]) {
    video?.addEventListener(event, setVolume, { signal: liveAudioListeners.signal });
  }
  setVolume();
});

music.volume = backgroundVolume;
music.addEventListener("play", updateButton);
music.addEventListener("pause", updateButton);
music.addEventListener("error", () => {
  updateButton();
  sourceLink.hidden = false;
});
updateButton();
if (enabled) playMusic();
