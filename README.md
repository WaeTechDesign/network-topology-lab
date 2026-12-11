# Network Topology Lab V2

Aplikasi web interaktif bertema **Network Operations Center (NOC)** untuk pembelajaran jaringan komputer. Dibangun menggunakan HTML5, CSS3, JavaScript ES6+, dan SVG tanpa backend maupun framework eksternal, sehingga dapat dijalankan langsung di browser dan kompatibel dengan GitHub Pages.

## Fitur Utama

1. **7 Topologi Jaringan Interaktif (SVG)**
   - Star Topology
   - Bus Topology (dengan shared backbone cable & terminator)
   - Ring Topology
   - Mesh Topology
   - Tree Topology (Core → Distribution → Access)
   - Hybrid Topology (gabungan segmen Star + segmen Ring)
   - Point-to-Point (P2P) Topology
   - Dilengkapi informasi cara kerja, struktur, kelebihan, kekurangan, contoh nyata, dampak gangguan, dan rekomendasi.

2. **Network Device Management**
   - Mendukung perangkat **Router, Switch, Hub, PC/Client, dan Server**.
   - Tambah perangkat baru, hapus perangkat, ubah nama (rename), ubah MAC Address, toggle Power On/Off, serta lihat tabel **ARP Cache** tiap perangkat.

3. **IP Address & Subnet Management**
   - Konfigurasi IPv4 Address, Subnet Mask, dan Default Gateway per perangkat.
   - Validasi format IPv4, contiguous subnet mask, deteksi IP duplikat/konflik, penolakan Network & Broadcast address sebagai host IP, serta validasi gateway dalam subnet.
   - **Batch Change IP Device**: atur Network Prefix, Subnet Mask, Starting Host ID, dan Gateway untuk semua perangkat, perangkat tertentu, atau perangkat yang belum memiliki IP.

4. **Network Simulation Engine (Ping, ARP, ICMP & Packet Animation)**
   - Simulasi **ARP Request & ARP Reply** sebelum komunikasi ICMP ketika MAC belum ada di ARP cache.
   - Simulasi **ICMP Echo Request / Echo Reply** (4 paket) dengan opsi **Stop Simulation**.
   - Validasi konektivitas berbasis graph, status perangkat, subnet, dan ketersediaan Router/Gateway dengan pesan error spesifik (*Destination unreachable*, *Network unreachable*, *IP address conflict*, *Invalid subnet configuration*, *Default gateway unavailable*, *No active network path*).
   - Animasi paket SVG yang membedakan jenis paket (ARP, ICMP Request, ICMP Reply).

5. **Fault Mode**
   - Putus/sambung kabel langsung pada diagram atau matikan/hidupkan perangkat.
   - Status perangkat (`ONLINE`, `UNREACHABLE`, `OFFLINE`) dihitung secara real-time berdasarkan konektivitas aktual graph jaringan.

6. **Network Event Log & Network Information Panel**
   - Log aktivitas bergaya terminal dengan timestamp, warna level, dan filter kategori (`INFO`, `ARP`, `ICMP`, `NETWORK`, `WARNING`, `ERROR`).
   - Panel informasi jaringan real-time (jumlah perangkat, online/offline, link aktif/terputus, Network Address, Broadcast Address, Subnet Mask, Network Type).

7. **Penyimpanan Konfigurasi**
   - Simpan & muat otomatis menggunakan **LocalStorage**.
   - **Export JSON** dan **Import JSON** dengan validasi skema.

## Cara Menjalankan Secara Lokal

1. Pastikan seluruh folder `network-topology-lab-v2/` tersedia.
2. Buka file `index.html` langsung di browser modern (Chrome, Edge, Firefox), **atau** jalankan server statis lokal:
   ```bash
   cd network-topology-lab-v2
   python -m http.server 8080
   ```
   Lalu buka `http://localhost:8080`.

## Cara Deploy ke GitHub Pages

1. Buat repository baru di GitHub (misalnya `network-topology-lab-v2`).
2. Unggah seluruh isi folder `network-topology-lab-v2/` ke root branch `main`.
3. Buka **Settings → Pages** di repository GitHub.
4. Pada **Build and deployment**, pilih **Deploy from a branch**.
5. Pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
6. Tunggu beberapa saat hingga situs aktif di `https://<username>.github.io/<repo-name>/`.

## Batasan Simulasi

- Aplikasi ini merupakan simulator pembelajaran front-end; tidak mengirim paket jaringan sungguhan, tidak melakukan ARP nyata di OS, dan tidak mengonfigurasi antarmuka jaringan fisik.
- Latensi (`ms`), TTL, tabel ARP, dan routing gateway disimulasikan di JavaScript berdasarkan topologi graph dan konfigurasi IPv4/subnet yang dimasukkan pengguna.
- Simulasi routing difokuskan pada komunikasi intra-subnet dan inter-subnet melalui satu atau lebih Router gateway dalam topologi aktif.
