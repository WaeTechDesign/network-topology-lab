'use strict';

window.NTL = window.NTL || {};

/**
 * Interactive SVG Canvas Controller:
 * Pan, Zoom, Grid, Snap-to-Grid, Fit-All, Fullscreen, Device & Waypoint Dragging
 */
NTL.Canvas = (() => {
  const BASE_W = 860;
  const BASE_H = 500;
  const MIN_ZOOM = 0.35;
  const MAX_ZOOM = 2.5;
  const GRID_SIZE = 20;
  const BOUNDS = { minX: -400, maxX: 1800, minY: -300, maxY: 1200 };

  let drag = null;
  let rafPending = false;
  let suppressNextClick = false;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function snap(val, enabled) {
    if (!enabled) return Math.round(val);
    return Math.round(val / GRID_SIZE) * GRID_SIZE;
  }

  function getViewBox(canvasState) {
    const z = clamp(canvasState.zoom || 1, MIN_ZOOM, MAX_ZOOM);
    return {
      x: canvasState.panX || 0,
      y: canvasState.panY || 0,
      w: BASE_W / z,
      h: BASE_H / z
    };
  }

  function applyViewBox(svg, canvasState) {
    if (!svg) return;
    const vb = getViewBox(canvasState);
    svg.setAttribute('viewBox', `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`);
  }

  function clientToWorld(svg, canvasState, clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    const vb = getViewBox(canvasState);
    if (!rect.width || !rect.height) return { x: BASE_W / 2, y: BASE_H / 2 };
    return {
      x: vb.x + ((clientX - rect.left) / rect.width) * vb.w,
      y: vb.y + ((clientY - rect.top) / rect.height) * vb.h
    };
  }

  function zoomAt(svg, canvasState, nextZoom, clientX, clientY) {
    const oldZoom = canvasState.zoom || 1;
    const newZoom = clamp(Number(nextZoom.toFixed(2)), MIN_ZOOM, MAX_ZOOM);
    if (newZoom === oldZoom) return false;

    const worldPt = (clientX !== undefined && clientY !== undefined)
      ? clientToWorld(svg, canvasState, clientX, clientY)
      : {
          x: (canvasState.panX || 0) + (BASE_W / oldZoom) / 2,
          y: (canvasState.panY || 0) + (BASE_H / oldZoom) / 2
        };

    const oldVb = getViewBox(canvasState);
    const fracX = (worldPt.x - oldVb.x) / oldVb.w;
    const fracY = (worldPt.y - oldVb.y) / oldVb.h;

    canvasState.zoom = newZoom;
    const newW = BASE_W / newZoom;
    const newH = BASE_H / newZoom;
    canvasState.panX = worldPt.x - fracX * newW;
    canvasState.panY = worldPt.y - fracY * newH;

    applyViewBox(svg, canvasState);
    return true;
  }

  function resetView(svg, canvasState) {
    canvasState.zoom = 1;
    canvasState.panX = 0;
    canvasState.panY = 0;
    applyViewBox(svg, canvasState);
  }

  function fitAll(svg, canvasState, devices) {
    if (!devices || devices.length === 0) {
      resetView(svg, canvasState);
      return;
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    devices.forEach(d => {
      if (d.x < minX) minX = d.x;
      if (d.x > maxX) maxX = d.x;
      if (d.y < minY) minY = d.y;
      if (d.y > maxY) maxY = d.y;
    });

    const pad = 95;
    minX -= pad;
    maxX += pad;
    minY -= pad;
    maxY += pad;

    const boxW = Math.max(220, maxX - minX);
    const boxH = Math.max(160, maxY - minY);
    const zoomX = BASE_W / boxW;
    const zoomY = BASE_H / boxH;
    const z = clamp(Math.min(zoomX, zoomY), MIN_ZOOM, 1.4);

    canvasState.zoom = Number(z.toFixed(2));
    const viewW = BASE_W / canvasState.zoom;
    const viewH = BASE_H / canvasState.zoom;
    canvasState.panX = (minX + maxX) / 2 - viewW / 2;
    canvasState.panY = (minY + maxY) / 2 - viewH / 2;

    applyViewBox(svg, canvasState);
  }

  function updateDomDuringDeviceDrag(svg, state, movedIds) {
    const devMap = new Map(state.devices.map(d => [d.id, d]));

    movedIds.forEach(id => {
      const dev = devMap.get(id);
      const nodeEl = svg.querySelector(`[data-node="${id}"]`);
      if (dev && nodeEl) {
        nodeEl.setAttribute('transform', `translate(${dev.x} ${dev.y})`);
      }
    });

    // Update any connected cables efficiently
    state.links.forEach((link, idx) => {
      if (!movedIds.has(link.a) && !movedIds.has(link.b)) return;
      const a = devMap.get(link.a);
      const b = devMap.get(link.b);
      const pathEl = svg.querySelector(`[data-link="${idx}"]`);
      if (a && b && pathEl) {
        if (state.topology === 'Bus') {
          pathEl.setAttribute('d', `M ${a.x} ${a.y} L ${a.x} 210`);
        } else {
          pathEl.setAttribute('d', NTL.ConnectionManager.buildPathD(a, b, link.waypoints, state.canvas.curvedCables));
        }
      }
    });
  }

  function updateDomDuringWaypointDrag(svg, state, linkIndex, wpIndex) {
    const link = state.links[linkIndex];
    if (!link) return;
    const a = state.devices.find(d => d.id === link.a);
    const b = state.devices.find(d => d.id === link.b);
    const pathEl = svg.querySelector(`[data-link="${linkIndex}"]`);
    const wpEl = svg.querySelector(`[data-waypoint="${linkIndex}:${wpIndex}"]`);
    const wp = link.waypoints?.[wpIndex];
    if (a && b && pathEl) {
      pathEl.setAttribute('d', NTL.ConnectionManager.buildPathD(a, b, link.waypoints, state.canvas.curvedCables));
    }
    if (wp && wpEl) {
      wpEl.setAttribute('cx', wp.x);
      wpEl.setAttribute('cy', wp.y);
    }
  }

  function bindSvgInteractions(svg, state, callbacks) {
    // Wheel zoom
    svg.addEventListener('wheel', e => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      if (zoomAt(svg, state.canvas, (state.canvas.zoom || 1) + delta, e.clientX, e.clientY)) {
        callbacks.onViewChange();
      }
    }, { passive: false });

    // Mousedown: waypoint -> device -> empty canvas pan
    svg.addEventListener('mousedown', e => {
      if (e.button !== 0) return;

      const wpEl = e.target.closest('[data-waypoint]');
      if (wpEl) {
        e.stopPropagation();
        const [lIdx, wIdx] = wpEl.dataset.waypoint.split(':').map(Number);
        const startWorld = clientToWorld(svg, state.canvas, e.clientX, e.clientY);
        drag = { mode: 'waypoint', linkIndex: lIdx, wpIndex: wIdx, startWorld, moved: false };
        return;
      }

      const nodeEl = e.target.closest('[data-node]');
      if (nodeEl) {
        if (state.faultMode || state.connectMode) return;
        const id = Number(nodeEl.dataset.node);
        const startWorld = clientToWorld(svg, state.canvas, e.clientX, e.clientY);

        // Determine group of devices to move
        const moveIds = (state.selectedIds && state.selectedIds.has(id) && state.selectedIds.size > 1)
          ? new Set(state.selectedIds)
          : new Set([id]);

        const origPositions = new Map();
        state.devices.forEach(d => {
          if (moveIds.has(d.id)) {
            origPositions.set(d.id, { x: d.x, y: d.y });
          }
        });

        drag = {
          mode: 'device',
          nodeId: id,
          moveIds,
          origPositions,
          startWorld,
          moved: false
        };
        return;
      }

      // If clicking on a link, don't start pan
      if (e.target.closest('[data-link]')) return;

      // Empty space -> Pan
      drag = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: state.canvas.panX || 0,
        origPanY: state.canvas.panY || 0,
        moved: false
      };
      svg.classList.add('panning');
    });

    window.addEventListener('mousemove', e => {
      if (!drag) return;

      if (drag.mode === 'pan') {
        const rect = svg.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dxScreen = e.clientX - drag.startClientX;
        const dyScreen = e.clientY - drag.startClientY;
        if (Math.hypot(dxScreen, dyScreen) > 3) drag.moved = true;

        const vb = getViewBox(state.canvas);
        state.canvas.panX = drag.origPanX - (dxScreen / rect.width) * vb.w;
        state.canvas.panY = drag.origPanY - (dyScreen / rect.height) * vb.h;
        applyViewBox(svg, state.canvas);
        return;
      }

      if (drag.mode === 'device') {
        const currWorld = clientToWorld(svg, state.canvas, e.clientX, e.clientY);
        const dx = currWorld.x - drag.startWorld.x;
        const dy = currWorld.y - drag.startWorld.y;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        drag.moved = true;

        drag.origPositions.forEach((orig, id) => {
          const dev = state.devices.find(d => d.id === id);
          if (!dev) return;
          dev.x = clamp(snap(orig.x + dx, state.canvas.snapToGrid), BOUNDS.minX, BOUNDS.maxX);
          dev.y = clamp(snap(orig.y + dy, state.canvas.snapToGrid), BOUNDS.minY, BOUNDS.maxY);
          dev.customPos = true;
        });

        if (!rafPending) {
          rafPending = true;
          requestAnimationFrame(() => {
            rafPending = false;
            if (drag && drag.mode === 'device') {
              updateDomDuringDeviceDrag(svg, state, drag.moveIds);
            }
          });
        }
        return;
      }

      if (drag.mode === 'waypoint') {
        const currWorld = clientToWorld(svg, state.canvas, e.clientX, e.clientY);
        if (!drag.moved && Math.hypot(currWorld.x - drag.startWorld.x, currWorld.y - drag.startWorld.y) < 3) return;
        drag.moved = true;
        const link = state.links[drag.linkIndex];
        const wp = link?.waypoints?.[drag.wpIndex];
        if (wp) {
          wp.x = clamp(snap(currWorld.x, state.canvas.snapToGrid), BOUNDS.minX, BOUNDS.maxX);
          wp.y = clamp(snap(currWorld.y, state.canvas.snapToGrid), BOUNDS.minY, BOUNDS.maxY);
          if (!rafPending) {
            rafPending = true;
            requestAnimationFrame(() => {
              rafPending = false;
              if (drag && drag.mode === 'waypoint') {
                updateDomDuringWaypointDrag(svg, state, drag.linkIndex, drag.wpIndex);
              }
            });
          }
        }
      }
    });

    window.addEventListener('mouseup', () => {
      if (!drag) return;
      svg.classList.remove('panning');
      const finished = drag;
      drag = null;

      if (finished.moved) {
        suppressNextClick = true;
        setTimeout(() => { suppressNextClick = false; }, 30);
        callbacks.onDragEnd();
      }
    });
  }

  function shouldSuppressClick() {
    return suppressNextClick;
  }

  function toggleFullscreen(containerEl, onStateChange) {
    if (!containerEl) return;
    if (!document.fullscreenElement) {
      if (containerEl.requestFullscreen) {
        containerEl.requestFullscreen().catch(() => {});
      }
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    if (onStateChange) onStateChange();
  }

  return {
    getViewBox,
    applyViewBox,
    clientToWorld,
    zoomAt,
    resetView,
    fitAll,
    bindSvgInteractions,
    shouldSuppressClick,
    toggleFullscreen
  };
})();
