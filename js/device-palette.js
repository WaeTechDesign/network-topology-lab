'use strict';

window.NTL = window.NTL || {};

/**
 * Device Catalog, Categories, SVG Icons & Default Interfaces (Cisco Packet Tracer style)
 */
NTL.Palette = (() => {
  const CATALOG = {
    router: {
      type: 'router',
      label: 'Router',
      prefix: 'Router',
      category: 'network',
      interfaces: ['Gig0/0', 'Gig0/1', 'Gig0/2', 'Serial0/0']
    },
    switch: {
      type: 'switch',
      label: 'Switch',
      prefix: 'Switch',
      category: 'network',
      interfaces: ['Fa0/1', 'Fa0/2', 'Fa0/3', 'Fa0/4', 'Fa0/5', 'Fa0/6', 'Fa0/7', 'Fa0/8']
    },
    hub: {
      type: 'hub',
      label: 'Hub',
      prefix: 'Hub',
      category: 'network',
      interfaces: ['Port1', 'Port2', 'Port3', 'Port4', 'Port5', 'Port6']
    },
    firewall: {
      type: 'firewall',
      label: 'Firewall',
      prefix: 'FW',
      category: 'network',
      interfaces: ['Eth0/0 (WAN)', 'Eth0/1 (LAN)', 'Eth0/2 (DMZ)']
    },
    accesspoint: {
      type: 'accesspoint',
      label: 'Access Point',
      prefix: 'AP',
      category: 'network',
      interfaces: ['Eth0', 'WLAN0', 'WLAN1', 'WLAN2', 'WLAN3']
    },
    pc: {
      type: 'pc',
      label: 'PC / Client',
      prefix: 'PC',
      category: 'end',
      interfaces: ['Eth0']
    },
    laptop: {
      type: 'laptop',
      label: 'Laptop',
      prefix: 'Laptop',
      category: 'end',
      interfaces: ['Eth0', 'WLAN0']
    },
    server: {
      type: 'server',
      label: 'Server',
      prefix: 'Server',
      category: 'end',
      interfaces: ['Eth0', 'Eth1']
    },
    printer: {
      type: 'printer',
      label: 'Printer',
      prefix: 'Printer',
      category: 'end',
      interfaces: ['Eth0', 'WLAN0']
    },
    client: {
      type: 'client',
      label: 'Generic Client',
      prefix: 'Client',
      category: 'end',
      interfaces: ['Eth0']
    },
    cloud: {
      type: 'cloud',
      label: 'Cloud',
      prefix: 'Cloud',
      category: 'other',
      interfaces: ['Wan0', 'Wan1', 'Eth0']
    },
    internet: {
      type: 'internet',
      label: 'Internet',
      prefix: 'Internet',
      category: 'other',
      interfaces: ['Wan0', 'Wan1']
    },
    generic: {
      type: 'generic',
      label: 'Generic Node',
      prefix: 'Node',
      category: 'other',
      interfaces: ['Port0', 'Port1', 'Port2', 'Port3']
    }
  };

  const CATEGORIES = [
    { id: 'network', title: 'Network Devices', types: ['router', 'switch', 'hub', 'firewall', 'accesspoint'] },
    { id: 'end', title: 'End Devices', types: ['pc', 'laptop', 'server', 'printer', 'client'] },
    { id: 'other', title: 'Other', types: ['cloud', 'internet', 'generic'] }
  ];

  function getSpec(type) {
    return CATALOG[type] || CATALOG.generic;
  }

  function getInterfaces(type) {
    return [...getSpec(type).interfaces];
  }

  function getIconSvg(type) {
    switch (type) {
      case 'router':
        return '<circle r="17" fill="none" stroke="currentColor" stroke-width="2"/><path d="M-10 0 H10 M0 -10 V10 M-6 -6 L6 6 M6 -6 L-6 6" stroke="currentColor" stroke-width="1.8"/>';
      case 'switch':
        return '<rect x="-20" y="-10" width="40" height="20" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M-12 -3 H-2 M-12 3 H-2 M2 -3 H12 M2 3 H12" stroke="currentColor" stroke-width="2"/>';
      case 'hub':
        return '<rect x="-19" y="-9" width="38" height="18" rx="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="-9" cy="0" r="2.3" fill="currentColor"/><circle cx="0" cy="0" r="2.3" fill="currentColor"/><circle cx="9" cy="0" r="2.3" fill="currentColor"/>';
      case 'firewall':
        return '<rect x="-16" y="-14" width="32" height="28" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M-16 -4 H16 M-16 5 H16 M-4 -14 V-4 M6 -4 V5 M-4 5 V14" stroke="currentColor" stroke-width="1.6"/>';
      case 'accesspoint':
        return '<rect x="-14" y="2" width="28" height="10" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M-8 2 V-6 M8 2 V-6 M-13 -8 Q0 -19 13 -8 M-8 -4 Q0 -12 8 -4" fill="none" stroke="currentColor" stroke-width="1.8"/>';
      case 'laptop':
        return '<rect x="-15" y="-14" width="30" height="19" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M-20 11 H20 L16 5 H-16 Z" fill="none" stroke="currentColor" stroke-width="2"/>';
      case 'server':
        return '<rect x="-13" y="-17" width="26" height="34" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M-8 -7 H8 M-8 0 H8 M-8 7 H8" stroke="currentColor" stroke-width="2"/><circle cx="5" cy="-12" r="2" fill="#34d399"/>';
      case 'printer':
        return '<rect x="-15" y="-5" width="30" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M-10 -5 V-14 H10 V-5 M-9 5 H9 V14 H-9 Z" fill="none" stroke="currentColor" stroke-width="1.8"/>';
      case 'cloud':
      case 'internet':
        return '<path d="M-13 9 H13 A8 8 0 0 0 14 -6 A10 10 0 0 0 -6 -10 A9 9 0 0 0 -13 9 Z" fill="none" stroke="currentColor" stroke-width="2"/>';
      case 'generic':
        return '<polygon points="0,-17 16,-8 16,8 0,17 -16,8 -16,-8" fill="none" stroke="currentColor" stroke-width="2"/><circle r="4" fill="currentColor"/>';
      case 'pc':
      case 'client':
      default:
        return '<rect x="-16" y="-14" width="32" height="20" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M-7 12 H7 M0 6 V12" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="-9" r="2" fill="#34d399"/>';
    }
  }

  return {
    CATALOG,
    CATEGORIES,
    getSpec,
    getInterfaces,
    getIconSvg
  };
})();
