const CAMERA_MESSAGES = {
  NotAllowedError: "请在浏览器的网站设置里允许摄像头，再试一次。",
  NotFoundError: "没有找到摄像头，仍可点照片浏览。",
  NotReadableError: "摄像头可能被其他应用占用，关掉占用相机的应用后再试。",
  NotSupportedError: "请复制链接，用 Safari 或 Chrome 打开后再开启摄像头。",
  CameraPermissionTimeoutError: "相机权限请求超时。请在浏览器的网站设置里允许摄像头，再试一次。",
  CameraPreviewError: "摄像头没有传来画面，请重新开启。",
  CameraDownloadError: "手势文件下载中断。请点「开启摄像头」重试。",
  CameraModelError: "手势识别启动失败。可以重试，也可以点「展开照片」浏览。",
  CameraModelTimeoutError: "手势识别加载超时。可以重试，也可以点「展开照片」直接浏览。",
};

const embeddedBrowser = /MicroMessenger|\bQQ\//i.test(navigator.userAgent);

export function installPhotoControls(tree, ray, point) {
  const toolbar = document.getElementById("photo-controls");
  const browseButton = toolbar.querySelector("[data-browse]");
  const cameraButton = toolbar.querySelector("[data-camera]");
  const status = toolbar.querySelector("[role=status]");
  const stage = tree.container;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let camera = "off";
  let press = null;

  function refresh() {
    const focused = tree.state.mode === "FOCUS";
    const scattered = tree.state.mode === "SCATTER";
    toolbar.toggleAttribute("data-focused", focused);
    document.body.toggleAttribute("data-photo-pointer", Boolean(tree.pointerBrowsing));
    browseButton.textContent = focused ? "返回照片" :
      scattered && tree.pointerBrowsing ? "收起照片" : "展开照片";
    cameraButton.textContent = camera === "pending" || camera === "loading" ? "取消开启" :
      camera === "ready" ? tree.pointerBrowsing ? "切换到手势" : "关闭摄像头" :
      "开启摄像头";
  }

  function usePointer() {
    tree.pointerBrowsing = true;
    tree.state.hand.detected = false;
  }

  function browse() {
    const collapse = tree.pointerBrowsing && tree.state.mode === "SCATTER";
    usePointer();
    if (tree.state.mode === "FOCUS") {
      tree.endPhotoFocus();
    } else {
      tree.state.mode = collapse ? "TREE" : "SCATTER";
    }
    refresh();
  }

  function changeCamera() {
    status.textContent = "";
    if (camera === "ready" && tree.pointerBrowsing) {
      tree.pointerBrowsing = false;
      refresh();
      return;
    }
    const start = camera === "off";
    camera = start ? "pending" : "off";
    if (start) {
      tree.pointerBrowsing = false;
      status.textContent = "正在等待相机权限，请在浏览器提示里点「允许」。";
    }
    document.dispatchEvent(new CustomEvent("photo-camera-toggle", { detail: start }));
    refresh();
  }

  function photoAt(clientX, clientY) {
    const { camera } = tree.getCore();
    const { left, top, width, height } = stage.getBoundingClientRect();
    const photos = tree.ornamentSystem.photoGroup;
    camera.updateMatrixWorld();
    photos.updateWorldMatrix(true, true);
    point.set((clientX - left) / width * 2 - 1, 1 - (clientY - top) / height * 2, 0.5);
    point.unproject(camera);
    ray.origin.setFromMatrixPosition(camera.matrixWorld);
    ray.direction.copy(point).sub(ray.origin).normalize();
    const caster = { ray, near: camera.near, far: camera.far };
    const hits = [];
    for (const card of photos.children) card.children[1].raycast(caster, hits);
    hits.sort((a, b) => a.distance - b.distance);
    return hits[0]?.object.parent;
  }

  function startPress(event) {
    if (!event.isPrimary || event.button !== 0) return;
    const focused = tree.state.mode === "FOCUS";
    if (focused) {
      usePointer();
      refresh();
    }
    const angles = tree.desiredFocusAngles;
    press = {
      id: event.pointerId, x: event.clientX, y: event.clientY, focused,
      angleX: angles.x, angleY: angles.y, moved: false,
    };
    stage.setPointerCapture(event.pointerId);
  }

  function drag(event) {
    if (!press || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (Math.hypot(dx, dy) >= 7) press.moved = true;
    if (press.moved && press.focused && tree.state.mode === "FOCUS") {
      const angleX = Math.max(-0.65, Math.min(0.65, press.angleX - dx / 260));
      const angleY = Math.max(-0.5, Math.min(0.5, press.angleY + dy / 260));
      tree.desiredFocusAngles.set(angleX, angleY);
    }
  }

  function endPress(event) {
    if (!press || press.id !== event.pointerId) return;
    const { moved } = press;
    press = null;
    if (moved || event.type !== "pointerup") return;
    if (tree.state.mode === "FOCUS") {
      usePointer();
      tree.endPhotoFocus();
    } else {
      const photo = photoAt(event.clientX, event.clientY);
      if (photo) {
        usePointer();
        tree.startPhotoFocus(photo, { x: 0, y: 0 });
      }
    }
    refresh();
  }

  browseButton.addEventListener("click", browse, options);
  cameraButton.addEventListener("click", changeCamera, options);
  document.addEventListener("photo-camera-status", ({ detail }) => {
    if (detail.preview) {
      camera = "loading";
      status.textContent = detail.progress || "摄像头已开启，正在连接手势文件…";
      refresh();
      return;
    }
    camera = detail.ready ? "ready" : "off";
    if (detail.ready) {
      status.textContent = "";
    } else if (embeddedBrowser &&
               ["NotAllowedError", "CameraPermissionTimeoutError", "CameraPreviewError"].includes(detail.name)) {
      status.textContent = CAMERA_MESSAGES.NotSupportedError;
    } else {
      status.textContent = CAMERA_MESSAGES[detail.name] ?? "摄像头启动失败，仍可点照片浏览。";
    }
    refresh();
  }, options);
  stage.addEventListener("photo-memory-change", refresh, options);
  document.addEventListener("keydown", ({ key }) => {
    if (key === "Escape" && tree.state.mode === "FOCUS") browse();
  }, options);
  stage.addEventListener("pointerdown", startPress, options);
  stage.addEventListener("pointermove", drag, options);
  stage.addEventListener("pointerup", endPress, options);
  stage.addEventListener("pointercancel", endPress, options);
  stage.addEventListener("lostpointercapture", endPress, options);
  stage.classList.add("photo-pointer-stage");
  toolbar.hidden = false;
  refresh();

  return () => {
    listeners.abort();
    stage.classList.remove("photo-pointer-stage");
    document.body.removeAttribute("data-photo-pointer");
    toolbar.hidden = true;
  };
}
