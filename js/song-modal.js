/* ==========================================================================
   МОДУЛЬ ОКНА ПЕСНИ: ПРОСМОТР, ШРИФТ, ИЗБРАННОЕ И АВТОПРОКРУТКА (ПК + МОБ)
   ========================================================================== */

var currentOpenedSong = null;
var savedScrollY = 0;
var isDesktopScrollMode = false;

var autoScrollSpeed = 0; // 0 = выкл, 1..10 = скорость
var _lastSavedScrollSpeed = 3;
var _autoScrollRafId = null;
var _autoScrollLastTime = 0;
var _autoScrollAccumulator = 0;

function updateModalFavButton(song) {
    var favBtn = document.getElementById('modal-fav-btn');
    if (!favBtn) return;

    favBtn.classList.remove('liked', 'top-fixed');

    if (!song) {
        favBtn.style.display = 'none';
        return;
    }

    favBtn.style.display = 'flex';

    if (song.isTop) {
        favBtn.classList.add('top-fixed');
        favBtn.title = "Подборка TOP Mr.SBCat";
    } else if (isSongFavorite(song)) {
        favBtn.classList.add('liked');
        favBtn.title = 'Убрать из любимых';
    } else {
        favBtn.title = 'Добавить в любимые';
    }
}

function toggleModalFavorite() {
    if (!currentOpenedSong || currentOpenedSong.isTop) return;

    toggleFavoriteSong(currentOpenedSong);
    updateModalFavButton(currentOpenedSong);

    if (currentDbMode === 'favorites') {
        activeSongsList = getSavedFavorites();
    }
    applyCurrentListRender();
}

function toggleDesktopScrollMode() {
    isDesktopScrollMode = !isDesktopScrollMode;
    var modal = document.getElementById('song-modal');
    if (modal) {
        modal.classList.toggle('desktop-scroll-active', isDesktopScrollMode);
    }

    if (isDesktopScrollMode) {
        changeAutoScroll(_lastSavedScrollSpeed || 3);
    } else {
        stopAutoScroll();
    }

    var wrapper = document.getElementById('song-text-wrapper');
    if (wrapper) wrapper.scrollTop = 0;
    distributeColumns();
}

function openModal() {
    stopAutoScroll();
    isDesktopScrollMode = false;
    var modal = document.getElementById('song-modal');
    if (modal) modal.classList.remove('desktop-scroll-active');

    var wrapper = document.getElementById('song-text-wrapper');
    if (wrapper) wrapper.scrollTop = 0;

    savedScrollY = getMainScrollTop();
    document.getElementById('main-container').style.display = 'none';
    document.getElementById('song-modal').style.display = 'flex';
}

function closeModal() {
    if (typeof stopAutoScroll === 'function') stopAutoScroll();
    isDesktopScrollMode = false;
    var modal = document.getElementById('song-modal');
    if (modal) modal.classList.remove('desktop-scroll-active');

    var wrapper = document.getElementById('song-text-wrapper');
    if (wrapper) wrapper.scrollTop = 0;

    document.getElementById('song-modal').style.display = 'none';
    document.getElementById('main-container').style.display = 'flex';
    setMainScrollTop(savedScrollY, false);
    updateBackgroundScroll();
}

function updateFontSizeDisplay() {
    var el = document.getElementById('font-size-display');
    if (el) el.textContent = currentFontSize;
}

function changeFontSize(delta) {
    currentFontSize += delta;
    if (currentFontSize < 10) currentFontSize = 10;
    if (currentFontSize > 30) currentFontSize = 30;
    updateFontSizeDisplay();
    distributeColumns();
}

function updateAutoScrollDisplay() {
    var el = document.getElementById('autoscroll-display');
    if (!el) return;
    el.textContent = autoScrollSpeed;
    el.classList.toggle('is-scrolling', autoScrollSpeed > 0);
}

function stopAutoScroll() {
    autoScrollSpeed = 0;
    _autoScrollAccumulator = 0;
    _autoScrollLastTime = 0;
    if (_autoScrollRafId) {
        cancelAnimationFrame(_autoScrollRafId);
        _autoScrollRafId = null;
    }
    updateAutoScrollDisplay();
}

function toggleAutoScrollPause() {
    if (autoScrollSpeed > 0) {
        _lastSavedScrollSpeed = autoScrollSpeed;
        stopAutoScroll();
    } else {
        changeAutoScroll(_lastSavedScrollSpeed || 3);
    }
}

function changeAutoScroll(delta) {
    autoScrollSpeed += delta;
    if (autoScrollSpeed < 0) autoScrollSpeed = 0;
    if (autoScrollSpeed > 10) autoScrollSpeed = 10;

    if (autoScrollSpeed > 0) {
        _lastSavedScrollSpeed = autoScrollSpeed;
    }

    updateAutoScrollDisplay();

    if (autoScrollSpeed === 0) {
        stopAutoScroll();
    } else if (!_autoScrollRafId) {
        _autoScrollLastTime = performance.now();
        _autoScrollRafId = requestAnimationFrame(stepAutoScroll);
    }
}

function stepAutoScroll(now) {
    if (autoScrollSpeed <= 0) {
        _autoScrollRafId = null;
        return;
    }

    var wrapper = document.getElementById('song-text-wrapper');
    if (!wrapper || document.getElementById('song-modal').style.display !== 'flex') {
        stopAutoScroll();
        return;
    }

    var dt = (now - _autoScrollLastTime) / 1000;
    _autoScrollLastTime = now;
    if (dt > 0.1) dt = 0.016;

    var pxPerSec = autoScrollSpeed * 2;
    _autoScrollAccumulator += pxPerSec * dt;

    if (_autoScrollAccumulator >= 1) {
        var stepPx = Math.floor(_autoScrollAccumulator);
        _autoScrollAccumulator -= stepPx;
        wrapper.scrollTop += stepPx;

        if (wrapper.scrollTop + wrapper.clientHeight >= wrapper.scrollHeight - 2) {
            stopAutoScroll();
            return;
        }
    }

    _autoScrollRafId = requestAnimationFrame(stepAutoScroll);
}
