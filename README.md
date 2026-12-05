# AI Helpdesk Kampus ITB Yadika

Aplikasi web **AI Helpdesk Kampus ITB Yadika** adalah asisten virtual berbasis web yang dirancang untuk membantu mahasiswa mendapatkan informasi layanan akademik kampus secara cepat, akurat, dan interaktif—khususnya terkait **KRS (Kartu Rencana Studi)**, **KKN (Kuliah Kerja Nyata)**, **SKKM (Satuan Kredit Kegiatan Mahasiswa)**, **Skripsi / Tugas Akhir**, **Pembayaran UKT**, **Cuti Kuliah**, dan **Wisuda / Yudisium**.

Aplikasi ini dibangun dengan arsitektur **statis / stateless tanpa database eksternal** (tanpa MySQL, PostgreSQL, atau SQLite). Seluruh riwayat percakapan, `sessionId`, dan pengaturan endpoint disimpan secara lokal di `localStorage` browser, sehingga aman dan ringan dijalankan di server lokal maupun GitHub Pages.

---

## Fitur Utama

- **Desain UI Neo-Brutalism Cyan (Light & Dark Mode):** Tampilan tegas dengan border hitam/cyan solid (`2px`–`3px`), sudut tajam (`2px`), *hard offset shadow* tanpa blur, aksen Electric Cyan (`#00E5FF` / `#00F0FF`), efek tekan fisik pada tombol, serta tombol toggle **Mode Terang / Mode Gelap** (`[data-theme="dark"]`) yang tersimpan di `localStorage`.
- **Integrasi AI Dual-Mode (n8n Webhook & OpenRouter Fallback):**
  - Mode utama mengirim payload standar `{ "chatInput": "...", "sessionId": "..." }` ke **Webhook n8n** dan membaca respons `{ "output": "..." }`.
  - Mode **OpenRouter API** tersedia sebagai opsi *standalone* maupun *auto-fallback* ketika server n8n sedang offline.
- **Pilihan Topik Cepat Akademik:** Tombol pintas untuk topik **KRS**, **KKN**, **SKKM**, **Skripsi**, **UKT**, **Cuti Kuliah**, dan **Wisuda**.
- **Indikator Status Koneksi Real-Time:** Menampilkan status koneksi (`Terhubung ke n8n`, `Fallback Siap`, `n8n Tidak Terjangkau`) beserta tombol **Uji Koneksi**.
- **Tampilan Jawaban Terformat (Markdown):** Mendukung *heading*, daftar poin/bernomor, *bold*, *italic*, *blockquote*, tautan, dan blok kode dengan *HTML escaping* untuk keamanan (anti-XSS).
- **Manajemen Riwayat Lokal (`localStorage`):** Dilengkapi tombol **Ekspor** (unduh ke file `.md`) dan **Hapus Chat** dengan dialog konfirmasi.
- **Penanganan Error & Batasan Cakupan (Scope Guard):** Menangani kegagalan jaringan/timeout, respons kosong dari LLM, serta menolak pertanyaan di luar cakupan akademik kampus secara sopan.

---

## Manfaat

1. **Bagi Mahasiswa:** Memperoleh jawaban cepat 24/7 seputar prosedur dan persyaratan akademik (KRS, KKN, SKKM, Skripsi) tanpa harus menunggu antrean layanan administrasi.
2. **Bagi Bagian Akademik / BAAK:** Mengurangi beban pertanyaan berulang (*frequently asked questions*) karena ditangani otomatis oleh workflow AI berbasis *knowledge base*.
3. **Bagi Pengembang / Akademisi:** Menjadi implementasi nyata alur **Input → AI Processing → Output** dengan arsitektur modular yang bersih, aman, dan mudah direplikasi.

---

## Arsitektur & Alur Kerja (Workflow)

