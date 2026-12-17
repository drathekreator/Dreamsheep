&lt;div align=&quot;center&quot;&gt;

&lt;img src=&quot;apps/production-pwa/public/assets/dreamsheep-logo-with-text.png&quot; alt=&quot;DREAMSHEEP Logo&quot; width=&quot;260&quot; /&gt;

### Sistem Pemantauan Mikroklimat & Otomasi Kandang Domba Berbasis IoT

*Termoregulasi Kipas Berbasis THI + Bioremediasi Amonia (NH₃) dengan Otomasi Lokal Tahan Gangguan Internet*

[Live PWA](https://www.google.com/search?q=https%3A%2F%2Fdreamsheep.web.id)
[Firebase RTDB](https://www.google.com/search?q=services%2Fbridge-worker%2Fsrc%2Ffirebase-bridge.mjs)
[MQTT TLS](https://www.google.com/search?q=services%2Fbridge-worker)
[Supabase](https://www.google.com/search?q=supabase%2Fmigrations)
[WhatsApp](https://www.google.com/search?q=services%2Fbridge-worker%2Fsrc%2Falerts.mjs)
[Firmware](https://www.google.com/search?q=firmware)

&lt;/div&gt;

## Ringkasan Proyek

**DREAMSHEEP** adalah sistem *cyber-physical* berbasis Internet of Things (IoT) yang dikembangkan bersama mitra **Domba Kiloan Kandangku** untuk memantau mikroklimat kandang domba secara *real-time* sekaligus mengendalikan kipas termoregulatif dan penyemprotan bioaktivator secara otomatis di lokasi.

- **Termoregulasi Berbasis THI:** Memantau suhu (°C) dan kelembapan relatif (% RH) dari dua titik sensor (**Node 1** & **Node 2**) untuk menghitung *Temperature-Humidity Index* (THI) dan mengendalikan kipas dengan histeresis serta proteksi *anti-chattering*.
- **Bioremediasi Amonia (NH₃):** Memantau indikator gas NH₃ (GPIO 34) dan menjalankan siklus penyemprotan bioaktivator 5 fase secara terukur agar emisi amonia terkendali tanpa membasahi alas kandang secara berlebihan.
- **Otomasi Lokal (*Edge-First Fail-Safe*):** Seluruh keputusan aktuator berjalan mandiri pada **ESP32 Main (Core 1)** tanpa menunggu koneksi internet, sehingga kandang tetap aman saat Wi-Fi atau server terganggu.
- **Pemantauan & Peringatan Dini:** Menyajikan dashboard *real-time* (status 4 tingkat LWSI), riwayat data & ekspor CSV, cache *offline* PWA, audit log, serta notifikasi **In-App** dan **WhatsApp** (*throttling* anti-spam 60 menit).

> **Batasan Sistem:** DREAMSHEEP bukan alat diagnosis klinis atau medis ternak. Pembacaan sensor gas ditampilkan sebagai **indikator NH₃**, dan status relay merepresentasikan status kendali logis perangkat.

## Arsitektur Sistem

```mermaid
flowchart LR
  subgraph EDGE["Edge IoT (Kandang Domba)"]
    direction LR
    N1["ESP32 Node 1 (GY-SHT31)"] -->|ESP-NOW| M["ESP32 Main"]
    N2["ESP32 Node 2 (GY-SHT31)"] -->|ESP-NOW| M
    M <--> NH3["Sensor NH3 (GPIO 34)"]
    M --> ACT["Kipas & Pompa (GPIO 27/26)"]
  end

  M -->|HTTPS| FB["Firebase RTDB (/Master · /Nodes · /History)"]
  FB -->|HTTPS| BW

  subgraph VM["Oracle Cloud VM"]
    direction TB
    MQ["Mosquitto Broker"] <-->|MQTT 8883| BW["Bridge Worker (Node.js)"]
  end

  BW <--> SB["Supabase (PostgreSQL · Realtime)"]
  SB <--> PWA["Vercel (Production PWA)"]
  PWA <-->|HTTPS| ED["End Device"]

  BW --> WAHA["WAHA NOWEB"]
  WAHA <--> WA["WhatsApp"]
  WA --> ED

  ED <--> USR["Peternak & Admin"]
```

### Tanggung Jawab Tiap Lapisan

| Lapisan | Lokasi | Tanggung Jawab Inti |
|---|---|---|
| **Edge Sensor Nodes** | [firmware/node/firmware\_node.ino](https://www.google.com/search?q=firmware%2Fnode%2Ffirmware_node.ino) | Membaca GY-SHT31 via I²C (`GPIO 18/19`), validasi rentang suhu `[-20..80] °C` & RH `[0..100] %`, lalu mengirim `struct Pesan {suhu, rh}` tiap **3 detik** melalui ESP-NOW Channel 1. |
| **Edge Master** | [firmware/master/DreamSheep\_Master.ino](https://www.google.com/search?q=firmware%2Fmaster%2FDreamSheep_Master.ino) | Core 1: agregasi `thiMax` (`NODE_TIMEOUT` 10 dtk), pembacaan NH₃ (`GPIO 34`, *warmup* 30 dtk), kendali otomatis kipas (`GPIO 27`) & pompa (`GPIO 26`). Core 0: sinkronisasi NTP (WIB) dan pengiriman HTTPS ke Firebase RTDB (`/Dream-Sheep` tiap **5 dtk**, `/Dream-Sheep/History` tiap **10 mnt** / event). |
| **Firebase RTDB** | Jalur `/Dream-Sheep` | Menjadi lapisan *ingress* data lapangan (`/Master`, `/Nodes`, `/History`) dari ESP32 Main melalui HTTPS sebelum dijemput oleh Oracle Cloud VM. |
| **Oracle Cloud VM** | [services/bridge-worker](https://www.google.com/search?q=services%2Fbridge-worker) | **Bridge Worker (Node.js)** + **Mosquitto Broker (MQTT 8883)**: *polling* `/Master` & `/Nodes` tiap **30 dtk** ke amplop MQTT v1, *spool* lokal atomik (`bridge-spool.json`) anti-outage, sinkronisasi `/History` tiap **60 dtk** (idempoten, tanpa alert WAHA), *watchdog* `DEVICE_OFFLINE` (60 dtk), serta pengiriman alert ke WAHA NOWEB. |
| **Supabase** | [supabase/migrations](https://www.google.com/search?q=supabase%2Fmigrations) | Autentikasi JWT, PostgreSQL dengan *Row-Level Security* (RLS), Realtime `telemetry`, `alerts` (`last_notified_at`), `notifications`, `audit_log` *append-only*, serta Storage (`avatars` WebP `256×256 <= 100 KB`). |
| **Production PWA** | [apps/production-pwa](https://www.google.com/search?q=apps%2Fproduction-pwa) | Aplikasi React 19 + Vite + Tailwind di **Vercel** (`dreamsheep.web.id`): dashboard *read-only* 4 tingkat LWSI, Realtime + *polling* 10 dtk, cache *offline* (`localStorage` + Workbox), riwayat 10 baris/halaman + ekspor CSV, serta Panel Admin (`Pengguna & WA`, `Audit Log`). |
| **WAHA NOWEB** | [services/bridge-worker/src/alerts.mjs](https://www.google.com/search?q=services%2Fbridge-worker%2Fsrc%2Falerts.mjs) | Gateway WhatsApp *opt-in* untuk notifikasi peringatan dan pemulihan dengan *throttling* 60 menit, deduplikasi nomor, dan *retry* otomatis `1 / 5 / 15` menit. |

## Aturan Otomasi & Notifikasi

### 1. Perhitungan & Klasifikasi THI
Rumus THI yang digunakan secara konsisten pada firmware lapangan, bridge worker, dan PWA:

```text
THI = 0.8 × T + (RH / 100) × (T − 14.4) + 46.4
```

Status kandang pada dashboard menggunakan **4 tingkat** (mengambil level terburuk antara THI dan indikator NH₃):

| Klasifikasi | Rentang THI | Rentang NH₃ | Indikasi |
|---|---|---|---|
| **Normal** | `< 78` | `≤ 20 ppm` | Kondisi kandang nyaman (`THI_MATI = 78`) |
| **Waspada** | `78 – < 80` | `> 20 – ≤ 40 ppm` | Zona histeresis / peningkatan beban panas atau amonia |
| **Bahaya** | `80 – < 84` | `> 40 ppm` | Stres panas / amonia tinggi (`THI_BATAS = 80`, memicu alert) |
| **Darurat** | `≥ 84` | — | LWSI *Emergency* — risiko stres panas kritis |

### 2. Kendali Aktuator Lokal (ESP32 Main, *Read-Only* di PWA)
- **Kipas Termoregulatif (`GPIO 27`, Active-LOW):** Menyala saat `thiMax ≥ 80,0`, mati saat `thiMax < 78,0` (histeresis) dengan durasi nyala minimum **`MIN_ON_MS = 15 detik`**, serta dipaksa menyala saat ada node putus (*failsafe* `NODE_TIMEOUT > 10 dtk`) atau selama fase `PRE_BLOW`/`MISTING`/`POST_BLOW`.
- **Pompa Bioaktivator (`GPIO 26`, Active-LOW):** Berjalan dalam siklus bioremediasi 5 fase saat *warmup* NH₃ `≥ 30 dtk` dan `nh3PPM > 20,0 ppm`:
  `STANDBY` → `PRE_BLOW (10 dtk)` → `MISTING (2 dtk, Pompa ON)` → `POST_BLOW (10 dtk)` → `RECOVERY (15 mnt)` → `STANDBY`.

### 3. Kebijakan Notifikasi & Routing WhatsApp
- **Throttling Anti-Spam 60 Menit:** Pesan WA dikirim segera saat anomali pertama kali muncul (`OPENED`), diulang maksimal **setiap 1 jam** jika kondisi belum membaik (`REMINDED` via `alerts.last_notified_at`), dan dikirim **1 kali saja** saat kondisi kembali normal (`RECOVERED`).
- **Routing Berbasis Peran (dengan Deduplikasi Nomor):**

| Kategori Alert | Jenis Pemicu | Penerima WhatsApp (*Opt-in*) | Notifikasi In-App |
|---|---|---|---|
| **Alert Kandang (`barn`)** | `THI_CRITICAL`, `TEMP_HIGH`, `HUMIDITY_HIGH`, `AMMONIA_HIGH` + *Recovery* | Peternak anggota farm terkait & Admin | Seluruh user berhak |
| **Alert Sistem (`system`)** | `DEVICE_OFFLINE`, `SENSOR_FAULT`, `RELAY_FAULT`, `COMMAND_FAILED` + *Recovery* | Admin sistem | Seluruh user berhak |

## Struktur Direktori

```text
Dreamsheep/
├── README.md
├── package.json                        # Contract test runner
├── apps/
│   └── production-pwa/                 # Aplikasi React 19 + Vite PWA (Vercel)
├── services/
│   └── bridge-worker/                  # Firebase Adapter, MQTT, Spool & WAHA Worker
├── firmware/                           # Firmware lapangan ESP32 (Arduino IDE)
│   ├── master/
│   │   └── DreamSheep_Master.ino       # ESP32 Main (ESP-NOW, NH3, Relay, Firebase)
│   └── node/
│       └── firmware_node.ino           # ESP32 Node 1 & 2 (GY-SHT31 -> ESP-NOW)
├── supabase/
│   └── migrations/                     # Skema PostgreSQL, RLS, Storage & RPC
├── tests/
│   ├── contract/                       # Validasi kontrak skema produksi
│   └── smoke/                          # Smoke test integrasi Supabase
└── docs/
    ├── README.md                       # Indeks dokumentasi sistem
    ├── SRS.md                          # Software Requirements Specification
    └── SDD.md                          # Software Design Description
```

## Quick Start

### 1. Production PWA (`apps/production-pwa`)
```bash
cp apps/production-pwa/.env.example apps/production-pwa/.env.local
# Isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY
npm --prefix apps/production-pwa install
npm --prefix apps/production-pwa run dev
```

### 2. Bridge Worker (`services/bridge-worker`)
```bash
cp services/bridge-worker/.env.example services/bridge-worker/.env
# Isi kredensial Firebase, MQTT 8883, Supabase service_role, dan WAHA
npm --prefix services/bridge-worker install
npm --prefix services/bridge-worker test
node services/bridge-worker/src/index.mjs
```

### 3. Firmware ESP32 (Arduino IDE)
Buka `firmware/node/firmware_node.ino` (untuk Node 1 & Node 2) dan `firmware/master/DreamSheep_Master.ino` (untuk ESP32 Main) pada Arduino IDE, sesuaikan alamat MAC serta kredensial lokal (disarankan disimpan di file terpisah yang di-ignore Git), lalu unggah ke masing-masing board ESP32.

## Pengujian & Quality Gates

```bash
# 1. Validasi kontrak skema Supabase produksi
npm run test:contract

# 2. Unit test Bridge Worker (ingestion, spool, throttling 60 menit, WAHA retry)
npm --prefix services/bridge-worker test

# 3. Build Production PWA + Service Worker
npm --prefix apps/production-pwa run build
```

## Indeks Dokumentasi

| Dokumen | Deskripsi |
|---|---|
| [docs/SRS.md](https://www.google.com/search?q=docs%2FSRS.md) | Spesifikasi kebutuhan sistem IoT & aplikasi produksi |
| [docs/SDD.md](https://www.google.com/search?q=docs%2FSDD.md) | Rancangan arsitektur, kontrak data, state machine, dan database |
| [services/bridge-worker/README.md](https://www.google.com/search?q=services%2Fbridge-worker%2FREADME.md) | Konfigurasi Bridge Worker, Mosquitto MQTT, dan Firebase RTDB Adapter |
| [docs/README.md](https://www.google.com/search?q=docs%2FREADME.md) | Indeks dokumentasi spesifikasi sistem |

## Tim Pengembang

**Tim DREAMSHEEP** — Program Studi **Teknologi Rekayasa Komputer**, Sekolah Vokasi **Institut Pertanian Bogor (IPB University)** (2026)  
Mitra Lapangan: **Domba Kiloan Kandangku**
