'use strict';

window.NTL = window.NTL || {};

/**
 * LocalStorage Persistence & JSON Export/Import with Schema Validation
 */
NTL.Storage = (() => {
  const STORAGE_KEY = 'ntl_v2_config';
  const VALID_TOPOLOGIES = new Set(['Star', 'Bus', 'Ring', 'Mesh', 'Tree', 'Hybrid', 'P2P']);
  const VALID_TYPES = new Set(['router', 'switch', 'hub', 'pc', 'server']);

  function serializeState(state) {
    return {
      version: 2,
      savedAt: new Date().toISOString(),
      topology: state.topology,
      faultMode: Boolean(state.faultMode),
      selectedId: state.selectedId,
      devices: state.devices.map(d => ({
        id: d.id,
        name: d.name,
        type: d.type,
        ip: d.ip,
        subnetMask: d.subnetMask,
        mac: d.mac,
        gateway: d.gateway || '',
        powerOn: Boolean(d.powerOn),
        arpCache: d.arpCache || {}
      })),
      links: state.links.map(l => ({
        a: l.a,
        b: l.b,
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
    if (!Array.isArray(data.devices) || data.devices.length === 0) {
      return { ok: false, message: 'Daftar perangkat (devices) kosong atau tidak valid.' };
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
      if (!VALID_TYPES.has(d.type)) {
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

  function saveToLocal(state) {
    try {
      const payload = serializeState(state);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return { ok: true, message: 'Konfigurasi tersimpan ke LocalStorage.' };
    } catch (err) {
      return { ok: false, message: `Gagal menyimpan ke LocalStorage: ${err.message}` };
    }
  }

  function loadFromLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ok: false, message: 'Belum ada konfigurasi tersimpan di LocalStorage.' };
      const parsed = JSON.parse(raw);
      const check = validatePayload(parsed);
      if (!check.ok) return check;
      return { ok: true, data: parsed, message: 'Konfigurasi berhasil dimuat dari LocalStorage.' };
    } catch (err) {
      return { ok: false, message: `Gagal memuat LocalStorage: ${err.message}` };
    }
  }

  function clearLocal() {
    try {
      localStorage.removeItem(STORAGE_KEY);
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
    a.download = `network-topology-lab-v2-${state.topology.toLowerCase()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { ok: true, message: 'File JSON berhasil diekspor.' };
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