```mermaid
flowchart TD
    A["Mahasiswa / Frontend Web (index.html + app.js)"] -->|"POST { chatInput, sessionId }"| B{"Mode Backend AI"}
    B -->|"Mode n8n / Auto"| C["n8n Chat Trigger Webhook"]
    C --> D["Databse validation (n8n Data Table: faq_akademik)"]
    D --> E["Check Context and Search FAQ (Code Node)"]
    E --> F{"Found Relevant FAQ?"}
    F -->|"false (Sapaan / Out of Scope / Tidak Ditemukan)"| G["Return Context Fallback"]
    F -->|"true (readyForAI = true)"| H["AI Agent + DeepSeek Chat Model"]
    H --> I["Ensure Non-Empty Output (Guard Node)"]
    G --> J["Response JSON { output }"]
    I --> J
    B -->|"Mode OpenRouter / Auto Fallback"| K["Scope Guard + OpenRouter API"]
    K --> J
    J --> L["Render Markdown & Simpan ke localStorage"]
```

---

## Analisis Bug Workflow n8n (`syarat krs?` → `{ "output": "" }`)

Berdasarkan pemeriksaan pada file export workflow [`workflow/Dwi Lukman Saputro.json`](workflow/Dwi%20Lukman%20Saputro.json), ditemukan penyebab mengapa input `'syarat krs?'` menghasilkan `{ "output": "" }`:

1. **Nama Model pada Node `DeepSeek Chat Model`:**
   Node `DeepSeek Chat Model` (`@n8n/n8n-nodes-langchain.lmChatDeepSeek`) dikonfigurasi menggunakan `"model": "deepseek-v4-pro"`. Pada API resmi DeepSeek, nama model standar adalah `deepseek-chat` atau `deepseek-reasoner`. Jika model tidak dikenali atau mengembalikan teks pada field `reasoning_content` sementara `content` kosong, node `AI Agent` (`typeVersion: 3.1`) menerima isi pesan kosong (`""`) dan mengeluarkan `{ "output": "" }`.
2. **Tidak Ada Node Penjaga (*Fallback Guard*) Setelah `AI Agent`:**
   Node `Chat Trigger` menggunakan `"responseMode": "lastNode"`. Cabang `false` pada `Found Relevant FAQ?` sudah memiliki node `Return Context Fallback` yang menjamin field `output` terisi, sedangkan cabang `true` langsung berakhir di `AI Agent` tanpa validasi output.

### Solusi yang Diterapkan
Versi perbaikan telah disediakan pada [`workflow/Dwi Lukman Saputro (Fixed).json`](workflow/Dwi%20Lukman%20Saputro%20(Fixed).json):
- Mengubah model pada `DeepSeek Chat Model` menjadi `"deepseek-chat"`.
- Menambahkan node Code **`Ensure Non-Empty Output`** setelah `AI Agent` agar jika `AI Agent` menghasilkan string kosong, sistem otomatis melakukan *fallback* ke data `info` / `context` dari `Check Context and Search FAQ`.

---

## Struktur Folder Proyek

```text
UAS-AI-Helpdesk-Kampus/
├── index.html                                  # Halaman utama antarmuka web (statis)
├── README.md                                   # Dokumentasi proyek
├── assets/
│   ├── css/
│   │   └── style.css                           # Styling Neo-Brutalism Cyan (Light & Dark Mode)
│   ├── img/
│   │   └── profile.jpg                         # Avatar/ikon profil header
│   └── js/
│       ├── config.js                           # Konfigurasi endpoint, topik cepat, & scope
│       └── app.js                              # Logic chat, API client, Markdown, & localStorage
├── docs/
│   ├── light-theme.png                         # Screenshot antarmuka Mode Terang
│   ├── dark-theme.png                          # Screenshot antarmuka Mode Gelap
│   ├── syarat-krs.png                          # Screenshot contoh tanya jawab KRS
│   ├── syarat-kkn.png                          # Screenshot contoh tanya jawab KKN
│   ├── syarat-skkm.png                         # Screenshot contoh tanya jawab SKKM
│   ├── syarat-skripsi&validasigame.png         # Screenshot contoh tanya jawab Skripsi & Scope Guard
│   └── TC-AI-HELPDESK-KAMPUS.mp4               # Video demo penggunaan aplikasi
└── workflow/
    ├── Dwi Lukman Saputro.json                 # File export workflow n8n asli
    └── Dwi Lukman Saputro (Fixed).json         # File export workflow n8n yang sudah diperbaiki
```

