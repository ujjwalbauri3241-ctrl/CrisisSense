import { rotate } from './map.js';
export function bindCamera({ view, isPanning, syncCamera, expand, zoom }) {
  let drag = null;
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#map') || e.target.closest('button') || drag) return;
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    document.querySelector('#map').setPointerCapture(e.pointerId);
  });
  function moveCamera(dx, dy) {
    if (isPanning()) {
      view.panX += dx;
      view.panY += dy;
    } else rotate(view, dx, dy);
    syncCamera(Boolean(drag));
  }
  document.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    moveCamera(e.clientX - drag.x, e.clientY - drag.y);
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    document.addEventListener(name, (e) => {
      if (drag?.id !== e.pointerId) return;
      drag = null;
      syncCamera();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && document.body.classList.contains('mapping')) expand();
    if (e.target.id !== 'map') return;
    const delta = {
      ArrowUp: [0, -22],
      ArrowDown: [0, 22],
      ArrowLeft: [-22, 0],
      ArrowRight: [22, 0],
    };
    if (Object.hasOwn(delta, e.key)) {
      e.preventDefault();
      moveCamera(...delta[e.key]);
    }
    if (['+', '=', '-'].includes(e.key)) {
      e.preventDefault();
      zoom(e.key === '-' ? 'out' : 'in');
    }
  });
  return () => {
    drag = null;
  };
}
