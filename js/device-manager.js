'use strict';

window.NTL = window.NTL || {};

/**
 * Centralized Device & Link CRUD Operations
 */
NTL.DeviceManager = (() => {
  function nextDeviceId(devices) {
    return devices.length ? Math.max(...devices.map(d => d.id)) + 1 : 0;
  }

  function nextDefaultName(devices, type) {
    const spec = NTL.Palette.getSpec(type);
    const prefix = spec.prefix || 'Device';
    let num = devices.filter(d => d.type === type).length + 1;
    while (devices.some(d => d.name.toLowerCase() === `${prefix}${num}`.toLowerCase())) {
      num++;
    }
    return `${prefix}${num}`;
  }

  function nextFreeIp(devices) {
    const base = devices.find(d => NTL.IP.isValidIPv4(d.ip));
    const mask = base ? base.subnetMask : '255.255.255.0';
    const netInfo = base ? NTL.IP.getNetworkInfo(base.ip, mask) : NTL.IP.getNetworkInfo('192.168.1.1', mask);
    const used = new Set(devices.filter(d => NTL.IP.isValidIPv4(d.ip)).map(d => NTL.IP.ipToInt(d.ip)));

    const startOffset = base ? 10 : 1;
    for (let candidate = netInfo.networkInt + startOffset; candidate < netInfo.broadcastInt; candidate++) {
      if (!used.has(candidate)) {
        return { ip: NTL.IP.intToIp(candidate), mask };
      }
    }
    for (let candidate = netInfo.networkInt + 1; candidate < netInfo.broadcastInt; candidate++) {
      if (!used.has(candidate)) {
        return { ip: NTL.IP.intToIp(candidate), mask };
      }
    }
    return { ip: '', mask };
  }

  function addDevice(state, { type, name, ip, parentId, x, y, connectToParent = true }) {
    const devType = NTL.Palette.CATALOG[type] ? type : 'pc';
    const cleanName = (name || '').trim() || nextDefaultName(state.devices, devType);

    if (state.devices.some(d => d.name.toLowerCase() === cleanName.toLowerCase())) {
      return { ok: false, message: `Nama perangkat "${cleanName}" sudah digunakan.` };
    }

    const id = nextDeviceId(state.devices);
    const auto = nextFreeIp(state.devices);
    const assignedIp = (ip || '').trim() || auto.ip;
    const mask = auto.mask || '255.255.255.0';
    const router = state.devices.find(d => d.type === 'router');
    const gw = devType === 'router' ? '' : (router ? router.ip : '');

    if (assignedIp) {
      const check = NTL.IP.validateDeviceIpConfig(id, assignedIp, mask, gw, state.devices);
      if (!check.valid) {
        return { ok: false, message: check.errors[0] };
      }
    }

    const hasExplicitPos = typeof x === 'number' && typeof y === 'number';
    const newDev = NTL.Topology.makeDevice(
      id,
      cleanName,
      devType,
      assignedIp,
      mask,
      gw,
      hasExplicitPos ? Math.round(x) : 0,
      hasExplicitPos ? Math.round(y) : 0,
      hasExplicitPos || state.topology === 'Custom'
    );
    state.devices.push(newDev);

    // Connect links according to topology or selected parent (skip auto-wiring in Custom mode unless parentId explicitly passed)
    if (state.topology !== 'Custom' && connectToParent) {
      if (state.topology === 'Ring' && state.devices.length >= 3) {
        const prev = state.devices[state.devices.length - 2];
        const first = state.devices[0];
        const idx = state.links.findIndex(
          l => (l.a === prev.id && l.b === first.id) || (l.a === first.id && l.b === prev.id)
        );
        if (idx >= 0) state.links.splice(idx, 1);
        state.links.push({ a: prev.id, b: newDev.id, cut: false, type: 'straight', waypoints: [] });
        state.links.push({ a: newDev.id, b: first.id, cut: false, type: 'straight', waypoints: [] });
      } else if (state.topology === 'Mesh') {
        state.devices.slice(0, -1).forEach(other => {
          state.links.push({ a: other.id, b: newDev.id, cut: false, type: 'straight', waypoints: [] });
        });
      } else if (state.devices.length > 1) {
        const targetParent = state.devices.find(d => d.id === Number(parentId) && d.id !== newDev.id) ||
          state.devices.find(d => d.type === 'switch' || d.type === 'hub') ||
          state.devices[0];
        if (targetParent) {
          state.links.push({ a: targetParent.id, b: newDev.id, cut: false, type: 'straight', waypoints: [] });
        }
      }
    } else if (state.topology === 'Custom' && connectToParent && parentId !== undefined && parentId !== '') {
      const targetParent = state.devices.find(d => d.id === Number(parentId) && d.id !== newDev.id);
      if (targetParent) {
        NTL.ConnectionManager.createConnection(state, {
          a: targetParent.id,
          b: newDev.id,
          type: 'auto'
        });
      }
    }

    NTL.Topology.computePositions(state.topology, state.devices);
    NTL.Engine.computeDeviceStatuses(state.devices, state.links);
    state.selectedId = newDev.id;
    state.selectedIds = new Set([newDev.id]);
    state.selectedLinkIndex = null;

    return { ok: true, device: newDev, message: `${newDev.name} (${devType.toUpperCase()}) ditambahkan.` };
  }

  function removeDevice(state, deviceId) {
    if (state.topology !== 'Custom' && state.devices.length <= 1) {
      return { ok: false, message: 'Minimal harus ada 1 perangkat dalam topologi preset.' };
    }
    const idx = state.devices.findIndex(d => d.id === deviceId);
    if (idx < 0) return { ok: false, message: 'Perangkat tidak ditemukan.' };

    const removed = state.devices[idx];
    state.devices.splice(idx, 1);
    state.links = state.links.filter(l => l.a !== deviceId && l.b !== deviceId);

    if (state.selectedIds) state.selectedIds.delete(deviceId);
    if (state.selectedId === deviceId) {
      state.selectedId = state.devices[0]?.id ?? null;
      if (state.selectedId !== null && state.selectedIds) {
        state.selectedIds = new Set([state.selectedId]);
      }
    }
    state.selectedLinkIndex = null;

    NTL.Topology.computePositions(state.topology, state.devices);
    NTL.Engine.computeDeviceStatuses(state.devices, state.links);
    return { ok: true, removed, message: `${removed.name} dan kabel terkait dihapus.` };
  }

  function resetPositions(state) {
    if (state.topology === 'Custom') {
      return { ok: false, message: 'Reset posisi otomatis hanya berlaku untuk topologi preset.' };
    }
    NTL.Topology.computePositions(state.topology, state.devices, true);
    return { ok: true, message: 'Posisi perangkat dikembalikan ke tata letak awal.' };
  }

  function renameDevice(state, deviceId, newName) {
    const clean = (newName || '').trim();
    if (!clean) return { ok: false, message: 'Nama perangkat tidak boleh kosong.' };
    const dev = state.devices.find(d => d.id === deviceId);
    if (!dev) return { ok: false, message: 'Perangkat tidak ditemukan.' };
    if (state.devices.some(d => d.id !== deviceId && d.name.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, message: `Nama "${clean}" sudah digunakan perangkat lain.` };
    }
    const oldName = dev.name;
    dev.name = clean;
    return { ok: true, message: `Perangkat ${oldName} diubah menjadi ${clean}.` };
  }

  function updateMac(state, deviceId, newMac) {
    const clean = (newMac || '').trim().toUpperCase();
    if (!NTL.IP.isValidMac(clean)) {
      return { ok: false, message: 'Format MAC Address tidak valid (contoh: 02:1A:11:22:33:44).' };
    }
    const dev = state.devices.find(d => d.id === deviceId);
    if (!dev) return { ok: false, message: 'Perangkat tidak ditemukan.' };
    if (state.devices.some(d => d.id !== deviceId && d.mac.toUpperCase() === clean)) {
      return { ok: false, message: `MAC Address ${clean} sudah digunakan perangkat lain.` };
    }
    dev.mac = clean;
    // Clear ARP caches across devices since MAC changed
    state.devices.forEach(d => { d.arpCache = {}; });
    return { ok: true, message: `MAC Address ${dev.name} diperbarui ke ${clean}.` };
  }

  function updateIpConfig(state, deviceId, ip, mask, gateway) {
    const dev = state.devices.find(d => d.id === deviceId);
    if (!dev) return { ok: false, message: 'Perangkat tidak ditemukan.' };
    const check = NTL.IP.validateDeviceIpConfig(deviceId, ip, mask, gateway, state.devices);
    if (!check.valid) {
      return { ok: false, message: check.errors[0] };
    }
    const oldIp = dev.ip;
    dev.ip = ip.trim();
    dev.subnetMask = mask.trim();
    dev.gateway = (gateway || '').trim();
    state.devices.forEach(d => { d.arpCache = {}; });
    return { ok: true, message: `${dev.name} IP diperbarui: ${oldIp} → ${dev.ip}/${NTL.IP.maskToCidr(dev.subnetMask)}` };
  }

  function togglePower(state, deviceId) {
    const dev = state.devices.find(d => d.id === deviceId);
    if (!dev) return { ok: false, message: 'Perangkat tidak ditemukan.' };
    dev.powerOn = !dev.powerOn;
    if (!dev.powerOn) dev.arpCache = {};
    NTL.Engine.computeDeviceStatuses(state.devices, state.links);
    return {
      ok: true,
      device: dev,
      message: `${dev.name} ${dev.powerOn ? 'dihidupkan (POWER ON)' : 'dimatikan (POWER OFF)'}.`
    };
  }

  function toggleLink(state, linkIndex) {
    const link = state.links[linkIndex];
    if (!link) return { ok: false, message: 'Link tidak ditemukan.' };
    link.cut = !link.cut;
    NTL.Engine.computeDeviceStatuses(state.devices, state.links);
    const a = state.devices.find(d => d.id === link.a);
    const b = state.devices.find(d => d.id === link.b);
    const label = `${a ? a.name : link.a} ↔ ${b ? b.name : link.b}`;
    return {
      ok: true,
      link,
      message: `Kabel ${label} ${link.cut ? 'terputus (DISCONNECTED)' : 'tersambung kembali (CONNECTED)'}.`
    };
  }

  function restoreAll(state) {
    state.devices.forEach(d => { d.powerOn = true; });
    state.links.forEach(l => { l.cut = false; });
    state.faultMode = false;
    NTL.Engine.computeDeviceStatuses(state.devices, state.links);
    return { ok: true, message: 'Semua perangkat dan kabel dipulihkan.' };
  }

  return {
    addDevice,
    removeDevice,
    resetPositions,
    renameDevice,
    updateMac,
    updateIpConfig,
    togglePower,
    toggleLink,
    restoreAll
  };
})();