---

## Panduan Menjalankan di Server Lokal

> **Catatan:** Karena `assets/js/app.js` menggunakan ES Modules (`type="module"`), jalankan aplikasi melalui server HTTP lokal (bukan `file://`).

### 1. Menggunakan VS Code Live Server
1. Buka folder proyek `UAS-AI-Helpdesk-Kampus` di Visual Studio Code.
2. Klik kanan pada `index.html` → pilih **Open with Live Server**.
3. Aplikasi akan terbuka di `http://127.0.0.1:5500`.

### 2. Menggunakan PHP Built-in Server
Pastikan PHP sudah terpasang, lalu jalankan di terminal pada folder proyek:
```bash
php -S localhost:8000
```
Buka browser ke `http://localhost:8000`.

### 3. Menggunakan XAMPP
1. Salin folder proyek ke `C:\xampp\htdocs\UAS-AI-Helpdesk-Kampus`.
2. Jalankan **Apache** dari XAMPP Control Panel.
3. Akses melalui browser: `http://localhost/UAS-AI-Helpdesk-Kampus/`.

### 4. Konfigurasi Koneksi AI (n8n / OpenRouter)
1. Klik tombol **Pengaturan** di pojok kanan atas aplikasi.
2. Untuk **n8n**: secara default aplikasi sudah terhubung ke endpoint Webhook Chat Trigger n8n (`https://n8n.yadikazone.my.id/webhook/8f5d2610-0501-462f-8664-fb0d2341a007/chat`) dengan mode `Auto`. Jika ingin menggunakan server n8n lokal, ganti URL-nya ke `http://localhost:5678/webhook/8f5d2610-0501-462f-8664-fb0d2341a007/chat` dan pastikan workflow aktif serta mengizinkan CORS dari origin Anda.
3. Untuk **Mode Standalone (OpenRouter)**: pilih mode `OpenRouter API` atau `Auto`, lalu masukkan OpenRouter API Key Anda (disimpan aman hanya di `localStorage` browser).

---

## Demo Online (GitHub Pages)
Aplikasi statis ini juga dapat diakses langsung secara online melalui GitHub Pages (tanpa database eksternal):
- **Live App:** [https://nzxt0987.github.io/UAS-AI-Helpdesk-Kampus/](https://nzxt0987.github.io/UAS-AI-Helpdesk-Kampus/)

---

## Screenshot & Video Demo

### Screenshot Antarmuka

#### 1. Tampilan Mode Terang & Mode Gelap
| Mode Terang (Light Theme) | Mode Gelap (Dark Theme) |
| --- | --- |
| ![Mode Terang](docs/light-theme.png) | ![Mode Gelap](docs/dark-theme.png) |

#### 2. Contoh Percakapan Layanan Akademik & Validasi Cakupan (Scope Guard)
- **Tanya Jawab Syarat KRS:**
  ![Syarat KRS](docs/syarat-krs.png)
- **Tanya Jawab Syarat KKN:**
  ![Syarat KKN](docs/syarat-kkn.png)
- **Tanya Jawab Syarat SKKM:**
  ![Syarat SKKM](docs/syarat-skkm.png)
- **Tanya Jawab Syarat Skripsi & Penolakan Pertanyaan di Luar Cakupan:**
  ![Syarat Skripsi dan Scope Guard](docs/syarat-skripsi&validasigame.png)

### Video Demo
- **Google Drive (Streaming/Publik):** [Tonton Video Demo di Google Drive](https://drive.google.com/drive/folders/1I5NRnZalpHuqExid5xhkIdSkCy-0GO7P?usp=sharing)
- **File Lokal Repository:** [`docs/TC-AI-HELPDESK-KAMPUS.mp4`](docs/TC-AI-HELPDESK-KAMPUS.mp4)
