'use strict';

window.NTL = window.NTL || {};

/**
 * LocalStorage Persistence & Versioned JSON Export/Import (V3 + V2 backward compatible)
 */
NTL.Storage = (() => {
  const V2_KEY = 'ntl_v2_config';
  const V3_PRESET_KEY = 'ntl_v3_preset_state';
  const V3_CUSTOM_KEY = 'ntl_v3_custom_workspace';
  const VALID_TOPOLOGIES = new Set(['Star', 'Bus', 'Ring', 'Mesh', 'Tree', 'Hybrid', 'P2P', 'Custom']);

  function serializeState(state) {
    return {
      version: 3,
      savedAt: new Date().toISOString(),
      topology: state.topology,
      faultMode: Boolean(state.faultMode),
      selectedId: state.selectedId,
      canvas: {
        zoom: state.canvas?.zoom ?? 1,
        panX: state.canvas?.panX ?? 0,
        panY: state.canvas?.panY ?? 0,
        showGrid: state.canvas?.showGrid ?? true,
        snapToGrid: state.canvas?.snapToGrid ?? false,
        curvedCables: state.canvas?.curvedCables ?? false
      },
      devices: state.devices.map(d => ({
        id: d.id,
        name: d.name,
        type: d.type,
        ip: d.ip || '',
        subnetMask: d.subnetMask || '255.255.255.0',
        mac: d.mac,
        gateway: d.gateway || '',
        powerOn: Boolean(d.powerOn),
        arpCache: d.arpCache || {},
        x: typeof d.x === 'number' ? d.x : 0,
        y: typeof d.y === 'number' ? d.y : 0,
        customPos: Boolean(d.customPos)
      })),
      links: state.links.map(l => ({
        id: l.id || '',
        a: l.a,
        b: l.b,
        portA: l.portA || '',
        portB: l.portB || '',
        type: l.type || 'straight',
        waypoints: Array.isArray(l.waypoints) ? l.waypoints.map(p => ({ x: p.x, y: p.y })) : [],
        cut: Boolean(l.cut)
      }))
    };
  }

  function validatePayload(data) {
    if (!data || typeof data !== 'object') {
      return { ok: false, message: 'Format JSON tidak valid (bukan objek).' };
    }
    if (!VALID_TOPOLOGIES.has(data.topology)) {
      return { ok: false, message: `Topologi "${data.topology}" tidak dikenal.` };
    }
    if (!Array.isArray(data.devices)) {
      return { ok: false, message: 'Daftar perangkat (devices) tidak valid.' };
    }
    if (data.topology !== 'Custom' && data.devices.length === 0) {
      return { ok: false, message: 'Daftar perangkat kosong untuk topologi preset.' };
    }

    const idSet = new Set();
    for (const d of data.devices) {
      if (typeof d.id !== 'number' || !Number.isInteger(d.id)) {
        return { ok: false, message: 'Setiap perangkat harus memiliki Device ID berupa angka.' };
      }
      if (idSet.has(d.id)) {
        return { ok: false, message: `Duplikasi Device ID ditemukan (${d.id}).` };
      }
      idSet.add(d.id);

      if (typeof d.name !== 'string' || !d.name.trim()) {
        return { ok: false, message: `Perangkat ID ${d.id} tidak memiliki nama valid.` };
      }
      if (!NTL.Palette.CATALOG[d.type]) {
        return { ok: false, message: `Tipe perangkat "${d.type}" pada ${d.name} tidak valid.` };
      }
      if (d.ip && !NTL.IP.isValidIPv4(d.ip)) {
        return { ok: false, message: `Format IP "${d.ip}" pada ${d.name} tidak valid.` };
      }
      if (d.subnetMask && !NTL.IP.isValidSubnetMask(d.subnetMask)) {
        return { ok: false, message: `Subnet Mask "${d.subnetMask}" pada ${d.name} tidak valid.` };
      }
    }

    if (!Array.isArray(data.links)) {
      return { ok: false, message: 'Daftar koneksi (links) tidak valid.' };
    }
    for (const l of data.links) {
      if (!idSet.has(l.a) || !idSet.has(l.b)) {
        return { ok: false, message: 'Terdapat link yang merujuk ke Device ID yang tidak ada.' };
      }
    }

    return { ok: true, data };
  }

  function keyForTopology(topology) {
    return topology === 'Custom' ? V3_CUSTOM_KEY : V3_PRESET_KEY;
  }

  function saveToLocal(state) {
    try {
      const payload = serializeState(state);
      localStorage.setItem(keyForTopology(state.topology), JSON.stringify(payload));
      return {
        ok: true,
        message: state.topology === 'Custom'
          ? 'Custom workspace tersimpan ke LocalStorage.'
          : 'Konfigurasi topologi tersimpan ke LocalStorage.'
      };
    } catch (err) {
      return { ok: false, message: `Gagal menyimpan ke LocalStorage: ${err.message}` };
    }
  }

  function loadFromLocal(topology = 'Star') {
    try {
      const key = keyForTopology(topology);
      let raw = localStorage.getItem(key);
      // Non-destructive migration read from V2 if V3 preset key is empty
      if (!raw && topology !== 'Custom') {
        raw = localStorage.getItem(V2_KEY);
      }
      if (!raw) return { ok: false, message: 'Belum ada konfigurasi tersimpan.' };
      const parsed = JSON.parse(raw);
      const check = validatePayload(parsed);
      if (!check.ok) return check;
      return { ok: true, data: parsed, message: 'Konfigurasi berhasil dimuat dari LocalStorage.' };
    } catch (err) {
      return { ok: false, message: `Gagal memuat LocalStorage: ${err.message}` };
    }
  }

  function clearLocal(topology = 'Star') {
    try {
      localStorage.removeItem(keyForTopology(topology));
    } catch (_) {
      // ignore
    }
  }

  function exportJson(state) {
    const payload = serializeState(state);
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `network-topology-lab-v3-${state.topology.toLowerCase()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { ok: true, message: 'Workspace JSON (V3) berhasil diekspor.' };
  }

  function parseImportedJson(text) {
    try {
      const parsed = JSON.parse(text);
      return validatePayload(parsed);
    } catch (err) {
      return { ok: false, message: `File bukan JSON yang valid: ${err.message}` };
    }
  }

  return {
    saveToLocal,
    loadFromLocal,
    clearLocal,
    exportJson,
    parseImportedJson
  };
})();
