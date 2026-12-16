import { skyVisibility } from './daylight.js';
import * as T from './engine.js';
import { canvasDpr } from './dom-safe.js';
import { atmosphere, townMinutes } from './light.js';
import { harbour } from './harbour.js';
import { monument } from './orrery.js';
import { approach, broadside, flyover, orbitGuard } from './sightlines.js';

export function createScene(canvas, { select, positionLabels, displayTime, displayRate, signal }) {
  // All 3D passes own their depth attachments. The canvas receives only
  // the final full-screen colour pass.
  const renderer = new T.WebGLRenderer({ canvas, depth: false });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(49, 1, .18, 290);
  // Keep the requested orbit separate from the lens. A roof may lift the
  // viewpoint, but it must not rewrite the angle the user is dragging.
  const lens = camera.clone();
  const effects = atmosphere(renderer, scene, lens, signal);
  const { houses, fleet, animate, terraces, paving } = harbour(scene, effects);
  const subjects = [...houses, ...fleet];
  const models = new Map(subjects.map(mesh => [mesh.userData.place, mesh]));
  const { coast, rooftops, ...visibility } = skyVisibility(scene);
  effects.bindWorld(coast, visibility, paving);
  const origin = new T.Vector3(0, 5.31, 0);
  const portrait = () => canvas.clientHeight > canvas.clientWidth * 1.25;
  function homeOffset() {
    if (portrait()) return new T.Vector3(-6, 20, 93);
    const offset = new T.Vector3(6.5, 11, 45);
    const aspect = canvas.clientWidth / canvas.clientHeight;
    return offset.setLength(Math.max(offset.length(), 67 / aspect));
  }
  const homePosition = origin.clone().add(homeOffset());
  camera.position.copy(homePosition);
  const controls = new T.OrbitControls(camera, canvas);
  controls.target.copy(origin);
  controls.screenSpacePanning = false;
  controls.maxTargetRadius = 25;
  controls.minPolarAngle = .035;
  controls.maxPolarAngle = 1.46;
  controls.minDistance = 6.8;
  controls.maxDistance = 96;
  controls.rotateSpeed = .66;
  controls.update();
  lens.copy(camera, false);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let width, height, frame, last, flight, hovered, selected;
  let time = reduced.matches ? 10 : 0, animatedTime, labelsDirty = true;

  const shift = new T.Vector2();
  function shiftFrame(offset) {
    shift.copy(offset);
    if (shift.x || shift.y) camera.setViewOffset(width, height, shift.x, shift.y, width, height);
    else camera.clearViewOffset();
  }
  let rate = 1, paused = reduced.matches, minute;
  displayRate(rate, paused);

  function changeTime(action) {
    if (action === 'pause') paused = !paused;
    if (action === 'slower') rate = Math.max(.25, rate / 2);
    if (action === 'faster') rate = Math.min(4, rate * 2);
    last = undefined;
    displayRate(rate, paused);
    requestDraw();
  }

  const arrival = new T.Vector3();
  const labelPoint = new T.Vector3();
  const positionLens = orbitGuard(camera, lens, rooftops);

  function draw(now) {
    frame = null;
    if (document.hidden || signal.aborted) return;
    if (!paused) time += Math.min((now - (last ?? now)) / 1000, .08) * rate;
    last = now;
    // Follow a moving airship horizontally. Keep the user's orbit and pan,
    // and let the gondola rise and fall independently of the horizon.
    const ship = selected?.craft === 'airship' ? models.get(selected) : null;
    const previousX = ship?.position.x;
    if (animatedTime !== time) {
      animate(time);
      animatedTime = time;
    }
    if (ship && ship.position.x !== previousX) {
      const dx = ship.position.x - previousX;
      arrival.x += dx;
      if (flight) flight.endCursor.x += dx;
      else {
        camera.position.x += dx;
        controls.target.x += dx;
        controls.cursor.x += dx;
      }
      labelsDirty = true;
    }
    let zoomScale = 1;
    if (flight) {
      labelsDirty = true;
      const f = flight;
      const t = reduced.matches ? 1 : T.MathUtils.clamp((now - f.start) / 680, 0, 1);
      const u = t * t * (3 - 2 * t);
      controls.cursor.lerpVectors(f.startCursor, f.endCursor, u);
      shiftFrame(shift.lerpVectors(f.startShift, f.endShift, u));
      zoomScale = f.path(u, camera.position, controls.target) * T.MathUtils.lerp(f.startZoom, 1, u);
      controls.update();
      if (t === 1) flight = null;
    }
    const currentMinute = townMinutes(time);
    if (minute !== currentMinute) {
      minute = currentMinute;
      displayTime(minute);
    }
    // Fit the rocky shore even on a tall phone without putting the camera
    // behind the outer ridge. Keep the close-up lens for every story.
    const distance = controls.getDistance();
    const wide = T.MathUtils.clamp(camera.aspect * 1.34, .54, 1);
    const zoom = T.MathUtils.lerp(1, wide, T.MathUtils.smoothstep(distance, 49, 95));
    if (zoom !== camera.zoom) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
    if (flight) {
      lens.copy(camera, false);
      lens.zoom *= zoomScale;
      lens.updateProjectionMatrix();
    } else if (labelsDirty) positionLens(controls.target, selected, arrival);
    effects.render(time, distance);
    if (labelsDirty || hovered?.craft) positionLabels(place => {
      const model = models.get(place);
      const roof = model.geometry.boundingBox.max.y * model.scale.y + .19;
      const p = labelPoint.copy(model.position);
      p.y += roof;
      p.project(lens);
      if (Math.abs(p.z) > 1) return [-1, -1];
      return [(p.x + 1) * width / 2, (1 - p.y) * height / 2];
    }, hovered, selected, width, height);
    labelsDirty = false;
    if (!frame && (flight || !paused)) frame = requestAnimationFrame(draw);
  }

  function requestDraw() {
    labelsDirty = true;
    if (!frame && !signal.aborted) frame = requestAnimationFrame(draw);
  }
  // Keep the optical axis on the selected building. Move the image within
  // the frame instead of aiming the camera at the ground on tall screens.
  function frameStory() {
    const offset = new T.Vector2();
    if (!selected || selected.craft) return { offset, available: 1 };
    const panel = canvas.parentElement.querySelector('.town-panel:not([hidden])').getBoundingClientRect();
    if (portrait()) {
      const top = canvas.parentElement.querySelector('.town-clock').getBoundingClientRect().bottom;
      offset.y = (height - panel.top - top) / 2;
      return { offset, available: Math.max(.28, (panel.top - top) / height) };
    }
    if (height <= 530 || panel.right > .35 * width) offset.x = -panel.right / 2;
    return { offset, available: 1 };
  }
  function resize() {
    const wasPortrait = height > width * 1.25;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = canvasDpr();
    renderer.setPixelRatio(Math.min(ratio, Math.sqrt(3200000 / (width * height))));
    renderer.setSize(width, height, false);
    // Orbiting and zooming both leave the target at the centre. Re-fit only
    // when the eye is also in its original position (e.g. phone rotation).
    const atHome = controls.target.equals(origin) && camera.position.distanceToSquared(homePosition) < 1e-8;
    homePosition.copy(origin).add(homeOffset());
    if (!selected && !flight && atHome) {
      camera.position.copy(homePosition);
      controls.update();
    }
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (flight && !selected) focus(null);
    else if (selected && wasPortrait !== portrait()) focus(selected);
    else if (flight) flight.endShift = frameStory().offset;
    else shiftFrame(frameStory().offset);
    requestDraw();
  }
  function focus(place) {
    selected = place;
    const { offset, available } = frameStory();
    highlight(null);
    const to = place ? new T.Vector3() : origin;
    const view = homeOffset();
    if (place?.craft) broadside(models.get(place), camera, to, view);
    else if (place) {
      to.set(place.x, 0, place.z);
      const isMonument = place === monument;
      const house = models.get(place);
      const top = house.geometry.boundingBox.max.y;
      const size = isMonument ? 28 : Math.max(8.15, 1.43 * top + 1.79);
      to.y = isMonument ? 9.7 : top * .46;
      let distance = size;
      const tangent = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
      if (portrait()) {
        const span = Math.max(2.15, house.geometry.boundingBox.max.x + .55);
        distance = Math.max(distance, (top + 1.5) / (2 * tangent * available) + .58, span / (camera.aspect * tangent) + .88);
      }
      if (isMonument) {
        view.set(.14, .13, 1);
        // Fit the 18-unit wingspan with room for the tips on narrow screens.
        distance = Math.max(distance, 10.2 / (camera.aspect * tangent));
        if (height < 530) to.y += 2.1;
      } else view.copy(approach(house, to, distance, houses, terraces));
      view.setLength(distance);
    }
    arrival.copy(to).add(view);
    flight = {
      path: flyover(lens.position, controls.target, view, to, rooftops),
      // The outer airship flies beyond the normal 25-unit pan limit.
      startCursor: controls.cursor.clone(), endCursor: place?.craft ? to : new T.Vector3(),
      startZoom: lens.zoom / camera.zoom,
      startShift: shift.clone(), endShift: offset, start: performance.now(),
    };
    requestDraw();
  }
  function highlight(place) {
    hovered = place;
    const { base, hover, selected: active } = effects.materials;
    for (const mesh of subjects) {
      const p = mesh.userData.place;
      mesh.material = p === hovered ? hover : p === selected && !p.craft ? active : base;
    }
    canvas.style.cursor = hovered ? 'pointer' : 'grab';
    requestDraw();
  }
  const ray = new T.Raycaster();
  function pick(x, y, meshes) {
    ray.setFromCamera({ x: x / width * 2 - 1, y: 1 - y / height * 2 }, lens);
    let object = ray.intersectObjects(meshes).find(hit => hit.object.isMesh)?.object;
    while (object && !object.userData.place) object = object.parent;
    return object?.userData.place;
  }
  function hit(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    const direct = pick(x, y, subjects);
    if (direct || event.pointerType !== 'touch' || controls.getDistance() < 40) return direct;
    // In the full harbour a finger can land between two shrouds. Try
    // the edge of the fingertip only when the centre missed every subject.
    return pick(x, y + 8, fleet) || pick(x, y - 8, fleet) || pick(x - 8, y, fleet) || pick(x + 8, y, fleet);
  }
  let down;
  controls.addEventListener('change', requestDraw);
  function interruptFlight() {
    if (flight) shiftFrame(flight.endShift);
    flight = null;
  }
  controls.addEventListener('start', () => { interruptFlight(); highlight(null); });
  canvas.addEventListener('pointerdown', e => {
    down = e.isPrimary && e.button === 0 ? e : null;
  }, { signal });
  canvas.addEventListener('pointermove', e => {
    if (down && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 5) down = null;
    if (e.pointerType === 'mouse' && !e.buttons && !flight) {
      const place = hit(e);
      if (place !== hovered) highlight(place);
    }
  }, { signal });
  canvas.addEventListener('pointerleave', () => highlight(null), { signal });
  canvas.addEventListener('pointercancel', () => { down = null; }, { signal });
  canvas.addEventListener('pointerup', e => {
    if (down?.pointerId === e.pointerId) select(hit(e));
    down = null;
  }, { signal });

  function command(action) {
    const step = Math.min(width, height) * .08;
    // OrbitControls pans the *map*. With a -Z view, dragging it left moves the camera +X.
    if (action === 'f') {
      const next = (fleet.indexOf(models.get(selected)) + 1) % fleet.length;
      select(fleet[next].userData.place);
      return true;
    }
    switch (action) {
      case 'ArrowRight': controls.pan(-step, 0); break;
      case 'ArrowLeft': controls.pan(step, 0); break;
      case 'ArrowUp': controls.pan(0, step); break;
      case 'ArrowDown': controls.pan(0, -step); break;
      case 'q': controls.rotateLeft(.23); break;
      case 'e': controls.rotateLeft(-.23); break;
      case '+': case '=': case '-': {
        const distance = controls.getDistance() * (action === '-' ? 1.25 : .8);
        camera.position.sub(controls.target).setLength(distance).add(controls.target);
        controls.update();
        break;
      }
      default: return false;
    }
    interruptFlight();
    requestDraw();
    return true;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  document.addEventListener('visibilitychange', requestDraw, { signal });
  reduced.addEventListener('change', () => {
    if (reduced.matches && !paused) changeTime('pause');
    else requestDraw();
  }, { signal });
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    controls.dispose();
    visibility.skyVolume.value.dispose();
    visibility.lampVolume.value.dispose();
    coast.coastMap.value.dispose();
    paving.dispose();
    const materials = new Set(Object.values(effects.materials));
    scene.traverse(o => {
      o.geometry?.dispose();
      if (o.material) materials.add(o.material);
      o.skeleton?.dispose();
    });
    for (const material of materials) material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  });
  resize();
  return { focus, command, requestDraw, changeTime };
}
