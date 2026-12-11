'use strict';

window.NTL = window.NTL || {};

/**
 * 7 Network Topology Presets, Positioning & Educational Metadata
 */
NTL.Topology = (() => {
  const INFO = {
    Star: {
      title: 'Star Topology',
      networkType: 'LAN Centralized (Star)',
      desc: 'Star topology — seluruh perangkat terhubung ke satu perangkat pusat (Switch/Hub).',
      explain: 'Topologi Star menempatkan satu perangkat pusat sebagai penghubung seluruh node. Perangkat pusat umumnya berupa Switch atau Hub. Setiap komputer memiliki jalur kabel UTP tersendiri menuju perangkat pusat.',
      structure: 'Router → Switch Pusat → PC-1 s.d. PC-5 & Server-1. Setiap endpoint memiliki koneksi point-to-point ke switch.',
      flow: 'Ketika PC-1 mengirim frame ke PC-2, frame diterima oleh Switch. Switch memeriksa tabel MAC address dan meneruskan frame hanya ke port tujuan (atau broadcast jika ARP Request).',
      pros: 'Mudah dikelola dan dikembangkan. Kerusakan satu kabel klien tidak memengaruhi klien lain. Troubleshooting sangat mudah.',
      cons: 'Sangat bergantung pada switch pusat (single point of failure). Membutuhkan kabel lebih banyak dibandingkan Bus.',
      example: 'Jaringan LAN laboratorium komputer, kantor modern, sekolah, dan jaringan rumah.',
      advice: 'Sangat direkomendasikan untuk LAN modern. Gunakan managed switch dan sediakan redundansi uplink untuk jaringan kritis.',
      fault: 'Kerusakan switch pusat memutus seluruh klien. Kerusakan kabel satu klien hanya mengisolasi klien tersebut.'
    },
    Bus: {
      title: 'Bus Topology',
      networkType: 'Shared Medium (Bus)',
      desc: 'Bus topology — semua perangkat berbagi satu kabel backbone utama.',
      explain: 'Topologi Bus menghubungkan seluruh perangkat ke satu kabel utama yang disebut backbone. Setiap perangkat terhubung ke kabel utama melalui tap/drop cable dan terminator di kedua ujung.',
      structure: 'Satu kabel backbone horizontal, dengan Router, PC, dan Server terhubung melalui jalur cabang.',
      flow: 'Sinyal data disebarkan sepanjang kabel backbone ke semua perangkat. Hanya perangkat dengan alamat tujuan yang sesuai yang memproses paket.',
      pros: 'Struktur sederhana, hemat kabel, dan biaya instalasi awal rendah untuk jaringan sangat kecil.',
      cons: 'Backbone menjadi titik kegagalan tunggal. Rawan collision pada media bersama dan performa turun saat trafik meningkat.',
      example: 'Ethernet koaksial klasik (10BASE2, 10BASE5) dan beberapa bus industri.',
      advice: 'Gunakan sebagai referensi pembelajaran media bersama. Untuk implementasi baru, gunakan Star dengan Switch.',
      fault: 'Putusnya kabel backbone melumpuhkan segmen jaringan. Putusnya satu drop cable hanya mengisolasi perangkat pada cabang itu.'
    },
    Ring: {
      title: 'Ring Topology',
      networkType: 'Closed Loop (Ring)',
      desc: 'Ring topology — setiap perangkat terhubung membentuk jalur melingkar tertutup.',
      explain: 'Topologi Ring menghubungkan setiap node dengan tepat dua node tetangganya sehingga membentuk cincin tertutup.',
      structure: 'Router terhubung ke PC-1, PC-1 ke PC-2, ..., hingga node terakhir kembali terhubung ke Router.',
      flow: 'Data bergerak secara berurutan dari satu node ke node berikutnya mengelilingi ring hingga mencapai tujuan. Pada Token Ring, transmisi dikendalikan token.',
      pros: 'Alur transmisi teratur, meminimalkan collision, dan setiap node mendapat kesempatan akses media yang adil.',
      cons: 'Pada single-ring, putusnya satu kabel atau matinya satu node dapat memutus komunikasi jalur tersebut kecuali ada jalur balik/dual-ring.',
      example: 'Token Ring (IEEE 802.5), FDDI, dan jaringan ring metro/industri dengan proteksi ring.',
      advice: 'Terapkan mekanisme dual-ring atau spanning tree / ring protection jika membutuhkan ketersediaan tinggi.',
      fault: 'Satu link putus memaksa lalu lintas berbalik arah (jika dua arah tersedia) atau memutus ring jika dua titik terganggu.'
    },
    Mesh: {
      title: 'Mesh Topology',
      networkType: 'Redundant Interconnected (Mesh)',
      desc: 'Mesh topology — perangkat memiliki banyak jalur koneksi alternatif.',
      explain: 'Topologi Mesh menghubungkan perangkat ke beberapa perangkat lain sekaligus. Full Mesh menghubungkan setiap node ke semua node lain; Partial Mesh menghubungkan node-node strategis.',
      structure: 'Router dan node-node lain saling terhubung membentuk jaringan berjalur ganda (multi-path).',
      flow: 'Jika jalur terpendek terputus, algoritma routing/switching secara otomatis mengalihkan paket melalui jalur alternatif yang masih aktif.',
      pros: 'Toleransi kesalahan (fault tolerance) sangat tinggi dan tidak bergantung pada satu jalur tunggal.',
      cons: 'Membutuhkan banyak kabel, port antarmuka, biaya tinggi, dan kompleksitas routing lebih besar.',
      example: 'Backbone ISP, jaringan antar-router WAN, data center spine-leaf, dan wireless mesh.',
      advice: 'Gunakan Full Mesh hanya untuk node inti yang jumlahnya kecil; gunakan Partial Mesh untuk efisiensi biaya pada skala besar.',
      fault: 'Putusnya satu atau dua link umumnya tidak menghentikan komunikasi karena masih tersedia jalur cadangan.'
    },
    Tree: {
      title: 'Tree Topology',
      networkType: 'Hierarchical LAN (Tree)',
      desc: 'Tree topology — struktur hierarkis bertingkat (Core → Distribution → Access).',
      explain: 'Topologi Tree menggabungkan beberapa topologi Star secara bertingkat membentuk hierarki seperti pohon.',
      structure: 'Router → Core Switch → Distribution Switch (Dist-1 & Dist-2) → Access PC & Server.',
      flow: 'Trafik dari lapisan Access naik ke Distribution Switch, lalu ke Core Switch atau Router sesuai tujuan subnet/segmen.',
      pros: 'Skalabilitas tinggi, memudahkan segmentasi departemen/gedung, dan terstruktur rapi.',
      cons: 'Kegagalan pada Core Switch atau Distribution Switch memutus seluruh cabang di bawahnya.',
      example: 'Jaringan kampus universitas, gedung bertingkat, dan perusahaan multi-divisi.',
      advice: 'Pisahkan layer Core, Distribution, dan Access dengan jelas serta tambahkan link redundan pada layer atas.',
      fault: 'Gangguan Core Switch berdampak ke seluruh cabang; gangguan Dist-1 hanya memutus cabang di bawah Dist-1.'
    },
    Hybrid: {
      title: 'Hybrid Topology',
      networkType: 'Multi-Topology (Star + Ring)',
      desc: 'Hybrid topology — menggabungkan segmen Star dan segmen Ring melalui Core Switch.',
      explain: 'Topologi Hybrid mengombinasikan dua atau lebih topologi berbeda dalam satu arsitektur terpadu. Simulasi ini menggabungkan cabang Star di sisi kiri dan segmen Ring di sisi kanan.',
      structure: 'Router → Core Switch → Cabang Star (Star Switch + PC/Server) di kiri & Cabang Ring (4 node melingkar) di kanan.',
      flow: 'Core Switch menjembatani komunikasi antara perangkat di segmen Star dan segmen Ring maupun menuju Router.',
      pros: 'Sangat fleksibel mengikuti kebutuhan fisik tiap gedung/divisi dan memadukan keunggulan masing-masing topologi.',
      cons: 'Desain, dokumentasi, dan troubleshooting lebih kompleks serta biaya perangkat lebih tinggi.',
      example: 'Jaringan korporasi dengan LAN Star di tiap lantai dan backbone Ring antar-gedung.',
      advice: 'Dokumentasikan batas antar-segmen dengan jelas dan pastikan Core Switch memiliki kapasitas dan redundansi memadai.',
      fault: 'Gangguan pada Star Switch hanya berdampak pada segmen Star; gangguan satu link di Ring masih dapat dilewati sisi lain ring, sedangkan gangguan Core memisahkan kedua segmen.'
    },
    P2P: {
      title: 'Point-to-Point Topology',
      networkType: 'Dedicated Link (P2P)',
      desc: 'Point-to-Point — koneksi langsung antara dua endpoint melalui satu link khusus.',
      explain: 'Point-to-Point menghubungkan tepat dua perangkat secara langsung tanpa perangkat perantara.',
      structure: 'Router-A ↔ Link Dedicated ↔ Router-B (atau dua endpoint langsung).',
      flow: 'Paket dikirim langsung dari endpoint A ke endpoint B pada satu jalur khusus dengan latensi minimal.',
      pros: 'Sangat sederhana, latensi rendah, bandwidth penuh untuk dua node, dan mudah dianalisis.',
      cons: 'Tidak dapat melayani lebih dari dua endpoint pada satu link dan tidak memiliki jalur cadangan jika link putus.',
      example: 'Leased line antar-kantor cabang, link microwave P2P, dan koneksi serial antar-router.',
      advice: 'Gunakan enkripsi (IPsec/WireGuard) dan link cadangan apabila membawa trafik produksi penting.',
      fault: 'Jika satu-satunya link putus, komunikasi antara kedua perangkat langsung terhenti total.'
    },
    Custom: {
      title: 'Custom Canvas Workspace',
      networkType: 'Custom User-Defined Topology',
      desc: 'Custom Canvas — rancang topologi bebas dari ruang kerja kosong seperti Cisco Packet Tracer.',
      explain: 'Mode Custom Canvas memungkinkan pengguna menambahkan berbagai jenis perangkat jaringan dan end-device, memposisikannya secara bebas, serta menghubungkannya menggunakan beragam jenis kabel dan port.',
      structure: 'Ditentukan sepenuhnya oleh pengguna melalui Device Palette dan Cable Builder.',
      flow: 'Simulasi Ping, ARP, dan ICMP mengikuti graph koneksi aktual (BFS) beserta validasi subnet dan gateway router.',
      pros: 'Fleksibilitas penuh untuk merancang skenario jaringan kompleks, multi-subnet, dan eksperimen topologi custom.',
      cons: 'Membutuhkan perencanaan pengalamatan IP, gateway, dan koneksi port yang tepat oleh pengguna.',
      example: 'Perancangan topologi lab kampus, simulasi multi-router WAN, dan uji skenario VLAN/DMZ.',
      advice: 'Gunakan Device Palette untuk menambah perangkat, Create Connection untuk memasang kabel antar-port, lalu uji dengan Ping Simulation.',
      fault: 'Setiap kabel dapat diputus atau diberi bend point; matikan perangkat atau putus kabel untuk mengamati dampak pada graph aktual.'
    }
  };

  function makeDevice(id, name, type, ip, mask = '255.255.255.0', gateway = '192.168.1.1', x = 0, y = 0, customPos = false) {
    return {
      id,
      name,
      type,
      ip,
      subnetMask: mask,
      mac: NTL.IP.generateMac(id + 1),
      gateway: type === 'router' ? '' : gateway,
      powerOn: true,
      status: 'ONLINE',
      arpCache: {},
      x,
      y,
      customPos
    };
  }

  function createPreset(type) {
    if (type === 'Custom') {
      return { type: 'Custom', devices: [], links: [] };
    }
    let devices = [];
    let links = [];

    if (type === 'Star') {
      devices = [
        makeDevice(0, 'Router-1', 'router', '192.168.1.1'),
        makeDevice(1, 'Core-Switch', 'switch', '192.168.1.2'),
        makeDevice(2, 'PC-1', 'pc', '192.168.1.10'),
        makeDevice(3, 'PC-2', 'pc', '192.168.1.11'),
        makeDevice(4, 'PC-3', 'pc', '192.168.1.12'),
        makeDevice(5, 'PC-4', 'pc', '192.168.1.13'),
        makeDevice(6, 'Server-1', 'server', '192.168.1.20')
      ];
      links = [
        { a: 0, b: 1, cut: false },
        { a: 1, b: 2, cut: false },
        { a: 1, b: 3, cut: false },
        { a: 1, b: 4, cut: false },
        { a: 1, b: 5, cut: false },
        { a: 1, b: 6, cut: false }
      ];
    } else if (type === 'Bus') {
      devices = [
        makeDevice(0, 'Router-1', 'router', '192.168.1.1'),
        makeDevice(1, 'PC-1', 'pc', '192.168.1.10'),
        makeDevice(2, 'PC-2', 'pc', '192.168.1.11'),
        makeDevice(3, 'PC-3', 'pc', '192.168.1.12'),
        makeDevice(4, 'PC-4', 'pc', '192.168.1.13'),
        makeDevice(5, 'Server-1', 'server', '192.168.1.20')
      ];
      // Shared bus modeled logically via hub/router backbone links for pathing
      links = [
        { a: 0, b: 1, cut: false },
        { a: 1, b: 2, cut: false },
        { a: 2, b: 3, cut: false },
        { a: 3, b: 4, cut: false },
        { a: 4, b: 5, cut: false }
      ];
    } else if (type === 'Ring') {
      devices = [
        makeDevice(0, 'Router-1', 'router', '192.168.1.1'),
        makeDevice(1, 'PC-1', 'pc', '192.168.1.10'),
        makeDevice(2, 'PC-2', 'pc', '192.168.1.11'),
        makeDevice(3, 'PC-3', 'pc', '192.168.1.12'),
        makeDevice(4, 'PC-4', 'pc', '192.168.1.13'),
        makeDevice(5, 'Server-1', 'server', '192.168.1.20')
      ];
      links = devices.map((d, i) => ({
        a: d.id,
        b: devices[(i + 1) % devices.length].id,
        cut: false
      }));
    } else if (type === 'Mesh') {
      devices = [
        makeDevice(0, 'Router-1', 'router', '192.168.1.1'),
        makeDevice(1, 'PC-1', 'pc', '192.168.1.10'),
        makeDevice(2, 'PC-2', 'pc', '192.168.1.11'),
        makeDevice(3, 'PC-3', 'pc', '192.168.1.12'),
        makeDevice(4, 'PC-4', 'pc', '192.168.1.13'),
        makeDevice(5, 'Server-1', 'server', '192.168.1.20')
      ];
      for (let i = 0; i < devices.length; i++) {
        for (let j = i + 1; j < devices.length; j++) {
          if (i === 0 || j === i + 1 || j === i + 2) {
            links.push({ a: i, b: j, cut: false });
          }
        }
      }
    } else if (type === 'Tree') {
      devices = [
        makeDevice(0, 'Router-1', 'router', '192.168.1.1'),
        makeDevice(1, 'Core-Switch', 'switch', '192.168.1.2'),
        makeDevice(2, 'Dist-Switch-1', 'switch', '192.168.1.3'),
        makeDevice(3, 'Dist-Switch-2', 'switch', '192.168.1.4'),
        makeDevice(4, 'PC-1', 'pc', '192.168.1.10'),
        makeDevice(5, 'PC-2', 'pc', '192.168.1.11'),
        makeDevice(6, 'PC-3', 'pc', '192.168.1.12'),
        makeDevice(7, 'Server-1', 'server', '192.168.1.20')
      ];
      links = [
        { a: 0, b: 1, cut: false },
        { a: 1, b: 2, cut: false },
        { a: 1, b: 3, cut: false },
        { a: 2, b: 4, cut: false },
        { a: 2, b: 5, cut: false },
        { a: 3, b: 6, cut: false },
        { a: 3, b: 7, cut: false }
      ];
    } else if (type === 'Hybrid') {
      devices = [
        makeDevice(0, 'Router-1', 'router', '192.168.1.1'),
        makeDevice(1, 'Core-Switch', 'switch', '192.168.1.2'),
        makeDevice(2, 'Star-Switch', 'switch', '192.168.1.3'),
        makeDevice(3, 'Star-PC-1', 'pc', '192.168.1.10'),
        makeDevice(4, 'Star-PC-2', 'pc', '192.168.1.11'),
        makeDevice(5, 'Star-Server', 'server', '192.168.1.20'),
        makeDevice(6, 'Ring-PC-1', 'pc', '192.168.1.30'),
        makeDevice(7, 'Ring-PC-2', 'pc', '192.168.1.31'),
        makeDevice(8, 'Ring-PC-3', 'pc', '192.168.1.32'),
        makeDevice(9, 'Ring-PC-4', 'pc', '192.168.1.33')
      ];
      links = [
        { a: 0, b: 1, cut: false },
        { a: 1, b: 2, cut: false },
        { a: 2, b: 3, cut: false },
        { a: 2, b: 4, cut: false },
        { a: 2, b: 5, cut: false },
        { a: 1, b: 6, cut: false },
        { a: 6, b: 7, cut: false },
        { a: 7, b: 8, cut: false },
        { a: 8, b: 9, cut: false },
        { a: 9, b: 6, cut: false }
      ];
    } else {
      // P2P
      devices = [
        makeDevice(0, 'Router-A', 'router', '192.168.1.1'),
        makeDevice(1, 'Router-B', 'router', '192.168.1.2')
      ];
      links = [{ a: 0, b: 1, cut: false }];
    }

    computePositions(type, devices);
    return { type, devices, links };
  }

  function computePositions(type, devices, forceReset = false) {
    if (!devices || devices.length === 0 || type === 'Custom') return;

    const setPos = (d, x, y) => {
      if (!forceReset && d.customPos) return;
      d.x = x;
      d.y = y;
      if (forceReset) d.customPos = false;
    };

    if (type === 'Star') {
      const preset = [
        [430, 62], [430, 175],
        [150, 325], [290, 385], [430, 325], [570, 385], [710, 325]
      ];
      devices.forEach((d, i) => {
        if (preset[i]) {
          setPos(d, preset[i][0], preset[i][1]);
        } else {
          const extraIdx = i - preset.length;
          setPos(d, 130 + (extraIdx % 6) * 120, 455 + Math.floor(extraIdx / 6) * 95);
        }
      });
    } else if (type === 'Bus') {
      setPos(devices[0], 430, 75);
      const rest = devices.slice(1);
      const step = rest.length > 1 ? 640 / (rest.length - 1) : 0;
      rest.forEach((d, i) => {
        setPos(d, rest.length === 1 ? 430 : Math.round(110 + i * step), 355);
      });
    } else if (type === 'Ring' || type === 'Mesh') {
      const rx = 270;
      const ry = 165;
      devices.forEach((d, i) => {
        const angle = (-90 + (i * 360) / devices.length) * (Math.PI / 180);
        setPos(d, Math.round(430 + rx * Math.cos(angle)), Math.round(250 + ry * Math.sin(angle)));
      });
    } else if (type === 'Tree') {
      const preset = [
        [430, 56],
        [430, 152],
        [235, 256],
        [625, 256],
        [135, 380],
        [315, 380],
        [545, 380],
        [725, 380]
      ];
      devices.forEach((d, i) => {
        if (preset[i]) {
          setPos(d, preset[i][0], preset[i][1]);
        } else {
          const extra = i - preset.length;
          setPos(d, 110 + (extra % 6) * 125, 465 + Math.floor(extra / 6) * 90);
        }
      });
    } else if (type === 'Hybrid') {
      // Distinct Star (left) + Ring (right) layout
      const preset = [
        [430, 54],   // 0: Router-1
        [430, 150],  // 1: Core-Switch
        [200, 245],  // 2: Star-Switch
        [95, 375],   // 3: Star-PC-1
        [200, 395],  // 4: Star-PC-2
        [305, 375],  // 5: Star-Server
        [650, 180],  // 6: Ring-PC-1
        [755, 275],  // 7: Ring-PC-2
        [650, 375],  // 8: Ring-PC-3
        [545, 275]   // 9: Ring-PC-4
      ];
      devices.forEach((d, i) => {
        if (preset[i]) {
          setPos(d, preset[i][0], preset[i][1]);
        } else {
          const extra = i - preset.length;
          setPos(d, 110 + (extra % 6) * 125, 470 + Math.floor(extra / 6) * 90);
        }
      });
    } else {
      // P2P
      if (devices[0]) setPos(devices[0], 240, 250);
      if (devices[1]) setPos(devices[1], 620, 250);
      devices.slice(2).forEach((d, i) => {
        setPos(d, 180 + (i % 5) * 125, 410 + Math.floor(i / 5) * 90);
      });
    }
  }

  return { INFO, createPreset, computePositions, makeDevice };
})();
