// Muslim Libya - Apple Premium v6.0 (Final Architecture)
const CONFIG = {
    ADHAN_API: 'https://api.aladhan.com/v1/timings',
    CALENDAR_API: 'https://api.aladhan.com/v1/calendar',
    QURAN_API: 'https://api.alquran.cloud/v1',
    ATHKAR_API: 'https://raw.githubusercontent.com/m6rck/hisn-elmuslim-json/main/hisn_elmuslim.json',
    AUDIO_API: 'https://cdn.islamic.network/quran/audio/128',
    DEFAULT_LAT: 32.8872,
    DEFAULT_LON: 13.1913
};

// Small network helpers
async function fetchWithRetry(url, opts = {}, retries = 2, backoff = 300) {
    for (let i = 0; i <= retries; i++) {
        try {
            const res = await fetch(url, opts);
            if (!res.ok) throw new Error('Network response not ok');
            return res;
        } catch (err) {
            if (i === retries) throw err;
            await new Promise(r => setTimeout(r, backoff * (i + 1)));
        }
    }
}

async function fetchJson(url, opts = {}, retries = 2) {
    const res = await fetchWithRetry(url, opts, retries);
    return res.json();
}

async function fetchText(url, opts = {}, retries = 2) {
    const res = await fetchWithRetry(url, opts, retries);
    return res.text();
}

function debounce(fn, wait = 300) {
    let t = null;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
}

// Global State
const state = {
    settings: JSON.parse(localStorage.getItem('settings') || '{"adhan":true,"lang":"ar","theme":"dark","quranFontSize":24}'),
    location: { lat: CONFIG.DEFAULT_LAT, lon: CONFIG.DEFAULT_LON },
    prayerData: null,
    hijri: null,
    tasbeeh: JSON.parse(localStorage.getItem('v5_tasbeeh') || '{"today":0,"total":0,"goal":100}'),
    khatma: JSON.parse(localStorage.getItem('v5_khatma') || '{"read":[], "bookmark": null}'),
    athkarCache: null,
    zakatMode: 'cash',
    deferredInstallPrompt: null
};
state.countdownInterval = null;

const i18n = {
    ar: {
        brand: 'مسلم ليبيا', cityLoading: 'جاري تحديد موقعك...', sync: 'مزامنة',
        imsakLocked: 'خاصية الرمضانيات مقفلة', imsakOpen: 'مواقيت رمضان اليوم',
        imsak: 'إمساك', iftar: 'إفطار', nextPrayer: 'متبقي على صلاة',
        addhkarTitle: 'الأذكار والأدعية', audioTitle: 'المكتبة الصوتية',
        imsakiaTitle: 'إمساكية رمضان', settingsTitle: 'الإعدادات'
    },
    en: {
        brand: 'Muslim Libya', cityLoading: 'Searching location...', sync: 'Sync',
        imsakLocked: 'Ramadan Tools Locked', imsakOpen: 'Ramadan Times Today',
        imsak: 'Imsak', iftar: 'Iftar', nextPrayer: 'Next Prayer in',
        addhkarTitle: 'Adhkar & Duas', audioTitle: 'Audio Library',
        imsakiaTitle: 'Ramadan Calendar', settingsTitle: 'Settings'
    }
};

const SURAH_NAMES = ["الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف", "الأنفال", "التوبة", "يونس", "هود", "يوسف", "الرعد", "إبراهيم", "الحجر", "النحل", "الإسراء", "الكهف", "مريم", "طه", "الأنبياء", "الحج", "المؤمنون", "النور", "الفرقان", "الشعراء", "النمل", "القصص", "العنكبوت", "الروم", "لقمان", "السجدة", "الأحزاب", "سبأ", "فاطر", "يس", "الصافات", "ص", "الزمر", "غافر", "فصلت", "الشورى", "الزخرف", "الدخان", "الجاثية", "الأحقاف", "محمد", "الفتح", "الحجرات", "ق", "الذاريات", "الطور", "النجم", "القمر", "الرحمن", "الواقعة", "الحديد", "المجادلة", "الحشر", "الممتحنة", "الصف", "الجمعة", "المنافقون", "التغابن", "الطلاق", "التحريم", "الملك", "القلم", "الحاقة", "المعارج", "نوح", "الجن", "المزمل", "المدثر", "القيامة", "الإنسان", "المرسلات", "النبأ", "النازعات", "عبس", "التكوير", "الانفطار", "المطففين", "الانشقاق", "البروج", "الطارق", "الأعلى", "الغاشية", "الفجر", "البلد", "الشمس", "الليل", "الضحى", "الشرح", "التين", "العلق", "القدر", "البينة", "الزلزلة", "العاديات", "القارعة", "التكاثر", "العصر", "الهمزة", "الفيل", "قريش", "الماعون", "الكوثر", "الكافرون", "النصر", "المسد", "الإخلاص", "الفلق", "الناس"];

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    initApp();
    registerSW();
    initPWAInstall();
    initLocationEnhancements();
    initQuranReaderEnhancements();
    initFatwaIntegration();
    enableAutoBookmarking();
});

async function initApp() {
    setupSplasScreen();
    applySettings();
    initLocation();
    initNavigation();
    initClock();
    initQuranFeature();
    initTafsirFeature();
    initFatwaDB();
    initTasbeehLogic();
    setupZakatCalculator();
    initAdhkar();
    initAudioSystem();
    initImsakiaPage();
    initQibla();
}

