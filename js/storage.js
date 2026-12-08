var STORAGE_KEY_FAVS = 'sbc_akkords_saved_favs';

function getSavedFavorites() {
    try {
        var data = localStorage.getItem(STORAGE_KEY_FAVS);
        return data ? JSON.parse(data) : [];
    } catch (e) {
        return [];
    }
}

function setSavedFavorites(list) {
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
    var targetPath = getSongUniquePath(song);
    var saved = getSavedFavorites();
    for (var i = 0; i < saved.length; i++) {
        if (saved[i].fullPath === targetPath) return true;
    }
    return false;
}

function toggleFavoriteSong(song) {
    var targetPath = getSongUniquePath(song);
    var saved = getSavedFavorites();
    var foundIndex = -1;

    for (var i = 0; i < saved.length; i++) {
        if (saved[i].fullPath === targetPath) {
            foundIndex = i;
            break;
        }
    }

    if (foundIndex !== -1) {
        saved.splice(foundIndex, 1);
        setSavedFavorites(saved);
        return false;
    } else {
        saved.push({
            title: song.title,
            file: song.file,
            fullPath: targetPath
        });
        setSavedFavorites(saved);
        return true;
    }
}