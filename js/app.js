'use strict';

window.NTL = window.NTL || {};

/**
 * Main Application Controller & Centralized State Store (V3)
 */
NTL.App = (() => {
  const $ = id => document.getElementById(id);

  const state = {
    topology: 'Star',
    devices: [],
    links: [],
    faultMode: false,
    connectMode: false,
    connectDraft: null,
    selectedId: 0,
    selectedIds: new Set([0]),
    selectedLinkIndex: null,
    logs: [],
    logFilter: 'ALL',
    activePathIds: [],
    processingNodeId: null,
    canvas: {
      zoom: 1,
      panX: 0,
      panY: 0,
      showGrid: true,
      snapToGrid: false,
      curvedCables: false
    }
  };

  function esc(str) {
    return String(str).replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function addLog(level, msg) {
    state.logs.unshift({
      level,
      msg,
      time: new Date().toLocaleTimeString('id-ID')
    });
    if (state.logs.length > 150) {
      state.logs.length = 150;
    }
  }

  function setFeedback(elId, msg, isOk) {
    const el = $(elId);
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('feedback-ok', 'feedback-err');
    if (isOk === true) el.classList.add('feedback-ok');
    if (isOk === false) el.classList.add('feedback-err');
  }

  function resetCanvasView() {
    state.canvas.zoom = 1;
    state.canvas.panX = 0;
    state.canvas.panY = 0;
  }

  function switchTopology(type, shouldLog = true) {
    if (NTL.Simulation.isRunning()) NTL.Simulation.stopPing();
    exitConnectMode();

    if (type === 'Custom') {
      const savedCustom = NTL.Storage.loadFromLocal('Custom');
      if (savedCustom.ok) {
        applyLoadedState(savedCustom.data);
        if (shouldLog) addLog('INFO', `Custom Canvas dimuat (${state.devices.length} perangkat).`);
        return;
      }
    }

    const preset = NTL.Topology.createPreset(type);
    state.topology = preset.type;
    state.devices = preset.devices;
    state.links = preset.links;
    state.faultMode = false;
    state.selectedId = state.devices[0]?.id ?? null;
    state.selectedIds = state.selectedId !== null ? new Set([state.selectedId]) : new Set();
    state.selectedLinkIndex = null;
    state.activePathIds = [];
    state.processingNodeId = null;
    resetCanvasView();

    if (type === 'Custom') {
      $('devicePalettePanel').classList.remove('hidden');
    }

    NTL.Engine.computeDeviceStatuses(state.devices, state.links);
    if (shouldLog) {
      addLog('INFO', type === 'Custom'
        ? 'Custom Canvas kosong dibuka. Gunakan Device Palette untuk menambah perangkat.'
        : `Topologi ${type} dimuat (${state.devices.length} perangkat).`);
    }
    syncAll();
  }

  function applyLoadedState(data) {
    if (NTL.Simulation.isRunning()) NTL.Simulation.stopPing();
    exitConnectMode();
    state.topology = data.topology;
    state.faultMode = Boolean(data.faultMode);
    state.devices = data.devices.map(d => ({
      ...d,
      gateway: d.gateway || '',
      arpCache: d.arpCache || {},
      status: 'ONLINE',
      x: typeof d.x === 'number' ? d.x : 0,
      y: typeof d.y === 'number' ? d.y : 0,
      customPos: Boolean(d.customPos)
    }));
    state.links = data.links.map(l => ({
      id: l.id || '',
      a: l.a,
      b: l.b,
      portA: l.portA || '',
      portB: l.portB || '',
      type: l.type || 'straight',
      waypoints: Array.isArray(l.waypoints) ? l.waypoints.map(p => ({ x: p.x, y: p.y })) : [],
      cut: Boolean(l.cut)
    }));

    if (data.canvas) {
      state.canvas = {
        zoom: data.canvas.zoom ?? 1,
        panX: data.canvas.panX ?? 0,
        panY: data.canvas.panY ?? 0,
        showGrid: data.canvas.showGrid ?? true,
        snapToGrid: data.canvas.snapToGrid ?? false,
        curvedCables: data.canvas.curvedCables ?? false
      };
    } else {
      resetCanvasView();
    }

    state.selectedId = state.devices.some(d => d.id === data.selectedId)
      ? data.selectedId
      : (state.devices[0]?.id ?? null);
    state.selectedIds = state.selectedId !== null ? new Set([state.selectedId]) : new Set();
    state.selectedLinkIndex = null;
    state.activePathIds = [];
    state.processingNodeId = null;

    if (state.topology === 'Custom') {
      $('devicePalettePanel').classList.remove('hidden');
    }

    NTL.Topology.computePositions(state.topology, state.devices);
    NTL.Engine.computeDeviceStatuses(state.devices, state.links);
    syncAll();
  }

  function renderPalette() {
    const container = $('paletteCategories');
    if (!container) return;

    container.innerHTML = NTL.Palette.CATEGORIES.map(cat => `
      <div>
        <div class="palette-cat-title">${esc(cat.title)}</div>
        <div class="palette-grid">
          ${cat.types.map(t => {
            const spec = NTL.Palette.getSpec(t);
            return `
              <button class="palette-item" draggable="true" data-palette-type="${t}" title="Klik atau drag ${esc(spec.label)} ke canvas">
                <svg viewBox="-26 -22 52 44">${NTL.Palette.getIconSvg(t)}</svg>
                <span>${esc(spec.label)}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `).join('');

    container.querySelectorAll('[data-palette-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.paletteType;
        const vb = NTL.Canvas.getViewBox(state.canvas);
        const jitter = (state.devices.length % 5) * 26 - 50;
        const x = vb.x + vb.w / 2 + jitter;
        const y = vb.y + vb.h / 2 + ((state.devices.length % 3) * 24 - 24);
        const res = NTL.DeviceManager.addDevice(state, {
          type,
          x,
          y,
          connectToParent: false
        });
        if (res.ok) {
          addLog('INFO', res.message);
          syncAll();
        }
      });

      btn.addEventListener('dragstart', e => {
        e.dataTransfer.setData('text/plain', btn.dataset.paletteType);
      });
    });
  }

  function renderSvg() {
    const svg = $('networkSvg');
    NTL.Topology.computePositions(state.topology, state.devices);
    NTL.Canvas.applyViewBox(svg, state.canvas);

    const devMap = new Map(state.devices.map(d => [d.id, d]));
    const conflicts = NTL.IP.detectIpConflicts(state.devices);
    let markup = '';

    // Empty Custom Canvas prompt
    if (state.topology === 'Custom' && state.devices.length === 0) {
      markup += `
        <text x="430" y="235" text-anchor="middle" fill="#64748b" font-size="15" font-weight="600">Custom Canvas Kosong</text>
        <text x="430" y="260" text-anchor="middle" fill="#475569" font-size="12">Klik atau drag perangkat dari Device Palette di kiri ke area ini.</text>
      `;
    }

    // Topology-specific background annotations
    if (state.topology === 'Hybrid') {
      markup += `
        <rect x="35" y="195" width="330" height="250" rx="14" fill="rgba(56,189,248,0.04)" stroke="#253553" stroke-dasharray="6 4"/>
        <text x="200" y="216" text-anchor="middle" fill="#64748b" font-size="11" font-weight="700">STAR SEGMENT</text>
        <rect x="490" y="135" width="330" height="295" rx="14" fill="rgba(52,211,153,0.04)" stroke="#253553" stroke-dasharray="6 4"/>
        <text x="655" y="156" text-anchor="middle" fill="#64748b" font-size="11" font-weight="700">RING SEGMENT</text>
      `;
    } else if (state.topology === 'Bus') {
      markup += `
        <line x1="65" y1="210" x2="795" y2="210" stroke="#475569" stroke-width="8" stroke-linecap="round"/>
        <circle cx="65" cy="210" r="6" fill="#94a3b8"/>
        <circle cx="795" cy="210" r="6" fill="#94a3b8"/>
        <text x="430" y="192" text-anchor="middle" fill="#94a3b8" font-size="11" font-weight="700">SHARED BACKBONE CABLE (TERMINATED)</text>
      `;
    }

    // Links
    if (state.topology === 'Bus') {
      state.devices.forEach((d, idx) => {
        const dropLinkIdx = idx > 0 ? idx - 1 : 0;
        const isCut = state.links[dropLinkIdx]?.cut;
        const selClass = state.selectedLinkIndex === dropLinkIdx ? 'cable-selected' : '';
        markup += `<path d="M ${d.x} ${d.y} L ${d.x} 210" class="link cable-straight ${isCut ? 'cut' : ''} ${selClass}" data-link="${dropLinkIdx}"/>`;
      });
    } else {
      state.links.forEach((link, idx) => {
        const a = devMap.get(link.a);
        const b = devMap.get(link.b);
        if (!a || !b) return;
        const isOnActivePath =
          state.activePathIds.includes(a.id) &&
          state.activePathIds.includes(b.id) &&
          Math.abs(state.activePathIds.indexOf(a.id) - state.activePathIds.indexOf(b.id)) === 1;
        const cableClass = `cable-${link.type || 'straight'}`;
        const selClass = state.selectedLinkIndex === idx ? 'cable-selected' : '';
        const dPath = NTL.ConnectionManager.buildPathD(a, b, link.waypoints, state.canvas.curvedCables);
        markup += `<path d="${dPath}" class="link ${cableClass} ${link.cut ? 'cut' : ''} ${isOnActivePath ? 'active-path' : ''} ${selClass}" data-link="${idx}"/>`;
      });
    }

    // Waypoint handles for selected cable
    if (state.selectedLinkIndex !== null && state.links[state.selectedLinkIndex]) {
      const selLink = state.links[state.selectedLinkIndex];
      (selLink.waypoints || []).forEach((wp, wpIdx) => {
        markup += `<circle cx="${wp.x}" cy="${wp.y}" r="6" class="waypoint-handle" data-waypoint="${state.selectedLinkIndex}:${wpIdx}" title="Drag bend point (Double-click untuk hapus)"/>`;
      });
    }

    // Devices
    state.devices.forEach(d => {
      const statusColor =
        d.status === 'ONLINE' ? '#34d399' : (d.status === 'UNREACHABLE' ? '#f5b942' : '#f87171');
      const isSelected = state.selectedId === d.id || (state.selectedIds && state.selectedIds.has(d.id));
      const classes = [
        'device',
        d.powerOn ? '' : 'offline',
        d.status === 'UNREACHABLE' ? 'unreachable' : '',
        conflicts.has(d.id) ? 'conflict' : '',
        isSelected ? 'selected' : '',
        state.processingNodeId === d.id ? 'processing' : ''
      ].filter(Boolean).join(' ');

      markup += `
        <g class="${classes}" data-node="${d.id}" transform="translate(${d.x} ${d.y})" tabindex="0" role="button" aria-label="${esc(d.name)} (${d.status})">
          <circle class="shell" r="30" fill="#111a2e"/>
          <g color="#e8effc">${NTL.Palette.getIconSvg(d.type)}</g>
          <circle cx="22" cy="-22" r="6" fill="${statusColor}" stroke="#0b1120" stroke-width="2"/>
          <text y="46" font-weight="600">${esc(d.name)}</text>
          <text y="60" style="font-size:10px;fill:#8ea2c2" class="mono">${esc(d.ip || 'No IP')}</text>
        </g>
      `;
    });

    markup += '<g id="packetLayer"></g>';
    svg.innerHTML = markup;

    svg.classList.toggle('connect-mode', state.connectMode);

    // Node click & keyboard events
    svg.querySelectorAll('[data-node]').forEach(el => {
      const handleActivate = e => {
        if (NTL.Canvas.shouldSuppressClick()) return;
        const id = Number(el.dataset.node);

        if (state.connectMode) {
          handleDeviceClickInConnectMode(id);
          return;
        }
        if (state.faultMode) {
          const res = NTL.DeviceManager.togglePower(state, id);
          if (res.ok) addLog('WARNING', res.message);
          syncAll();
          return;
        }

        state.selectedLinkIndex = null;
        if (e && e.shiftKey) {
          if (state.selectedIds.has(id) && state.selectedIds.size > 1) {
            state.selectedIds.delete(id);
          } else {
            state.selectedIds.add(id);
          }
          state.selectedId = id;
        } else {
          state.selectedId = id;
          state.selectedIds = new Set([id]);
        }
        syncAll(false);
      };

      el.addEventListener('click', handleActivate);
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleActivate(e);
        }
      });
    });

    // Link click & double-click (add waypoint)
    svg.querySelectorAll('[data-link]').forEach(el => {
      el.addEventListener('click', e => {
        e.stopPropagation();
        const idx = Number(el.dataset.link);
        if (state.faultMode) {
          const res = NTL.DeviceManager.toggleLink(state, idx);
          if (res.ok) addLog('WARNING', res.message);
          syncAll();
          return;
        }
        state.selectedLinkIndex = idx;
        syncAll(false);
      });

      el.addEventListener('dblclick', e => {
        e.stopPropagation();
        if (state.topology === 'Bus') return;
        const idx = Number(el.dataset.link);
        const pt = NTL.Canvas.clientToWorld(svg, state.canvas, e.clientX, e.clientY);
        if (NTL.ConnectionManager.addWaypoint(state, idx, pt.x, pt.y)) {
          state.selectedLinkIndex = idx;
          syncAll();
        }
      });
    });

    // Waypoint double-click to remove
    svg.querySelectorAll('[data-waypoint]').forEach(el => {
      el.addEventListener('dblclick', e => {
        e.stopPropagation();
        const [lIdx, wIdx] = el.dataset.waypoint.split(':').map(Number);
        if (NTL.ConnectionManager.removeWaypoint(state, lIdx, wIdx)) {
          syncAll();
        }
      });
    });
  }

  function handleDeviceClickInConnectMode(deviceId) {
    const dev = state.devices.find(d => d.id === deviceId);
    if (!dev) return;

    const cableType = $('cableTypeSelect').value;
    if (!state.connectDraft) {
      openPortModal(dev, 'Pilih Port Sumber', chosenPort => {
        state.connectDraft = { srcId: dev.id, srcPort: chosenPort, type: cableType };
        $('connectBannerText').textContent = `Sumber: ${dev.name} (${chosenPort}) — Sekarang klik perangkat tujuan.`;
      });
    } else {
      if (state.connectDraft.srcId === dev.id) {
        addLog('WARNING', 'Tidak dapat menghubungkan perangkat ke dirinya sendiri.');
        renderLogs();
        return;
      }
      openPortModal(dev, 'Pilih Port Tujuan', chosenPort => {
        const res = NTL.ConnectionManager.createConnection(state, {
          a: state.connectDraft.srcId,
          b: dev.id,
          portA: state.connectDraft.srcPort,
          portB: chosenPort,
          type: $('cableTypeSelect').value
        });
        if (res.ok) {
          addLog('NETWORK', res.message);
          exitConnectMode();
          state.selectedLinkIndex = res.linkIndex;
          syncAll();
        } else {
          addLog('ERROR', res.message);
          renderLogs();
        }
      });
    }
  }

  function openPortModal(device, title, onPick) {
    const ports = NTL.ConnectionManager.getDevicePortsStatus(device, state.links, state.devices);
    $('portModalTitle').textContent = `${title} — ${device.name}`;
    $('portModalDesc').textContent = `Pilih interface yang tersedia pada ${device.name} (${device.type.toUpperCase()}):`;
    $('portModalList').innerHTML = ports.map(p => `
      <button class="port-item" data-pick-port="${esc(p.name)}" ${p.free ? '' : 'disabled'}>
        <span class="mono"><strong>${esc(p.name)}</strong></span>
        <span class="small ${p.free ? 'text-green' : 'muted'}">${p.free ? 'Available' : `Used → ${esc(p.peerName)}`}</span>
      </button>
    `).join('');

    $('portPickerModal').classList.remove('hidden');
    $('portModalList').querySelectorAll('[data-pick-port]').forEach(btn => {
      btn.addEventListener('click', () => {
        $('portPickerModal').classList.add('hidden');
        onPick(btn.dataset.pickPort);
      });
    });
  }

  function exitConnectMode() {
    state.connectMode = false;
    state.connectDraft = null;
    $('connectBanner')?.classList.add('hidden');
    $('createConnBtn')?.classList.remove('active');
    $('portPickerModal')?.classList.add('hidden');
  }

  function renderConnectionInfoBar() {
    const box = $('connectionInfoBox');
    if (state.selectedLinkIndex === null || !state.links[state.selectedLinkIndex]) {
      box.classList.add('hidden');
      return;
    }
    const link = state.links[state.selectedLinkIndex];
    const a = state.devices.find(d => d.id === link.a);
    const b = state.devices.find(d => d.id === link.b);
    const meta = NTL.ConnectionManager.getCableMeta(link.type);
    const statusText = NTL.ConnectionManager.getLinkStatus(link, state.devices);
    const wpCount = (link.waypoints || []).length;

    $('connectionInfoText').innerHTML = `
      <strong>Kabel:</strong> ${esc(a ? a.name : link.a)} <span class="mono small">(${esc(link.portA || 'Port')})</span>
      ↔ ${esc(b ? b.name : link.b)} <span class="mono small">(${esc(link.portB || 'Port')})</span>
      • <strong>Tipe:</strong> ${esc(meta.label)}
      • <strong>Status:</strong> <span class="${statusText === 'UP' ? 'text-green' : 'text-red'}">${statusText}</span>
      • <span class="muted small">Bend points: ${wpCount}</span>
    `;
    $('addBendPointBtn').disabled = state.topology === 'Bus';
    box.classList.remove('hidden');
  }

  function renderCanvasBar() {
    $('zoomPercentLabel').textContent = `${Math.round((state.canvas.zoom || 1) * 100)}%`;
    $('gridToggle').checked = Boolean(state.canvas.showGrid);
    $('snapToggle').checked = Boolean(state.canvas.snapToGrid);
    $('curvedToggle').checked = Boolean(state.canvas.curvedCables);
    $('diagramWrap').classList.toggle('grid-on', Boolean(state.canvas.showGrid));
    $('resetPosBtn').disabled = state.topology === 'Custom';
  }

  function fillDeviceSelect(selectId, devices, preferredId, includeEmpty = false) {
    const el = $(selectId);
    if (!el) return;
    const prev = el.value;
    let opts = includeEmpty ? '<option value="">— Tidak dihubungkan otomatis —</option>' : '';
    opts += devices.map(d => `<option value="${d.id}">${esc(d.name)} (${esc(d.ip || 'No IP')})</option>`).join('');
    el.innerHTML = opts;

    if (devices.some(d => String(d.id) === prev)) {
      el.value = prev;
    } else if (preferredId !== null && devices.some(d => d.id === preferredId)) {
      el.value = String(preferredId);
    } else if (!includeEmpty && devices[0]) {
      el.value = String(devices[0].id);
    }
  }

  function renderSidebarNav() {
    document.querySelectorAll('[data-top]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.top === state.topology);
    });
  }

  function renderHeaderAndStats() {
    const summary = NTL.Engine.computeNetworkSummary(state.devices, state.links, state.topology);
    const topMeta = NTL.Topology.INFO[state.topology];

    $('activeTopologyTitle').textContent = topMeta ? topMeta.title : state.topology;
    $('topDescription').textContent = topMeta ? topMeta.desc : '';
    $('headerOnlineCount').textContent = `${summary.onlineDevices}/${summary.totalDevices} Online`;

    const modeTag = $('modeTag');
    modeTag.textContent = state.faultMode ? 'FAULT MODE' : 'NORMAL MODE';
    modeTag.className = `status-pill ${state.faultMode ? 'pill-fault' : 'pill-normal'}`;

    const simTag = $('simStatusTag');
    const isSim = NTL.Simulation.isRunning();
    simTag.textContent = isSim ? 'SIM: RUNNING' : 'SIM: IDLE';
    simTag.className = `status-pill ${isSim ? 'pill-running' : 'pill-idle'}`;

    $('faultBtn').textContent = `⚡ Fault Mode: ${state.faultMode ? 'ON' : 'OFF'}`;
    $('faultBtn').classList.toggle('active', state.faultMode);

    $('totalStat').textContent = summary.totalDevices;
    $('upStat').textContent = summary.onlineDevices;
    $('downStat').textContent = summary.offlineDevices;
    $('linkStat').textContent = summary.activeLinks;
    $('cutLinkSub').textContent = `${summary.cutLinks} link terputus`;
    $('deviceCountBadge').textContent = `${summary.totalDevices} devices`;

    $('pingBtn').disabled = isSim || state.devices.length < 2;
    $('stopPingBtn').disabled = !isSim;
  }

  function renderDeviceManagement() {
    const conflicts = NTL.IP.detectIpConflicts(state.devices);

    $('inventory').innerHTML = state.devices.length
      ? state.devices.map(d => {
          const colorClass =
            d.status === 'ONLINE' ? 'text-green' : (d.status === 'UNREACHABLE' ? 'text-amber' : 'text-red');
          const conflictTag = conflicts.has(d.id) ? ' • CONFLICT' : '';
          return `
            <button data-select="${d.id}" class="inventory-item ${state.selectedId === d.id ? 'selected' : ''}" role="option" aria-selected="${state.selectedId === d.id}">
              <span>
                <span class="inventory-name">${esc(d.name)} <small class="muted">(${d.type.toUpperCase()})</small></span>
                <span class="inventory-meta mono">${esc(d.ip || 'No IP')} / ${d.subnetMask}</span>
              </span>
              <span class="status-badge ${colorClass}">● ${d.status}${conflictTag}</span>
            </button>
          `;
        }).join('')
      : '<div class="muted small">Belum ada perangkat. Gunakan Device Palette atau Add Device.</div>';

    $('inventory').querySelectorAll('[data-select]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedId = Number(btn.dataset.select);
        state.selectedIds = new Set([state.selectedId]);
        syncAll(false);
      });
    });

    fillDeviceSelect('newDevParent', state.devices, state.selectedId, state.topology === 'Custom');

    const sel = state.devices.find(d => d.id === state.selectedId);
    if (!sel) {
      $('deviceInfo').className = 'device-info empty-state';
      $('deviceInfo').textContent = 'Pilih perangkat pada canvas atau Device Inventory.';
      $('deviceControlsBox').classList.add('hidden');
      return;
    }

    const statusColor =
      sel.status === 'ONLINE' ? 'text-green' : (sel.status === 'UNREACHABLE' ? 'text-amber' : 'text-red');

    $('deviceInfo').className = 'device-info';
    $('deviceInfo').innerHTML = `
      <div class="device-info-head">
        <strong>${esc(sel.name)} <span class="muted small">(ID #${sel.id})</span></strong>
        <span class="status-badge ${statusColor}">● ${sel.status}</span>
      </div>
      <div class="device-info-grid">
        <div><span>Device Type</span><b>${esc(NTL.Palette.getSpec(sel.type).label)}</b></div>
        <div><span>IPv4 Address</span><b class="mono">${esc(sel.ip || 'Unassigned')}</b></div>
        <div><span>Subnet Mask</span><b class="mono">${esc(sel.subnetMask)}</b></div>
        <div><span>Default Gateway</span><b class="mono">${esc(sel.gateway || '—')}</b></div>
        <div><span>MAC Address</span><b class="mono">${esc(sel.mac)}</b></div>
        <div><span>Power State</span><b>${sel.powerOn ? 'ON' : 'OFF'}</b></div>
      </div>
    `;

    $('deviceControlsBox').classList.remove('hidden');
    $('editDevName').value = sel.name;
    $('editDevMac').value = sel.mac;
    $('togglePowerBtn').textContent = sel.powerOn ? '⏻ Power Off' : '⏻ Power On';

    // Interfaces / Ports table
    const ports = NTL.ConnectionManager.getDevicePortsStatus(sel, state.links, state.devices);
    $('devicePortsList').innerHTML = ports.map(p => `
      <div class="arp-row mono">
        <span><strong>${esc(p.name)}</strong> (${esc(p.status)})</span>
        <span>${p.free ? 'Unplugged' : `${esc(p.peerName)} • ${esc(p.cableType)}`}</span>
      </div>
    `).join('');

    // ARP Cache Table
    const arpEntries = Object.entries(sel.arpCache || {});
    $('arpCacheList').innerHTML = arpEntries.length
      ? arpEntries.map(([ip, entry]) => `
          <div class="arp-row mono">
            <span>${esc(ip)} (${esc(entry.device || '')})</span>
            <span>${esc(entry.mac)}</span>
          </div>
        `).join('')
      : '<div class="muted">ARP cache kosong.</div>';
  }

  function renderIpAndPingPanels() {
    fillDeviceSelect('ipDevice', state.devices, state.selectedId);
    const ipDev = state.devices.find(d => d.id === Number($('ipDevice').value)) || state.devices[0];
    if (ipDev) {
      $('ipInput').value = ipDev.ip || '';
      $('maskInput').value = ipDev.subnetMask || '255.255.255.0';
      $('gatewayInput').value = ipDev.gateway || '';
    } else {
      $('ipInput').value = '';
      $('maskInput').value = '255.255.255.0';
      $('gatewayInput').value = '';
    }

    $('batchDeviceChecklist').innerHTML = state.devices.map(d => `
      <label class="batch-check-item">
        <input type="checkbox" value="${d.id}" checked>
        <span>${esc(d.name)}</span>
      </label>
    `).join('');

    fillDeviceSelect('pingSource', state.devices, state.devices[0]?.id ?? null);
    const defaultDst = state.devices[2]?.id ?? state.devices[1]?.id ?? state.devices[0]?.id ?? null;
    fillDeviceSelect('pingDest', state.devices, defaultDst);
  }

  function renderLogs() {
    const filter = state.logFilter;
    const filtered = filter === 'ALL'
      ? state.logs
      : state.logs.filter(l => l.level === filter);

    $('logs').innerHTML = filtered.length
      ? filtered.map(l => `
          <div class="log-row">
            <span class="log-time">${l.time}</span>
            <span class="log-level level-${l.level}">[${l.level}]</span>
            <span>${esc(l.msg)}</span>
          </div>
        `).join('')
      : '<div class="empty-log">Tidak ada log pada kategori ini.</div>';
  }

  function renderNetworkAndTopologyInfo() {
    const s = NTL.Engine.computeNetworkSummary(state.devices, state.links, state.topology);
    const netCards = [
      ['Network Type', s.networkType],
      ['Network Address', s.networkAddress],
      ['Broadcast Address', s.broadcastAddress],
      ['Subnet Mask', s.subnetMask],
      ['Total / Online / Offline', `${s.totalDevices} / ${s.onlineDevices} / ${s.offlineDevices}`],
      ['Active / Cut Links', `${s.activeLinks} / ${s.cutLinks}`]
    ];

    $('networkInfoGrid').innerHTML = netCards.map(([label, val]) => `
      <div class="netinfo-card">
        <span>${label}</span>
        <strong class="mono">${esc(val)}</strong>
      </div>
    `).join('');

    const d = NTL.Topology.INFO[state.topology];
    if (!d) return;
    const fields = [
      ['Penjelasan Topologi', d.explain],
      ['Struktur Jaringan', d.structure],
      ['Cara Kerja / Aliran Data', d.flow],
      ['Kelebihan', d.pros],
      ['Kekurangan', d.cons],
      ['Contoh Penggunaan Nyata', d.example],
      ['Dampak Gangguan', d.fault],
      ['Rekomendasi Penggunaan', d.advice]
    ];

    $('topInfo').innerHTML = fields.map(([title, body], idx) => `
      <article class="info-card">
        <h3><span class="info-number">${idx + 1}</span>${title}</h3>
        <p>${esc(body)}</p>
      </article>
    `).join('');
  }

  function syncAll(autoSave = true) {
    NTL.Engine.computeDeviceStatuses(state.devices, state.links);
    renderSidebarNav();
    renderHeaderAndStats();
    renderCanvasBar();
    renderSvg();
    renderConnectionInfoBar();
    renderDeviceManagement();
    renderIpAndPingPanels();
    renderLogs();
    renderNetworkAndTopologyInfo();
    if (autoSave) {
      NTL.Storage.saveToLocal(state);
    }
  }

  function bindEvents() {
    // Mobile & Desktop Sidebar
    $('openSidebarBtn').addEventListener('click', () => $('sidebar').classList.add('open'));
    $('closeSidebarBtn').addEventListener('click', () => $('sidebar').classList.remove('open'));
    $('collapseSidebarBtn').addEventListener('click', () => $('nocLayout').classList.toggle('sidebar-collapsed'));

    // Collapse Properties Panel
    $('collapsePropsBtn').addEventListener('click', () => {
      const body = $('propsPanelBody');
      const hidden = body.classList.toggle('hidden');
      $('collapsePropsBtn').textContent = hidden ? '▸' : '▾';
    });

    // Topology / Custom Canvas switch
    document.querySelectorAll('[data-top]').forEach(btn => {
      btn.addEventListener('click', () => {
        $('sidebar').classList.remove('open');
        switchTopology(btn.dataset.top);
      });
    });

    // Palette toggle & drag-drop onto SVG
    $('togglePaletteBtn').addEventListener('click', () => {
      $('devicePalettePanel').classList.toggle('hidden');
    });

    const svgEl = $('networkSvg');
    svgEl.addEventListener('dragover', e => e.preventDefault());
    svgEl.addEventListener('drop', e => {
      e.preventDefault();
      const type = e.dataTransfer.getData('text/plain');
      if (!type || !NTL.Palette.CATALOG[type]) return;
      const pt = NTL.Canvas.clientToWorld(svgEl, state.canvas, e.clientX, e.clientY);
      const res = NTL.DeviceManager.addDevice(state, {
        type,
        x: pt.x,
        y: pt.y,
        connectToParent: false
      });
      if (res.ok) {
        addLog('INFO', res.message);
        syncAll();
      }
    });

    // Bind SVG Pan, Zoom, Device Drag & Waypoint Drag
    NTL.Canvas.bindSvgInteractions(svgEl, state, {
      onViewChange: () => {
        renderCanvasBar();
        NTL.Storage.saveToLocal(state);
      },
      onDragEnd: () => {
        renderCanvasBar();
        NTL.Storage.saveToLocal(state);
      }
    });

    // Canvas Navigation Controls
    $('zoomInBtn').addEventListener('click', () => {
      if (NTL.Canvas.zoomAt(svgEl, state.canvas, (state.canvas.zoom || 1) + 0.15)) {
        renderCanvasBar();
        NTL.Storage.saveToLocal(state);
      }
    });
    $('zoomOutBtn').addEventListener('click', () => {
      if (NTL.Canvas.zoomAt(svgEl, state.canvas, (state.canvas.zoom || 1) - 0.15)) {
        renderCanvasBar();
        NTL.Storage.saveToLocal(state);
      }
    });
    $('resetZoomBtn').addEventListener('click', () => {
      NTL.Canvas.resetView(svgEl, state.canvas);
      renderCanvasBar();
      NTL.Storage.saveToLocal(state);
    });
    $('fitAllBtn').addEventListener('click', () => {
      NTL.Canvas.fitAll(svgEl, state.canvas, state.devices);
      renderCanvasBar();
      NTL.Storage.saveToLocal(state);
    });
    $('resetPosBtn').addEventListener('click', () => {
      const res = NTL.DeviceManager.resetPositions(state);
      if (res.ok) {
        addLog('INFO', res.message);
        syncAll();
      }
    });
    $('gridToggle').addEventListener('change', () => {
      state.canvas.showGrid = $('gridToggle').checked;
      renderCanvasBar();
      NTL.Storage.saveToLocal(state);
    });
    $('snapToggle').addEventListener('change', () => {
      state.canvas.snapToGrid = $('snapToggle').checked;
      NTL.Storage.saveToLocal(state);
    });
    $('curvedToggle').addEventListener('change', () => {
      state.canvas.curvedCables = $('curvedToggle').checked;
      syncAll();
    });

    // Fullscreen API
    $('fullscreenBtn').addEventListener('click', () => {
      NTL.Canvas.toggleFullscreen($('workspaceContainer'));
    });
    document.addEventListener('fullscreenchange', () => {
      const isFs = Boolean(document.fullscreenElement);
      $('fullscreenBtn').textContent = isFs ? '✕ Exit Fullscreen' : '⛶ Fullscreen';
    });

    // Create Connection Mode
    $('createConnBtn').addEventListener('click', () => {
      if (state.connectMode) {
        exitConnectMode();
        renderSvg();
        return;
      }
      state.faultMode = false;
      state.connectMode = true;
      state.connectDraft = null;
      $('createConnBtn').classList.add('active');
      $('connectBannerText').textContent = 'Mode Koneksi aktif: Klik perangkat sumber pada canvas.';
      $('connectBanner').classList.remove('hidden');
      renderHeaderAndStats();
      renderSvg();
    });
    $('cancelConnectBtn').addEventListener('click', () => {
      exitConnectMode();
      renderSvg();
    });
    $('closePortModalBtn').addEventListener('click', () => {
      $('portPickerModal').classList.add('hidden');
    });

    // Selected Connection Controls
    $('addBendPointBtn').addEventListener('click', () => {
      if (state.selectedLinkIndex === null) return;
      const link = state.links[state.selectedLinkIndex];
      const a = state.devices.find(d => d.id === link.a);
      const b = state.devices.find(d => d.id === link.b);
      if (!a || !b) return;
      NTL.ConnectionManager.addWaypoint(state, state.selectedLinkIndex, (a.x + b.x) / 2, (a.y + b.y) / 2 - 25);
      syncAll();
    });
    $('toggleCutLinkBtn').addEventListener('click', () => {
      if (state.selectedLinkIndex === null) return;
      const res = NTL.DeviceManager.toggleLink(state, state.selectedLinkIndex);
      if (res.ok) addLog('WARNING', res.message);
      syncAll();
    });
    $('deleteLinkBtn').addEventListener('click', () => {
      if (state.selectedLinkIndex === null) return;
      const res = NTL.ConnectionManager.removeConnection(state, state.selectedLinkIndex);
      if (res.ok) {
        state.selectedLinkIndex = null;
        addLog('WARNING', res.message);
        syncAll();
      }
    });

    // Fault mode & Restore
    $('faultBtn').addEventListener('click', () => {
      exitConnectMode();
      state.faultMode = !state.faultMode;
      addLog('INFO', `Fault Mode ${state.faultMode ? 'diaktifkan' : 'dinonaktifkan'}.`);
      syncAll();
    });
    $('restoreBtn').addEventListener('click', () => {
      const res = NTL.DeviceManager.restoreAll(state);
      addLog('INFO', res.message);
      syncAll();
    });

    // Add device form
    $('toggleAddDeviceBtn').addEventListener('click', () => {
      $('addDeviceBox').classList.toggle('hidden');
      $('section-devices').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    $('cancelAddDeviceBtn').addEventListener('click', () => {
      $('addDeviceBox').classList.add('hidden');
    });
    $('confirmAddDeviceBtn').addEventListener('click', () => {
      const vb = NTL.Canvas.getViewBox(state.canvas);
      const res = NTL.DeviceManager.addDevice(state, {
        type: $('newDevType').value,
        name: $('newDevName').value,
        ip: $('newDevIp').value,
        parentId: $('newDevParent').value,
        x: vb.x + vb.w / 2 + ((state.devices.length % 4) * 30 - 45),
        y: vb.y + vb.h / 2 + ((state.devices.length % 3) * 25 - 25),
        connectToParent: $('newDevParent').value !== ''
      });
      setFeedback('addDeviceFeedback', res.message, res.ok);
      if (res.ok) {
        $('newDevName').value = '';
        $('newDevIp').value = '';
        addLog('INFO', res.message);
        syncAll();
      }
    });

    // Device controls
    $('renameDevBtn').addEventListener('click', () => {
      const res = NTL.DeviceManager.renameDevice(state, state.selectedId, $('editDevName').value);
      setFeedback('deviceActionFeedback', res.message, res.ok);
      if (res.ok) {
        addLog('INFO', res.message);
        syncAll();
      }
    });
    $('saveMacBtn').addEventListener('click', () => {
      const res = NTL.DeviceManager.updateMac(state, state.selectedId, $('editDevMac').value);
      setFeedback('deviceActionFeedback', res.message, res.ok);
      if (res.ok) {
        addLog('INFO', res.message);
        syncAll();
      }
    });
    $('togglePowerBtn').addEventListener('click', () => {
      const res = NTL.DeviceManager.togglePower(state, state.selectedId);
      setFeedback('deviceActionFeedback', res.message, res.ok);
      if (res.ok) {
        addLog('WARNING', res.message);
        syncAll();
      }
    });
    $('clearArpBtn').addEventListener('click', () => {
      const dev = state.devices.find(d => d.id === state.selectedId);
      if (!dev) return;
      dev.arpCache = {};
      addLog('ARP', `ARP cache pada ${dev.name} dibersihkan.`);
      setFeedback('deviceActionFeedback', `ARP cache ${dev.name} dibersihkan.`, true);
      syncAll();
    });
    $('deleteDevBtn').addEventListener('click', () => {
      const res = NTL.DeviceManager.removeDevice(state, state.selectedId);
      setFeedback('deviceActionFeedback', res.message, res.ok);
      if (res.ok) {
        addLog('WARNING', res.message);
        syncAll();
      }
    });

    // IP Config
    $('ipDevice').addEventListener('change', () => {
      state.selectedId = Number($('ipDevice').value);
      state.selectedIds = new Set([state.selectedId]);
      syncAll(false);
    });
    $('saveIp').addEventListener('click', () => {
      const id = Number($('ipDevice').value);
      const res = NTL.DeviceManager.updateIpConfig(
        state,
        id,
        $('ipInput').value,
        $('maskInput').value,
        $('gatewayInput').value
      );
      setFeedback('ipFeedback', res.message, res.ok);
      if (res.ok) {
        addLog('INFO', res.message);
        syncAll();
      } else {
        addLog('ERROR', res.message);
        renderLogs();
      }
    });

    // Batch Change IP
    $('batchTargetMode').addEventListener('change', () => {
      $('batchDeviceChecklist').classList.toggle('hidden', $('batchTargetMode').value !== 'selected');
    });
    $('batchIpBtn').addEventListener('click', () => {
      const mode = $('batchTargetMode').value;
      const selectedIds = Array.from(
        $('batchDeviceChecklist').querySelectorAll('input[type="checkbox"]:checked')
      ).map(cb => Number(cb.value));

      const res = NTL.IP.applyBatchIp(state.devices, {
        prefix: $('batchNetwork').value,
        mask: $('batchMask').value,
        startHost: $('batchStartHost').value,
        gateway: $('batchGateway').value,
        mode,
        selectedIds
      });

      setFeedback('batchFeedback', res.message, res.ok);
      if (res.ok) {
        res.changes.forEach(c => addLog('INFO', `Batch IP ${c.name}: ${c.oldIp} → ${c.newIp}`));
        syncAll();
      } else {
        addLog('ERROR', `Batch IP gagal: ${res.message}`);
        renderLogs();
      }
    });

    // Ping Simulation
    $('pingBtn').addEventListener('click', () => {
      const srcId = Number($('pingSource').value);
      const dstId = Number($('pingDest').value);

      NTL.Simulation.runPing(state, srcId, dstId, {
        onLog: (level, msg) => {
          addLog(level, msg);
          renderLogs();
        },
        onProgress: html => {
          $('pingResult').innerHTML = html;
        },
        onStateChange: () => {
          renderHeaderAndStats();
          renderDeviceManagement();
          NTL.Storage.saveToLocal(state);
        },
        getSvgElement: () => $('networkSvg'),
        onHighlightNodes: (pathIds, processingId) => {
          state.activePathIds = pathIds;
          state.processingNodeId = processingId;
          $('networkSvg').querySelectorAll('[data-node]').forEach(el => {
            el.classList.toggle('processing', Number(el.dataset.node) === processingId);
          });
        }
      });
    });
    $('stopPingBtn').addEventListener('click', () => NTL.Simulation.stopPing());
    $('clearPing').addEventListener('click', () => {
      $('pingResult').textContent = 'Belum ada pengujian ping.';
    });

    // Logs
    $('logFilter').addEventListener('change', () => {
      state.logFilter = $('logFilter').value;
      renderLogs();
    });
    $('clearLog').addEventListener('click', () => {
      state.logs = [];
      renderLogs();
    });

    // Storage
    $('saveConfigBtn').addEventListener('click', () => {
      const res = NTL.Storage.saveToLocal(state);
      setFeedback('storageFeedback', res.message, res.ok);
      addLog('INFO', res.message);
      renderLogs();
    });
    $('loadConfigBtn').addEventListener('click', () => {
      const res = NTL.Storage.loadFromLocal(state.topology);
      setFeedback('storageFeedback', res.message, res.ok);
      if (res.ok) {
        applyLoadedState(res.data);
        addLog('INFO', res.message);
        renderLogs();
      }
    });
    $('resetSimBtn').addEventListener('click', () => {
      NTL.Storage.clearLocal(state.topology);
      state.logs = [];
      switchTopology(state.topology, false);
      addLog('INFO', `Workspace ${state.topology} di-reset.`);
      setFeedback('storageFeedback', 'Workspace di-reset.', true);
      syncAll();
    });
    $('exportJsonBtn').addEventListener('click', () => {
      const res = NTL.Storage.exportJson(state);
      setFeedback('storageFeedback', res.message, res.ok);
      addLog('INFO', res.message);
      renderLogs();
    });
    $('importJsonInput').addEventListener('change', e => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = NTL.Storage.parseImportedJson(String(reader.result || ''));
        if (!res.ok) {
          setFeedback('storageFeedback', res.message, false);
          addLog('ERROR', `Import JSON gagal: ${res.message}`);
          renderLogs();
        } else {
          applyLoadedState(res.data);
          addLog('INFO', `Workspace diimpor dari ${file.name} (${res.data.topology}).`);
          setFeedback('storageFeedback', 'Import JSON berhasil.', true);
          syncAll();
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
  }

  function init() {
    renderPalette();
    bindEvents();
    const saved = NTL.Storage.loadFromLocal('Star');
    if (saved.ok) {
      applyLoadedState(saved.data);
      addLog('INFO', `Workspace tersimpan dimuat (${saved.data.topology}).`);
      renderLogs();
    } else {
      switchTopology('Star');
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  return { state };
})();