// GPS / Location enhancements
function initLocationEnhancements() {
    const locBtn = document.getElementById('locBtn');
    const locStatus = document.getElementById('locationStatus');
    let watchId = null;
    locBtn?.addEventListener('click', () => {
        if (!navigator.geolocation) { if (locStatus) locStatus.textContent = 'المتصفح لا يدعم تحديد الموقع'; return; }
        if (watchId) { navigator.geolocation.clearWatch(watchId); watchId = null; if (locStatus) locStatus.textContent = 'إيقاف التتبع'; return; }
        locStatus.textContent = 'جاري تحديد الموقع...';
        watchId = navigator.geolocation.watchPosition(pos => {
            const c = pos.coords;
            if (locStatus) locStatus.textContent = `محدد: ${c.latitude.toFixed(4)}, ${c.longitude.toFixed(4)} (دقة ${Math.round(c.accuracy)}م)`;
            // refresh prayer times when accuracy good
            if (c.accuracy && c.accuracy < 200) refreshPrayerTimes(c.latitude, c.longitude);
        }, err => { if (locStatus) locStatus.textContent = 'فشل الحصول على الموقع'; }, { enableHighAccuracy: true, maximumAge: 30000 });
    });

    // manual city set
    document.getElementById('manualCityBtn')?.addEventListener('click', async () => {
        const v = document.getElementById('manualCityInput')?.value.trim();
        if (!v) { notify('أدخل اسم مدينة صالح'); return; }
        // simple geocoding via Nominatim search
        try {
            const res = await fetchJson(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(v)}&limit=1`);
            if (res && res[0]) {
                const lat = parseFloat(res[0].lat), lon = parseFloat(res[0].lon);
                refreshPrayerTimes(lat, lon);
                document.getElementById('cityName').textContent = res[0].display_name.split(',')[0];
                notify('تم تعيين المدينة يدوياً');
            } else notify('تعذر العثور على المدينة');
        } catch (e) { notify('خطأ في جلب بيانات الموقع'); }
    });

    // mosque mode toggle
    const mosqueBtn = document.getElementById('mosqueModeBtn');
    let mosqueActive = false;
    mosqueBtn?.addEventListener('click', () => {
        mosqueActive = !mosqueActive;
        if (mosqueActive) {
            mosqueBtn.classList.add('mosque-mode-active');
            // mute audio elements
            document.querySelectorAll('audio').forEach(a => a.muted = true);
            notify('وضع المسجد مفعل: تم كتم الأصوات');
        } else {
            mosqueBtn.classList.remove('mosque-mode-active');
            document.querySelectorAll('audio').forEach(a => a.muted = false);
            notify('وضع المسجد معطل');
        }
    });
}

// Quran UI improvements
function initQuranReaderEnhancements() {
    const fontRange = document.getElementById('fontRange');
    const verseMode = document.getElementById('verseMode');
    let currentSurah = null;
    let currentVerseIndex = 0;

    document.getElementById('surahSelect')?.addEventListener('change', (e) => { currentSurah = e.target.value; currentVerseIndex = 0; });
    document.getElementById('prevVerse')?.addEventListener('click', () => { if (currentVerseIndex>1) currentVerseIndex--; jumpToVerse(currentVerseIndex); });
    document.getElementById('nextVerse')?.addEventListener('click', () => { currentVerseIndex++; jumpToVerse(currentVerseIndex); });
    fontRange?.addEventListener('input', (e) => { const v = e.target.value; state.settings.quranFontSize = parseInt(v); document.getElementById('quranText').style.fontSize = `${v}px`; localStorage.setItem('settings', JSON.stringify(state.settings)); });
    verseMode?.addEventListener('change', (e) => { document.getElementById('quranText').classList.toggle('card', e.target.value === 'card'); });

    window.jumpToVerse = function (idx) {
        const area = document.getElementById('quranText');
        if (!area) return; const target = area.querySelector(`[data-verse="${idx}"]`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
}

// Auto-bookmark: save last read surah and verse index
function enableAutoBookmarking() {
    document.getElementById('quranText')?.addEventListener('click', (e) => {
        const ay = e.target.closest('.ayah');
        if (!ay) return;
        const surah = document.getElementById('surahSelect')?.value;
        const verse = ay.getAttribute('data-verse');
        if (surah && verse) {
            state.khatma.bookmark = parseInt(surah);
            state.khatma.lastVerse = parseInt(verse);
            localStorage.setItem('v5_khatma', JSON.stringify(state.khatma));
            notify('تم حفظ الموضع الأخير');
        }
    });
}

// Fatwa online integration (configurable)
function initFatwaIntegration() {
    const urlInput = document.getElementById('fatwaApiUrl');
    const saveBtn = document.getElementById('saveFatwaApi');
    const urlSettings = document.getElementById('fatwaApiUrlSettings');
    const saveBtn2 = document.getElementById('saveFatwaApiSettings');

    const loadSaved = () => {
        const u = localStorage.getItem('fatwa_api_url') || 'https://awqaf.gov.ly/fatawy';
        if (urlInput) urlInput.value = u;
        if (urlSettings) urlSettings.value = u;
        // ensure default stored
        if (!localStorage.getItem('fatwa_api_url')) localStorage.setItem('fatwa_api_url', u);
    };
    loadSaved();

    const save = (v) => { localStorage.setItem('fatwa_api_url', v || ''); notify('تم حفظ مصدر الفتاوى'); };
    saveBtn?.addEventListener('click', () => save(urlInput.value));
    saveBtn2?.addEventListener('click', () => save(urlSettings.value));

    // override search to try online first if configured
    const originalRun = document.getElementById('searchFatwaBtn')?.onclick;
    // search handled in initFatwaDB; we will augment fetch behavior there by reading stored URL
}

// helper used by fatwa search
async function fetchFatwaOnline(query) {
    const api = localStorage.getItem('fatwa_api_url');
    if (!api) return null;
    try {
        // If the configured API is the official awqaf site, try HTML scraping
        if (api.includes('awqaf.gov.ly')) {
            const listUrl = 'https://awqaf.gov.ly/fatawy';
            const html = await fetchText(listUrl, {}, 2);
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');
            const anchors = Array.from(doc.querySelectorAll('a'))
                .filter(a => a.href && a.href.includes('/fatawy/') && (a.textContent || '').toLowerCase().includes(query.toLowerCase()));
            const unique = [...new Map(anchors.map(a => [a.href, a])).values()].slice(0, 6);
            const results = [];
            for (let a of unique) {
                try {
                    const pageHtml = await fetchText(a.href, {}, 2);
                    const pdoc = parser.parseFromString(pageHtml, 'text/html');
                    const title = (pdoc.querySelector('h1')?.textContent || pdoc.querySelector('.entry-title')?.textContent || a.textContent || '').trim();
                    const contentEl = pdoc.querySelector('article') || pdoc.querySelector('.entry-content') || pdoc.querySelector('.content');
                    const answer = contentEl ? contentEl.textContent.trim() : '';
                    results.push({ question: title, answer });
                } catch (e) { /* ignore per-item errors */ }
            }
            if (results.length) return results;
            return null;
        }

        // Otherwise assume the API returns JSON with {question,answer} array
        const u = api.includes('?') ? `${api}&q=${encodeURIComponent(query)}` : `${api}?q=${encodeURIComponent(query)}`;
        const data = await fetchJson(u, {}, 2);
        return data;
    } catch (e) { return null; }
}

function setupSplasScreen() {
    setTimeout(() => {
        const splash = document.getElementById('splashScreen');
        if (splash) {
            splash.style.opacity = '0';
            setTimeout(() => splash.classList.add('hidden'), 800);
        }
    }, 2500);
}

function applySettings() {
    document.body.className = state.settings.theme === 'light' ? 'theme-light' : 'theme-dark';
    document.documentElement.lang = state.settings.lang;
    document.documentElement.dir = state.settings.lang === 'ar' ? 'rtl' : 'ltr';
    updateTranslations();
}

function updateTranslations() {
    const dict = i18n[state.settings.lang];
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.dataset.i18n;
        if (dict[key]) el.textContent = dict[key];
    });
}

// Navigation
function initNavigation() {
    const btns = document.querySelectorAll('.nav-btn, .tool-card');
    btns.forEach(btn => {
        btn.addEventListener('click', () => {
            const sectionId = btn.dataset.section;
            if (sectionId) navigateTo(sectionId);
            if (btn.classList.contains('tool-card')) {
                document.getElementById('toolsMenu').classList.add('hidden');
            }
        });
    });

    document.getElementById('menuFab')?.addEventListener('click', () => {
        document.getElementById('toolsMenu').classList.toggle('hidden');
    });

    document.getElementById('closeMenuBtn')?.addEventListener('click', () => {
        document.getElementById('toolsMenu').classList.add('hidden');
    });

    document.getElementById('themeToggle')?.addEventListener('click', toggleTheme);
    document.getElementById('themeToggle2')?.addEventListener('click', toggleTheme);
    document.getElementById('langToggle')?.addEventListener('click', toggleLanguage);
    document.getElementById('langToggle2')?.addEventListener('click', toggleLanguage);
}

function toggleLanguage() {
    state.settings.lang = state.settings.lang === 'ar' ? 'en' : 'ar';
    localStorage.setItem('settings', JSON.stringify(state.settings));
    applySettings();
}

function toggleTheme() {
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('settings', JSON.stringify(state.settings));
    applySettings();
}

function navigateTo(id) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.getElementById(id)?.classList.add('active');
    document.querySelectorAll('.nav-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.section === id);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Location & Prayer
async function initLocation() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            pos => refreshPrayerTimes(pos.coords.latitude, pos.coords.longitude),
            () => refreshPrayerTimes(CONFIG.DEFAULT_LAT, CONFIG.DEFAULT_LON),
            { timeout: 10000 }
        );
    } else {
        refreshPrayerTimes(CONFIG.DEFAULT_LAT, CONFIG.DEFAULT_LON);
    }
}

async function refreshPrayerTimes(lat, lon) {
    state.location = { lat, lon };
    try {
        const url = `${CONFIG.ADHAN_API}?latitude=${lat}&longitude=${lon}&method=5`;
        const data = await fetchJson(url);
        if (data && data.code === 200) {
            state.prayerData = data.data.timings;
            state.hijri = data.data.date.hijri;
            updatePrayerUI();
            updateCityName(lat, lon);
            checkRamadanStatus();
            startCountdown();
            scheduleNotifications();
            scheduleAdhanAlarms();
        }
    } catch (e) {
        notify('خطأ في الاتصال بالإنترنت');
    }
}

// Adhan scheduling: schedule pre-adhan notifications 5-10 minutes before each prayer
function scheduleAdhanAlarms() {
    try {
        if (!state.prayerData) return;
        // clear previous timers
        if (state.adhanTimers) { state.adhanTimers.forEach(t => clearTimeout(t)); }
        state.adhanTimers = [];
        const preMinutes = 10; // default notify 10 minutes before
        const prayers = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
        prayers.forEach(p => {
            const timeStr = state.prayerData[p];
            if (!timeStr) return;
            const [h, m] = timeStr.split(':').map(Number);
            const target = new Date(); target.setHours(h, m, 0, 0);
            // if target already passed today, schedule for next day
            if (target <= new Date()) target.setDate(target.getDate() + 1);
            const notifyAt = new Date(target.getTime() - preMinutes * 60000);
            const diff = notifyAt - new Date();
            if (diff > 0 && diff < 7 * 24 * 3600 * 1000) {
                const t = setTimeout(() => {
                    try {
                        if (Notification.permission === 'granted') new Notification('تنبيه قبل الأذان', { body: `تبقى ${preMinutes} دقيقة على أذان ${p}` });
                        // play small chime
                        const audio = new Audio(getAdhanChime());
                        audio.play().catch(()=>{});
                    } catch (e) { console.warn(e); }
                }, diff);
                state.adhanTimers.push(t);
            }
        });
    } catch (e) { console.warn('adhan schedule err', e); }
}

function getAdhanChime() {
    const src = localStorage.getItem('adhan_sound') || `${CONFIG.AUDIO_API}/ar.alafasy/001.mp3`;
    return src;
}

function updatePrayerUI() {
    const pMap = { 'fajr': 'Fajr', 'sunrise': 'Sunrise', 'dhuhr': 'Dhuhr', 'asr': 'Asr', 'maghrib': 'Maghrib', 'isha': 'Isha' };
    Object.keys(pMap).forEach(key => {
        const el = document.getElementById(`${key}Time`);
        if (el) el.textContent = state.prayerData[pMap[key]];
        document.getElementById(`p-${key}`)?.classList.remove('active');
    });

    const imsak = document.getElementById('imsakTime');
    if (imsak) imsak.textContent = shiftTime(state.prayerData.Fajr, -10);
    const iftar = document.getElementById('iftarTime');
    if (iftar) iftar.textContent = state.prayerData.Maghrib;
}

function shiftTime(timeStr, mins) {
    const [h, m] = timeStr.split(':').map(Number);
    const d = new Date(); d.setHours(h, m + mins);
    return d.toTimeString().slice(0, 5);
}

function checkRamadanStatus() {
    const card = document.getElementById('imsakCard');
    const isRamadan = state.hijri && parseInt(state.hijri.month.number) === 9;
    if (card) {
        card.classList.toggle('locked', !isRamadan);
        const lockText = document.getElementById('imsakLockText');
        if (lockText) lockText.textContent = isRamadan ? i18n[state.settings.lang].imsakOpen : i18n[state.settings.lang].imsakLocked;
    }
}

async function updateCityName(lat, lon) {
    try {
        const data = await fetchJson(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&accept-language=ar`, {}, 1);
        const cityEl = document.getElementById('cityName');
        if (cityEl) cityEl.textContent = (data && data.address && (data.address.city || data.address.town || data.address.state)) || 'ليبيا';
    } catch (e) { }
}

// Clock & Countdown
function initClock() {
    const tick = () => {
        const now = new Date();
        const timeEl = document.getElementById('currentTime');
        if (timeEl) timeEl.textContent = now.toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit', hour12: false });
        const dateEl = document.getElementById('gregorianDate');
        if (dateEl) dateEl.textContent = now.toLocaleDateString('ar-LY', { weekday: 'long', day: 'numeric', month: 'long' });
        if (state.hijri) {
            document.getElementById('hijriDate').textContent = `${state.hijri.day} ${state.hijri.month.ar} ${state.hijri.year}`;
        }
    };
    tick(); setInterval(tick, 1000);
}

function startCountdown() {
    if (state.countdownInterval) clearInterval(state.countdownInterval);
    state.countdownInterval = setInterval(() => {
        if (!state.prayerData) return;
        const now = new Date();
        const prayers = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
        let next = null;
        for (let p of prayers) {
            const [h, m] = state.prayerData[p].split(':');
            const target = new Date(); target.setHours(h, m, 0);
            if (target > now) { next = { name: p, time: target }; break; }
        }
        if (!next) {
            const [h, m] = state.prayerData.Fajr.split(':');
            const target = new Date(); target.setDate(target.getDate() + 1); target.setHours(h, m, 0);
            next = { name: 'Fajr', time: target };
        }

        const prayerNamesAr = { Fajr: 'الفجر', Sunrise: 'الشروق', Dhuhr: 'الظهر', Asr: 'العصر', Maghrib: 'المغرب', Isha: 'العشاء' };
        document.getElementById('nextPrayerName').textContent = prayerNamesAr[next.name];

        const diff = next.time - now;
        const hh = Math.floor(diff / 3600000);
        const mm = Math.floor((diff % 3600000) / 60000);
        const ss = Math.floor((diff % 60000) / 1000);
        document.getElementById('countdown').textContent = `${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')}:${ss.toString().padStart(2, '0')}`;

        // Highlight next prayer card
        try {
            document.querySelectorAll('.p-card').forEach(c => c.classList.remove('active'));
            document.getElementById(`p-${next.name.toLowerCase()}`)?.classList.add('active');
        } catch (er) { /* ignore UI update issues */ }
    }, 1000);
}

// Quran Feature (with Audio)
function initQuranFeature() {
    const sel = document.getElementById('surahSelect');
    const audioPlayer = document.getElementById('quranAudioPlayer');
    const playBtn = document.getElementById('playSurahBtn');
    const audioStatus = document.querySelector('.audio-status');
    const fontDisplay = document.getElementById('fontDisplay');
    const quranArea = document.getElementById('quranText');

    if (fontDisplay) fontDisplay.textContent = `${state.settings.quranFontSize}px`;
    if (quranArea) quranArea.style.fontSize = `${state.settings.quranFontSize}px`;

    if (!sel) return;

    SURAH_NAMES.forEach((name, i) => {
        const opt = document.createElement('option');
        opt.value = i + 1; opt.textContent = `${i + 1}. ${name}`;
        sel.appendChild(opt);
    });

    sel.addEventListener('change', e => {
        if (e.target.value) {
            loadSurah(e.target.value);
            stopAudio();
        }
    });

    playBtn?.addEventListener('click', () => {
        const surahId = sel.value;
        if (!surahId) { notify('اختر سورة أولاً'); return; }

        if (!audioPlayer) { notify('مشغل الصوت غير متوفر'); return; }

        if (audioPlayer.paused) {
            const reciter = document.getElementById('quranReciter').value;
            const audioSrc = `${CONFIG.AUDIO_API}/${reciter}/${surahId.toString().padStart(3, '0')}.mp3`;
            if (audioPlayer.src !== audioSrc) {
                audioPlayer.src = audioSrc;
                audioStatus.textContent = 'جاري التحميل...';
            }
            audioPlayer.play();
            playBtn.textContent = '⏸️';
            audioStatus.textContent = 'قيد التشغيل...';
        } else {
            audioPlayer.pause();
            playBtn.textContent = '▶️';
            audioStatus.textContent = 'متوقف';
        }
    });

    if (audioPlayer) {
        audioPlayer.onended = () => { playBtn.textContent = '▶️'; audioStatus.textContent = 'انتهت التلاوة'; };
        audioPlayer.onerror = () => { notify('خطأ في تشغيل الصوت'); stopAudio(); };
    }

    function stopAudio() {
        audioPlayer.pause();
        playBtn.textContent = '▶️';
        audioStatus.textContent = 'جاهز للاستماع';
    }

    document.getElementById('increaseFont')?.addEventListener('click', () => updateFontSize(2));
    document.getElementById('decreaseFont')?.addEventListener('click', () => updateFontSize(-2));
    document.getElementById('markSurahBtn')?.addEventListener('click', () => {
        const num = parseInt(sel.value);
        if (num) {
            if (!state.khatma.read.includes(num)) state.khatma.read.push(num);
            state.khatma.bookmark = num;
            localStorage.setItem('v5_khatma', JSON.stringify(state.khatma));
            updateKhatmaProgress();
            notify('تم الحفظ في علامة الحفظ');
        }
    });

    document.getElementById('bookmarkJump')?.addEventListener('click', () => {
        if (state.khatma.bookmark) {
            sel.value = state.khatma.bookmark;
            loadSurah(state.khatma.bookmark);
        } else { notify('لا يوجد علامة محفوظة'); }
    });

    updateKhatmaProgress();
}

async function loadSurah(num) {
    const area = document.getElementById('quranText');
    area.innerHTML = '<div class="loader-dot"></div>';
    try {
        const data = await fetchJson(`${CONFIG.QURAN_API}/surah/${num}`);
        let html = '<div class="quran-text-rendered">';
        if (num != 1 && num != 9) html += '<p style="color:var(--gold); margin-bottom:20px;">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>';
        data.data.ayahs.forEach(a => {
            html += `<span class="ayah">${a.text} <span class="ayah-num">${a.numberInSurah}</span></span> `;
        });
        html += '</div>';
        area.innerHTML = html;
        area.style.fontSize = `${state.settings.quranFontSize}px`;
    } catch (e) { area.innerHTML = '<p>تعذر تحميل السورة. تأكد من الإنترنت.</p>'; }
}

function updateFontSize(delta) {
    state.settings.quranFontSize = Math.min(48, Math.max(16, state.settings.quranFontSize + delta));
    const area = document.getElementById('quranText');
    if (area) area.style.fontSize = `${state.settings.quranFontSize}px`;
    document.getElementById('fontDisplay').textContent = `${state.settings.quranFontSize}px`;
    localStorage.setItem('settings', JSON.stringify(state.settings));
}

function updateKhatmaProgress() {
    const el = document.getElementById('khatmaProgress');
    if (el) el.textContent = `التقدم: ${state.khatma.read.length}/114`;
}

// Tafsir
function initTafsirFeature() {
    const sel = document.getElementById('tafsirSurahSelect');
    if (!sel) return;
    SURAH_NAMES.forEach((name, i) => {
        const opt = document.createElement('option');
        opt.value = i + 1; opt.textContent = `${i + 1}. ${name}`;
        sel.appendChild(opt);
    });

    document.getElementById('getTafsirBtn')?.addEventListener('click', async () => {
        const num = sel.value;
        if (!num) return;
        const area = document.getElementById('tafsirContent');
        area.innerHTML = '<div class="loader-dot"></div>';
        try {
            const [qData, tData] = await Promise.all([
                fetchJson(`${CONFIG.QURAN_API}/surah/${num}/quran-qaloon`),
                fetchJson(`${CONFIG.QURAN_API}/surah/${num}/ar.jalalayn`)
            ]);
            let html = '';
            qData.data.ayahs.forEach((a, i) => {
                html += `<div class="tafsir-card glass">
                    <p style="color:var(--gold); font-family:'Amiri'; font-size:1.4rem;">${a.text} (${a.numberInSurah})</p>
                    <hr style="margin:10px 0; opacity:0.1;">
                    <p style="font-size:0.95rem;">${tData.data.ayahs[i].text}</p>
                </div>`;
            });
            area.innerHTML = html;
        } catch (e) { area.innerHTML = '<p>خطأ في جلب التفسير.</p>'; }
    });
}

// Tasbeeh
function initTasbeehLogic() {
    const btn = document.getElementById('tasbeehBtn');
    const display = document.getElementById('counterDisplay');
    const update = () => {
        if (display) display.textContent = state.tasbeeh.today;
        document.getElementById('tasbeehToday').textContent = state.tasbeeh.today;
        document.getElementById('tasbeehTotal').textContent = state.tasbeeh.total;
    };
    btn?.addEventListener('click', () => {
        state.tasbeeh.today++; state.tasbeeh.total++;
        if (navigator.vibrate) navigator.vibrate(40);
        localStorage.setItem('v5_tasbeeh', JSON.stringify(state.tasbeeh));
        update();
    });
    document.getElementById('tasbeehReset')?.addEventListener('click', () => {
        if (confirm('تصفير عداد اليوم؟')) {
            state.tasbeeh.today = 0; localStorage.setItem('v5_tasbeeh', JSON.stringify(state.tasbeeh)); update();
        }
    });
    update();
}

// Zakat
function setupZakatCalculator() {
    const btn = document.getElementById('calcZakatBtn');
    const tabs = document.querySelectorAll('.z-tab');
    tabs.forEach(t => t.addEventListener('click', () => {
        tabs.forEach(x => x.classList.remove('active')); t.classList.add('active');
        state.zakatMode = t.dataset.type;
        document.getElementById('zakatCash').classList.toggle('hidden', state.zakatMode !== 'cash');
        document.getElementById('zakatGold').classList.toggle('hidden', state.zakatMode !== 'gold');
    }));
    btn?.addEventListener('click', () => {
        let val = 0;
        if (state.zakatMode === 'cash') val = parseFloat(document.getElementById('cashAmount').value) || 0;
        else if (state.zakatMode === 'gold') {
            const g = parseFloat(document.getElementById('goldWeight').value) || 0;
            const s = parseFloat(document.getElementById('silverWeight').value) || 0;
            val = (g * 320) + (s * 4);
        }
        const res = document.getElementById('zakatResult');
        res.classList.remove('hidden');
        document.getElementById('zakatDue').textContent = (val * 0.025).toFixed(2) + ' د.ل';
    });
}

// Qibla
function initQibla() {
    const btn = document.getElementById('startCompassBtn');
    btn?.addEventListener('click', async () => {
        if (DeviceOrientationEvent.requestPermission) {
            const p = await DeviceOrientationEvent.requestPermission();
            if (p === 'granted') runCompass();
        } else runCompass();
        btn.classList.add('hidden');
    });
    function runCompass() {
        const dial = document.getElementById('compassDial');
        const marker = document.getElementById('qiblaMarker');
        navigator.geolocation.getCurrentPosition(pos => {
            const kLat = 21.4225, kLon = 39.8262;
            const lat = pos.coords.latitude, lon = pos.coords.longitude;
            const φ1 = lat * Math.PI / 180, φ2 = kLat * Math.PI / 180, Δλ = (kLon - lon) * Math.PI / 180;
            const y = Math.sin(Δλ) * Math.cos(φ2), x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
            const q = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
            document.getElementById('qiblaAngle').textContent = Math.round(q) + '°';
            marker.style.transform = `translateX(-50%) rotate(${q}deg)`;
            window.addEventListener('deviceorientationabsolute', e => {
                const h = e.alpha || e.webkitCompassHeading;
                if (h !== undefined) {
                    dial.style.transform = `rotate(${-h}deg)`;
                    document.getElementById('phoneHeading').textContent = Math.round(h) + '°';
                }
            });
        });
    }
}

// Fatwa
function initFatwaDB() {
    const input = document.getElementById('fatwaSearchInput');
    const results = document.getElementById('fatwaResults');
    let runSearch = () => {
        const q = (input?.value || '').trim().toLowerCase(); if (!q) return;
        results.innerHTML = '<div class="loader-dot"></div>';
        setTimeout(() => {
            const db = window.FATWA_db || [];
            const filtered = db.filter(i => (i.question || '').toLowerCase().includes(q) || (i.answer || '').toLowerCase().includes(q));
            results.innerHTML = filtered.length ? '' : '<p>لا توجد نتائج.</p>';
            filtered.forEach(i => {
                const d = document.createElement('div'); d.className = 'fatwa-card glass';
                d.innerHTML = `<strong>❓ ${i.question}</strong><p>📝 ${i.answer}</p>`;
                results.appendChild(d);
            });
        }, 200);
    };
    const debouncedSearch = debounce(runSearch, 250);
    document.getElementById('searchFatwaBtn')?.addEventListener('click', runSearch);
    input?.addEventListener('input', debouncedSearch);
    input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') runSearch(); });

    // augment search to try online source first
    const originalRun = runSearch;
    runSearch = async () => {
        const q = (input?.value || '').trim(); if (!q) return;
        results.innerHTML = '<div class="loader-dot"></div>';
        const online = await fetchFatwaOnline(q);
        if (online && Array.isArray(online) && online.length) {
            results.innerHTML = '';
            online.forEach(i => {
                const d = document.createElement('div'); d.className = 'fatwa-card glass';
                d.innerHTML = `<strong>🌐 ${i.question}</strong><p>📝 ${i.answer}</p>`;
                results.appendChild(d);
            });
            return;
        }
        // fallback to local
        originalRun();
    };
}

// Adhkar
async function initAdhkar() {
    const list = document.getElementById('adhkarList');
    document.querySelectorAll('[data-adhkar]').forEach(b => {
        b.addEventListener('click', async () => {
            const key = b.dataset.adhkar;
            if (!state.athkarCache) {
                try {
                    state.athkarCache = await fetchJson(CONFIG.ATHKAR_API, {}, 2);
                } catch (e) { state.athkarCache = []; }
            }
            const filtered = state.athkarCache.filter(d => (d.category || '').includes(key) || (d.title || '').includes(key));
            list.innerHTML = '';
            filtered.slice(0, 40).forEach(it => {
                const el = document.createElement('div'); el.className = 'fatwa-card glass';
                el.innerHTML = `<strong>✨ ${it.title}</strong><p>${it.ar || it.text}</p>`;
                list.appendChild(el);
            });
            list.scrollIntoView({ behavior: 'smooth' });
        });
    });
}

// Audio Library
function initAudioSystem() {
    const container = document.getElementById('audioLibrary');
    if (!container) return;
    // simple default tracks
    const tracks = [
        { id: 't1', title: 'إسلام صبحي - تلاوة قصيرة', url: 'https://cdn.islamic.network/quran/audio/128/ar.islamsobhi/067.mp3' },
        { id: 't2', title: 'العفاسي - أذان', url: 'https://cdn.islamic.network/adhan/mp3/adhan-mishary-alfasy-fajr.mp3' }
    ];

    // shared audio element for queue playback
    if (!state.audioPlayer) state.audioPlayer = new Audio();
    state.audioPlayer.preload = 'auto';
    state.audioQueue = state.audioQueue || [];
    state.audioPlayingIndex = -1;

    async function downloadToCache(url) {
        try {
            if (!('caches' in window)) throw new Error('Cache API unavailable');
            const cache = await caches.open('ml-audio-cache-v1');
            const matched = await cache.match(url);
            if (matched) return true;
            const res = await fetchWithRetry(url, {}, 2);
            if (!res || !res.ok) throw new Error('Fetch failed');
            await cache.put(url, res.clone());
            return true;
        } catch (e) { console.warn('downloadToCache', e); return false; }
    }

    function playQueueIndex(idx) {
        if (idx < 0 || idx >= state.audioQueue.length) return stopQueue();
        state.audioPlayingIndex = idx;
        const item = state.audioQueue[idx];
        const useUrl = item.url;
        state.audioPlayer.src = useUrl;
        state.audioPlayer.play().catch(e => { console.warn(e); });
    }

    function stopQueue() {
        if (state.audioPlayer) state.audioPlayer.pause();
        state.audioPlayingIndex = -1;
    }

    state.audioPlayer.onended = () => {
        if (state.audioPlayingIndex + 1 < state.audioQueue.length) playQueueIndex(state.audioPlayingIndex + 1);
        else stopQueue();
    };

    function renderTrack(t) {
        const d = document.createElement('div'); d.className = 'fatwa-card glass audio-card';
        d.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center; gap:10px;"><div><strong>${t.title}</strong></div>
            <div style="display:flex; gap:8px;">
              <button class="chip" data-action="play-now" data-url="${t.url}">▶️ تشغيل</button>
              <button class="chip" data-action="queue" data-url="${t.url}">أضف للمسار</button>
              <button class="chip" data-action="download" data-url="${t.url}">⬇️ تنزيل</button>
            </div></div>
            <div class="audio-meta" style="margin-top:8px; font-size:0.85rem; color:var(--text-secondary);"></div>`;
        // attach handlers
        d.querySelector('[data-action="play-now"]').addEventListener('click', () => {
            state.audioQueue = [ { title: t.title, url: t.url } ];
            playQueueIndex(0);
        });
        d.querySelector('[data-action="queue"]').addEventListener('click', () => {
            state.audioQueue.push({ title: t.title, url: t.url });
            notify('أضيف إلى قائمة التشغيل');
            document.getElementById('queueCount') && (document.getElementById('queueCount').textContent = state.audioQueue.length);
        });
        d.querySelector('[data-action="download"]').addEventListener('click', async (e) => {
            const btn = e.target; btn.textContent = '...';
            const ok = await downloadToCache(t.url);
            btn.textContent = ok ? 'تم' : 'فشل';
            setTimeout(() => btn.textContent = '⬇️ تنزيل', 1500);
        });
        return d;
    }

    container.innerHTML = '';
    tracks.forEach(t => container.appendChild(renderTrack(t)));

    // simple queue UI: top bar
    const qbar = document.createElement('div'); qbar.className = 'glass audio-queue-bar';
    qbar.style = 'display:flex; gap:8px; align-items:center; padding:8px; margin-top:8px;';
    qbar.innerHTML = `<div style="flex:1">قائمة التشغيل: <span id="queueCount">${state.audioQueue.length}</span></div>
        <div style="display:flex; gap:8px;"><button id="playQueueBtn" class="chip">▶️ تشغيل الكل</button><button id="stopQueueBtn" class="chip">⏹️ إيقاف</button></div>`;
    container.parentElement.appendChild(qbar);
    document.getElementById('playQueueBtn')?.addEventListener('click', () => {
        if (!state.audioQueue.length) { notify('قائمة التشغيل فارغة'); return; }
        playQueueIndex(0);
    });
    document.getElementById('stopQueueBtn')?.addEventListener('click', () => stopQueue());
}

// Imsakia
function initImsakiaPage() {
    document.getElementById('loadImsakiaBtn')?.addEventListener('click', async () => {
        const table = document.getElementById('imsakiaTable');
        table.innerHTML = '<div class="loader-dot"></div>';
        try {
            const month = new Date().getMonth() + 1; const year = new Date().getFullYear();
            const data = await fetchJson(`${CONFIG.CALENDAR_API}?latitude=${state.location.lat}&longitude=${state.location.lon}&method=5&month=${month}&year=${year}`, {}, 2);
            if (!data || !data.data) { table.innerHTML = '<p>تعذر التحميل.</p>'; return; }

            // build table UI
            let h = '<div class="glass" style="padding:8px; margin-top:12px; overflow:auto;">';
            h += `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px;"><strong>إمساكية لشهر ${month}/${year}</strong><div><button id="downloadImsCSV" class="chip">⬇️ تنزيل CSV</button></div></div>`;
            h += '<table style="width:100%; border-collapse:collapse; font-size:0.85rem; min-width:720px;">';
            h += '<thead><tr style="text-align:right; border-bottom:1px solid rgba(255,255,255,0.06);"><th>اليوم</th><th>ميلادي</th><th>إمساك</th><th>الفجر</th><th>الشروق</th><th>الظهر</th><th>العصر</th><th>المغرب</th><th>العشاء</th></tr></thead><tbody>';
            const rows = [];
            data.data.forEach(d => {
                const g = d.date.gregorian; const hji = d.date.hijri;
                const imsak = d.timings.Imsak || shiftTime(d.timings.Fajr, -10);
                const row = {
                    day: `${hji.day} ${hji.month.ar}`,
                    gregorian: `${g.day}-${g.month.number}-${g.year}`,
                    imsak, fajr: d.timings.Fajr, sunrise: d.timings.Sunrise, dhuhr: d.timings.Dhuhr, asr: d.timings.Asr, maghrib: d.timings.Maghrib, isha: d.timings.Isha
                };
                rows.push(row);
                h += `<tr style="border-bottom:1px solid rgba(255,255,255,0.04);"><td style="padding:8px">${row.day}</td><td>${row.gregorian}</td><td>${row.imsak}</td><td>${row.fajr}</td><td>${row.sunrise}</td><td>${row.dhuhr}</td><td>${row.asr}</td><td>${row.maghrib}</td><td>${row.isha}</td></tr>`;
            });
            h += '</tbody></table></div>';
            table.innerHTML = h;

            document.getElementById('downloadImsCSV')?.addEventListener('click', () => exportImsakiaCSV(rows));
        } catch (e) { console.warn(e); table.innerHTML = '<p>تعذر التحميل.</p>'; }
    });

    function exportImsakiaCSV(rows) {
        if (!rows || !rows.length) { notify('لا توجد بيانات للتصدير'); return; }
        const header = ['day','gregorian','imsak','fajr','sunrise','dhuhr','asr','maghrib','isha'];
        const lines = [header.join(',')];
        rows.forEach(r => {
            const vals = header.map(k => `"${(r[k]||'').toString().replace(/"/g,'""')}"`);
            lines.push(vals.join(','));
        });
        const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = `imsakia_${new Date().getFullYear()}_${new Date().getMonth()+1}.csv`;
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    }
}

