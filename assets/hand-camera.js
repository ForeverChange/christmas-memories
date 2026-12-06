export function isAppleMobile() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function requestHandCamera() {
  const loading = new AbortController();
  let stream;
  let stopped = false;

  async function open() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new DOMException("Camera unavailable", "NotSupportedError");
    }
    const phone = matchMedia("(pointer: coarse)").matches;
    const capture = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: "user" },
        width: { ideal: phone ? 480 : 640 },
        height: { ideal: phone ? 360 : 480 },
        frameRate: { ideal: phone ? 24 : 30 },
      },
    });
    if (stopped) {
      capture.getTracks().forEach(track => track.stop());
      throw new DOMException("Camera request canceled", "AbortError");
    }
    stream = capture;
    return capture;
  }

  const ready = open();
  // Permission can be refused before the preview component mounts.
  ready.catch(() => {});
  return {
    ready,
    signal: loading.signal,
    stop() {
      stopped = true;
      loading.abort();
      stream?.getTracks().forEach(track => track.stop());
      stream = undefined;
    },
  };
}

async function fetchTrackingBlob(url, type, signal) {
  if (typeof DecompressionStream === "function") {
    try {
      const response = await fetch(`${url}.gz`, { signal });
      if (response.ok && response.body) {
        const data = response.body.pipeThrough(new DecompressionStream("gzip"));
        return await new Response(data, { headers: { "Content-Type": type } }).blob();
      }
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }

  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Hand tracking download failed (${response.status})`);
  return response.blob();
}

export async function loadHandModelAssets(modelUrl, wasmUrl, signal) {
  const [model, wasm] = await Promise.all([
    fetchTrackingBlob(modelUrl, "application/octet-stream", signal),
    fetchTrackingBlob(wasmUrl, "application/wasm", signal),
  ]);
  return [new Uint8Array(await model.arrayBuffer()), wasm];
}

export async function startCameraPreview(video, stream) {
  video.defaultMuted = true;
  video.muted = true;
  video.autoplay = true;
  video.playsInline = true;
  video.setAttribute("webkit-playsinline", "");
  video.srcObject = stream;

  let timer;
  try {
    await Promise.race([
      video.play(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new DOMException(
          "No video frames received", "CameraPreviewError"
        )), 12000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
