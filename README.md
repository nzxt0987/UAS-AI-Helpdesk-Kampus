# AI Helpdesk Kampus ITB Yadika

Aplikasi web **AI Helpdesk Kampus ITB Yadika** adalah asisten virtual berbasis web untuk membantu mahasiswa mendapatkan informasi layanan akademik kampus secara cepat, akurat, dan terstruktur—khususnya terkait **KRS (Kartu Rencana Studi)**, **KKN (Kuliah Kerja Nyata)**, **SKKM (Satuan Kredit Kegiatan Mahasiswa)**, dan **Skripsi / Tugas Akhir** (dengan topik **Pembayaran UKT**, **Cuti Kuliah**, dan **Wisuda** berstatus *Coming Soon*).

Aplikasi ini dibangun dengan arsitektur **Pure Web + Vercel Serverless API** tanpa database eksternal. Knowledge base FAQ disimpan di [`data/faq_akademik.json`](data/faq_akademik.json), API key & kredensial login disimpan aman di **`.env` / Vercel Environment Variables**, dan riwayat percakapan disimpan lokal di `localStorage` browser.

- **Live Demo (Vercel):** [https://ai-helpdesk-kampus.vercel.app](https://ai-helpdesk-kampus.vercel.app)

---

## Fitur Utama

- **Desain UI Retro Super Mario (`World 1-1` & `World 1-2` Dark Mode):** Terinspirasi dari gaya arcade klasik dengan Top HUD, kartu border tebal (`4px`), *hard offset shadow*, blok bata & blok `?`, pipa hijau, serta lantai bata.
- **Login Panel Terproteksi (`PLAYER LOGIN`):** Melindungi kuota API AI di `.env` agar tidak diakses sembarang orang. Autentikasi menggunakan token HMAC-SHA256 melalui `/api/login` dilengkapi tombol **Lihat/Sembunyi Password**.
- **Integrasi AI via Vercel Serverless (`/api/chat`) + `.env`:**
  - Validasi sapaan, *Scope Guard* (menolak pertanyaan di luar cakupan akademik kampus), dan pencarian *knowledge base* [`data/faq_akademik.json`](data/faq_akademik.json) dijalankan di server sebelum memanggil OpenRouter API.
  - Dilengkapi *fallback* otomatis ke data *knowledge base* jika API eksternal sedang bermasalah atau mengembalikan output kosong.
- **Pilihan Topik Cepat Akademik:**
  - **Aktif:** KRS, KKN, SKKM, Skripsi.
  - **Coming Soon (`SOON`):** UKT, Cuti Kuliah, Wisuda.
- **Fitur Chat & Riwayat:** Render Markdown aman (anti-XSS), tombol **Salin** di setiap jawaban AI, **Ekspor** riwayat ke `.md`, dan **Hapus Chat**.

---

## Manfaat

1. **Bagi Mahasiswa ITB Yadika:** Mendapatkan informasi layanan akademik (KRS, KKN, SKKM, Skripsi) dengan cepat 24/7 tanpa harus menunggu antrean layanan administrasi kampus.
2. **Bagi Bagian Akademik / BAAK:** Mengurangi beban pertanyaan berulang (*frequently asked questions*) karena sudah ditangani otomatis berdasarkan *knowledge base* resmi kampus.
3. **Bagi Pengembang & Pembelajaran AI:** Menjadi implementasi nyata integrasi aplikasi web statis dengan LLM (OpenRouter + *Scope Guard* + *Knowledge Base* JSON) yang aman tanpa database eksternal.

---

## Arsitektur & Alur Kerja

```mermaid
flowchart TD
    A["Mahasiswa / Dosen (index.html + app.js)"] -->|"1. Login (POST /api/login)"| B["api/login.js (Validasi .env + Token HMAC)"]
    B -->|"Bearer Token"| A
    A -->|"2. Chat (POST /api/chat)"| C["api/chat.js (Verify Token + Scope Guard)"]
    C --> D["Lookup Knowledge Base (data/faq_akademik.json)"]
    D -->|"Sapaan / Coming Soon / Out of Scope"| E["Langsung Balas JSON { output }"]
    D -->|"Topik Valid"| F["OpenRouter API (OPENROUTER_API_KEY di .env)"]
    F -->|"Fallback ke KB jika kosong"| E
    E --> G["Render Markdown & Simpan ke localStorage"]
```

---

## Struktur Folder Proyek

```text
UAS-AI-Helpdesk-Kampus/
├── index.html                        # Antarmuka utama web & Login Panel
├── .env.example                      # Contoh variabel environment (.env)
├── api/
│   ├── _auth.js                      # Helper token HMAC-SHA256
│   ├── login.js                      # Endpoint autentikasi Login Panel
│   └── chat.js                       # Endpoint chatbot, scope guard, & OpenRouter proxy
├── data/
│   └── faq_akademik.json             # Knowledge base FAQ layanan akademik ITB Yadika
├── assets/
│   ├── css/
│   │   └── style.css                 # Styling tema Super Mario (World 1-1 & World 1-2)
│   ├── img/
│   │   └── profile.jpg               # Avatar/ikon profil header
│   └── js/
│       ├── config.js                 # Konfigurasi endpoint & topik cepat
│       └── app.js                    # Logic login, chat, Markdown, & localStorage
├── docs/                             # Dokumentasi & video demo
└── workflow/                         # Arsip workflow n8n sebelumnya
```

---

## Panduan Menjalankan Secara Lokal & Deploy ke Vercel

### 1. Menjalankan Secara Lokal (`vercel dev`)
1. Salin `.env.example` menjadi `.env`, lalu isi:
   ```env
   OPENROUTER_API_KEY=sk-or-v1-...
   OPENROUTER_MODEL=openrouter/free
   AUTH_USERNAME=admin
   AUTH_PASSWORD=password-anda
   AUTH_SECRET=string-acak-minimal-32-karakter
   ```
2. Jalankan server lokal Vercel:
   ```bash
   npx vercel dev
   ```
3. Buka `http://localhost:3000` di browser dan masuk lewat **PLAYER LOGIN**.

### 2. Deploy ke Vercel
1. Masukkan ke-5 variabel di atas pada **Vercel Dashboard → Settings → Environment Variables**.
2. Deploy ke production:
   ```bash
   npx vercel --prod
   ```

---

## Screenshot & Video Demo

### Screenshot Aplikasi
| Halaman Login (`PLAYER LOGIN`) | Mode Terang (`World 1-1`) | Mode Gelap (`World 1-2`) |
| :---: | :---: | :---: |
| ![Halaman Login](docs/login.png) | ![Tampilan Mode Terang](docs/light-theme.png) | ![Tampilan Mode Gelap](docs/dark-theme.png) |

| Syarat KRS | Syarat KKN | Syarat SKKM |
| :---: | :---: | :---: |
| ![Contoh Jawaban KRS](docs/syarat-krs.png) | ![Contoh Jawaban KKN](docs/syarat-kkn.png) | ![Contoh Jawaban SKKM](docs/syarat-skkm.png) |

| Syarat Skripsi | Validasi Out-of-Scope | Limit Kuota Guest (`5/5`) |
| :---: | :---: | :---: |
| ![Contoh Jawaban Skripsi](docs/syarat-skripsi.png) | ![Validasi Di Luar Konteks](docs/validasi-di-luar-konteks%26limit.png) | ![Limit Kuota Guest](docs/limit.png) |

### Video Demo & Dokumentasi (Google Drive)
- **Google Drive (Folder Docs & Video Demo):** [Buka Folder Google Drive](https://drive.google.com/drive/folders/1txJ1PUxGAV8xP6ufSMxUsYvoa_3xR3ut?usp=sharing)
- **File Lokal Repository:** [`docs/TestCase-AI-HELPDESK-KAMPUS.mp4`](docs/TestCase-AI-HELPDESK-KAMPUS.mp4)
