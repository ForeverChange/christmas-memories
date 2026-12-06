export function createFocusedPhotoRenderer(tree, photoScene, photoMaterial) {
  const { camera, renderer } = tree.getCore();
  let image;

  function render() {
    const face = tree.state.focusTarget?.children[1];
    if (!face?.visible) {
      tree.composer.render();
      return;
    }

    // Keep the photo out of the bloom pass while its frame remains in the scene.
    face.visible = false;
    try {
      tree.composer.render();
    } finally {
      face.visible = true;
    }

    if (!image) {
      image = face.clone(false);
      image.material = photoMaterial;
      image.matrixAutoUpdate = false;
      photoScene.add(image);
    }

    image.geometry = face.geometry;
    face.updateWorldMatrix(true, false);
    image.matrix.copy(face.matrixWorld);
    image.matrixWorldNeedsUpdate = true;

    if (photoMaterial.map !== face.material.map) {
      photoMaterial.map = face.material.map;
      photoMaterial.needsUpdate = true;
    }

    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    try {
      renderer.render(photoScene, camera);
    } finally {
      renderer.autoClear = autoClear;
    }
  }

  function dispose() {
    photoScene.clear();
    photoMaterial.dispose();
  }

  return { render, dispose };
}
