'use strict';

window.NTL = window.NTL || {};

/**
 * Ping, ARP, ICMP & Lightweight SVG Packet Animation Engine
 */
NTL.Simulation = (() => {
  let running = false;
  let aborted = false;
  let rafId = null;

  const PACKET_COLORS = {
    ARP: '#f5b942',
    ICMP_REQ: '#38bdf8',
    ICMP_REP: '#34d399',
    ICMP_ERR: '#f87171'
  };

  function isRunning() {
    return running;
  }

  function stopPing() {
    if (!running) return;
    aborted = true;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function getSegmentWaypoints(topology, a, b, link) {
    if (topology === 'Bus') {
      const busY = 210;
      return [
        { x: a.x, y: a.y },
        { x: a.x, y: busY },
        { x: b.x, y: busY },
        { x: b.x, y: b.y }
      ];
    }
    if (link && Array.isArray(link.waypoints) && link.waypoints.length > 0) {
      const wps = link.a === a.id ? link.waypoints : [...link.waypoints].reverse();
      return [{ x: a.x, y: a.y }, ...wps, { x: b.x, y: b.y }];
    }
    return [
      { x: a.x, y: a.y },
      { x: b.x, y: b.y }
    ];
  }

  function animateHop(svg, topology, fromDev, toDev, link, color, label, durationMs) {
    return new Promise(resolve => {
      if (!svg || aborted) {
        resolve(false);
        return;
      }

      let layer = svg.querySelector('#packetLayer');
      if (!layer) {
        layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        layer.setAttribute('id', 'packetLayer');
        svg.appendChild(layer);
      }

      const pts = getSegmentWaypoints(topology, fromDev, toDev, link);
      const segs = [];
      let totalLen = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const dx = pts[i + 1].x - pts[i].x;
        const dy = pts[i + 1].y - pts[i].y;
        const len = Math.hypot(dx, dy);
        segs.push({ p1: pts[i], p2: pts[i + 1], len });
        totalLen += len;
      }

      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('r', '7');
      circle.setAttribute('fill', color);
      circle.setAttribute('stroke', '#070b14');
      circle.setAttribute('stroke-width', '2');

      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('y', '-12');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('fill', color);
      text.setAttribute('font-size', '10');
      text.setAttribute('font-weight', '700');
      text.textContent = label;

      g.appendChild(circle);
      g.appendChild(text);
      layer.appendChild(g);

      const start = performance.now();

      function step(now) {
        if (aborted) {
          g.remove();
          resolve(false);
          return;
        }
        const t = Math.min(1, (now - start) / durationMs);
        let dist = t * totalLen;
        let x = pts[pts.length - 1].x;
        let y = pts[pts.length - 1].y;

        for (const s of segs) {
          if (dist <= s.len || s.len === 0) {
            const ratio = s.len === 0 ? 1 : dist / s.len;
            x = s.p1.x + (s.p2.x - s.p1.x) * ratio;
            y = s.p1.y + (s.p2.y - s.p1.y) * ratio;
            break;
          }
          dist -= s.len;
        }

        g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);

        if (t < 1) {
          rafId = requestAnimationFrame(step);
        } else {
          g.remove();
          resolve(true);
        }
      }

      rafId = requestAnimationFrame(step);
    });
  }

  async function animatePath(state, pathIds, packetType, label, callbacks) {
    const devMap = new Map(state.devices.map(d => [d.id, d]));
    const color = PACKET_COLORS[packetType] || PACKET_COLORS.ICMP_REQ;

    for (let i = 0; i < pathIds.length - 1; i++) {
      if (aborted) return { ok: false, aborted: true };
      const u = devMap.get(pathIds[i]);
      const v = devMap.get(pathIds[i + 1]);
      if (!u || !v) return { ok: false };

      // Check live link & device status before hop
      const activeLink = state.links.find(
        l => !l.cut && ((l.a === u.id && l.b === v.id) || (l.a === v.id && l.b === u.id))
      );
      if (!u.powerOn || !v.powerOn || !activeLink) {
        return { ok: false, failedAt: `${u.name} → ${v.name}` };
      }

      callbacks.onHighlightNodes(pathIds, u.id);
      const svg = callbacks.getSvgElement();
      const ok = await animateHop(svg, state.topology, u, v, activeLink, color, label, 260);
      if (!ok) return { ok: false, aborted: true };
    }

    callbacks.onHighlightNodes(pathIds, pathIds[pathIds.length - 1]);
    return { ok: true };
  }

  function renderResultHtml({ src, dst, status, title, detail, pathNames, sent, received, latencies }) {
    const loss = sent > 0 ? Math.round(((sent - received) / sent) * 100) : 0;
    const avg = latencies.length
      ? (latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2)
      : '—';
    const min = latencies.length ? Math.min(...latencies).toFixed(2) : '—';
    const max = latencies.length ? Math.max(...latencies).toFixed(2) : '—';

    const statusClass = status === 'success' ? 'ping-success' : 'ping-failure';
    const icon = status === 'success' ? '✓' : '✕';

    return `
      <div class="${statusClass}">${icon} ${title}</div>
      <div class="route-detail">${detail}</div>
      <div class="route-detail"><strong>Source:</strong> ${src.name} (${src.ip}) → <strong>Destination:</strong> ${dst.name} (${dst.ip})</div>
      ${pathNames ? `<div class="route-detail"><strong>Path:</strong> ${pathNames}</div>` : ''}
      <div class="ping-stats-grid">
        <div><span>Packets Sent</span><b>${sent}</b></div>
        <div><span>Received</span><b>${received}</b></div>
        <div><span>Packet Loss</span><b>${loss}%</b></div>
        <div><span>Latency (min/avg/max)</span><b>${min}/${avg}/${max} ms</b></div>
      </div>
    `;
  }

  async function runPing(state, srcId, dstId, callbacks) {
    if (running) return;
    running = true;
    aborted = false;
    callbacks.onStateChange();

    const devMap = new Map(state.devices.map(d => [d.id, d]));
    const src = devMap.get(srcId);
    const dst = devMap.get(dstId);

    if (!src || !dst || srcId === dstId) {
      callbacks.onProgress('<span class="ping-failure">✕ Pilih dua perangkat yang berbeda untuk pengujian Ping.</span>');
      running = false;
      callbacks.onStateChange();
      return;
    }

    const evalRes = NTL.Engine.evaluatePing(state.devices, state.links, srcId, dstId);
    if (!evalRes.ok) {
      callbacks.onLog('ERROR', `Ping ${src.name} (${src.ip}) → ${dst.name} (${dst.ip}) gagal: ${evalRes.reason}. ${evalRes.detail}`);
      callbacks.onProgress(renderResultHtml({
        src,
        dst,
        status: 'failure',
        title: `${evalRes.reason}`,
        detail: evalRes.detail,
        pathNames: null,
        sent: 4,
        received: 0,
        latencies: []
      }));
      running = false;
      callbacks.onHighlightNodes([], null);
      callbacks.onStateChange();
      return;
    }

    const path = evalRes.path;
    const pathNames = path.map(id => devMap.get(id)?.name || id).join(' → ');
    const nextHop = devMap.get(evalRes.nextHopId);

    callbacks.onProgress(`<span class="text-cyan">⏳ Memulai simulasi ARP &amp; ICMP (${src.name} → ${dst.name})...</span><div class="route-detail">Path: ${pathNames}</div>`);

    // Step 1: ARP Resolution if next-hop MAC not in source ARP cache
    if (!src.arpCache[nextHop.ip]) {
      const arpPath = NTL.Engine.findPath(state.devices, state.links, src.id, nextHop.id) || path;
      callbacks.onLog('ARP', `Who has ${nextHop.ip}? Tell ${src.ip} (${src.name})`);

      const reqOk = await animatePath(state, arpPath, 'ARP', 'ARP Req', callbacks);
      if (!reqOk.ok) {
        finishAbortedOrFailed(reqOk, src, dst, pathNames, 0, 0, [], callbacks);
        return;
      }

      callbacks.onLog('ARP', `${nextHop.ip} is at ${nextHop.mac} (${nextHop.name})`);
      const repOk = await animatePath(state, [...arpPath].reverse(), 'ARP', 'ARP Reply', callbacks);
      if (!repOk.ok) {
        finishAbortedOrFailed(repOk, src, dst, pathNames, 0, 0, [], callbacks);
        return;
      }

      src.arpCache[nextHop.ip] = {
        mac: nextHop.mac,
        device: nextHop.name,
        time: new Date().toLocaleTimeString('id-ID')
      };
      callbacks.onStateChange();
    } else {
      callbacks.onLog('ARP', `Cache hit di ${src.name}: ${nextHop.ip} → ${nextHop.mac}`);
    }

    // Step 2: 4x ICMP Echo Request & Echo Reply
    const totalPackets = 4;
    let sent = 0;
    let received = 0;
    const latencies = [];

    for (let seq = 1; seq <= totalPackets; seq++) {
      if (aborted) break;
      sent++;

      callbacks.onLog('ICMP', `Echo Request seq=${seq}: ${src.ip} → ${dst.ip}`);
      const reqAnim = await animatePath(state, path, 'ICMP_REQ', `ICMP Req #${seq}`, callbacks);

      if (!reqAnim.ok) {
        if (reqAnim.aborted) break;
        callbacks.onLog('ERROR', `ICMP Destination Unreachable (seq=${seq}) pada ${reqAnim.failedAt}`);
        callbacks.onProgress(renderResultHtml({
          src, dst,
          status: 'failure',
          title: `Request timed out / Link failure (seq=${seq})`,
          detail: `Koneksi terputus di segmen ${reqAnim.failedAt}.`,
          pathNames, sent, received, latencies
        }));
        await sleep(220);
        continue;
      }

      const reversePath = [...path].reverse();
      const ms = Number((1.2 + (path.length - 1) * 0.85 + Math.random() * 2.4).toFixed(2));
      const repAnim = await animatePath(state, reversePath, 'ICMP_REP', `Reply #${seq}`, callbacks);

      if (!repAnim.ok) {
        if (repAnim.aborted) break;
        callbacks.onLog('ERROR', `ICMP Echo Reply gagal kembali (seq=${seq}) pada ${repAnim.failedAt}`);
        continue;
      }

      received++;
      latencies.push(ms);
      callbacks.onLog('ICMP', `Echo Reply seq=${seq} from ${dst.ip}: bytes=32 time=${ms} ms TTL=64`);

      callbacks.onProgress(renderResultHtml({
        src, dst,
        status: 'success',
        title: `Ping berjalan (${seq}/${totalPackets}) — Reply from ${dst.ip}`,
        detail: evalRes.sameSubnet
          ? 'Komunikasi langsung dalam satu subnet.'
          : `Komunikasi lintas subnet melalui gateway ${devMap.get(evalRes.gatewayId)?.name}.`,
        pathNames, sent, received, latencies
      }));

      if (seq < totalPackets && !aborted) await sleep(180);
    }

    const finalStatus = aborted ? 'failure' : (received > 0 ? 'success' : 'failure');
    const finalTitle = aborted
      ? 'Simulasi Ping dihentikan oleh pengguna'
      : (received === totalPackets
        ? `Ping berhasil (${received}/${sent} Reply dari ${dst.ip})`
        : (received > 0 ? `Ping parsial (${received}/${sent} diterima)` : 'Destination unreachable (100% packet loss)'));

    if (aborted) {
      callbacks.onLog('WARNING', `Simulasi Ping ${src.name} → ${dst.name} dihentikan.`);
    } else if (received > 0) {
      callbacks.onLog('NETWORK', `Ping selesai: ${src.name} → ${dst.name} (${received}/${sent} diterima).`);
    }

    callbacks.onProgress(renderResultHtml({
      src, dst,
      status: finalStatus,
      title: finalTitle,
      detail: evalRes.sameSubnet
        ? 'Komunikasi berada dalam subnet yang sama.'
        : `Komunikasi lintas subnet melalui router ${devMap.get(evalRes.gatewayId)?.name}.`,
      pathNames, sent, received, latencies
    }));

    running = false;
    aborted = false;
    callbacks.onHighlightNodes([], null);
    callbacks.onStateChange();
  }

  function finishAbortedOrFailed(res, src, dst, pathNames, sent, received, latencies, callbacks) {
    if (res.aborted) {
      callbacks.onLog('WARNING', 'Simulasi dihentikan.');
    } else {
      callbacks.onLog('ERROR', `ARP gagal: jalur terputus pada ${res.failedAt || 'jaringan'}.`);
    }
    callbacks.onProgress(renderResultHtml({
      src, dst,
      status: 'failure',
      title: res.aborted ? 'Simulasi dihentikan' : 'ARP Request gagal — Jalur terputus',
      detail: res.aborted ? 'Dihentikan sebelum selesai.' : `Terputus pada ${res.failedAt}.`,
      pathNames, sent, received, latencies
    }));
    running = false;
    aborted = false;
    callbacks.onHighlightNodes([], null);
    callbacks.onStateChange();
  }

  return {
    isRunning,
    runPing,
    stopPing
  };
})();
