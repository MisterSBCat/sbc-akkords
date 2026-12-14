/* ==========================================================================
   МОДУЛЬ РАБОТЫ С ОБЛАЧНЫМИ БАЗАМИ, ПОИСКОВЫМ ИНДЕКСОМ И ЗАГРУЗКОЙ ПЕСЕН
   ========================================================================== */

var CLOUD_HOST = 'storage.' + 'yandexcloud.net';
var CLOUD_BASE_URL = 'https://' + CLOUD_HOST + '/sbc-base-songs/';
var INTERNET_INDEX_URL = CLOUD_BASE_URL + 'internet_index.js';
var ALL_SONGS_INDEX_URL = CLOUD_BASE_URL + 'all_songs_index.js';

var _isInternetIndexLoading = false;
var _isAllSongsIndexLoading = false;
var _artistPacksCache = {};
var _artistSongsListCache = {};
var cachedInternetArtists = [];
var _cachedTopSongsList = null;
var _artistFolderLookupCache = null;
var _parsedAllSongsCache = null;
var _lastAllSongsSource = null;
window._loadedArtistPackUrl = null;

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

// --- Определение папки для песен из глобального поиска ---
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

// --- IndexedDB для локального кэширования базы поиска ---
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

// --- Поиск папки исполнителя и загрузка текста песни ---
function normalizeArtistStr(str) {
    return (str || "")
        .toLowerCase()
        .replace(/ё/g, "е")
        .replace(/[^a-zа-я0-9]/g, "");
}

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
