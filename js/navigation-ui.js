/* ==========================================================================
   МОДУЛЬ НАВИГАЦИИ: ВКЛАДКИ, ПОИСК, АЛФАВИТ И ПАГИНАЦИЯ
   ========================================================================== */

var _searchDebounceTimer = null;
var savedArtistsScrollY = 0;

function setSearchLoaderUI(visible, percent, customText) {
    var modal = document.getElementById('search-loader-modal');
    var bar = document.getElementById('search-progress-bar');
    var txt = document.getElementById('search-progress-text');
    if (!modal) return;

    modal.style.display = visible ? 'flex' : 'none';
    if (bar && typeof percent === 'number') {
        bar.style.width = Math.min(100, Math.max(0, percent)) + '%';
    }
    if (txt) {
        txt.textContent = customText || ('Загружается... ' + Math.round(percent || 0) + '%');
    }
}

function toggleSearch() {
    var panel = document.getElementById('search-panel');
    var btn = document.getElementById('btn-toggle-search');
    var input = document.getElementById('search-input');
    if (panel.style.display === 'flex') {
        panel.style.display = 'none';
        btn.classList.remove('active');
        clearSearch();
        btn.blur();
    } else {
        panel.style.display = 'flex';
        btn.classList.add('active');
        if (!window.allSongsIndex) {
            ensureAllSongsIndexLoaded(function() {
                if (input) input.focus();
            });
        } else {
            if (input) input.focus();
        }
    }
}

function onSearchInput() {
    if (_searchDebounceTimer) {
        clearTimeout(_searchDebounceTimer);
    }

    _searchDebounceTimer = setTimeout(function() {
        var input = document.getElementById('search-input');
        var rawVal = input ? input.value.trim().toLowerCase().replace(/ё/g, "е") : "";
        currentPage = 1;

        if (rawVal.length > 0 && rawVal.length < MIN_SEARCH_LENGTH) {
            currentSearchQuery = "";
            var titleEl = document.getElementById('list-title');
            if (titleEl) {
                titleEl.textContent = 'Поиск: введите ещё ' + (MIN_SEARCH_LENGTH - rawVal.length) + ' симв. (минимум ' + MIN_SEARCH_LENGTH + ')';
            }
            return;
        }

        currentSearchQuery = rawVal;
        applyCurrentListRender();
    }, 180);
}

function clearSearch() {
    if (_searchDebounceTimer) {
        clearTimeout(_searchDebounceTimer);
    }
    var input = document.getElementById('search-input');
    if (input) input.value = "";
    currentSearchQuery = "";
    currentPage = 1;
    applyCurrentListRender();
}

function applyCurrentListRender() {
    if (currentDbMode === 'home') {
        renderHomeCards();
    } else if (currentDbMode === 'internet-artists') {
        renderArtistsList();
    } else {
        var customPrefix = null;
        if (currentDbMode === 'top') customPrefix = "TOP Mr.SBCat";
        else if (currentDbMode === 'favorites') customPrefix = "Моё избранное";
        else if ((currentDbMode === 'internet-songs' || currentDbMode === 'home-songs') && currentArtistName) {
            customPrefix = currentArtistName;
        }
        renderList(customPrefix);
    }
}

function getFilterFirstChar(rawTitle) {
    var str = (rawTitle || "").trim();
    if (currentDbMode === 'internet-songs' || currentDbMode === 'home-songs') {
        var sepIdx = str.indexOf(" - ");
        if (sepIdx !== -1) str = str.slice(sepIdx + 3).trim();
    }
    return str.length > 0 ? str.charAt(0).toUpperCase() : "";
}

function renderAlphabetButtons() {
    if (isMobileAppShell()) return;
    var enContainer = document.getElementById('alpha-en');
    var ruContainer = document.getElementById('alpha-ru');
    if (!enContainer || !ruContainer) return;
    enContainer.innerHTML = '';
    ruContainer.innerHTML = '';

    var availableLetters = {};
    var sourceArray = [];
    if (currentDbMode === 'home') sourceArray = window.genreArtists || [];
    else if (currentDbMode === 'internet-artists') sourceArray = window.internetArtists || [];
    else sourceArray = activeSongsList || [];

    for (var i = 0; i < sourceArray.length; i++) {
        var label = getItemName(sourceArray[i]);
        var ch = getFilterFirstChar(label);
        if (ch) {
            availableLetters[ch] = true;
            if (ch === 'Ё') availableLetters['Е'] = true;
        }
    }

    function createBtn(letter, container) {
        var btn = document.createElement('button');
        btn.className = 'alpha-btn';
        btn.textContent = letter;
        if (currentLetterFilter === letter) btn.classList.add('active');
        if (!availableLetters[letter]) btn.disabled = true;
        btn.onclick = function() { selectLetter(letter); };
        container.appendChild(btn);
    }

    for (var e = 0; e < EN_LETTERS.length; e++) createBtn(EN_LETTERS[e], enContainer);
    for (var r = 0; r < RU_LETTERS.length; r++) createBtn(RU_LETTERS[r], ruContainer);
    var resetBtn = document.createElement('button');
    resetBtn.className = 'btn';
    resetBtn.textContent = 'Сбросить';
    resetBtn.style.padding = '6px 14px';
    resetBtn.style.fontSize = '14px';
    resetBtn.style.marginLeft = '12px';
    resetBtn.onclick = function() { selectLetter(null); };
    ruContainer.appendChild(resetBtn);
}

