/**
 * Konfigurasi Aplikasi AI Helpdesk Kampus ITB Yadika
 * Terpisah dari logic utama (app.js) dan tampilan (index.html / style.css).
 * Semua pengaturan runtime pengguna disimpan secara lokal di localStorage (stateless).
 */

export const APP_CONFIG = {
  appName: 'AI Helpdesk Kampus ITB Yadika',
  appSubtitle: 'Asisten Layanan Akademik Mahasiswa',
  storageKeys: {
    chatHistory: 'itb_yadika_helpdesk_history_v1',
    settings: 'itb_yadika_helpdesk_settings_v1',
    sessionId: 'itb_yadika_helpdesk_session_v1',
    theme: 'itb_yadika_helpdesk_theme_v1',
  },

  // Pengaturan default backend AI (dapat diubah melalui modal Pengaturan di UI)
  defaults: {
    theme: 'light', // 'light' | 'dark'
    mode: 'auto', // 'n8n' | 'openrouter' | 'auto'
    n8nWebhookUrl: 'https://n8n.yadikazone.my.id/webhook/8f5d2610-0501-462f-8664-fb0d2341a007/chat',
    openRouterEndpoint: 'https://openrouter.ai/api/v1/chat/completions',
    openRouterModel: 'deepseek/deepseek-chat',
    openRouterApiKey: '',
    requestTimeoutMs: 25000,
  },

  // Pilihan topik cepat layanan akademik ITB Yadika
  quickTopics: [
    {
      id: 'krs',
      label: 'KRS',
      title: 'Kartu Rencana Studi',
      prompt: 'Apa saja syarat dan alur pengisian KRS di ITB Yadika?',
    },
    {
      id: 'kkn',
      label: 'KKN',
      title: 'Kuliah Kerja Nyata',
      prompt: 'Bagaimana persyaratan dan prosedur pendaftaran KKN?',
    },
    {
      id: 'skkm',
      label: 'SKKM',
      title: 'Satuan Kredit Kegiatan Mahasiswa',
      prompt: 'Berapa minimal poin SKKM yang wajib dikumpulkan mahasiswa dan bagaimana cara klaimnya?',
    },
    {
      id: 'skripsi',
      label: 'Skripsi',
      title: 'Tugas Akhir / Skripsi',
      prompt: 'Apa saja syarat pengajuan judul dan bimbingan Skripsi?',
    },
  ],

  // Kata kunci cakupan akademik untuk validasi mode standalone (OpenRouter)
  academicScopeTerms: [
    'kampus', 'yadika', 'itb yadika', 'mahasiswa', 'akademik', 'kuliah',
    'krs', 'kartu rencana studi', 'kkn', 'kuliah kerja nyata',
    'skkm', 'satuan kredit kegiatan mahasiswa', 'skripsi', 'tugas akhir',
    'wisuda', 'yudisium', 'beasiswa', 'ukt', 'spp', 'pembayaran',
    'semester', 'dosen', 'wali', 'fakultas', 'prodi', 'program studi',
    'jurusan', 'administrasi', 'registrasi', 'nilai', 'khs', 'transkrip',
    'ujian', 'uts', 'uas', 'jadwal', 'bimbingan', 'sidang', 'proposal',
    'cuti', 'aktif kuliah', 'surat keterangan',
  ],

  greetingTerms: [
    'halo', 'hai', 'hello', 'hi', 'hey', 'pagi', 'siang', 'sore', 'malam',
    'assalamualaikum', 'assalamu alaikum', 'terima kasih', 'makasih', 'thanks',
  ],

  // System prompt untuk mode OpenRouter (standalone tanpa n8n)
  openRouterSystemPrompt: `Anda adalah AI Helpdesk Kampus ITB Yadika yang membantu mahasiswa terkait layanan akademik: KRS (Kartu Rencana Studi), KKN (Kuliah Kerja Nyata), SKKM (Satuan Kredit Kegiatan Mahasiswa), dan Skripsi/Tugas Akhir.

ATURAN WAJIB:
1. Jawab dalam Bahasa Indonesia yang ramah, jelas, terstruktur (gunakan format Markdown bila perlu), dan semi-formal.
2. Jika pertanyaan berada di luar cakupan layanan akademik kampus ITB Yadika (misalnya topik hiburan, game, pemrograman umum, politik, dll), tolak dengan sopan dan arahkan kembali ke topik akademik (KRS, KKN, SKKM, Skripsi).
3. Jangan mengarang tanggal kalender akademik atau biaya spesifik yang tidak Anda ketahui; arahkan mahasiswa untuk memverifikasi ke BAAK / Bagian Akademik ITB Yadika jika butuh kepastian jadwal/biaya terbaru.`,
};
