var STORAGE_KEY_FAVS = 'sbc_akkords_saved_favs';
var _favsCache = null;
var _favsSetCache = null;

function _ensureFavsCache() {
    if (_favsCache !== null) return;
    try {
        var data = localStorage.getItem(STORAGE_KEY_FAVS);
        _favsCache = data ? JSON.parse(data) : [];
    } catch (e) {
        _favsCache = [];
    }
    _favsSetCache = new Set();
    for (var i = 0; i < _favsCache.length; i++) {
        if (_favsCache[i].fullPath) _favsSetCache.add(_favsCache[i].fullPath);
    }
}

function getSavedFavorites() {
    _ensureFavsCache();
    return _favsCache;
}

function setSavedFavorites(list) {
    _favsCache = list;
    _favsSetCache = new Set();
    for (var i = 0; i < list.length; i++) {
        if (list[i].fullPath) _favsSetCache.add(list[i].fullPath);
    }
    try {
        localStorage.setItem(STORAGE_KEY_FAVS, JSON.stringify(list));
    } catch (e) {
        alert('Не удалось сохранить в память браузера.');
    }
}

function getSongUniquePath(song) {
    return song.fullPath ? song.fullPath : (currentArtistFolder + song.file);
}

function isSongFavorite(song) {
    _ensureFavsCache();
    return _favsSetCache.has(getSongUniquePath(song));
}

function toggleFavoriteSong(song) {
    _ensureFavsCache();
    var targetPath = getSongUniquePath(song);
    var foundIndex = -1;

    for (var i = 0; i < _favsCache.length; i++) {
        if (_favsCache[i].fullPath === targetPath) {
            foundIndex = i;
            break;
        }
    }

    if (foundIndex !== -1) {
        _favsCache.splice(foundIndex, 1);
        setSavedFavorites(_favsCache);
        return false;
    } else {
        _favsCache.push({
            title: song.title,
            file: song.file,
            fullPath: targetPath
        });
        setSavedFavorites(_favsCache);
        return true;
    }
}
