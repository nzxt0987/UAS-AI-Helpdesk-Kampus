import { APP_CONFIG } from './config.js';

/**
 * Modul State & Penyimpanan Lokal (Stateless - hanya localStorage)
 */
const StorageService = {
  getSessionId() {
    let sessionId = localStorage.getItem(APP_CONFIG.storageKeys.sessionId);
    if (!sessionId) {
      sessionId = typeof crypto?.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(APP_CONFIG.storageKeys.sessionId, sessionId);
    }
    return sessionId;
  },

  resetSessionId() {
    localStorage.removeItem(APP_CONFIG.storageKeys.sessionId);
    return this.getSessionId();
  },

  loadSettings() {
    try {
      const raw = localStorage.getItem(APP_CONFIG.storageKeys.settings);
      if (!raw) return { ...APP_CONFIG.defaults };
      return { ...APP_CONFIG.defaults, ...JSON.parse(raw) };
    } catch {
      return { ...APP_CONFIG.defaults };
    }
  },

  saveSettings(settings) {
    localStorage.setItem(APP_CONFIG.storageKeys.settings, JSON.stringify(settings));
  },

  loadHistory() {
    try {
      const raw = localStorage.getItem(APP_CONFIG.storageKeys.chatHistory);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  saveHistory(messages) {
    localStorage.setItem(APP_CONFIG.storageKeys.chatHistory, JSON.stringify(messages));
  },

  clearHistory() {
    localStorage.removeItem(APP_CONFIG.storageKeys.chatHistory);
  },

  loadTheme() {
    const saved = localStorage.getItem(APP_CONFIG.storageKeys.theme);
    return saved === 'dark' ? 'dark' : APP_CONFIG.defaults.theme;
  },

  saveTheme(theme) {
    localStorage.setItem(APP_CONFIG.storageKeys.theme, theme);
  },

  getAuthToken() {
    return localStorage.getItem(APP_CONFIG.storageKeys.authToken) || '';
  },

  saveAuthToken(token) {
    localStorage.setItem(APP_CONFIG.storageKeys.authToken, token);
  },

  clearAuthToken() {
    localStorage.removeItem(APP_CONFIG.storageKeys.authToken);
  },
};

/**
 * Utilitas Normalisasi & Validasi Cakupan Akademik
 */
function normalizeText(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isWithinAcademicScope(text) {
  const normalized = normalizeText(text);
  if (!normalized) return false;

  const isGreeting = APP_CONFIG.greetingTerms.some((term) =>
    ` ${normalized} `.includes(` ${normalizeText(term)} `)
  );
  if (isGreeting) return true;

  return APP_CONFIG.academicScopeTerms.some((term) =>
    ` ${normalized} `.includes(` ${normalizeText(term)} `)
  );
}

/**
 * Renderer Markdown Aman (Escaping HTML untuk mencegah XSS)
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdown(escapedLine) {
  return escapedLine
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );
}

function renderMarkdown(markdownText) {
  const raw = String(markdownText ?? '');
  const codeBlocks = [];

  // Ekstrak fenced code blocks sebelum memproses baris
  const withPlaceholders = raw.replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const safeLang = lang ? ` class="language-${escapeHtml(lang)}"` : '';
    codeBlocks.push(`<pre><code${safeLang}>${escapeHtml(code.trim())}</code></pre>`);
    return `\n@@CODEBLOCK_${idx}@@\n`;
  });

  const lines = withPlaceholders.split(/\r?\n/);
  const htmlParts = [];
  let listType = null; // 'ul' | 'ol' | null

  const closeList = () => {
    if (listType) {
      htmlParts.push(`</${listType}>`);
      listType = null;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      closeList();
      continue;
    }

    const codeMatch = trimmed.match(/^@@CODEBLOCK_(\d+)@@$/);
    if (codeMatch) {
      closeList();
      htmlParts.push(codeBlocks[Number(codeMatch[1])]);
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      closeList();
      const level = headingMatch[1].length + 1; // h2..h4 inside chat bubble
      htmlParts.push(`<h${level}>${formatInlineMarkdown(escapeHtml(headingMatch[2]))}</h${level}>`);
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== 'ul') {
        closeList();
        listType = 'ul';
        htmlParts.push('<ul>');
      }
      htmlParts.push(`<li>${formatInlineMarkdown(escapeHtml(ulMatch[1]))}</li>`);
      continue;
    }

    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listType !== 'ol') {
        closeList();
        listType = 'ol';
        htmlParts.push('<ol>');
      }
      htmlParts.push(`<li>${formatInlineMarkdown(escapeHtml(olMatch[1]))}</li>`);
      continue;
    }

    const quoteMatch = trimmed.match(/^>\s+(.+)$/);
    if (quoteMatch) {
      closeList();
      htmlParts.push(`<blockquote>${formatInlineMarkdown(escapeHtml(quoteMatch[1]))}</blockquote>`);
      continue;
    }

    closeList();
    htmlParts.push(`<p>${formatInlineMarkdown(escapeHtml(trimmed))}</p>`);
  }

  closeList();
  return htmlParts.join('');
}

/**
 * Modul Klien AI (n8n Webhook & OpenRouter Fallback)
 */
const AIClient = {
  async fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timerId);
    }
  },

  async sendToN8n(chatInput, sessionId, settings) {
    const url = (settings.n8nWebhookUrl || '').trim();
    if (!url) {
      throw new Error('URL Webhook n8n belum dikonfigurasi di Pengaturan.');
    }

    let response;
    try {
      response = await this.fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chatInput, sessionId }),
        },
        settings.requestTimeoutMs
      );
    } catch (err) {
      if (err?.name === 'AbortError') {
        throw new Error(
          `Koneksi ke Webhook n8n timeout setelah ${Math.round(settings.requestTimeoutMs / 1000)} detik.`
        );
      }
      throw new Error(
        'Gagal menghubungi server n8n (kemungkinan server n8n sedang offline, URL Webhook salah, atau diblokir oleh kebijakan CORS browser).'
      );
    }

    if (!response.ok) {
      throw new Error(`Webhook n8n merespons status HTTP ${response.status}.`);
    }

    const rawText = await response.text();
    if (!rawText) {
      throw new Error('Webhook n8n mengembalikan body respons kosong.');
    }

    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      return { output: rawText, provider: 'n8n' };
    }

    const payload = Array.isArray(data) ? data[0] : data;
    const output = String(payload?.output ?? payload?.text ?? payload?.message ?? '').trim();

    if (!output) {
      throw new Error(
        'Workflow n8n mengembalikan { "output": "" } kosong. Periksa node AI Agent / model LLM pada workflow n8n Anda.'
      );
    }

    return { output, provider: 'n8n' };
  },

  async sendToOpenRouter(chatInput, history, settings) {
    const apiKey = (settings.openRouterApiKey || '').trim();
    if (!apiKey) {
      throw new Error(
        'OpenRouter API Key belum diisi. Silakan masukkan API Key di menu Pengaturan untuk menggunakan mode standalone.'
      );
    }

    if (!isWithinAcademicScope(chatInput)) {
      return {
        output:
          'Maaf, pertanyaan tersebut berada di luar cakupan layanan **AI Helpdesk Kampus ITB Yadika**. Saat ini saya hanya membantu informasi akademik seputar **KRS, KKN, SKKM, dan Skripsi**.',
        provider: 'scope-guard',
      };
    }

    const recentMessages = history
      .filter((msg) => !msg.isError)
      .slice(-6)
      .map((msg) => ({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.content,
      }));

    const response = await this.fetchWithTimeout(
      settings.openRouterEndpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': window.location.origin,
          'X-Title': APP_CONFIG.appName,
        },
        body: JSON.stringify({
          model: settings.openRouterModel || APP_CONFIG.defaults.openRouterModel,
          messages: [
            { role: 'system', content: APP_CONFIG.openRouterSystemPrompt },
            ...recentMessages,
            { role: 'user', content: chatInput },
          ],
          temperature: 0.3,
        }),
      },
      settings.requestTimeoutMs
    );

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`OpenRouter API gagal (HTTP ${response.status}): ${errBody.slice(0, 140)}`);
    }

    const data = await response.json();
    const output = String(data?.choices?.[0]?.message?.content ?? '').trim();

    if (!output) {
      throw new Error('OpenRouter mengembalikan respons kosong.');
    }

    return { output, provider: 'openrouter', usage: data?.usage || null };
  },

  async sendToVercelApi(chatInput, history, settings) {
    const endpoint = settings.vercelApiEndpoint || APP_CONFIG.defaults.vercelApiEndpoint;
    const token = StorageService.getAuthToken();
    const recentMessages = history
      .filter((msg) => !msg.isError)
      .slice(-6)
      .map((msg) => ({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.content,
      }));

    let response;
    try {
      response = await this.fetchWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ chatInput, history: recentMessages }),
        },
        settings.requestTimeoutMs
      );
    } catch (err) {
      if (err?.name === 'AbortError') {
        throw new Error(`Koneksi ke Server API timeout setelah ${Math.round(settings.requestTimeoutMs / 1000)} detik.`);
      }
      throw new Error('Gagal menghubungi Server API (/api/chat). Pastikan aplikasi berjalan di Vercel atau server lokal yang mendukung /api.');
    }

    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      const err = new Error(data.error || 'Sesi login berakhir. Silakan login kembali.');
      err.code = 'UNAUTHORIZED';
      throw err;
    }

    if (response.status === 429) {
      const err = new Error(data.error || 'Kuota Mode Guest sudah habis.');
      err.code = data.code || 'GUEST_LIMIT_REACHED';
      throw err;
    }

    if (!response.ok) {
      throw new Error(data.error || `Server API merespons status HTTP ${response.status}.`);
    }

    const output = String(data?.output ?? '').trim();
    if (!output) {
      throw new Error('Server API mengembalikan respons kosong.');
    }

    return {
      output,
      provider: data.provider || 'vercel-api',
      model: data.model || null,
      usage: data.usage || null,
      guestRemaining: typeof data.guestRemaining === 'number' ? data.guestRemaining : null,
      guestLimit: typeof data.guestLimit === 'number' ? data.guestLimit : null,
    };
  },

  async checkAuth(settings) {
    const endpoint = settings.loginEndpoint || APP_CONFIG.defaults.loginEndpoint;
    const token = StorageService.getAuthToken();
    try {
      const res = await this.fetchWithTimeout(
        endpoint,
        {
          method: 'GET',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
        6000
      );
      if (!res.ok) return { available: false, configured: false, authenticated: false };
      const data = await res.json();
      return { available: true, ...data };
    } catch {
      return { available: false, configured: false, authenticated: false };
    }
  },

  async login(username, password, settings, isGuest = false) {
    const endpoint = settings.loginEndpoint || APP_CONFIG.defaults.loginEndpoint;
    const res = await this.fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isGuest ? { mode: 'guest' } : { username, password }),
      },
      10000
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Login gagal (HTTP ${res.status}).`);
    }
    return data;
  },

  async testConnection(settings) {
    if (settings.mode === 'vercel') {
      const endpoint = settings.vercelApiEndpoint || APP_CONFIG.defaults.vercelApiEndpoint;
      const token = StorageService.getAuthToken();
      try {
        const res = await this.fetchWithTimeout(
          endpoint,
          {
            method: 'GET',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          },
          6000
        );
        return res.ok;
      } catch {
        return false;
      }
    }

    if (settings.mode === 'openrouter') {
      return Boolean((settings.openRouterApiKey || '').trim());
    }

    const url = (settings.n8nWebhookUrl || '').trim();
    if (!url) return false;

    try {
      const res = await this.fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chatInput: 'halo',
            sessionId: StorageService.getSessionId(),
          }),
        },
        8000
      );
      return res.ok;
    } catch {
      return false;
    }
  },
};

/**
 * Synthesizer Audio 8-Bit Ringan (Web Audio API - 0 KB)
 */
const RetroAudio = {
  ctx: null,
  bgmTimer: null,
  bgmPlaying: false,
  unlocked: false,
  noteStep: 0,

  unlock() {
    this.unlocked = true;
    return this.ensureContext();
  },

  lock() {
    this.unlocked = false;
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  },

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },

  playTone(freq, startOffset, duration, type = 'square', volume = 0.06) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  },

  playCoin(volume = 0.065) {
    this.playTone(987.77, 0, 0.075, 'square', volume);
    this.playTone(1318.51, 0.075, 0.34, 'square', volume);
  },

  playJump(volume = 0.04) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.12);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  },

  startBgm() {
    if (this.bgmPlaying) return;
    this.ensureContext();
    this.bgmPlaying = true;
    this.noteStep = 0;

    // Melodi Overworld lengkap (Intro + Bagian A + Bagian B + Bagian C)
    const overworldLead = [
      // Intro
      659, 659, 0, 659, 0, 523, 659, 0, 784, 0, 0, 0, 392, 0, 0, 0,
      // Bagian A1
      523, 0, 0, 392, 0, 0, 330, 0, 0, 440, 0, 494, 0, 466, 440, 0,
      392, 659, 784, 880, 0, 698, 784, 0, 659, 0, 523, 587, 494, 0, 0, 0,
      // Bagian A2
      523, 0, 0, 392, 0, 0, 330, 0, 0, 440, 0, 494, 0, 466, 440, 0,
      392, 659, 784, 880, 0, 698, 784, 0, 659, 0, 523, 587, 494, 0, 0, 0,
      // Bagian B1
      0, 0, 784, 740, 698, 622, 0, 659, 0, 415, 440, 523, 0, 440, 523, 587,
      0, 0, 784, 740, 698, 622, 0, 659, 0, 1046, 0, 1046, 1046, 0, 0, 0,
      // Bagian B2
      0, 0, 784, 740, 698, 622, 0, 659, 0, 415, 440, 523, 0, 440, 523, 587,
      0, 0, 622, 0, 0, 587, 0, 0, 523, 0, 0, 0, 0, 0, 0, 0,
      // Bagian C (Bridge)
      523, 523, 0, 523, 0, 523, 587, 0, 659, 523, 0, 440, 392, 0, 0, 0,
      523, 523, 0, 523, 0, 523, 587, 659, 0, 0, 0, 0, 0, 0, 0, 0,
      523, 523, 0, 523, 0, 523, 587, 0, 659, 523, 0, 440, 392, 0, 0, 0,
    ];

    const overworldBass = [
      196, 196, 0, 196, 0, 196, 196, 0, 196, 0, 0, 0, 98, 0, 0, 0,
      131, 0, 0, 196, 0, 0, 165, 0, 0, 220, 0, 247, 0, 233, 220, 0,
      196, 330, 392, 440, 0, 349, 392, 0, 330, 0, 262, 294, 247, 0, 0, 0,
      131, 0, 0, 196, 0, 0, 165, 0, 0, 220, 0, 247, 0, 233, 220, 0,
      196, 330, 392, 440, 0, 349, 392, 0, 330, 0, 262, 294, 247, 0, 0, 0,
      131, 0, 196, 0, 262, 0, 196, 0, 175, 0, 262, 0, 175, 0, 262, 0,
      131, 0, 196, 0, 262, 0, 196, 0, 196, 0, 392, 0, 392, 0, 196, 0,
      131, 0, 196, 0, 262, 0, 196, 0, 175, 0, 262, 0, 175, 0, 262, 0,
      131, 0, 208, 0, 196, 0, 196, 0, 131, 0, 196, 0, 131, 0, 0, 0,
      208, 0, 208, 0, 233, 0, 233, 0, 262, 0, 196, 0, 131, 0, 0, 0,
      208, 0, 208, 0, 233, 0, 233, 0, 196, 0, 0, 0, 196, 0, 0, 0,
      208, 0, 208, 0, 233, 0, 233, 0, 262, 0, 196, 0, 131, 0, 0, 0,
    ];

    // Tema Underground Level 1-2 (saat mode gelap aktif)
    const undergroundLead = [
      262, 523, 220, 440, 233, 466, 0, 0, 0, 0, 0, 0,
      262, 523, 220, 440, 233, 466, 0, 0, 0, 0, 0, 0,
      175, 349, 147, 294, 156, 311, 0, 0, 0, 0, 0, 0,
      175, 349, 147, 294, 156, 311, 0, 0, 0, 0,
      311, 294, 277, 262, 0, 311, 0, 294, 0, 208, 0, 196, 0, 277, 0, 262,
      0, 370, 0, 349, 0, 330, 0, 466, 0, 440, 0, 415, 0, 311, 0, 247, 0, 233, 0, 220, 0, 208, 0, 0, 0, 0,
    ];

    this.bgmTimer = setInterval(() => {
      if (!this.bgmPlaying) return;
      const isUnderground = document.documentElement.dataset.theme === 'dark';

      if (isUnderground) {
        const freq = undergroundLead[this.noteStep % undergroundLead.length];
        if (freq > 0) {
          this.playTone(freq, 0, 0.12, 'triangle', 0.04);
        }
      } else {
        const idx = this.noteStep % overworldLead.length;
        const lead = overworldLead[idx];
        const bass = overworldBass[idx];
        if (lead > 0) this.playTone(lead, 0, 0.11, 'square', 0.024);
        if (bass > 0) this.playTone(bass, 0, 0.12, 'triangle', 0.025);
      }
      this.noteStep += 1;
    }, 145);
  },

  stopBgm() {
    this.bgmPlaying = false;
    this.noteStep = 0;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  },
};

/**
 * Kontroler Utama Antarmuka Chat
 */
class HelpdeskApp {
  constructor() {
    this.settings = StorageService.loadSettings();
    this.history = StorageService.loadHistory();
    this.sessionId = StorageService.getSessionId();
    this.theme = StorageService.loadTheme();
    this.isProcessing = false;
    this.isAuthenticated = false;
    this.pendingBgmResumeHandler = null;

    this.cacheDom();
    this.applyTheme(this.theme);
    this.bindEvents();
    this.renderQuickTopics();
    this.renderHistory();
    this.syncSettingsForm();
    this.initAuthAndStatus();
    this.startSceneryLoop();
  }

  cacheDom() {
    this.el = {
      loginOverlay: document.getElementById('loginOverlay'),
      loginForm: document.getElementById('loginForm'),
      loginUsername: document.getElementById('loginUsername'),
      loginPassword: document.getElementById('loginPassword'),
      togglePasswordBtn: document.getElementById('togglePasswordBtn'),
      loginError: document.getElementById('loginError'),
      loginSubmitBtn: document.getElementById('loginSubmitBtn'),
      guestLoginBtn: document.getElementById('guestLoginBtn'),
      guestQuotaBadge: document.getElementById('guestQuotaBadge'),
      logoutBtn: document.getElementById('logoutBtn'),
      hudWorld: document.getElementById('hudWorld'),
      chatMessages: document.getElementById('chatMessages'),
      emptyState: document.getElementById('emptyState'),
      chatForm: document.getElementById('chatForm'),
      chatInput: document.getElementById('chatInput'),
      sendBtn: document.getElementById('sendBtn'),
      quickTopicsList: document.getElementById('quickTopicsList'),
      statusDot: document.getElementById('statusDot'),
      statusText: document.getElementById('statusText'),
      modeBadge: document.getElementById('modeBadge'),
      bgmToggleBtn: document.getElementById('bgmToggleBtn'),
      themeToggleBtn: document.getElementById('themeToggleBtn'),
      testConnBtn: document.getElementById('testConnBtn'),
      clearBtn: document.getElementById('clearBtn'),
      exportBtn: document.getElementById('exportBtn'),
      settingsBtn: document.getElementById('settingsBtn'),
      settingsDialog: document.getElementById('settingsDialog'),
      settingsForm: document.getElementById('settingsForm'),
      confirmClearDialog: document.getElementById('confirmClearDialog'),
      modeSelect: document.getElementById('modeSelect'),
      n8nUrlInput: document.getElementById('n8nUrlInput'),
      openRouterKeyInput: document.getElementById('openRouterKeyInput'),
      openRouterModelInput: document.getElementById('openRouterModelInput'),
      toast: document.getElementById('toast'),
    };
  }

  bindEvents() {
    this.el.chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleSend(this.el.chatInput.value);
    });

    this.el.chatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.handleSend(this.el.chatInput.value);
      }
    });

    this.el.chatInput.addEventListener('input', () => {
      this.autoResizeInput();
    });

    this.el.themeToggleBtn.addEventListener('click', () => {
      RetroAudio.playJump();
      this.toggleTheme();
    });

    if (this.el.bgmToggleBtn) {
      this.el.bgmToggleBtn.addEventListener('click', () => {
        this.clearPendingBgmResume();
        if (RetroAudio.bgmPlaying) {
          RetroAudio.stopBgm();
        } else {
          RetroAudio.unlock();
          RetroAudio.startBgm();
          RetroAudio.playCoin();
        }
        this.syncBgmButton();
      });
    }
    this.el.testConnBtn.addEventListener('click', () => this.checkConnectionStatus());
    this.el.exportBtn.addEventListener('click', () => this.exportHistory());

    this.el.clearBtn.addEventListener('click', () => {
      if (this.history.length === 0) {
        this.showToast('Riwayat chat masih kosong.');
        return;
      }
      this.el.confirmClearDialog.showModal();
    });

    this.el.confirmClearDialog.addEventListener('close', () => {
      if (this.el.confirmClearDialog.returnValue === 'confirm') {
        this.history = [];
        StorageService.clearHistory();
        this.sessionId = StorageService.resetSessionId();
        this.renderHistory();
        this.showToast('Riwayat chat berhasil dibersihkan.');
      }
      this.el.confirmClearDialog.returnValue = '';
    });

    this.el.settingsBtn.addEventListener('click', () => {
      this.syncSettingsForm();
      this.el.settingsDialog.showModal();
    });

    this.el.settingsForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveSettingsFromForm();
      this.el.settingsDialog.close();
    });

    if (this.el.loginForm) {
      this.el.loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleLogin();
      });
    }

    if (this.el.guestLoginBtn) {
      this.el.guestLoginBtn.addEventListener('click', () => {
        this.handleGuestLogin();
      });
    }

    document.querySelectorAll('.coin, .block-question').forEach((el) => {
      el.addEventListener('click', () => {
        if (!this.isAuthenticated) return;
        RetroAudio.unlock();
        RetroAudio.playCoin();
        if (el.classList.contains('coin')) {
          el.classList.add('coin--collected');
          setTimeout(() => el.classList.remove('coin--collected'), 1200);
        }
      });
    });

    if (this.el.togglePasswordBtn && this.el.loginPassword) {
      this.el.togglePasswordBtn.addEventListener('click', () => {
        const isHidden = this.el.loginPassword.type === 'password';
        this.el.loginPassword.type = isHidden ? 'text' : 'password';
        this.el.togglePasswordBtn.textContent = isHidden ? 'Sembunyi' : 'Lihat';
        this.el.togglePasswordBtn.setAttribute('aria-pressed', String(isHidden));
      });
    }

    if (this.el.logoutBtn) {
      this.el.logoutBtn.addEventListener('click', () => {
        StorageService.clearAuthToken();
        this.updateGuestBadge(null);
        this.showLoginPanel();
        if (this.el.logoutBtn) this.el.logoutBtn.hidden = true;
        this.showToast('Berhasil keluar dari sesi.');
      });
    }
  }

  startSceneryLoop() {
    const runner = document.querySelector('.mario-runner');
    const sprite = document.querySelector('.mario-sprite');
    const coins = Array.from(document.querySelectorAll('.coin-row .coin'));
    if (!runner || !sprite || coins.length === 0) return;

    const collected = new Set();
    let prevMarioLeft = 0;
    let prevSpriteBottom = null;
    let jumping = false;

    setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const mRect = runner.getBoundingClientRect();
      const sRect = sprite.getBoundingClientRect();

      // Reset koin saat Mario mengulang dari kiri
      if (mRect.left < prevMarioLeft - 120) {
        collected.clear();
        coins.forEach((c) => c.classList.remove('coin--collected'));
      }
      prevMarioLeft = mRect.left;

      // Deteksi awal lompatan Mario untuk efek suara Jump
      if (prevSpriteBottom !== null) {
        const rising = sRect.bottom < prevSpriteBottom - 2;
        if (rising && !jumping) {
          jumping = true;
          if (this.isAuthenticated && RetroAudio.unlocked) RetroAudio.playJump(0.02);
        } else if (!rising && sRect.bottom >= prevSpriteBottom) {
          jumping = false;
        }
      }
      prevSpriteBottom = sRect.bottom;

      // Deteksi Mario mengambil koin
      coins.forEach((coin, idx) => {
        if (collected.has(idx)) return;
        const cRect = coin.getBoundingClientRect();
        const overlapX = mRect.right >= cRect.left && mRect.left <= cRect.right;
        if (overlapX) {
          collected.add(idx);
          coin.classList.add('coin--collected');
          if (this.isAuthenticated && RetroAudio.unlocked) RetroAudio.playCoin(0.045);
        }
      });
    }, 70);
  }

  applyTheme(theme) {
    this.theme = theme === 'dark' ? 'dark' : 'light';
    if (this.theme === 'dark') {
      document.documentElement.dataset.theme = 'dark';
      this.el.themeToggleBtn.textContent = 'World 1-1';
      this.el.themeToggleBtn.setAttribute('aria-pressed', 'true');
      if (this.el.hudWorld) this.el.hudWorld.innerHTML = 'WORLD<br>1-2';
    } else {
      delete document.documentElement.dataset.theme;
      this.el.themeToggleBtn.textContent = 'World 1-2';
      this.el.themeToggleBtn.setAttribute('aria-pressed', 'false');
      if (this.el.hudWorld) this.el.hudWorld.innerHTML = 'WORLD<br>1-1';
    }
  }

  toggleTheme() {
    const nextTheme = this.theme === 'dark' ? 'light' : 'dark';
    this.applyTheme(nextTheme);
    StorageService.saveTheme(nextTheme);
  }

  autoResizeInput() {
    const input = this.el.chatInput;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 140)}px`;
  }

  renderQuickTopics() {
    this.el.quickTopicsList.innerHTML = '';
    for (const topic of APP_CONFIG.quickTopics) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `topic-chip${topic.comingSoon ? ' topic-chip--soon' : ''}`;
      btn.title = topic.comingSoon ? `${topic.title} (Coming Soon)` : topic.title;
      btn.innerHTML = `<span class="topic-badge">${escapeHtml(topic.label)}</span><span class="topic-title">${escapeHtml(topic.title)}</span>${topic.comingSoon ? '<span class="topic-soon">SOON</span>' : ''}`;
      btn.addEventListener('click', () => {
        if (this.isProcessing) return;
        if (topic.comingSoon) {
          this.showToast(`Fitur ${topic.title} masih Coming Soon (belum ada di database).`);
          return;
        }
        this.el.chatInput.value = topic.prompt;
        this.autoResizeInput();
        this.handleSend(topic.prompt);
      });
      this.el.quickTopicsList.appendChild(btn);
    }
  }

  renderHistory() {
    const container = this.el.chatMessages;
    container.innerHTML = '';

    if (this.history.length === 0) {
      this.el.emptyState.hidden = false;
      container.appendChild(this.el.emptyState);
      return;
    }

    this.el.emptyState.hidden = true;
    for (const msg of this.history) {
      container.appendChild(this.createMessageElement(msg));
    }
    this.scrollToBottom();
  }

  createMessageElement(msg) {
    const article = document.createElement('article');
    article.className = `message message--${msg.role}${msg.isError ? ' message--error' : ''}`;

    const meta = document.createElement('div');
    meta.className = 'message__meta';
    const sender = msg.role === 'user' ? 'Mahasiswa' : 'AI Helpdesk';
    const providerTag = msg.provider ? ` · ${msg.provider}` : '';
    const totalTokens = msg.usage?.total_tokens;
    const tokenTag = typeof totalTokens === 'number' ? ` · ${totalTokens} tok` : '';
    const time = new Date(msg.timestamp).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const metaLabel = document.createElement('span');
    metaLabel.textContent = `${sender}${providerTag}${tokenTag} · ${time}`;
    if (msg.usage && typeof totalTokens === 'number') {
      metaLabel.title = `Prompt: ${msg.usage.prompt_tokens ?? 0} | Completion: ${msg.usage.completion_tokens ?? 0} | Total: ${totalTokens}`;
    }
    meta.appendChild(metaLabel);

    if (msg.role !== 'user' && !msg.isError) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'copy-btn';
      copyBtn.textContent = 'Salin';
      copyBtn.title = 'Salin jawaban ke clipboard';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(msg.content);
          copyBtn.textContent = 'Tersalin!';
          setTimeout(() => {
            copyBtn.textContent = 'Salin';
          }, 1500);
        } catch {
          this.showToast('Gagal menyalin teks.');
        }
      });
      meta.appendChild(copyBtn);
    }

    const bubble = document.createElement('div');
    bubble.className = 'message__bubble';
    if (msg.role === 'user') {
      bubble.textContent = msg.content;
    } else {
      bubble.innerHTML = renderMarkdown(msg.content);
    }

    article.appendChild(meta);
    article.appendChild(bubble);
    return article;
  }

  showTypingIndicator() {
    this.el.emptyState.hidden = true;
    const el = document.createElement('article');
    el.id = 'typingIndicator';
    el.className = 'message message--assistant';
    el.innerHTML = `
      <div class="message__meta">AI Helpdesk · memproses...</div>
      <div class="message__bubble typing-dots" aria-label="AI sedang mengetik">
        <span></span><span></span><span></span>
      </div>
    `;
    this.el.chatMessages.appendChild(el);
    this.scrollToBottom();
  }

  removeTypingIndicator() {
    document.getElementById('typingIndicator')?.remove();
  }

  scrollToBottom() {
    this.el.chatMessages.scrollTop = this.el.chatMessages.scrollHeight;
  }

  setStatus(state, label) {
    this.el.statusDot.dataset.state = state;
    this.el.statusText.textContent = label;
    const modeLabels = {
      vercel: 'Mode: Server API (.env)',
      n8n: 'Mode: n8n Webhook',
      openrouter: 'Mode: OpenRouter',
      auto: 'Mode: Auto Fallback',
    };
    this.el.modeBadge.textContent = modeLabels[this.settings.mode] || 'Mode: Server API (.env)';
  }

  syncBgmButton() {
    if (!this.el.bgmToggleBtn) return;
    const isPlaying = RetroAudio.bgmPlaying;
    this.el.bgmToggleBtn.textContent = isPlaying ? 'BGM: ON' : 'BGM: OFF';
    this.el.bgmToggleBtn.setAttribute('aria-pressed', String(isPlaying));
  }

  clearPendingBgmResume() {
    if (!this.pendingBgmResumeHandler) return;
    document.removeEventListener('pointerdown', this.pendingBgmResumeHandler);
    document.removeEventListener('keydown', this.pendingBgmResumeHandler);
    this.pendingBgmResumeHandler = null;
  }

  armPendingBgmResume() {
    if (this.pendingBgmResumeHandler) return;
    this.pendingBgmResumeHandler = (e) => {
      if (!this.isAuthenticated) {
        this.clearPendingBgmResume();
        return;
      }
      const target = e.target instanceof Element ? e.target : null;
      if (target && target.closest('#bgmToggleBtn, #logoutBtn')) {
        return;
      }
      this.clearPendingBgmResume();
      RetroAudio.unlock();
      RetroAudio.startBgm();
      this.syncBgmButton();
    };
    document.addEventListener('pointerdown', this.pendingBgmResumeHandler);
    document.addEventListener('keydown', this.pendingBgmResumeHandler);
  }

  startBgmAuto(fromUserGesture = false) {
    if (!this.isAuthenticated) return;
    if (fromUserGesture) {
      this.clearPendingBgmResume();
      RetroAudio.unlock();
      RetroAudio.startBgm();
      this.syncBgmButton();
      return;
    }

    const ctx = RetroAudio.ensureContext();
    if (ctx && ctx.state === 'running') {
      RetroAudio.unlocked = true;
      RetroAudio.startBgm();
      this.syncBgmButton();
    } else {
      RetroAudio.stopBgm();
      this.syncBgmButton();
      this.armPendingBgmResume();
    }
  }

  showLoginPanel(message = '') {
    this.isAuthenticated = false;
    this.clearPendingBgmResume();
    RetroAudio.stopBgm();
    RetroAudio.lock();
    this.syncBgmButton();
    if (!this.el.loginOverlay) return;
    if (this.el.loginError) {
      this.el.loginError.textContent = message;
      this.el.loginError.hidden = !message;
    }
    this.el.loginOverlay.hidden = false;
    this.el.loginUsername?.focus();
  }

  hideLoginPanel() {
    if (!this.el.loginOverlay) return;
    this.el.loginOverlay.hidden = true;
    if (this.el.logoutBtn) this.el.logoutBtn.hidden = false;
  }

  updateGuestBadge(role, remaining = null, limit = 5) {
    if (!this.el.guestQuotaBadge) return;
    if (role === 'guest') {
      const rem = typeof remaining === 'number'
        ? remaining
        : Number(localStorage.getItem('itb_yadika_guest_remaining') ?? limit);
      localStorage.setItem('itb_yadika_guest_remaining', String(rem));
      this.el.guestQuotaBadge.textContent = `Guest: ${rem}/${limit}`;
      this.el.guestQuotaBadge.hidden = false;
    } else {
      localStorage.removeItem('itb_yadika_guest_remaining');
      this.el.guestQuotaBadge.hidden = true;
    }
  }

  async initAuthAndStatus() {
    if (this.settings.mode === 'vercel') {
      const authState = await AIClient.checkAuth(this.settings);
      if (authState.available && authState.configured) {
        if (authState.authenticated) {
          this.isAuthenticated = true;
          const rem = typeof authState.guestRemaining === 'number' ? authState.guestRemaining : null;
          this.updateGuestBadge(authState.role, rem, authState.guestLimit || 5);
          this.hideLoginPanel();
          this.startBgmAuto(false);
        } else {
          this.updateGuestBadge(null);
          this.showLoginPanel();
        }
      } else {
        this.isAuthenticated = true;
        this.updateGuestBadge(null);
        this.hideLoginPanel();
        if (this.el.logoutBtn) this.el.logoutBtn.hidden = true;
        this.startBgmAuto(false);
      }
    } else {
      this.isAuthenticated = true;
      this.updateGuestBadge(null);
      this.hideLoginPanel();
      if (this.el.logoutBtn) this.el.logoutBtn.hidden = true;
      this.startBgmAuto(false);
    }
    this.checkConnectionStatus();
  }

  async handleLogin() {
    const username = (this.el.loginUsername?.value || '').trim();
    const password = (this.el.loginPassword?.value || '').trim();
    if (!username || !password) {
      this.showLoginPanel('Username dan password wajib diisi.');
      return;
    }

    this.el.loginSubmitBtn.disabled = true;
    RetroAudio.unlock();
    try {
      const res = await AIClient.login(username, password, this.settings, false);
      StorageService.saveAuthToken(res.token);
      this.isAuthenticated = true;
      this.updateGuestBadge(res.role || 'admin');
      if (this.el.loginPassword) this.el.loginPassword.value = '';
      this.hideLoginPanel();
      this.startBgmAuto(true);
      this.checkConnectionStatus();
      this.showToast(`Selamat datang, ${res.username}!`);
    } catch (err) {
      this.showLoginPanel(err.message);
    } finally {
      this.el.loginSubmitBtn.disabled = false;
    }
  }

  async handleGuestLogin() {
    this.el.guestLoginBtn.disabled = true;
    RetroAudio.unlock();
    try {
      const res = await AIClient.login('', '', this.settings, true);
      StorageService.saveAuthToken(res.token);
      this.isAuthenticated = true;
      const rem = typeof res.guestRemaining === 'number' ? res.guestRemaining : (res.guestLimit ?? 5);
      this.updateGuestBadge('guest', rem, res.guestLimit ?? 5);
      this.hideLoginPanel();
      this.startBgmAuto(true);
      this.checkConnectionStatus();
      this.showToast(`Masuk sebagai Guest (sisa kuota ${rem}/${res.guestLimit ?? 5} pertanyaan).`);
    } catch (err) {
      this.showLoginPanel(err.message);
    } finally {
      this.el.guestLoginBtn.disabled = false;
    }
  }

  async checkConnectionStatus() {
    this.setStatus('checking', 'Memeriksa koneksi...');
    if (this.settings.mode === 'vercel') {
      const ok = await AIClient.testConnection(this.settings);
      this.setStatus(
        ok ? 'online' : 'offline',
        ok ? 'Server API Siap' : 'Server API / Login Belum Aktif'
      );
      return;
    }

    if (this.settings.mode === 'openrouter') {
      const hasKey = Boolean((this.settings.openRouterApiKey || '').trim());
      this.setStatus(
        hasKey ? 'online' : 'offline',
        hasKey ? 'OpenRouter Siap' : 'API Key OpenRouter Kosong'
      );
      return;
    }

    const ok = await AIClient.testConnection(this.settings);
    if (ok) {
      this.setStatus('online', 'Terhubung ke n8n');
    } else if (
      this.settings.mode === 'auto' &&
      Boolean((this.settings.openRouterApiKey || '').trim())
    ) {
      this.setStatus('fallback', 'n8n Offline (Fallback Siap)');
    } else {
      this.setStatus('offline', 'n8n Tidak Terjangkau');
    }
  }

  async handleSend(rawText) {
    const text = String(rawText ?? '').trim();
    if (!text || this.isProcessing) return;

    RetroAudio.playCoin();
    this.isProcessing = true;
    this.el.sendBtn.disabled = true;
    this.el.chatInput.value = '';
    this.autoResizeInput();

    const userMsg = {
      role: 'user',
      content: text,
      timestamp: Date.now(),
    };
    this.appendMessage(userMsg);
    this.showTypingIndicator();

    try {
      const result = await this.processAI(text);
      this.removeTypingIndicator();
      this.appendMessage({
        role: 'assistant',
        content: result.output,
        provider: result.provider,
        usage: result.usage || null,
        timestamp: Date.now(),
      });
      if (typeof result.guestRemaining === 'number') {
        this.updateGuestBadge('guest', result.guestRemaining, result.guestLimit || 5);
      }
      this.setStatus(
        result.provider === 'openrouter' && this.settings.mode === 'auto' ? 'fallback' : 'online',
        result.provider === 'n8n'
          ? 'Terhubung ke n8n'
          : result.provider === 'openrouter-env' || result.provider === 'knowledge-base' || result.provider === 'knowledge-base-fallback' || result.provider === 'scope-guard' || result.provider === 'coming-soon'
            ? 'Aktif (Server API)'
            : 'Aktif (OpenRouter)'
      );
    } catch (err) {
      this.removeTypingIndicator();
      if (err?.code === 'UNAUTHORIZED') {
        StorageService.clearAuthToken();
        this.updateGuestBadge(null);
        this.showLoginPanel(err.message);
      } else if (err?.code === 'GUEST_LIMIT_REACHED') {
        this.updateGuestBadge('guest', 0, 5);
        this.showToast('Kuota Guest (5/5) habis. Klik Keluar untuk login Admin.');
      }
      this.appendMessage({
        role: 'assistant',
        content: `**Terjadi kendala saat memproses pertanyaan:**\n\n> ${err.message}\n\nSilakan periksa koneksi atau konfigurasi pada menu **Pengaturan**.`,
        isError: true,
        timestamp: Date.now(),
      });
      this.setStatus('offline', 'Koneksi Bermasalah');
    } finally {
      this.isProcessing = false;
      this.el.sendBtn.disabled = false;
      this.el.chatInput.focus();
    }
  }

  async processAI(text) {
    const mode = this.settings.mode;

    if (mode === 'vercel') {
      return AIClient.sendToVercelApi(text, this.history, this.settings);
    }

    if (mode === 'openrouter') {
      return AIClient.sendToOpenRouter(text, this.history, this.settings);
    }

    if (mode === 'auto') {
      try {
        return await AIClient.sendToN8n(text, this.sessionId, this.settings);
      } catch (n8nError) {
        if ((this.settings.openRouterApiKey || '').trim()) {
          return AIClient.sendToOpenRouter(text, this.history, this.settings);
        }
        throw n8nError;
      }
    }

    // Default: 'n8n'
    return AIClient.sendToN8n(text, this.sessionId, this.settings);
  }

  appendMessage(msg) {
    this.history.push(msg);
    StorageService.saveHistory(this.history);
    this.el.emptyState.hidden = true;
    this.el.chatMessages.appendChild(this.createMessageElement(msg));
    this.scrollToBottom();
  }

  syncSettingsForm() {
    this.el.modeSelect.value = this.settings.mode === 'openrouter' ? 'openrouter' : 'vercel';
    if (this.el.n8nUrlInput) {
      this.el.n8nUrlInput.value = this.settings.n8nWebhookUrl || '';
    }
    this.el.openRouterKeyInput.value = this.settings.openRouterApiKey;
    this.el.openRouterModelInput.value = this.settings.openRouterModel;
  }

  saveSettingsFromForm() {
    this.settings = {
      ...this.settings,
      mode: this.el.modeSelect.value,
      openRouterApiKey: this.el.openRouterKeyInput.value.trim(),
      openRouterModel: this.el.openRouterModelInput.value.trim() || APP_CONFIG.defaults.openRouterModel,
    };
    StorageService.saveSettings(this.settings);
    this.checkConnectionStatus();
    this.showToast('Pengaturan berhasil disimpan di browser.');
  }

  exportHistory() {
    if (this.history.length === 0) {
      this.showToast('Belum ada riwayat chat untuk diekspor.');
      return;
    }

    const lines = [
      `# Riwayat Chat - ${APP_CONFIG.appName}`,
      `Session ID: ${this.sessionId}`,
      `Diekspor pada: ${new Date().toLocaleString('id-ID')}`,
      '',
      ...this.history.map((msg) => {
        const who = msg.role === 'user' ? 'Mahasiswa' : 'AI Helpdesk';
        const time = new Date(msg.timestamp).toLocaleString('id-ID');
        return `### ${who} (${time})\n${msg.content}\n`;
      }),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `riwayat-helpdesk-itb-yadika-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    this.showToast('Riwayat chat berhasil diekspor (.md).');
  }

  showToast(message) {
    this.el.toast.textContent = message;
    this.el.toast.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.hidden = true;
    }, 3000);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  new HelpdeskApp();
});
