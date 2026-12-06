export function createPhotoParticleClipping(tree, plane) {
  const { camera, renderer, mainGroup } = tree.getCore();
  const photoGroup = tree.ornamentSystem.photoGroup;
  const materials = new Set();

  function collectMaterials(object) {
    if (!object.isMesh) return;
    for (const material of [object.material].flat()) materials.add(material);
  }

  for (const decoration of mainGroup.children) {
    if (decoration !== photoGroup) decoration.traverse(collectMaterials);
  }
  tree.snowSystem.snow?.traverse(collectMaterials);
  renderer.localClippingEnabled = true;

  const planes = [plane];
  const center = camera.position.clone();
  const normal = camera.position.clone();
  const towardCamera = camera.position.clone();
  let clipping = false;

  return function updateParticleClipping() {
    const photoFace = tree.state.focusTarget?.children[1];
    if (Boolean(photoFace) !== clipping) {
      clipping = Boolean(photoFace);
      for (const material of materials) {
        material.clippingPlanes = clipping ? planes : null;
      }
    }
    if (!photoFace) return;

    // Follow the face of the card as the viewer turns it.
    photoFace.updateWorldMatrix(true, false);
    center.setFromMatrixPosition(photoFace.matrixWorld);
    normal.set(0, 0, 1).transformDirection(photoFace.matrixWorld);
    towardCamera.copy(camera.position).sub(center);
    if (normal.dot(towardCamera) > 0) normal.negate();
    plane.setFromNormalAndCoplanarPoint(normal, center);
  };
}
