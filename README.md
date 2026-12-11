# Network Topology Lab V3

Aplikasi web interaktif bertema **Network Operations Center (NOC)** untuk pembelajaran jaringan komputer, dilengkapi **Interactive Network Workspace & Custom Topology Builder** bergaya Cisco Packet Tracer. Dibangun menggunakan HTML5, CSS3, JavaScript ES6+, dan SVG tanpa backend maupun framework eksternal, serta kompatibel dengan GitHub Pages.

## Fitur Utama V3

1. **Custom Canvas & Device Palette (Baru di V3)**
   - Ruang kerja **Custom Canvas** kosong untuk merancang topologi jaringan secara bebas.
   - **Device Palette** terorganisir dalam kategori:
     - **Network Devices**: Router, Switch, Hub, Firewall, Access Point
     - **End Devices**: PC / Client, Laptop, Server, Printer, Generic Client
     - **Other**: Cloud, Internet, Generic Node
   - Klik atau drag-and-drop perangkat ke canvas; mendukung banyak instans dari tipe yang sama dengan penamaan otomatis (`Router1`, `Router2`, `PC1`, `PC2`, dst.).

2. **Interactive Canvas Workspace (Baru di V3)**
   - **Pan & Zoom**: Drag area kosong untuk pan, mouse wheel atau tombol `+`/`-` untuk zoom, Reset Zoom (`100%`), dan **Fit All**.
   - **Device Dragging**: Geser perangkat secara bebas (single atau multi-select dengan `Shift+Click`) sambil menjaga kabel tetap terhubung.
   - **Grid & Snap-to-Grid**: Opsi tampilan grid dan snap 20px, serta tombol **Reset Pos** untuk topologi preset.
   - **Fullscreen Mode**: Menggunakan Browser Fullscreen API (mendukung tombol `Esc` untuk keluar).

3. **Connection / Cable Builder & Waypoints (Baru di V3)**
   - Mode **Create Connection** dengan pemilihan interface/port sumber dan tujuan (*Gig0/0*, *Fa0/1*, *WLAN0*, dll.).
   - 5 jenis kabel: **Ethernet Straight-Through**, **Ethernet Crossover**, **Fiber Optic**, **Wireless**, dan **Automatic Connection**.
   - **Cable Waypoints (Bend Points)**: Double-click kabel atau klik `+ Bend Point` untuk menambahkan titik belok yang dapat digeser; dukungan toggle **Curved Cables**.
   - Validasi port terpakai, anti-self-loop, hapus kabel, dan detail koneksi saat kabel dipilih.

4. **7 Topologi Preset V2 (Dipertahankan)**
   - Star, Bus, Ring, Mesh, Tree, Hybrid (Star + Ring), dan Point-to-Point lengkap dengan materi pembelajaran.

5. **Device Properties, IP Management & Simulation Engine**
   - Panel properti kontekstual: General, Network Config (IPv4, Subnet Mask, Gateway, MAC), **Interfaces / Ports Table**, dan **ARP Cache Table**.
   - **Batch Change IP Device** dengan validasi kapasitas subnet dan deteksi konflik IP.
   - Simulasi logis **Ping, ARP Request/Reply, dan ICMP Echo Request/Reply** mengikuti graph aktual dan waypoint kabel.
   - **Fault Mode** untuk memutus/menyambung kabel dan mematikan/menghidupkan perangkat.

6. **Workspace Persistence (V3)**
   - Penyimpanan terpisah untuk Custom Canvas (`ntl_v3_custom_workspace`) dan Preset Topologies (`ntl_v3_preset_state`) tanpa menimpa data V2.
   - **Export & Import JSON** berversi (`version: 3`, kompatibel mundur dengan JSON V2) yang menyimpan posisi perangkat, kabel, port, waypoint, zoom, pan, grid, dan snap.

## Cara Menjalankan Secara Lokal

1. Buka `index.html` langsung di browser modern (Chrome, Edge, Firefox), **atau** jalankan server statis lokal:
   ```bash
   python -m http.server 8080
   ```
   Lalu buka `http://localhost:8080`.

## Cara Deploy ke GitHub Pages

1. Unggah seluruh isi folder `network-topology-lab-v2/` ke root branch `main` repository GitHub Anda.
2. Buka **Settings → Pages**.
3. Pilih **Deploy from a branch**, pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.

## Batasan Simulasi

- Aplikasi ini merupakan **simulasi logis** berbasis front-end; tidak mengirim paket jaringan sungguhan dan tidak mengemulasi karakteristik sinyal listrik/optik fisik pada jenis kabel.
- Latensi, ARP resolution, dan ICMP Echo Request/Reply disimulasikan di JavaScript berdasarkan graph koneksi aktual, status perangkat/kabel, serta konfigurasi IPv4/subnet/gateway.
