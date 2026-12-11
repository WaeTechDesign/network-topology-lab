'use strict';

window.NTL = window.NTL || {};

/**
 * Main Application Controller & Centralized State Store
 */
NTL.App = (() => {
  const $ = id => document.getElementById(id);

  const state = {
    topology: 'Star',
    devices: [],
    links: [],
    faultMode: false,
    selectedId: 0,
    logs: [],
    logFilter: 'ALL',
    activePathIds: [],
    processingNodeId: null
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

  function loadTopologyPreset(type, shouldLog = true) {
    if (NTL.Simulation.isRunning()) NTL.Simulation.stopPing();
    const preset = NTL.Topology.createPreset(type);
    state.topology = preset.type;
    state.devices = preset.devices;
    state.links = preset.links;
    state.faultMode = false;
    state.selectedId = state.devices[0]?.id ?? 0;
    state.activePathIds = [];
    state.processingNodeId = null;

    NTL.Engine.computeDeviceStatuses(state.devices, state.links);
    if (shouldLog) {
      addLog('INFO', `Topologi ${type} dimuat (${state.devices.length} perangkat).`);
    }
    syncAll();
  }

  function applyLoadedState(data) {
    if (NTL.Simulation.isRunning()) NTL.Simulation.stopPing();
    state.topology = data.topology;
    state.faultMode = Boolean(data.faultMode);
    state.devices = data.devices.map(d => ({
      ...d,
      gateway: d.gateway || '',
      arpCache: d.arpCache || {},
      status: 'ONLINE',
      x: 0,
      y: 0
    }));
    state.links = data.links.map(l => ({ ...l }));
    state.selectedId = state.devices.some(d => d.id === data.selectedId)
      ? data.selectedId
      : (state.devices[0]?.id ?? 0);
    state.activePathIds = [];
    state.processingNodeId = null;

    NTL.Topology.computePositions(state.topology, state.devices);
    NTL.Engine.computeDeviceStatuses(state.devices, state.links);
    syncAll();
  }

  function deviceIconSvg(type) {
    if (type === 'router') {
      return `
        <circle r="18" fill="none" stroke="currentColor" stroke-width="2"/>
        <path d="M-11 0 H11 M0 -11 V11 M-7 -7 L7 7 M7 -7 L-7 7" stroke="currentColor" stroke-width="1.8"/>
      `;
    }
    if (type === 'switch') {
      return `
        <rect x="-21" y="-11" width="42" height="22" rx="4" fill="none" stroke="currentColor" stroke-width="2"/>
        <path d="M-13 -4 H-3 M-13 4 H-3 M3 -4 H13 M3 4 H13" stroke="currentColor" stroke-width="2"/>
      `;
    }
    if (type === 'hub') {
      return `
        <rect x="-20" y="-10" width="40" height="20" rx="10" fill="none" stroke="currentColor" stroke-width="2"/>
        <circle cx="-10" cy="0" r="2.5" fill="currentColor"/>
        <circle cx="0" cy="0" r="2.5" fill="currentColor"/>
        <circle cx="10" cy="0" r="2.5" fill="currentColor"/>
      `;
    }
    if (type === 'server') {
      return `
        <rect x="-14" y="-18" width="28" height="36" rx="3" fill="none" stroke="currentColor" stroke-width="2"/>
        <path d="M-9 -8 H9 M-9 0 H9 M-9 8 H9" stroke="currentColor" stroke-width="2"/>
        <circle cx="6" cy="-12" r="2" fill="#34d399"/>
      `;
    }
    // PC
    return `
      <rect x="-17" y="-15" width="34" height="22" rx="3" fill="none" stroke="currentColor" stroke-width="2"/>
      <path d="M-7 13 H7 M0 7 V13" stroke="currentColor" stroke-width="2"/>
      <circle cx="10" cy="-9" r="2" fill="#34d399"/>
    `;
  }

  function renderSvg() {
    const svg = $('networkSvg');
    NTL.Topology.computePositions(state.topology, state.devices);
    const maxY = Math.max(500, ...state.devices.map(d => d.y + 80));
    svg.setAttribute('viewBox', `0 0 860 ${maxY}`);

    const devMap = new Map(state.devices.map(d => [d.id, d]));
    const conflicts = NTL.IP.detectIpConflicts(state.devices);
    let markup = '';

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
        markup += `<line x1="${d.x}" y1="${d.y}" x2="${d.x}" y2="210" class="link ${isCut ? 'cut' : ''}" data-link="${dropLinkIdx}"/>`;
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
        markup += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="link ${link.cut ? 'cut' : ''} ${isOnActivePath ? 'active-path' : ''}" data-link="${idx}"/>`;
      });
    }

    // Devices
    state.devices.forEach(d => {
      const statusColor =
        d.status === 'ONLINE' ? '#34d399' : (d.status === 'UNREACHABLE' ? '#f5b942' : '#f87171');
      const classes = [
        'device',
        d.powerOn ? '' : 'offline',
        d.status === 'UNREACHABLE' ? 'unreachable' : '',
        conflicts.has(d.id) ? 'conflict' : '',
        state.selectedId === d.id ? 'selected' : '',
        state.processingNodeId === d.id ? 'processing' : ''
      ].filter(Boolean).join(' ');

      markup += `
        <g class="${classes}" data-node="${d.id}" transform="translate(${d.x} ${d.y})" tabindex="0" role="button" aria-label="${esc(d.name)} (${d.status})">
          <circle class="shell" r="30" fill="#111a2e"/>
          <g color="#e8effc">${deviceIconSvg(d.type)}</g>
          <circle cx="22" cy="-22" r="6" fill="${statusColor}" stroke="#0b1120" stroke-width="2"/>
          <text y="46" font-weight="600">${esc(d.name)}</text>
          <text y="60" style="font-size:10px;fill:#8ea2c2" class="mono">${esc(d.ip || 'No IP')}</text>
        </g>
      `;
    });

    markup += '<g id="packetLayer"></g>';
    svg.innerHTML = markup;

    svg.querySelectorAll('[data-node]').forEach(el => {
      const handleActivate = () => {
        const id = Number(el.dataset.node);
        if (state.faultMode) {
          const res = NTL.DeviceManager.togglePower(state, id);
          if (res.ok) addLog('WARNING', res.message);
          syncAll();
        } else {
          state.selectedId = id;
          syncAll();
        }
      };
      el.addEventListener('click', handleActivate);
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleActivate();
        }
      });
    });

    svg.querySelectorAll('[data-link]').forEach(el => {
      el.addEventListener('click', () => {
        if (!state.faultMode) return;
        const idx = Number(el.dataset.link);
        const res = NTL.DeviceManager.toggleLink(state, idx);
        if (res.ok) addLog('WARNING', res.message);
        syncAll();
      });
    });
  }

  function fillDeviceSelect(selectId, devices, preferredId) {
    const el = $(selectId);
    if (!el) return;
    const prev = el.value;
    el.innerHTML = devices.map(d => `<option value="${d.id}">${esc(d.name)} (${esc(d.ip || 'No IP')})</option>`).join('');
    if (devices.some(d => String(d.id) === prev)) {
      el.value = prev;
    } else if (devices.some(d => d.id === preferredId)) {
      el.value = String(preferredId);
    } else if (devices[0]) {
      el.value = String(devices[0].id);
    }
  }

  function renderSidebarNav() {
    document.querySelectorAll('#topologyChoices .nav-btn').forEach(btn => {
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

    $('pingBtn').disabled = isSim;
    $('stopPingBtn').disabled = !isSim;
  }

  function renderDeviceManagement() {
    const conflicts = NTL.IP.detectIpConflicts(state.devices);

    $('inventory').innerHTML = state.devices.map(d => {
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
    }).join('');

    $('inventory').querySelectorAll('[data-select]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedId = Number(btn.dataset.select);
        syncAll();
      });
    });

    // Parent selector in Add Device form
    fillDeviceSelect('newDevParent', state.devices, state.selectedId);

    const sel = state.devices.find(d => d.id === state.selectedId);
    if (!sel) {
      $('deviceInfo').className = 'device-info empty-state';
      $('deviceInfo').textContent = 'Pilih perangkat pada diagram atau Device Inventory.';
      $('deviceControlsBox').classList.add('hidden');
      return;
    }

    const statusColor =
      sel.status === 'ONLINE' ? 'text-green' : (sel.status === 'UNREACHABLE' ? 'text-amber' : 'text-red');

    $('deviceInfo').className = 'device-info';
    $('deviceInfo').innerHTML = `
      <div class="device-info-head">
        <strong>${esc(sel.name)} <span class="muted small">(#${sel.id})</span></strong>
        <span class="status-badge ${statusColor}">● ${sel.status}</span>
      </div>
      <div class="device-info-grid">
        <div><span>Device Type</span><b>${sel.type.toUpperCase()}</b></div>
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
    }

    // Batch checklist
    $('batchDeviceChecklist').innerHTML = state.devices.map(d => `
      <label class="batch-check-item">
        <input type="checkbox" value="${d.id}" checked>
        <span>${esc(d.name)}</span>
      </label>
    `).join('');

    fillDeviceSelect('pingSource', state.devices, state.devices[0]?.id);
    const defaultDst = state.devices[2]?.id ?? state.devices[1]?.id ?? state.devices[0]?.id;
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
    renderSvg();
    renderDeviceManagement();
    renderIpAndPingPanels();
    renderLogs();
    renderNetworkAndTopologyInfo();
    if (autoSave) {
      NTL.Storage.saveToLocal(state);
    }
  }

  function bindEvents() {
    // Mobile sidebar
    $('openSidebarBtn').addEventListener('click', () => $('sidebar').classList.add('open'));
    $('closeSidebarBtn').addEventListener('click', () => $('sidebar').classList.remove('open'));

    // Topology switch
    $('topologyChoices').querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        $('sidebar').classList.remove('open');
        loadTopologyPreset(btn.dataset.top);
      });
    });

    // Fault mode & Restore
    $('faultBtn').addEventListener('click', () => {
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
    });
    $('cancelAddDeviceBtn').addEventListener('click', () => {
      $('addDeviceBox').classList.add('hidden');
    });

    $('confirmAddDeviceBtn').addEventListener('click', () => {
      const res = NTL.DeviceManager.addDevice(state, {
        type: $('newDevType').value,
        name: $('newDevName').value,
        ip: $('newDevIp').value,
        parentId: $('newDevParent').value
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
          // Update SVG node & link highlight classes without wiping packetLayer
          const svg = $('networkSvg');
          svg.querySelectorAll('[data-node]').forEach(el => {
            el.classList.toggle('processing', Number(el.dataset.node) === processingId);
          });
        }
      });
    });

    $('stopPingBtn').addEventListener('click', () => {
      NTL.Simulation.stopPing();
    });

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
      const res = NTL.Storage.loadFromLocal();
      setFeedback('storageFeedback', res.message, res.ok);
      if (res.ok) {
        applyLoadedState(res.data);
        addLog('INFO', res.message);
        renderLogs();
      }
    });

    $('resetSimBtn').addEventListener('click', () => {
      NTL.Storage.clearLocal();
      state.logs = [];
      loadTopologyPreset(state.topology, false);
      addLog('INFO', `Simulasi ${state.topology} di-reset ke konfigurasi awal.`);
      setFeedback('storageFeedback', 'Simulasi di-reset.', true);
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
          addLog('INFO', `Konfigurasi diimpor dari ${file.name} (${res.data.topology}).`);
          setFeedback('storageFeedback', 'Import JSON berhasil.', true);
          syncAll();
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
  }

  function init() {
    bindEvents();
    const saved = NTL.Storage.loadFromLocal();
    if (saved.ok) {
      applyLoadedState(saved.data);
      addLog('INFO', `Konfigurasi tersimpan dimuat (${saved.data.topology}).`);
      renderLogs();
    } else {
      loadTopologyPreset('Star');
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  return { state };
})();
