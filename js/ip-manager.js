'use strict';

window.NTL = window.NTL || {};

/**
 * IPv4, Subnetting, MAC Address & Batch IP Management
 */
NTL.IP = (() => {
  function isValidIPv4(ip) {
    if (typeof ip !== 'string') return false;
    const trimmed = ip.trim();
    const parts = trimmed.split('.');
    if (parts.length !== 4) return false;
    return parts.every(p => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255 && (p.length === 1 || !p.startsWith('0')));
  }

  function ipToInt(ip) {
    const parts = ip.trim().split('.').map(Number);
    return (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
  }

  function intToIp(num) {
    const n = num >>> 0;
    return [
      (n >>> 24) & 255,
      (n >>> 16) & 255,
      (n >>> 8) & 255,
      n & 255
    ].join('.');
  }

  function isValidSubnetMask(mask) {
    if (!isValidIPv4(mask)) return false;
    const m = ipToInt(mask);
    if (m === 0 || m === 0xFFFFFFFF) return false;
    // Contiguous 1s followed by 0s: inverted mask + 1 must be a power of 2
    const inv = (~m) >>> 0;
    const isContiguous = ((inv + 1) & inv) === 0;
    if (!isContiguous) return false;
    const cidr = maskToCidr(mask);
    return cidr >= 8 && cidr <= 30;
  }

  function maskToCidr(mask) {
    const m = ipToInt(mask);
    let count = 0;
    for (let i = 31; i >= 0; i--) {
      if ((m >>> i) & 1) count++;
      else break;
    }
    return count;
  }

  function getNetworkInfo(ip, mask) {
    if (!isValidIPv4(ip) || !isValidSubnetMask(mask)) return null;
    const ipInt = ipToInt(ip);
    const maskInt = ipToInt(mask);
    const networkInt = (ipInt & maskInt) >>> 0;
    const broadcastInt = (networkInt | ((~maskInt) >>> 0)) >>> 0;
    const hostCount = Math.max(0, broadcastInt - networkInt - 1);
    return {
      ipInt,
      maskInt,
      networkInt,
      broadcastInt,
      network: intToIp(networkInt),
      broadcast: intToIp(broadcastInt),
      firstHost: intToIp(networkInt + 1),
      lastHost: intToIp(broadcastInt - 1),
      hostCount,
      cidr: maskToCidr(mask),
      isNetworkAddress: ipInt === networkInt,
      isBroadcastAddress: ipInt === broadcastInt
    };
  }

  function isSameSubnet(ipA, maskA, ipB, maskB) {
    if (!isValidIPv4(ipA) || !isValidIPv4(ipB)) return false;
    if (!isValidSubnetMask(maskA) || !isValidSubnetMask(maskB)) return false;
    const netA = (ipToInt(ipA) & ipToInt(maskA)) >>> 0;
    const netB = (ipToInt(ipB) & ipToInt(maskB)) >>> 0;
    return netA === netB && maskA === maskB;
  }

  function detectIpConflicts(devices) {
    const counts = new Map();
    devices.forEach(d => {
      if (d.ip && isValidIPv4(d.ip)) {
        counts.set(d.ip, (counts.get(d.ip) || 0) + 1);
      }
    });
    const conflicts = new Set();
    devices.forEach(d => {
      if (d.ip && (counts.get(d.ip) || 0) > 1) {
        conflicts.add(d.id);
      }
    });
    return conflicts;
  }

  function validateDeviceIpConfig(deviceId, ip, mask, gateway, allDevices) {
    const errors = [];
    const cleanIp = (ip || '').trim();
    const cleanMask = (mask || '').trim();
    const cleanGw = (gateway || '').trim();

    if (!isValidIPv4(cleanIp)) {
      errors.push('Format IPv4 tidak valid (contoh: 192.168.1.10).');
    }
    if (!isValidSubnetMask(cleanMask)) {
      errors.push('Subnet Mask tidak valid (gunakan mask seperti 255.255.255.0).');
    }

    if (errors.length === 0) {
      const info = getNetworkInfo(cleanIp, cleanMask);
      if (info.isNetworkAddress) {
        errors.push(`IP ${cleanIp} adalah Network Address (${info.network}/${info.cidr}) dan tidak boleh dipakai host.`);
      }
      if (info.isBroadcastAddress) {
        errors.push(`IP ${cleanIp} adalah Broadcast Address (${info.broadcast}) dan tidak boleh dipakai host.`);
      }
      const duplicate = allDevices.find(d => d.id !== deviceId && d.ip === cleanIp);
      if (duplicate) {
        errors.push(`IP conflict: ${cleanIp} sudah digunakan oleh ${duplicate.name}.`);
      }

      if (cleanGw) {
        if (!isValidIPv4(cleanGw)) {
          errors.push('Format Default Gateway tidak valid.');
        } else {
          const gwInfo = getNetworkInfo(cleanGw, cleanMask);
          if (gwInfo.network !== info.network) {
            errors.push(`Default Gateway (${cleanGw}) harus berada dalam subnet ${info.network}/${info.cidr}.`);
          } else if (gwInfo.isNetworkAddress || gwInfo.isBroadcastAddress) {
            errors.push('Default Gateway tidak boleh berupa Network atau Broadcast address.');
          }
        }
      }
    }

    return { valid: errors.length === 0, errors };
  }

  function isValidMac(mac) {
    return typeof mac === 'string' && /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(mac.trim());
  }

  function generateMac(seed) {
    const n = Number(seed) || 1;
    const bytes = [
      0x02,
      0x1A,
      (n + 16) % 256,
      (n * 7 + 32) % 256,
      (n * 13 + 64) % 256,
      (n * 17 + 80) % 256
    ];
    return bytes.map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
  }

  function applyBatchIp(devices, options) {
    const { prefix, mask, startHost, gateway, mode, selectedIds } = options;
    const cleanPrefix = (prefix || '').trim();
    const cleanMask = (mask || '').trim();
    const cleanGw = (gateway || '').trim();
    const startOffset = Number(startHost);

    if (!isValidSubnetMask(cleanMask)) {
      return { ok: false, message: 'Subnet Mask tidak valid.' };
    }
    if (!Number.isInteger(startOffset) || startOffset < 1) {
      return { ok: false, message: 'Starting Host ID harus berupa bilangan bulat >= 1.' };
    }

    // Parse prefix (e.g. "192.168.1" or "192.168.1.0")
    const octets = cleanPrefix.split('.');
    let baseIp = '';
    if (octets.length === 3 && octets.every(x => /^\d{1,3}$/.test(x) && Number(x) <= 255)) {
      baseIp = `${octets[0]}.${octets[1]}.${octets[2]}.0`;
    } else if (octets.length === 4 && isValidIPv4(cleanPrefix)) {
      baseIp = cleanPrefix;
    } else {
      return { ok: false, message: 'Network prefix tidak valid. Gunakan format seperti 192.168.1' };
    }

    const netInfo = getNetworkInfo(baseIp, cleanMask);
    if (!netInfo || netInfo.hostCount < 1) {
      return { ok: false, message: 'Kapasitas subnet tidak mencukupi.' };
    }

    // Validate gateway if provided
    let gwInt = null;
    if (cleanGw) {
      if (!isValidIPv4(cleanGw)) {
        return { ok: false, message: 'Format IP Router / Gateway tidak valid.' };
      }
      const gwInfo = getNetworkInfo(cleanGw, cleanMask);
      if (gwInfo.network !== netInfo.network) {
        return { ok: false, message: `Gateway ${cleanGw} berada di luar subnet ${netInfo.network}/${netInfo.cidr}.` };
      }
      if (gwInfo.isNetworkAddress || gwInfo.isBroadcastAddress) {
        return { ok: false, message: 'Gateway tidak boleh berupa Network atau Broadcast address.' };
      }
      gwInt = ipToInt(cleanGw);
    }

    // Select target devices
    let targets = [];
    if (mode === 'all') {
      targets = [...devices];
    } else if (mode === 'selected') {
      const idSet = new Set(selectedIds || []);
      targets = devices.filter(d => idSet.has(d.id));
    } else if (mode === 'unassigned') {
      targets = devices.filter(d => !d.ip || !isValidIPv4(d.ip));
    }

    if (targets.length === 0) {
      return { ok: false, message: 'Tidak ada perangkat yang dipilih untuk Batch Change IP.' };
    }

    const targetIds = new Set(targets.map(d => d.id));
    const usedByOthers = new Set(
      devices.filter(d => !targetIds.has(d.id) && isValidIPv4(d.ip)).map(d => ipToInt(d.ip))
    );

    const firstAllowedInt = netInfo.networkInt + startOffset;
    if (firstAllowedInt > netInfo.broadcastInt - 1) {
      return {
        ok: false,
        message: `Starting Host ID (${startOffset}) melampaui kapasitas subnet ${netInfo.network}/${netInfo.cidr} (maks ${netInfo.hostCount} host).`
      };
    }

    // Assign gateway IP to the first router in targets if gateway is provided
    const assignments = new Map();
    const assignedInts = new Set(usedByOthers);
    const routerInTargets = targets.find(d => d.type === 'router');

    if (routerInTargets && gwInt !== null) {
      if (usedByOthers.has(gwInt)) {
        return { ok: false, message: `IP Gateway ${cleanGw} sudah digunakan oleh perangkat lain di luar batch.` };
      }
      assignments.set(routerInTargets.id, cleanGw);
      assignedInts.add(gwInt);
    }

    let cursorInt = firstAllowedInt;
    for (const dev of targets) {
      if (assignments.has(dev.id)) continue;

      while (
        cursorInt <= netInfo.broadcastInt - 1 &&
        (assignedInts.has(cursorInt) || (gwInt !== null && cursorInt === gwInt))
      ) {
        cursorInt++;
      }

      if (cursorInt > netInfo.broadcastInt - 1) {
        return {
          ok: false,
          message: `Kapasitas subnet ${netInfo.network}/${netInfo.cidr} tidak cukup untuk ${targets.length} perangkat.`
        };
      }

      assignments.set(dev.id, intToIp(cursorInt));
      assignedInts.add(cursorInt);
      cursorInt++;
    }

    const changes = [];
    targets.forEach(dev => {
      const oldIp = dev.ip || '(none)';
      const newIp = assignments.get(dev.id);
      dev.ip = newIp;
      dev.subnetMask = cleanMask;
      dev.gateway = dev.type === 'router' ? '' : cleanGw;
      dev.arpCache = {};
      changes.push({ id: dev.id, name: dev.name, oldIp, newIp });
    });

    return {
      ok: true,
      message: `Batch IP berhasil diterapkan ke ${targets.length} perangkat (${netInfo.network}/${netInfo.cidr}).`,
      changes,
      networkInfo: netInfo
    };
  }

  return {
    isValidIPv4,
    ipToInt,
    intToIp,
    isValidSubnetMask,
    maskToCidr,
    getNetworkInfo,
    isSameSubnet,
    detectIpConflicts,
    validateDeviceIpConfig,
    isValidMac,
    generateMac,
    applyBatchIp
  };
})();
