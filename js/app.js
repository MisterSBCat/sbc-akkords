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

const bgCheckbox = document.getElementById('toggle-bg-btn');
if (bgCheckbox) {
    // На мобильных устройствах изначально выключаем основной фон (включаем gradient-bg)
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

var currentFontSize = isMobileAppShell() ? 12 : 16;
var currentRawText = "";
var currentTranspose = 0;
var currentColumns = 3;

var CLOUD_HOST = 'storage.' + 'yandexcloud.net';
var CLOUD_BASE_URL = 'https://' + CLOUD_HOST + '/sbc-base-songs/';
var INTERNET_INDEX_URL = CLOUD_BASE_URL + 'internet_index.js';
var ALL_SONGS_INDEX_URL = CLOUD_BASE_URL + 'all_songs_index.js';

var _isInternetIndexLoading = false;
var _isAllSongsIndexLoading = false;
var _artistPacksCache = {};
var _searchDebounceTimer = null;

// --- Универсальные помощники для совместимости форматов (объекты, массивы, числа) ---
function getItemName(item) {
    if (!item) return "";
    return Array.isArray(item) ? (item[0] || "") : (item.name || item.title || "");
}

function getArtistFolder(item) {
    if (!item) return "";
    return Array.isArray(item) ? (item[1] || "") : (item.folder || "");
}

function getArtistCount(item) {
    if (!item) return 0;
    return Array.isArray(item) ? (item[2] || 0) : (item.count || 0);
}

function resolveSongFileName(rawFile) {
    if (typeof rawFile === 'number') return rawFile + '.js';
    var str = String(rawFile || '');
    if (/^\d+$/.test(str)) return str + '.js';
    return str;
}

function getSongFile(item) {
    if (!item) return "";
    var raw = Array.isArray(item) ? item[1] : item.file;
    return resolveSongFileName(raw);
}

// --- Определение папки для песен из глобального поиска (с учётом спецсимволов) ---
var _artistFolderLookupCache = null;

function resolveArtistFolderByName(rawArtistName) {
    if (!rawArtistName) return "";
    var cleanKey = rawArtistName.toLowerCase().replace(/ё/g, "е").trim();

    if (!_artistFolderLookupCache && window.internetArtists && window.internetArtists.length > 0) {
        _artistFolderLookupCache = {};
        for (var i = 0; i < window.internetArtists.length; i++) {
            var a = window.internetArtists[i];
            var aName = getItemName(a).toLowerCase().replace(/ё/g, "е").trim();
            var aFolder = getArtistFolder(a);
            if (aName && aFolder) {
                _artistFolderLookupCache[aName] = aFolder;
            }
        }
    }

    if (_artistFolderLookupCache && _artistFolderLookupCache[cleanKey]) {
        return _artistFolderLookupCache[cleanKey];
    }

    return rawArtistName.replace(/[?<>:*|"\\/]/g, '_');
}

function getSongFolder(item) {
    if (!item) return "";
    if (Array.isArray(item)) {
        if (item[2]) return item[2];
        var title = item[0] || "";
        var sepIdx = title.indexOf(" - ");
        var rawArtist = sepIdx !== -1 ? title.slice(0, sepIdx).trim() : "";
        return resolveArtistFolderByName(rawArtist);
    }
    return item.folder || "";
}

var _parsedAllSongsCache = null;
var _lastAllSongsSource = null;

function getParsedAllSongs() {
    var raw = window.allSongsIndex;
    if (!raw) return [];
    if (raw === _lastAllSongsSource && _parsedAllSongsCache) {
        return _parsedAllSongsCache;
    }
    _lastAllSongsSource = raw;

    if (typeof raw === 'string') {
        var lines = raw.split('\n');
        var result = [];
        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (!line) continue;
            var parts = line.split('|');
            var title = parts[0] || "";
            var fileNum = parts[1] || "";
            var folder = parts[2] || "";
            if (!folder) {
                var sepIdx = title.indexOf(" - ");
                var rawArtist = sepIdx !== -1 ? title.slice(0, sepIdx).trim() : "";
                folder = resolveArtistFolderByName(rawArtist);
            }
            result.push([title, fileNum, folder]);
        }
        _parsedAllSongsCache = result;
        return result;
    }

    _parsedAllSongsCache = Array.isArray(raw) ? raw : [];
    return _parsedAllSongsCache;
}
// -----------------------------------------------------------------------------

var _cachedTopSongsList = null;

function getTopSongsList() {
    if (_cachedTopSongsList && _cachedTopSongsList.length > 0) {
        return _cachedTopSongsList;
    }
    if (window.songsList && Array.isArray(window.songsList)) {
        _cachedTopSongsList = window.songsList.map(function(s) {
            var title = getItemName(s);
            var file = getSongFile(s);
            return {
                title: title,
                file: file,
                fullPath: CLOUD_BASE_URL + 'my_top/' + file,
                isTop: true
            };
        });
        return _cachedTopSongsList;
    }
    return [];
}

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

var currentOpenedSong = null;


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

// --- IndexedDB для однократного сохранения 21 МБ базы на телефоне ---
function openSongsDbCache(callback) {
    if (!window.indexedDB) {
        callback(null);
        return;
    }
    try {
        var req = indexedDB.open('sbc_akkords_search_db', 1);
        req.onupgradeneeded = function(e) {
            var db = e.target.result;
            if (!db.objectStoreNames.contains('indexes')) {
                db.createObjectStore('indexes');
            }
        };
        req.onsuccess = function(e) { callback(e.target.result); };
        req.onerror = function() { callback(null); };
    } catch (e) {
        callback(null);
    }
}

function getCachedAllSongsFromDb(callback) {
    openSongsDbCache(function(db) {
        if (!db) { callback(null); return; }
        try {
            var tx = db.transaction('indexes', 'readonly');
            var store = tx.objectStore('indexes');
            var getReq = store.get('all_songs_v1');
            getReq.onsuccess = function() { callback(getReq.result || null); };
            getReq.onerror = function() { callback(null); };
        } catch (e) {
            callback(null);
        }
    });
}

function saveAllSongsToDb(rawText) {
    openSongsDbCache(function(db) {
        if (!db) return;
        try {
            var tx = db.transaction('indexes', 'readwrite');
            tx.objectStore('indexes').put(rawText, 'all_songs_v1');
        } catch (e) {}
    });
}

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

function extractAllSongsFromJsText(jsCode) {
    var firstTick = jsCode.indexOf('`');
    var lastTick = jsCode.lastIndexOf('`');
    if (firstTick !== -1 && lastTick > firstTick) {
        return jsCode.slice(firstTick + 1, lastTick);
    }
    return null;
}

function ensureAllSongsIndexLoaded(onDone) {
    if (window.allSongsIndex) {
        if (onDone) onDone();
        return;
    }
    if (_isAllSongsIndexLoading) return;
    _isAllSongsIndexLoading = true;

    setSearchLoaderUI(true, 5, 'Проверка локальной базы...');

    getCachedAllSongsFromDb(function(cachedData) {
        if (cachedData) {
            window.allSongsIndex = cachedData;
            _isAllSongsIndexLoading = false;
            setSearchLoaderUI(false, 100);
            if (currentSearchQuery) renderGlobalSongsSearch();
            if (onDone) onDone();
            return;
        }

        setSearchLoaderUI(true, 1, 'Загружается... 1%');

        var xhr = new XMLHttpRequest();
        xhr.open('GET', ALL_SONGS_INDEX_URL, true);

        xhr.onprogress = function(event) {
            if (event.lengthComputable && event.total > 0) {
                var pct = Math.round((event.loaded / event.total) * 95);
                setSearchLoaderUI(true, pct, 'Загружается... ' + pct + '%');
            } else {
                var approxTotal = 22500000;
                var approxPct = Math.min(95, Math.round((event.loaded / approxTotal) * 95));
                setSearchLoaderUI(true, approxPct, 'Загружается... ' + approxPct + '%');
            }
        };

        xhr.onload = function() {
            if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
                setSearchLoaderUI(true, 98, 'Обработка базы... 98%');
                setTimeout(function() {
                    var extracted = extractAllSongsFromJsText(xhr.responseText);
                    if (extracted !== null) {
                        window.allSongsIndex = extracted;
                        saveAllSongsToDb(extracted);
                    } else {
                        var s = document.createElement('script');
                        s.textContent = xhr.responseText;
                        document.body.appendChild(s);
                        if (window.allSongsIndex) saveAllSongsToDb(window.allSongsIndex);
                    }
                    _isAllSongsIndexLoading = false;
                    setSearchLoaderUI(false, 100);
                    if (currentSearchQuery) renderGlobalSongsSearch();
                    if (onDone) onDone();
                }, 50);
            } else {
                fallbackScriptLoad(onDone);
            }
        };

        xhr.onerror = function() {
            fallbackScriptLoad(onDone);
        };

        xhr.send();
    });
}

function fallbackScriptLoad(onDone) {
    setSearchLoaderUI(true, 50, 'Загружается база песен...');
    var s2 = document.createElement('script');
    s2.src = ALL_SONGS_INDEX_URL;
    s2.onload = function() {
        _isAllSongsIndexLoading = false;
        if (window.allSongsIndex) saveAllSongsToDb(window.allSongsIndex);
        setSearchLoaderUI(false, 100);
        if (currentSearchQuery) renderGlobalSongsSearch();
        if (onDone) onDone();
    };
    s2.onerror = function() {
        _isAllSongsIndexLoading = false;
        setSearchLoaderUI(false, 0);
        alert('Не удалось загрузить базу поиска. Проверьте подключение к интернету.');
    };
    document.body.appendChild(s2);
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

function addByUrl() {
    var url = prompt("Вставьте URL страницы исполнителя с сайта (например: https://mytabs.ru):");
    if (!url || !url.trim()) return;
    var cleanUrl = url.trim();
    if (cleanUrl.indexOf("http://") !== 0 && cleanUrl.indexOf("https://") !== 0) {
        alert("Ошибка: ссылка должна начинаться с http:// или https://");
        return;
    }
    window.location.href = "mytabs://" + encodeURIComponent(cleanUrl);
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


function loadHomeRockArtists() {
    currentGenre = 'rock';
    currentDbMode = 'home';
    currentLetterFilter = null;
    currentSearchQuery = "";
    currentPage = 1;

    var searchInput = document.getElementById('search-input');
    if (searchInput) searchInput.value = "";

    document.getElementById('btn-back-artists').style.display = 'none';
    document.getElementById('song-list').classList.add('home-grid');

    if (window.genreArtists && window.genreArtists.length > 0) {
        renderHomeCards();
        renderAlphabetButtons();
        return;
    }

    var oldScript = document.getElementById('dynamic-genre-script');
    if (oldScript) oldScript.remove();

    var script = document.createElement('script');
    script.id = 'dynamic-genre-script';
    script.src = 'home/rock.js';

    script.onload = function() {
        renderHomeCards();
        renderAlphabetButtons();
    };

    script.onerror = function() {
        document.getElementById('list-title').textContent = 'Главная';
        document.getElementById('song-list').innerHTML = '<li>Файл «home/rock.js» не найден.</li>';
        renderPagination(1);
        renderAlphabetButtons();
    };

    document.body.appendChild(script);
}

function renderHomeCards() {
    var listElement = document.getElementById('song-list');
    var titleElement = document.getElementById('list-title');
    listElement.innerHTML = '';
    listElement.classList.add('home-grid');

    var artists = window.genreArtists || [];
    var startsWithList = [];
    var containsList = [];

    for (var i = 0; i < artists.length; i++) {
        var artist = artists[i];
        var artistName = getItemName(artist);
        var matchesLetter = !currentLetterFilter ||
            getFilterFirstChar(artistName) === currentLetterFilter ||
            (currentLetterFilter === 'Е' && getFilterFirstChar(artistName) === 'Ё');

        if (!matchesLetter) continue;

        if (!currentSearchQuery) {
            startsWithList.push(artist);
        } else {
            var normName = artistName.toLowerCase().replace(/ё/g, "е").trim();
            if (normName.indexOf(currentSearchQuery) === 0) startsWithList.push(artist);
            else if (normName.indexOf(currentSearchQuery) !== -1) containsList.push(artist);
        }
    }

    var filtered = startsWithList.concat(containsList);
    var totalItems = filtered.length;
    var totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    if (titleElement) {
        var pageInfo = totalPages > 1 ? ' — стр. ' + currentPage + ' из ' + totalPages : '';
        titleElement.textContent = currentLetterFilter
            ? 'Знаменитые исполнители на букву «' + currentLetterFilter + '» (' + totalItems + ')' + pageInfo
            : 'Знаменитые исполнители (' + totalItems + ')' + pageInfo;
    }

    renderPagination(totalPages);

    if (totalItems === 0) {
        listElement.classList.remove('home-grid');
        listElement.innerHTML = '<li>По вашему запросу групп не найдено.</li>';
        renderGlobalSongsSearch();
        return;
    }

    var startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    var endIndex = Math.min(startIndex + ITEMS_PER_PAGE, totalItems);
    var pageItems = filtered.slice(startIndex, endIndex);

    for (var j = 0; j < pageItems.length; j++) {
        (function(artist) {
            var artistName = getItemName(artist);
            var li = document.createElement('li');
            li.className = 'home-card';

            var fallback = document.createElement('div');
            fallback.className = 'home-card-fallback';
            var initials = artistName.replace(/[^A-Za-zА-Яа-яЁё0-9]/g, '').slice(0, 2).toUpperCase();
            fallback.textContent = initials || '♫';
            li.appendChild(fallback);

            if (artist.image) {
                var img = document.createElement('img');
                img.className = 'home-card-img';
                img.src = artist.image;
                img.alt = artistName;
                img.loading = 'lazy';
                img.onerror = function() { this.style.display = 'none'; };
                li.appendChild(img);
            }

            var overlay = document.createElement('div');
            overlay.className = 'home-card-overlay';

            var title = document.createElement('span');
            title.className = 'home-card-title';
            title.textContent = artistName;

            overlay.appendChild(title);
            li.appendChild(overlay);

            li.onclick = function() { openHomeArtist(artist); };
            listElement.appendChild(li);
        })(pageItems[j]);
    }

    triggerListFadeIn();
    renderGlobalSongsSearch();
}

function openHomeArtist(artist) {
    previousMode = 'home';
    savedArtistsScrollY = getMainScrollTop();
    openArtistFolder(artist, 'home-songs');
}

function goBack() {
    currentPage = 1;
    if (previousMode === 'home') {
        loadHomeRockArtists();
        setMainScrollTop(savedArtistsScrollY, false);
    } else {
        showInternetArtists();
    }
}



var savedArtistsScrollY = 0;

function showInternetArtists() {
    previousMode = 'internet';
    currentDbMode = 'internet-artists';
    currentArtistFolder = "";
    currentArtistName = "";
    currentLetterFilter = null;
    currentSearchQuery = "";
    currentPage = 1;

    var searchInput = document.getElementById('search-input');
    if (searchInput) searchInput.value = "";

    document.getElementById('btn-back-artists').style.display = 'none';
    document.getElementById('song-list').classList.remove('home-grid');

    if (window.internetArtists && window.internetArtists.length > 0) {
        renderArtistsList();
        renderAlphabetButtons();
        setMainScrollTop(savedArtistsScrollY, false);
        updateBackgroundScroll();
        return;
    }

    if (_isInternetIndexLoading) return;
    _isInternetIndexLoading = true;

    document.getElementById('list-title').textContent = 'Загрузка списка исполнителей...';

    var oldScript = document.getElementById('dynamic-db-script');
    if (oldScript) oldScript.remove();

    var script = document.createElement('script');
    script.id = 'dynamic-db-script';
    script.src = INTERNET_INDEX_URL;

    script.onload = function() {
        _isInternetIndexLoading = false;
        _artistFolderLookupCache = null;
        if (currentDbMode === 'internet-artists') {
            renderArtistsList();
            renderAlphabetButtons();
            setMainScrollTop(savedArtistsScrollY, false);
            updateBackgroundScroll();
        }
    };

    script.onerror = function() {
        _isInternetIndexLoading = false;
        document.getElementById('list-title').textContent = 'Ошибка загрузки';
        document.getElementById('song-list').innerHTML =
            '<li>Не удалось загрузить «internet_index.js» из Яндекс Облака. Нажмите «➕ URL» для загрузки первого исполнителя.</li>';
        renderPagination(1);
        renderAlphabetButtons();
    };

    document.body.appendChild(script);
}

function renderArtistsList() {
    var listElement = document.getElementById('song-list');
    var titleElement = document.getElementById('list-title');

    listElement.innerHTML = '';
    listElement.classList.remove('home-grid');
    listElement.classList.add('artists-grid');

    var artists = window.internetArtists || [];
    var startsWithList = [];
    var containsList = [];

    for (var i = 0; i < artists.length; i++) {
        var artist = artists[i];
        var artistName = getItemName(artist);
        var matchesLetter = !currentLetterFilter ||
            getFilterFirstChar(artistName) === currentLetterFilter ||
            (currentLetterFilter === 'Е' && getFilterFirstChar(artistName) === 'Ё');

        if (!matchesLetter) continue;

        if (!currentSearchQuery) {
            startsWithList.push(artist);
        } else {
            var normName = artistName.toLowerCase().replace(/ё/g, "е").trim();
            if (normName.indexOf(currentSearchQuery) === 0) {
                startsWithList.push(artist);
            } else if (normName.indexOf(currentSearchQuery) !== -1) {
                containsList.push(artist);
            }
        }
    }

    var filteredArtists = startsWithList.concat(containsList);

    var totalItems = filteredArtists.length;
    var totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    if (titleElement) {
        var pageInfo = totalPages > 1 ? ' — стр. ' + currentPage + ' из ' + totalPages : '';
        titleElement.textContent = currentLetterFilter
            ? 'Исполнители — на букву «' + currentLetterFilter + '» (' + totalItems + ')' + pageInfo
            : 'Все исполнители (' + totalItems + ')' + pageInfo;
    }

    renderPagination(totalPages);

    if (totalItems === 0) {
        listElement.classList.remove('artists-grid');
        listElement.innerHTML = (currentLetterFilter || currentSearchQuery)
            ? '<li>По вашему запросу исполнителей не найдено.</li>'
            : '<li>В папке «base_songs» пока нет исполнителей.</li>';
        renderGlobalSongsSearch();
        return;
    }

    var startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    var endIndex = Math.min(startIndex + ITEMS_PER_PAGE, totalItems);
    var pageItems = filteredArtists.slice(startIndex, endIndex);

    for (var j = 0; j < pageItems.length; j++) {
        (function(artist) {
            var artistName = getItemName(artist);
            var artistFolder = getArtistFolder(artist);
            var artistCount = getArtistCount(artist);

            var li = document.createElement('li');
            li.className = 'artist-card';
            li.innerHTML = '<span>' + artistName + '</span>' +
                           (artistCount ? '<span class="artist-count">' + artistCount + '</span>' : '');
            li.onclick = function() {
                previousMode = 'internet';
                savedArtistsScrollY = getMainScrollTop();
                openArtistFolder({ name: artistName, folder: artistFolder }, 'internet-songs');
            };
            listElement.appendChild(li);
        })(pageItems[j]);
    }

    triggerListFadeIn();
    renderGlobalSongsSearch();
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



function normalizeArtistStr(str) {
    return (str || "")
        .toLowerCase()
        .replace(/ё/g, "е")
        .replace(/[^a-zа-я0-9]/g, "");
}

var cachedInternetArtists = [];
var _artistSongsListCache = {};

function findRealArtistFolder(artist) {
    var artistName = getItemName(artist);
    var artistFolder = getArtistFolder(artist);

    if (window.internetArtists && window.internetArtists.length > 0) {
        cachedInternetArtists = window.internetArtists;
    }

    if (cachedInternetArtists.length === 0) {
        return artistFolder;
    }

    if (artist.keywords && artist.keywords.length > 0) {
        for (var w = 0; w < artist.keywords.length; w++) {
            var kwRaw = artist.keywords[w].toLowerCase().replace(/ё/g, "е").trim();
            for (var m = 0; m < cachedInternetArtists.length; m++) {
                var itemKw = cachedInternetArtists[m];
                var itemKwName = getItemName(itemKw).toLowerCase().replace(/ё/g, "е").trim();
                if (itemKwName.indexOf(kwRaw) !== -1) {
                    return getArtistFolder(itemKw);
                }
            }
        }
    }

    var targetRaw = artistName.toLowerCase().replace(/ё/g, "е").trim();
    var targetClean = normalizeArtistStr(artistName);
    var targetFolderClean = normalizeArtistStr(artistFolder);

    for (var i = 0; i < cachedInternetArtists.length; i++) {
        var item = cachedInternetArtists[i];
        var itemRaw = getItemName(item).toLowerCase().replace(/ё/g, "е").trim();
        if (itemRaw === targetRaw) return getArtistFolder(item);
    }

    for (var j = 0; j < cachedInternetArtists.length; j++) {
        var itemStart = cachedInternetArtists[j];
        var itemStartRaw = getItemName(itemStart).toLowerCase().replace(/ё/g, "е").trim();
        if (itemStartRaw.indexOf(targetRaw + " ") === 0 || itemStartRaw.indexOf(targetRaw + "(") === 0) {
            return getArtistFolder(itemStart);
        }
    }

    var firstWord = targetRaw.split(/[\s&\-–—(]+/)[0];
    if (firstWord && firstWord.length >= 3) {
        for (var f = 0; f < cachedInternetArtists.length; f++) {
            var itemFirst = cachedInternetArtists[f];
            var itemFirstRaw = getItemName(itemFirst).toLowerCase().replace(/ё/g, "е").trim();
            if (itemFirstRaw === firstWord || itemFirstRaw.indexOf(firstWord + " ") === 0) {
                return getArtistFolder(itemFirst);
            }
        }
    }

    for (var k = 0; k < cachedInternetArtists.length; k++) {
        var itemFuzzy = cachedInternetArtists[k];
        var itemFuzzyName = getItemName(itemFuzzy);
        var itemFuzzyFolder = getArtistFolder(itemFuzzy);
        var itemClean = normalizeArtistStr(itemFuzzyName);
        var folderClean = normalizeArtistStr(itemFuzzyFolder);

        if ((targetClean && itemClean === targetClean) ||
            (targetFolderClean && folderClean === targetFolderClean)) {
            return itemFuzzyFolder;
        }
    }

    return artistFolder;
}

function openArtistFolder(artist, modeOverride) {
    var globalSec = document.getElementById('global-songs-section');
    if (globalSec) globalSec.style.display = 'none';

    var artistName = getItemName(artist);
    currentDbMode = modeOverride || 'internet-songs';
    var resolvedFolder = findRealArtistFolder(artist);

    currentArtistFolder = CLOUD_BASE_URL + resolvedFolder + '/';
    currentArtistName = artistName;
    currentLetterFilter = null;
    currentSearchQuery = "";
    currentPage = 1;

    var searchInput = document.getElementById('search-input');
    if (searchInput) searchInput.value = "";

    var listUrl = currentArtistFolder + 'songs_list.js';

    if (_artistSongsListCache[listUrl]) {
        activeSongsList = _artistSongsListCache[listUrl];
        document.getElementById('btn-back-artists').style.display = 'inline-block';
        renderList(artistName);
        renderAlphabetButtons();
        setMainScrollTop(0, false);
        updateBackgroundScroll();
        return;
    }

    var titleEl = document.getElementById('list-title');
    if (titleEl) titleEl.textContent = artistName + ' — загрузка...';

    var oldScript = document.getElementById('dynamic-db-script');
    if (oldScript) oldScript.remove();

    var script = document.createElement('script');
    script.id = 'dynamic-db-script';
    script.src = listUrl;

    script.onload = function() {
        var loaded = window.songsList || [];
        _artistSongsListCache[listUrl] = loaded;
        activeSongsList = loaded;
        document.getElementById('btn-back-artists').style.display = 'inline-block';
        renderList(artistName);
        renderAlphabetButtons();
        setMainScrollTop(0, false);
        updateBackgroundScroll();
    };

    script.onerror = function() {
        document.getElementById('btn-back-artists').style.display = 'inline-block';
        document.getElementById('list-title').textContent = artistName;
        document.getElementById('song-list').innerHTML =
            '<li>Папка «' + currentArtistFolder + '» пока не загружена в базу. Перейдите во вкладку «Все исполнители» и добавьте группу через «➕ URL».</li>';
        activeSongsList = [];
        renderPagination(1);
        renderAlphabetButtons();
    };

    document.body.appendChild(script);
}



function renderList(customPrefix) {
    var listElement = document.getElementById('song-list');
    var titleElement = document.getElementById('list-title');
    if (!listElement) return;
    listElement.innerHTML = '';
    listElement.classList.remove('home-grid', 'artists-grid');

    var baseTitle = customPrefix ? customPrefix : 'Список песен';

    if (!activeSongsList || activeSongsList.length === 0) {
        if (titleElement) titleElement.textContent = baseTitle + ' (0)';
        listElement.innerHTML = currentDbMode === 'favorites'
            ? '<li>В избранном пока нет песен. Нажмите на череп с крыльями у любой песни, чтобы добавить её сюда.</li>'
            : '<li>Список песен пуст или файл songs_list.js не найден.</li>';
        renderPagination(1);
        return;
    }

    var startsWithSongs = [];
    var containsSongs = [];

    for (var i = 0; i < activeSongsList.length; i++) {
        var song = activeSongsList[i];
        var songTitle = getItemName(song);
        var matchesLetter = !currentLetterFilter ||
            getFilterFirstChar(songTitle) === currentLetterFilter ||
            (currentLetterFilter === 'Е' && getFilterFirstChar(songTitle) === 'Ё');

        if (!matchesLetter) continue;

        if (!currentSearchQuery) {
            startsWithSongs.push(song);
        } else {
            var rawTitle = songTitle.toLowerCase().replace(/ё/g, "е").trim();
            var pureTitle = rawTitle;
            var sepIdx = rawTitle.indexOf(" - ");
            if (sepIdx !== -1) {
                pureTitle = rawTitle.slice(sepIdx + 3).trim();
            }

            if (pureTitle.indexOf(currentSearchQuery) === 0 || rawTitle.indexOf(currentSearchQuery) === 0) {
                startsWithSongs.push(song);
            } else if (rawTitle.indexOf(currentSearchQuery) !== -1) {
                containsSongs.push(song);
            }
        }
    }

    var filteredSongs = startsWithSongs.concat(containsSongs);
    var totalItems = filteredSongs.length;
    var totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE) || 1;
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;

    if (titleElement) {
        var pageInfo = totalPages > 1 ? ' — стр. ' + currentPage + ' из ' + totalPages : '';
        titleElement.textContent = currentLetterFilter
            ? 'Песни «' + baseTitle + '» на букву «' + currentLetterFilter + '» (' + totalItems + ')' + pageInfo
            : 'Песни «' + baseTitle + '» (' + totalItems + ')' + pageInfo;
    }

    renderPagination(totalPages);

    if (totalItems === 0) {
        listElement.innerHTML = '<li>По вашему запросу песен не найдено.</li>';
        return;
    }

    var startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    var endIndex = Math.min(startIndex + ITEMS_PER_PAGE, totalItems);
    var pageSongs = filteredSongs.slice(startIndex, endIndex);

    for (var j = 0; j < pageSongs.length; j++) {
        (function(song) {
            var songTitle = getItemName(song);
            var songFile = getSongFile(song);
            var normalizedSongObj = Array.isArray(song)
                ? { title: songTitle, file: songFile }
                : { title: songTitle, file: songFile, fullPath: song.fullPath, isTop: song.isTop };

            var li = document.createElement('li');
            li.className = 'song-card';

            var titleSpan = document.createElement('span');
            titleSpan.textContent = songTitle;

            var favBtn = document.createElement('button');
            favBtn.type = 'button';
            favBtn.className = 'btn-fav';
            favBtn.innerHTML = 
                '<svg viewBox="0 0 68 34">' +
                    '<path d="M23 11 L2 11 L5 15 L23 15 M23 15 L6 15 L9 19 L23 19 M23 19 L11 19 L14 23 L24 23" />' +
                    '<path d="M45 11 L66 11 L63 15 L45 15 M45 15 L62 15 L59 19 L45 19 M45 19 L57 19 L54 23 L44 23" />' +
                    '<path d="M24 14 C24 5.5, 44 5.5, 44 14 C44 19, 41.5 22, 40 24 L40 29.5 L28 29.5 L28 24 C26.5 22, 24 19, 24 14 Z" />' +
                    '<line x1="31" y1="25.5" x2="31" y2="29.5" />' +
                    '<line x1="34" y1="25.5" x2="34" y2="29.5" />' +
                    '<line x1="37" y1="25.5" x2="37" y2="29.5" />' +
                    '<circle class="skull-hole" cx="30" cy="15.5" r="2.4" />' +
                    '<circle class="skull-hole" cx="38" cy="15.5" r="2.4" />' +
                    '<polygon class="skull-hole" points="34,18.5 32.5,21.5 35.5,21.5" />' +
                '</svg>';

            if (normalizedSongObj.isTop) {
                favBtn.classList.add('top-fixed');
                favBtn.title = "Подборка TOP Mr.SBCat";
            } else if (isSongFavorite(normalizedSongObj)) {
                favBtn.classList.add('liked');
                favBtn.title = 'Убрать из любимых';
            } else {
                favBtn.title = 'Добавить в любимые';
            }

            favBtn.onclick = function(event) {
                event.stopPropagation();
                if (normalizedSongObj.isTop) return;
                var nowLiked = toggleFavoriteSong(normalizedSongObj);
                if (nowLiked) {
                    favBtn.classList.add('liked');
                    favBtn.title = 'Убрать из любимых';
                } else {
                    favBtn.classList.remove('liked');
                    favBtn.title = 'Добавить в любимые';
                    if (currentDbMode === 'favorites') {
                        activeSongsList = getSavedFavorites();
                        renderList("Моё избранное");
                        renderAlphabetButtons();
                    }
                }
            };

            li.appendChild(titleSpan);
            li.appendChild(favBtn);
            li.onclick = function() { loadSong(normalizedSongObj); };
            listElement.appendChild(li);
        })(pageSongs[j]);
    }
    triggerListFadeIn();
}



window._loadedArtistPackUrl = null;

function findSongTextInPack(packData, songKey, songTitle) {
    if (!packData) return null;

    if (packData[songKey] !== undefined) {
        return packData[songKey];
    }

    var noZeroKey = songKey.replace(/^0+/, '');
    if (noZeroKey && packData[noZeroKey] !== undefined) {
        return packData[noZeroKey];
    }

    if (packData['0' + songKey] !== undefined) {
        return packData['0' + songKey];
    }

    if (songTitle) {
        var cleanSearchTitle = songTitle.toLowerCase().replace(/ё/g, 'е').trim();
        var keys = Object.keys(packData);
        for (var k = 0; k < keys.length; k++) {
            var candidate = packData[keys[k]] || "";
            var firstLine = candidate.split('\n')[0].toLowerCase().replace(/ё/g, 'е');
            if (firstLine.indexOf(cleanSearchTitle) !== -1) {
                return candidate;
            }
        }
    }

    return null;
}

function loadSong(song, forcePublic) {
    var songTitle = getItemName(song);
    var songFile = getSongFile(song);

    var basePath = song.fullPath ? song.fullPath : (currentArtistFolder + songFile);

    var songKey = basePath.replace(/^.*[\/\\]/, '').replace(/\.js$/i, '');
    var packPath = basePath.replace(/(?:[\/\\]js)?[\/\\][^\/\\]+\.js$/i, '/songs_data.js');

    currentOpenedSong = {
        title: songTitle,
        file: songFile,
        fullPath: basePath,
        isTop: !!song.isTop
    };
    updateModalFavButton(currentOpenedSong);

    currentTranspose = 0;
    currentColumns = 3;
    updateTransposeDisplay();
    updateFontSizeDisplay();
    updateColumnsButton();

    var masterPass = (!forcePublic && typeof getSecretMasterKey === 'function') ? getSecretMasterKey() : "";
    var encBaseUrl = 'https://' + CLOUD_HOST + '/sbc-base-songs-enc/';
    var targetPackUrl = masterPass
        ? packPath.replace(CLOUD_BASE_URL, encBaseUrl)
        : packPath;

    var isTopPack = (targetPackUrl.indexOf('/my_top/') !== -1);

    if (!isTopPack && _artistPacksCache[targetPackUrl]) {
        var cachedText = findSongTextInPack(_artistPacksCache[targetPackUrl], songKey, songTitle);
        if (cachedText !== null) {
            document.getElementById('modal-title').textContent = songTitle;
            currentRawText = cachedText.replace(/^\s*\n/, '');
            openModal();
            distributeColumns();
            return;
        }
    }

    var oldScript = document.getElementById('dynamic-song-script');
    if (oldScript) oldScript.remove();

    window.artistSongsData = null;
    window.artistSongsDataEnc = null;

    var script = document.createElement('script');
    script.id = 'dynamic-song-script';
    script.src = isTopPack
        ? (targetPackUrl + '?t=' + Math.floor(Date.now() / 60000))
        : targetPackUrl;

    script.onload = async function() {
        document.getElementById('modal-title').textContent = songTitle;

        if (masterPass && window.artistSongsDataEnc) {
            try {
                window.artistSongsData = await decryptArtistPack(window.artistSongsDataEnc, masterPass);
            } catch (e) {
                window._loadedArtistPackUrl = null;
                currentRawText = "Ошибка расшифровки (проверьте мастер-пароль тройным кликом по логотипу кота внизу).";
                openModal();
                distributeColumns();
                return;
            }
        }

        if (window.artistSongsData) {
            _artistPacksCache[targetPackUrl] = window.artistSongsData;
        }
        window._loadedArtistPackUrl = targetPackUrl;
        var text = findSongTextInPack(window.artistSongsData, songKey, songTitle);

        if (text === null) {
            text = "Песня не найдена в пакете исполнителя.";
        }

        currentRawText = text.replace(/^\s*\n/, '');
        openModal();
        distributeColumns();
    };

    script.onerror = function() {
        if (!forcePublic && targetPackUrl !== packPath) {
            loadSong(song, true);
            return;
        }
        document.getElementById('modal-title').textContent = "Ошибка загрузки";
        currentRawText = "Не удалось открыть пакет песен: " + targetPackUrl;
        openModal();
        distributeColumns();
    };

    document.body.appendChild(script);
}

var savedScrollY = 0;

function openModal() {
    stopAutoScroll();
    var wrapper = document.getElementById('song-text-wrapper');
    if (wrapper) wrapper.scrollTop = 0;
    savedScrollY = getMainScrollTop();
    document.getElementById('main-container').style.display = 'none';
    document.getElementById('song-modal').style.display = 'flex';
}

function closeModal() {
    if (typeof stopAutoScroll === 'function') stopAutoScroll();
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

// --- Автопрокрутка текста песни на мобильной версии ---
var autoScrollSpeed = 0; // 0 = выкл, 1..10 = скорость
var _lastSavedScrollSpeed = 3;
var _autoScrollRafId = null;
var _autoScrollLastTime = 0;
var _autoScrollAccumulator = 0;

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
    if (dt > 0.1) dt = 0.016; // Защита от скачка при сворачивании вкладки

    // Скорость: от ~2 px/сек на "1" до ~20 px/сек на "10"
    var pxPerSec = autoScrollSpeed * 2;
    _autoScrollAccumulator += pxPerSec * dt;

    if (_autoScrollAccumulator >= 1) {
        var stepPx = Math.floor(_autoScrollAccumulator);
        _autoScrollAccumulator -= stepPx;
        wrapper.scrollTop += stepPx;

        // Если дошли до самого низа песни — автоматически останавливаем
        if (wrapper.scrollTop + wrapper.clientHeight >= wrapper.scrollHeight - 2) {
            stopAutoScroll();
            return;
        }
    }

    _autoScrollRafId = requestAnimationFrame(stepAutoScroll);
}

window.addEventListener('resize', function() {
    if (document.getElementById('song-modal').style.display === 'flex') distributeColumns();
});

document.addEventListener('keydown', function(event) {
    if (event.key === "Escape") {
        if (document.getElementById('song-modal').style.display === 'flex') closeModal();
        else if (currentDbMode === 'internet-songs' || currentDbMode === 'home-songs') goBack();
    }
});


var currentBgProgress = 0;
var targetBgProgress = 0;
var bgAnimFrame = null;
var MIN_VIRTUAL_DISTANCE = 2000;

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

window.addEventListener('wheel', function(event) {
    if (isMobileAppShell()) return;
    if (document.getElementById('song-modal').style.display === 'flex') return;
    var maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (maxScroll < MIN_VIRTUAL_DISTANCE) {
        targetBgProgress = Math.max(0, Math.min(1, targetBgProgress + (event.deltaY / MIN_VIRTUAL_DISTANCE)));
        if (!bgAnimFrame) bgAnimFrame = requestAnimationFrame(animateBackground);
    }
}, { passive: true });

function renderGlobalSongsSearch() {
    var section = document.getElementById('global-songs-section');
    var titleEl = document.getElementById('global-songs-title');
    var listEl = document.getElementById('global-songs-list');
    if (!section || !listEl) return;

    if (!currentSearchQuery || (currentDbMode !== 'internet-artists' && currentDbMode !== 'home')) {
        section.style.display = 'none';
        listEl.innerHTML = '';
        return;
    }

    var allSongs = getParsedAllSongs();
    var startsWithSongs = [];
    var containsSongs = [];

    for (var i = 0; i < allSongs.length; i++) {
        var song = allSongs[i];
        var songTitle = getItemName(song);
        var rawTitle = songTitle.toLowerCase().replace(/ё/g, "е").trim();
        var pureTitle = rawTitle;
        var sepIdx = rawTitle.indexOf(" - ");
        if (sepIdx !== -1) {
            pureTitle = rawTitle.slice(sepIdx + 3).trim();
        }

        if (pureTitle.indexOf(currentSearchQuery) === 0 || rawTitle.indexOf(currentSearchQuery) === 0) {
            startsWithSongs.push(song);
        } else if (rawTitle.indexOf(currentSearchQuery) !== -1) {
            containsSongs.push(song);
        }
    }

    var matched = startsWithSongs.concat(containsSongs);
    section.style.display = 'block';
    titleEl.textContent = 'Все песни (' + matched.length + ')';
    listEl.innerHTML = '';

    if (matched.length === 0) {
        listEl.innerHTML = '<li>По вашему запросу песен не найдено.</li>';
        return;
    }

    var limit = Math.min(matched.length, 180);
    for (var j = 0; j < limit; j++) {
        (function(song) {
            var songTitle = getItemName(song);
            var songFile = getSongFile(song);
            var songFolder = getSongFolder(song);

            var songObj = {
                title: songTitle,
                file: songFile,
                fullPath: CLOUD_BASE_URL + songFolder + '/' + songFile
            };

            var li = document.createElement('li');
            li.className = 'song-card';

            var titleSpan = document.createElement('span');
            titleSpan.textContent = songTitle;

            var favBtn = document.createElement('button');
            favBtn.type = 'button';
            favBtn.className = 'btn-fav' + (isSongFavorite(songObj) ? ' liked' : '');
            favBtn.title = isSongFavorite(songObj) ? 'Убрать из любимых' : 'Добавить в любимые';
            favBtn.innerHTML = 
                '<svg viewBox="0 0 68 34">' +
                    '<path d="M23 11 L2 11 L5 15 L23 15 M23 15 L6 15 L9 19 L23 19 M23 19 L11 19 L14 23 L24 23" />' +
                    '<path d="M45 11 L66 11 L63 15 L45 15 M45 15 L62 15 L59 19 L45 19 M45 19 L57 19 L54 23 L44 23" />' +
                    '<path d="M24 14 C24 5.5, 44 5.5, 44 14 C44 19, 41.5 22, 40 24 L40 29.5 L28 29.5 L28 24 C26.5 22, 24 19, 24 14 Z" />' +
                    '<line x1="31" y1="25.5" x2="31" y2="29.5" />' +
                    '<line x1="34" y1="25.5" x2="34" y2="29.5" />' +
                    '<line x1="37" y1="25.5" x2="37" y2="29.5" />' +
                    '<circle class="skull-hole" cx="30" cy="15.5" r="2.4" />' +
                    '<circle class="skull-hole" cx="38" cy="15.5" r="2.4" />' +
                    '<polygon class="skull-hole" points="34,18.5 32.5,21.5 35.5,21.5" />' +
                '</svg>';

            favBtn.onclick = function(event) {
                event.stopPropagation();
                var nowLiked = toggleFavoriteSong(songObj);
                favBtn.classList.toggle('liked', nowLiked);
                favBtn.title = nowLiked ? 'Убрать из любимых' : 'Добавить в любимые';
            };

            li.appendChild(titleSpan);
            li.appendChild(favBtn);
            li.onclick = function() { loadSong(songObj); };
            listEl.appendChild(li);
        })(matched[j]);
    }
}

window.addEventListener('scroll', updateBackgroundScroll, { passive: true });
window.addEventListener('resize', updateBackgroundScroll);

function preloadBackgroundDatabases() {
    setTimeout(function() {
        if (!window.internetArtists && !_isInternetIndexLoading) {
            _isInternetIndexLoading = true;
            var s1 = document.createElement('script');
            s1.src = INTERNET_INDEX_URL;
            s1.onload = function() {
                _isInternetIndexLoading = false;
                _artistFolderLookupCache = null;
                if (currentDbMode === 'internet-artists') {
                    renderArtistsList();
                    renderAlphabetButtons();
                }
            };
            s1.onerror = function() { _isInternetIndexLoading = false; };
            document.body.appendChild(s1);
        }
    }, 1200);
}

switchDatabase('home');
updateBackgroundScroll();
preloadBackgroundDatabases();
