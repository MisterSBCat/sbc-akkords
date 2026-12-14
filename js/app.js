/* ==========================================================================
   ГЛАВНЫЙ ФАЙЛ ПРИЛОЖЕНИЯ: СОСТОЯНИЕ, ФОН, ГОРЯЧИЕ КЛАВИШИ И ЗАПУСК
   ========================================================================== */

function isMobileAppShell() {
    return window.matchMedia('(max-width: 768px)').matches;
}

function getMainScrollTop() {
    if (isMobileAppShell()) {
        var mc = document.getElementById('main-container');
        return mc ? mc.scrollTop : 0;
    }
    return window.pageYOffset || document.documentElement.scrollTop;
}

function setMainScrollTop(y, smooth) {
    if (isMobileAppShell()) {
        var mc = document.getElementById('main-container');
        if (mc) {
            if (smooth) {
                mc.scrollTo({ top: y, behavior: 'smooth' });
            } else {
                mc.scrollTop = y;
            }
        }
        return;
    }
    if (smooth) {
        window.scrollTo({ top: y, behavior: 'smooth' });
    } else {
        window.scrollTo(0, y);
    }
}

// --- Глобальные переменные состояния ---
var currentFontSize = isMobileAppShell() ? 12 : 16;
var currentRawText = "";
var currentTranspose = 0;
var currentColumns = 3;

var currentDbMode = 'home';
var currentGenre = 'rock';
var currentArtistFolder = "";
var currentArtistName = "";
var previousMode = 'home';

var activeSongsList = [];
var currentLetterFilter = null;
var currentSearchQuery = "";

var currentPage = 1;
var ITEMS_PER_PAGE = 180;
var MIN_SEARCH_LENGTH = 3;

var EN_LETTERS = "1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
var RU_LETTERS = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ".split("");

// --- Управление фоном и анимацией ---
var currentBgProgress = 0;
var targetBgProgress = 0;
var bgAnimFrame = null;
var MIN_VIRTUAL_DISTANCE = 2000;

const bgCheckbox = document.getElementById('toggle-bg-btn');
if (bgCheckbox) {
    if (isMobileAppShell()) {
        bgCheckbox.checked = false;
        document.body.classList.add('gradient-bg');
    }

    bgCheckbox.addEventListener('change', () => {
        document.body.classList.toggle('gradient-bg', !bgCheckbox.checked);
        if (!isMobileAppShell()) {
            document.body.style.backgroundPosition = 'center ' + (currentBgProgress * 100) + '%';
        }
    });
}

function animateBackground() {
    if (isMobileAppShell()) return;
    var diff = targetBgProgress - currentBgProgress;
    if (Math.abs(diff) < 0.0005) {
        currentBgProgress = targetBgProgress;
        document.body.style.backgroundPosition = 'center ' + (currentBgProgress * 100) + '%';
        bgAnimFrame = null;
        return;
    }
    currentBgProgress += diff * 0.12;
    document.body.style.backgroundPosition = 'center ' + (currentBgProgress * 100) + '%';
    bgAnimFrame = requestAnimationFrame(animateBackground);
}

function triggerListFadeIn() {
    var listElement = document.getElementById('song-list');
    if (!listElement) return;
    listElement.classList.remove('fade-in');
    void listElement.offsetWidth;
    listElement.classList.add('fade-in');
}

function updateBackgroundScroll() {
    if (isMobileAppShell()) return;
    var scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    var maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (maxScroll >= MIN_VIRTUAL_DISTANCE) {
        targetBgProgress = Math.max(0, Math.min(1, scrollTop / maxScroll));
        currentBgProgress = targetBgProgress;
        document.body.style.backgroundPosition = 'center ' + (currentBgProgress * 100) + '%';
    }
}

// --- Глобальные события окна и клавиатуры ---
window.addEventListener('wheel', function(event) {
    if (isMobileAppShell()) return;
    if (document.getElementById('song-modal').style.display === 'flex') return;
    var maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (maxScroll < MIN_VIRTUAL_DISTANCE) {
        targetBgProgress = Math.max(0, Math.min(1, targetBgProgress + (event.deltaY / MIN_VIRTUAL_DISTANCE)));
        if (!bgAnimFrame) bgAnimFrame = requestAnimationFrame(animateBackground);
    }
}, { passive: true });

window.addEventListener('resize', function() {
    if (document.getElementById('song-modal').style.display === 'flex') distributeColumns();
    updateBackgroundScroll();
});

window.addEventListener('scroll', updateBackgroundScroll, { passive: true });

document.addEventListener('keydown', function(event) {
    if (event.key === "Escape") {
        if (document.getElementById('song-modal').style.display === 'flex') closeModal();
        else if (currentDbMode === 'internet-songs' || currentDbMode === 'home-songs') goBack();
    }
});

// --- Запуск приложения ---
switchDatabase('home');
updateBackgroundScroll();
preloadBackgroundDatabases();