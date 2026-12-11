# Network Topology Lab V2

Aplikasi web interaktif bertema **Network Operations Center (NOC)** untuk pembelajaran jaringan komputer. Dibangun menggunakan HTML5, CSS3, JavaScript ES6+, dan SVG tanpa backend maupun framework eksternal, sehingga dapat dijalankan langsung di browser dan kompatibel dengan GitHub Pages.

## Fitur Utama

1. **7 Topologi Jaringan Interaktif (SVG)**: Star, Bus, Ring, Mesh, Tree, Hybrid, dan Point-to-Point. Dilengkapi informasi cara kerja, struktur, kelebihan, kekurangan, contoh nyata, dampak gangguan, dan rekomendasi.
2. **Network Device Management**: Router, Switch, Hub, PC/Client, Server; tambah/hapus perangkat, rename, ubah MAC Address, power toggle, dan ARP Cache.
3. **IP Address & Subnet Management**: IPv4, subnet mask, gateway, validasi IP, deteksi konflik/duplikat, dan Batch Change IP Device.
4. **Network Simulation Engine**: simulasi ARP, ICMP Echo Request/Reply, packet animation, dan validasi konektivitas graph.
5. **Fault Mode**: putus/sambung kabel atau matikan/hidupkan perangkat.
6. **Network Event Log & Information Panel**: log aktivitas dan ringkasan jaringan real-time.
7. **Configuration Storage**: LocalStorage, Export JSON, dan Import JSON.

## Cara Menjalankan

Buka `index.html` di browser modern atau jalankan server statis:

```bash
python -m http.server 8080
```

Kemudian buka `http://localhost:8080`.

## Deploy GitHub Pages

Atur repository Settings → Pages → Deploy from a branch → pilih branch `master` dan folder `/ (root)`.

## Batasan Simulasi

Aplikasi ini merupakan simulator front-end. Tidak mengirim paket jaringan sungguhan atau mengonfigurasi antarmuka jaringan fisik. Latensi, TTL, ARP, dan routing disimulasikan di JavaScript berdasarkan graph dan konfigurasi IPv4/subnet.