// PWA & Utils
function initPWAInstall() {
    window.addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        state.deferredInstallPrompt = e;
        document.getElementById('installPrompt').classList.remove('hidden');
    });
    document.getElementById('installBtn')?.addEventListener('click', async () => {
        if (state.deferredInstallPrompt) {
            state.deferredInstallPrompt.prompt();
            const { outcome } = await state.deferredInstallPrompt.userChoice;
            if (outcome === 'accepted') document.getElementById('installPrompt').classList.add('hidden');
            state.deferredInstallPrompt = null;
        }
    });
    document.getElementById('closeInstallBtn')?.addEventListener('click', () => {
        document.getElementById('installPrompt').classList.add('hidden');
    });
}

function scheduleNotifications() {
    try {
        if (!('Notification' in window)) return;
        if (state.settings.adhan) {
            if (Notification.permission === 'default') Notification.requestPermission().then(p => {
                if (p === 'granted') new Notification('مسلم ليبيا', { body: 'تم تفعيل تنبيهات الأذان.' });
            });
            else if (Notification.permission === 'granted') {
                // send a light test notification
                new Notification('مسلم ليبيا', { body: 'التنبيهات مفعّلة' });
            }
        }
    } catch (e) { console.warn('Notifications error', e); }
}

// UI Controls wiring
document.addEventListener('DOMContentLoaded', () => {
    const adhanEl = document.getElementById('adhanToggle');
    if (adhanEl) {
        adhanEl.checked = !!state.settings.adhan;
        adhanEl.addEventListener('change', () => {
            state.settings.adhan = adhanEl.checked;
            localStorage.setItem('settings', JSON.stringify(state.settings));
            if (!state.settings.adhan) notify('تم إيقاف إشعارات الأذان');
        });
    }

    const syncBtn = document.getElementById('syncBtn');
    syncBtn?.addEventListener('click', async () => {
        const dot = document.getElementById('syncDot');
        if (dot) dot.style.background = 'orange';
        notify('جارٍ المزامنة...');
        try {
            await new Promise(r => setTimeout(r, 800));
            notify('تمت المزامنة');
            if (dot) dot.style.background = 'lime';
        } catch (e) { if (dot) dot.style.background = ''; }
        setTimeout(() => { if (dot) dot.style.background = ''; }, 2000);
    });
});

async function registerSW() {
    if ('serviceWorker' in navigator) {
        try {
            await navigator.serviceWorker.register('sw.js');
        } catch (e) {
            console.warn('SW registration failed', e);
        }
    }
}
function notify(t) {
    const el = document.createElement('div'); el.style = 'position:fixed; bottom:100px; left:50%; transform:translateX(-50%); background:var(--gold); color:#000; padding:10px 20px; border-radius:20px; z-index:9999; font-weight:bold;';
    el.textContent = t; document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
}
// Secure local storage (lightweight wrapper)
const secureStore = {
    get(key, fallback = null) {
        try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (e) { return fallback; }
    },
    set(key, val) {
        try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { console.warn('store set failed', e); }
    },
    remove(key) { localStorage.removeItem(key); }
};
// scheduleNotifications handled above with richer behavior