function selectLetter(letter) {
    currentLetterFilter = letter;
    currentPage = 1;
    renderAlphabetButtons();
    applyCurrentListRender();
}
function switchDatabase(mode) {
    var globalSec = document.getElementById('global-songs-section');
    if (globalSec) globalSec.style.display = 'none';

    currentSearchQuery = "";
    currentLetterFilter = null;
    currentPage = 1;
    renderPagination(1);
    var searchInput = document.getElementById('search-input');
    if (searchInput) searchInput.value = "";

    document.getElementById('tab-home').classList.toggle('active', mode === 'home');
    document.getElementById('tab-top').classList.toggle('active', mode === 'top');
    document.getElementById('tab-favorites').classList.toggle('active', mode === 'favorites');
    document.getElementById('tab-internet').classList.toggle('active', mode === 'internet');

    var isInternet = (mode === 'internet');
    var isHome = (mode === 'home');

    var btnAdd = document.getElementById('btn-add-url');
    if (btnAdd) btnAdd.style.display = isInternet ? 'inline-block' : 'none';

    var songListEl = document.getElementById('song-list');
    if (songListEl) {
        songListEl.innerHTML = '';
        songListEl.classList.toggle('home-grid', isHome);
    }

    if (mode === 'home') {
        loadHomeRockArtists();
    } else if (mode === 'top') {
        currentDbMode = 'top';
        currentArtistFolder = "";
        currentArtistName = "";
        activeSongsList = getTopSongsList();
        document.getElementById('btn-back-artists').style.display = 'none';
        renderList("TOP Mr.SBCat");
        renderAlphabetButtons();

        var oldTopScript = document.getElementById('dynamic-top-script');
        if (oldTopScript) oldTopScript.remove();
        var topScript = document.createElement('script');
        topScript.id = 'dynamic-top-script';
        topScript.src = CLOUD_BASE_URL + 'my_top/songs_list.js?t=' + Math.floor(Date.now() / 60000);
        topScript.onload = function() {
            _cachedTopSongsList = null;
            if (currentDbMode === 'top') {
                activeSongsList = getTopSongsList();
                renderList("TOP Mr.SBCat");
                renderAlphabetButtons();
            }
        };
        document.body.appendChild(topScript);
    } else if (mode === 'favorites') {
        currentDbMode = 'favorites';
        currentArtistFolder = "";
        currentArtistName = "";
        activeSongsList = getSavedFavorites();
        document.getElementById('btn-back-artists').style.display = 'none';
        renderList("Моё избранное");
        renderAlphabetButtons();
    } else {
        savedArtistsScrollY = 0;
        showInternetArtists();
    }
    setMainScrollTop(0, false);
}

function renderPagination(totalPages) {
    var pagPanel = document.getElementById('pagination-panel');
    if (!pagPanel) return;

    var safeTotalPages = Math.max(1, totalPages || 1);
    if (currentPage > safeTotalPages) currentPage = safeTotalPages;
    if (currentPage < 1) currentPage = 1;

    pagPanel.style.display = 'flex';
    pagPanel.innerHTML = '';

    var prevBtn = document.createElement('button');
    prevBtn.className = 'page-btn';
    prevBtn.textContent = '← Назад';
    prevBtn.disabled = (currentPage === 1);
    prevBtn.onclick = function() { changePage(currentPage - 1); };
    pagPanel.appendChild(prevBtn);

    for (var p = 1; p <= safeTotalPages; p++) {
        if (p === 1 || p === safeTotalPages || (p >= currentPage - 2 && p <= currentPage + 2)) {
            (function(pageNum) {
                var btn = document.createElement('button');
                btn.className = 'page-btn' + (pageNum === currentPage ? ' active' : '');
                btn.textContent = pageNum;
                btn.onclick = function() { changePage(pageNum); };
                pagPanel.appendChild(btn);
            })(p);
        } else if (p === currentPage - 3 || p === currentPage + 3) {
            var dots = document.createElement('span');
            dots.className = 'page-dots';
            dots.textContent = '...';
            pagPanel.appendChild(dots);
        }
    }

    var nextBtn = document.createElement('button');
    nextBtn.className = 'page-btn';
    nextBtn.textContent = 'Вперёд →';
    nextBtn.disabled = (currentPage === safeTotalPages);
    nextBtn.onclick = function() { changePage(currentPage + 1); };
    pagPanel.appendChild(nextBtn);
}

function changePage(newPage) {
    currentPage = newPage;
    applyCurrentListRender();
    setMainScrollTop(0, true);
}
