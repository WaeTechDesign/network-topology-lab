'use strict';

window.NTL = window.NTL || {};

/**
 * Graph Connectivity, Status Computation, Routing & Ping Evaluation Engine
 */
NTL.Engine = (() => {
  function buildAdjacency(devices, links) {
    const devMap = new Map(devices.map(d => [d.id, d]));
    const adj = new Map();
    devices.forEach(d => adj.set(d.id, []));

    links.forEach((link, idx) => {
      if (link.cut) return;
      const a = devMap.get(link.a);
      const b = devMap.get(link.b);
      if (!a || !b || !a.powerOn || !b.powerOn) return;
      adj.get(a.id).push({ neighborId: b.id, linkIndex: idx });
      adj.get(b.id).push({ neighborId: a.id, linkIndex: idx });
    });

    return adj;
  }

  function findPath(devices, links, srcId, dstId) {
    if (srcId === dstId) return [srcId];
    const adj = buildAdjacency(devices, links);
    const queue = [srcId];
    const prev = new Map([[srcId, null]]);

    while (queue.length > 0) {
      const curr = queue.shift();
      if (curr === dstId) break;
      const neighbors = adj.get(curr) || [];
      for (const edge of neighbors) {
        if (!prev.has(edge.neighborId)) {
          prev.set(edge.neighborId, curr);
          queue.push(edge.neighborId);
        }
      }
    }

    if (!prev.has(dstId)) return null;
    const path = [];
    let node = dstId;
    while (node !== null) {
      path.unshift(node);
      node = prev.get(node);
    }
    return path;
  }

  function computeDeviceStatuses(devices, links) {
    if (!devices.length) return;
    const adj = buildAdjacency(devices, links);

    // Choose anchor: online router -> online switch/hub -> first online device
    const anchor =
      devices.find(d => d.powerOn && d.type === 'router') ||
      devices.find(d => d.powerOn && (d.type === 'switch' || d.type === 'hub')) ||
      devices.find(d => d.powerOn);

    const reachable = new Set();
    if (anchor) {
      const queue = [anchor.id];
      reachable.add(anchor.id);
      while (queue.length > 0) {
        const curr = queue.shift();
        for (const edge of adj.get(curr) || []) {
          if (!reachable.has(edge.neighborId)) {
            reachable.add(edge.neighborId);
            queue.push(edge.neighborId);
          }
        }
      }
    }

    devices.forEach(d => {
      if (!d.powerOn) {
        d.status = 'OFFLINE';
      } else if (devices.length === 1) {
        d.status = 'ONLINE';
      } else if (reachable.has(d.id) && (adj.get(d.id) || []).length > 0) {
        d.status = 'ONLINE';
      } else {
        d.status = 'UNREACHABLE';
      }
    });
  }

  function validateEndpointIp(dev) {
    if (!NTL.IP.isValidIPv4(dev.ip) || !NTL.IP.isValidSubnetMask(dev.subnetMask)) {
      return `${dev.name} memiliki konfigurasi IP atau Subnet Mask tidak valid.`;
    }
    const info = NTL.IP.getNetworkInfo(dev.ip, dev.subnetMask);
    if (!info || info.isNetworkAddress || info.isBroadcastAddress) {
      return `${dev.name} menggunakan Network atau Broadcast address (${dev.ip}).`;
    }
    return null;
  }

  function evaluatePing(devices, links, srcId, dstId) {
    const devMap = new Map(devices.map(d => [d.id, d]));
    const src = devMap.get(srcId);
    const dst = devMap.get(dstId);

    if (!src || !dst) {
      return { ok: false, reason: 'Destination unreachable', detail: 'Perangkat tidak ditemukan.' };
    }
    if (srcId === dstId) {
      return { ok: false, reason: 'Invalid target', detail: 'Pilih dua perangkat yang berbeda.' };
    }
    if (!src.powerOn) {
      return { ok: false, reason: 'Destination unreachable', detail: `${src.name} dalam kondisi OFFLINE (Power Off).` };
    }
    if (!dst.powerOn) {
      return { ok: false, reason: 'Destination unreachable', detail: `${dst.name} dalam kondisi OFFLINE (Power Off).` };
    }

    const conflicts = NTL.IP.detectIpConflicts(devices);
    if (conflicts.has(src.id) || conflicts.has(dst.id)) {
      return {
        ok: false,
        reason: 'IP address conflict',
        detail: `Konflik IP terdeteksi pada ${conflicts.has(src.id) ? src.name : dst.name}.`
      };
    }

    const srcIpErr = validateEndpointIp(src);
    if (srcIpErr) {
      return { ok: false, reason: 'Invalid subnet configuration', detail: srcIpErr };
    }
    const dstIpErr = validateEndpointIp(dst);
    if (dstIpErr) {
      return { ok: false, reason: 'Invalid subnet configuration', detail: dstIpErr };
    }

    const sameSubnet = NTL.IP.isSameSubnet(src.ip, src.subnetMask, dst.ip, dst.subnetMask);

    if (sameSubnet) {
      const path = findPath(devices, links, srcId, dstId);
      if (!path) {
        return {
          ok: false,
          reason: 'No active network path',
          detail: `Tidak ada jalur fisik aktif antara ${src.name} dan ${dst.name}. Periksa kabel atau switch/hub perantara.`
        };
      }
      return {
        ok: true,
        sameSubnet: true,
        path,
        nextHopId: dst.id
      };
    }

    // Different subnets -> require Router & Default Gateway
    const routers = devices.filter(d => d.type === 'router');
    if (routers.length === 0) {
      return {
        ok: false,
        reason: 'Network unreachable',
        detail: `${src.name} dan ${dst.name} berada di subnet berbeda, tetapi tidak ada Router dalam topologi.`
      };
    }

    let gwRouter = null;
    if (src.type === 'router') {
      gwRouter = src;
    } else {
      if (!src.gateway || !NTL.IP.isValidIPv4(src.gateway) || !NTL.IP.isSameSubnet(src.ip, src.subnetMask, src.gateway, src.subnetMask)) {
        return {
          ok: false,
          reason: 'Default gateway unavailable',
          detail: `${src.name} berada di subnet berbeda dan tidak memiliki Default Gateway yang valid dalam subnetnya.`
        };
      }
      gwRouter = routers.find(r => r.ip === src.gateway);
      if (!gwRouter) {
        return {
          ok: false,
          reason: 'Default gateway unavailable',
          detail: `Default Gateway ${src.gateway} tidak cocok dengan Router mana pun di topologi.`
        };
      }
      if (!gwRouter.powerOn) {
        return {
          ok: false,
          reason: 'Default gateway unavailable',
          detail: `Router Gateway ${gwRouter.name} (${gwRouter.ip}) dalam kondisi OFFLINE.`
        };
      }
    }

    const pathToGw = findPath(devices, links, src.id, gwRouter.id);
    if (!pathToGw) {
      return {
        ok: false,
        reason: 'Default gateway unavailable',
        detail: `Tidak ada jalur aktif dari ${src.name} ke Router Gateway ${gwRouter.name}.`
      };
    }

    const pathFromGw = findPath(devices, links, gwRouter.id, dst.id);
    if (!pathFromGw) {
      return {
        ok: false,
        reason: 'Destination unreachable',
        detail: `Router ${gwRouter.name} tidak memiliki jalur aktif ke ${dst.name}.`
      };
    }

    // Check return gateway on destination if destination is not a router
    if (dst.type !== 'router') {
      if (!dst.gateway || !NTL.IP.isValidIPv4(dst.gateway) || !NTL.IP.isSameSubnet(dst.ip, dst.subnetMask, dst.gateway, dst.subnetMask)) {
        return {
          ok: false,
          reason: 'Invalid subnet configuration',
          detail: `${dst.name} tidak memiliki Default Gateway yang valid di subnetnya untuk mengirim Echo Reply.`
        };
      }
    }

    const fullPath = [...pathToGw, ...pathFromGw.slice(1)];
    return {
      ok: true,
      sameSubnet: false,
      path: fullPath,
      nextHopId: gwRouter.id,
      gatewayId: gwRouter.id
    };
  }

  function computeNetworkSummary(devices, links, topologyType) {
    const totalDevices = devices.length;
    const onlineDevices = devices.filter(d => d.status === 'ONLINE').length;
    const offlineDevices = totalDevices - onlineDevices;
    const activeLinks = links.filter(l => !l.cut).length;
    const cutLinks = links.length - activeLinks;

    const primary = devices.find(d => d.type === 'router' && NTL.IP.isValidIPv4(d.ip)) ||
      devices.find(d => NTL.IP.isValidIPv4(d.ip));

    const netInfo = primary ? NTL.IP.getNetworkInfo(primary.ip, primary.subnetMask) : null;
    const topMeta = NTL.Topology.INFO[topologyType] || {};

    return {
      totalDevices,
      onlineDevices,
      offlineDevices,
      activeLinks,
      cutLinks,
      networkAddress: netInfo ? `${netInfo.network}/${netInfo.cidr}` : 'N/A',
      broadcastAddress: netInfo ? netInfo.broadcast : 'N/A',
      subnetMask: primary ? primary.subnetMask : 'N/A',
      networkType: topMeta.networkType || topologyType
    };
  }

  return {
    buildAdjacency,
    findPath,
    computeDeviceStatuses,
    evaluatePing,
    computeNetworkSummary
  };
})();
