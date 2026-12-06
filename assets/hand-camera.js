export function isAppleMobile() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function waitForCameraStep(operation, signal, timeoutMs, timeoutName) {
  let timer;
  let cancel;
  const deadline = new Promise((_, reject) => {
    cancel = () => reject(new DOMException("Camera startup canceled", "AbortError"));
    if (signal.aborted) {
      cancel();
      return;
    }
    signal.addEventListener("abort", cancel, { once: true });
    timer = setTimeout(() => {
      reject(new DOMException("Camera startup step timed out", timeoutName));
    }, timeoutMs);
  });

  return Promise.race([operation, deadline]).finally(() => {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  });
}

export function requestHandCamera() {
  const loading = new AbortController();
  let stream;

  function stop() {
    loading.abort();
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
  }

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
    if (loading.signal.aborted) {
      capture.getTracks().forEach(track => track.stop());
      throw new DOMException("Camera request canceled", "AbortError");
    }
    stream = capture;
    return capture;
  }

  const ready = waitForCameraStep(open(), loading.signal, 18000, "CameraPermissionTimeoutError")
    .catch(error => {
      if (error.name === "CameraPermissionTimeoutError") stop();
      throw error;
    });
  // Permission can be refused before the preview component mounts.
  ready.catch(() => {});
  return { ready, signal: loading.signal, stop };
}

async function downloadFile(url, signal, progress) {
  const request = new AbortController();
  const cancel = () => request.abort();
  let timer;
  function resetDeadline() {
    clearTimeout(timer);
    timer = setTimeout(cancel, 30000);
  }
  if (signal.aborted) cancel();
  signal.addEventListener("abort", cancel, { once: true });
  resetDeadline();
  try {
    const response = await fetch(url, { signal: request.signal, cache: "force-cache", priority: "high" });
    if (!response.ok) {
      const error = new Error(`Hand file HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    const reader = response.body.getReader();
    const chunks = [];
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      bytes += value.byteLength;
      progress(bytes);
      resetDeadline();
    }
    return new Blob(chunks);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

async function loadTrackingFile(url, type, compressed, signal, progress, retry) {
  let gzip = compressed && typeof DecompressionStream === "function";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (gzip) {
        const packed = await downloadFile(url + ".gz", signal, progress);
        try {
          return await new Response(packed.stream().pipeThrough(new DecompressionStream("gzip")),
            { headers: { "Content-Type": type } }).blob();
        } catch (error) {
          gzip = false;
          throw error;
        }
      }
      return (await downloadFile(url, signal, progress)).slice(0, undefined, type);
    } catch (error) {
      if (signal.aborted) throw new DOMException("Camera startup canceled", "AbortError");
      if (attempt === 1) throw new DOMException(String(error), "CameraDownloadError");
      progress(0);
      retry();
      if (error.status === 404) gzip = false;
    }
  }
}

export async function loadHandModelAssets(mode, signal, report) {
  const received = [0, 0, 0];
  let lastAmount;
  const files = [
    ["hand-landmarker.task", "application/octet-stream", true],
    [`hand-${mode}.wasm`, "application/wasm", true],
    [`hand-${mode}.js`, "text/javascript", false],
  ];
  const [model, wasm, loader] = await Promise.all(files.map(([name, type, compressed], index) => {
    const url = new URL(name, import.meta.url).href;
    return loadTrackingFile(url, type, compressed, signal, bytes => {
      received[index] = bytes;
      const amount = (received.reduce((sum, value) => sum + value, 0) / 1e6).toFixed(1);
      if (!signal.aborted && amount !== lastAmount) {
        lastAmount = amount;
        report(`正在下载手势文件，已收到 ${amount} MB。`);
      }
    }, () => report("手势文件下载中断，正在重试…"));
  }));
  return { modelAssetBuffer: new Uint8Array(await model.arrayBuffer()), wasm, loader };
}

export function startCameraPreview(video, stream, signal) {
  video.defaultMuted = true;
  video.muted = true;
  video.autoplay = true;
  video.playsInline = true;
  video.setAttribute("webkit-playsinline", "");
  video.srcObject = stream;

  return waitForCameraStep(video.play(), signal, 12000, "CameraPreviewError");
}
