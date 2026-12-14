/* ==========================================================================
   МОДУЛЬ ИНТЕРФЕЙСА СПИСКОВ: ПОИСК, АЛФАВИТ, ВКЛАДКИ И КАРТОЧКИ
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
            '<li>Не удалось загрузить «internet_index.js» из Яндекс Облака.</li>';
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
            '<li>Папка «' + currentArtistFolder + '» пока не загружена в базу.</li>';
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
            ? '<li>В избранном пока нет песен. Нажмите на иконку черепа с крыльями у любой песни, чтобы добавить её сюда.</li>'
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
