'use strict';

window.NTL = window.NTL || {};

/**
 * Interactive Cable Builder, Port Manager & Waypoint Routing
 */
NTL.ConnectionManager = (() => {
  const CABLE_TYPES = {
    straight: { id: 'straight', label: 'Ethernet Straight-Through', color: '#64748b', dash: '' },
    crossover: { id: 'crossover', label: 'Ethernet Crossover', color: '#38bdf8', dash: '8 4' },
    fiber: { id: 'fiber', label: 'Fiber Optic', color: '#f59e0b', dash: '' },
    wireless: { id: 'wireless', label: 'Wireless', color: '#a78bfa', dash: '3 5' },
    auto: { id: 'auto', label: 'Automatic Connection', color: '#94a3b8', dash: '' }
  };

  function getCableMeta(type) {
    return CABLE_TYPES[type] || CABLE_TYPES.straight;
  }

  function getUsedPorts(deviceId, links) {
    const used = new Map();
    links.forEach((l, idx) => {
      if (l.a === deviceId && l.portA) used.set(l.portA, { linkIndex: idx, peerId: l.b, link: l });
      if (l.b === deviceId && l.portB) used.set(l.portB, { linkIndex: idx, peerId: l.a, link: l });
    });
    return used;
  }

  function getDevicePortsStatus(device, links, devices) {
    const devMap = new Map(devices.map(d => [d.id, d]));
    const ifaces = NTL.Palette.getInterfaces(device.type);
    const used = getUsedPorts(device.id, links);

    return ifaces.map(portName => {
      const info = used.get(portName);
      if (!info) {
        return {
          name: portName,
          free: true,
          status: device.powerOn ? 'DOWN (Unplugged)' : 'ADMIN DOWN',
          peerName: '—',
          cableType: '—',
          linkIndex: -1
        };
      }
      const peer = devMap.get(info.peerId);
      const linkUp = !info.link.cut && device.powerOn && peer && peer.powerOn;
      return {
        name: portName,
        free: false,
        status: info.link.cut ? 'CUT' : (linkUp ? 'UP' : 'DOWN'),
        peerName: peer ? peer.name : `#${info.peerId}`,
        cableType: getCableMeta(info.link.type).label,
        linkIndex: info.linkIndex
      };
    });
  }

  function firstFreePort(device, links) {
    const used = getUsedPorts(device.id, links);
    const ifaces = NTL.Palette.getInterfaces(device.type);
    return ifaces.find(p => !used.has(p)) || null;
  }

  function resolveAutoCableType(devA, devB) {
    const sameLayer =
      (devA.type === devB.type) ||
      (['router', 'pc', 'laptop', 'server', 'printer', 'firewall'].includes(devA.type) &&
        ['router', 'pc', 'laptop', 'server', 'printer', 'firewall'].includes(devB.type));
    if (devA.type === 'accesspoint' || devB.type === 'accesspoint') {
      if (devA.type === 'laptop' || devB.type === 'laptop' || devA.type === 'printer' || devB.type === 'printer') {
        return 'wireless';
      }
    }
    if (devA.type === 'cloud' || devB.type === 'cloud' || devA.type === 'internet' || devB.type === 'internet') {
      return 'fiber';
    }
    return sameLayer ? 'crossover' : 'straight';
  }

  function createConnection(state, { a, b, portA, portB, type }) {
    if (a === b) {
      return { ok: false, message: 'Tidak dapat menghubungkan perangkat ke dirinya sendiri.' };
    }
    const devA = state.devices.find(d => d.id === a);
    const devB = state.devices.find(d => d.id === b);
    if (!devA || !devB) {
      return { ok: false, message: 'Perangkat sumber atau tujuan tidak ditemukan.' };
    }

    const chosenPortA = portA || firstFreePort(devA, state.links);
    const chosenPortB = portB || firstFreePort(devB, state.links);

    if (!chosenPortA) {
      return { ok: false, message: `Semua port pada ${devA.name} sudah terpakai.` };
    }
    if (!chosenPortB) {
      return { ok: false, message: `Semua port pada ${devB.name} sudah terpakai.` };
    }

    const usedA = getUsedPorts(a, state.links);
    const usedB = getUsedPorts(b, state.links);
    if (usedA.has(chosenPortA)) {
      return { ok: false, message: `Port ${chosenPortA} pada ${devA.name} sudah digunakan.` };
    }
    if (usedB.has(chosenPortB)) {
      return { ok: false, message: `Port ${chosenPortB} pada ${devB.name} sudah digunakan.` };
    }

    const cableType = type === 'auto' ? resolveAutoCableType(devA, devB) : (type || 'straight');
    const link = {
      id: `link-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      a,
      b,
      portA: chosenPortA,
      portB: chosenPortB,
      type: cableType,
      waypoints: [],
      cut: false
    };

    state.links.push(link);
    NTL.Engine.computeDeviceStatuses(state.devices, state.links);

    return {
      ok: true,
      link,
      linkIndex: state.links.length - 1,
      message: `Koneksi dibuat: ${devA.name} (${chosenPortA}) ↔ ${devB.name} (${chosenPortB}) [${getCableMeta(cableType).label}].`
    };
  }

  function removeConnection(state, linkIndex) {
    if (linkIndex < 0 || linkIndex >= state.links.length) {
      return { ok: false, message: 'Koneksi tidak ditemukan.' };
    }
    const link = state.links[linkIndex];
    const devA = state.devices.find(d => d.id === link.a);
    const devB = state.devices.find(d => d.id === link.b);
    state.links.splice(linkIndex, 1);
    NTL.Engine.computeDeviceStatuses(state.devices, state.links);
    return {
      ok: true,
      message: `Kabel ${devA ? devA.name : link.a} ↔ ${devB ? devB.name : link.b} dihapus.`
    };
  }

  function addWaypoint(state, linkIndex, x, y) {
    const link = state.links[linkIndex];
    if (!link) return false;
    if (!Array.isArray(link.waypoints)) link.waypoints = [];
    link.waypoints.push({ x: Math.round(x), y: Math.round(y) });
    return true;
  }

  function removeWaypoint(state, linkIndex, wpIndex) {
    const link = state.links[linkIndex];
    if (!link || !Array.isArray(link.waypoints)) return false;
    if (wpIndex < 0 || wpIndex >= link.waypoints.length) return false;
    link.waypoints.splice(wpIndex, 1);
    return true;
  }

  function buildPathD(a, b, waypoints, curved = false) {
    const pts = [{ x: a.x, y: a.y }, ...(waypoints || []), { x: b.x, y: b.y }];
    if (!curved || pts.length <= 2) {
      return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    }
    // Smooth quadratic curve through waypoints
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      const midY = (pts[i].y + pts[i + 1].y) / 2;
      d += ` Q ${pts[i].x} ${pts[i].y} ${midX} ${midY}`;
    }
    const last = pts[pts.length - 1];
    d += ` L ${last.x} ${last.y}`;
    return d;
  }

  function getLinkStatus(link, devices) {
    if (link.cut) return 'DISCONNECTED (CUT)';
    const devA = devices.find(d => d.id === link.a);
    const devB = devices.find(d => d.id === link.b);
    if (!devA || !devB || !devA.powerOn || !devB.powerOn) return 'DOWN (DEVICE OFF)';
    return 'UP';
  }

  return {
    CABLE_TYPES,
    getCableMeta,
    getUsedPorts,
    getDevicePortsStatus,
    firstFreePort,
    createConnection,
    removeConnection,
    addWaypoint,
    removeWaypoint,
    buildPathD,
    getLinkStatus
  };
})();
