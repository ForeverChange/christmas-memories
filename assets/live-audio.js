export function toggleLivePhotoSound(video) {
  video.muted = !video.muted;
  if (video.muted) return;
  if (video.ended) video.currentTime = 0;
  video.play().catch((error) => {
    if (error.name === "NotAllowedError") video.muted = true;
  });
}
