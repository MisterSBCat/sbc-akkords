var CHORDS_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];
var CHORD_MAP = {
    'C': 0,
    'C#': 1, 'Db': 1,
    'D': 2,
    'D#': 3, 'Eb': 3,
    'E': 4, 'Fb': 4,
    'F': 5, 'E#': 5,
    'F#': 6, 'Gb': 6,
    'G': 7,
    'G#': 8, 'Ab': 8,
    'A': 9,
    'A#': 10, 'Bb': 10, 'B': 10,
    'H': 11, 'Cb': 11
};

var RX_SEP = /[\s()|\[\]]+/;
var RX_SINGLE_CHORD = /^[A-H][#b]?(?:m|maj|min|dim|aug|sus|add|\+|\-|\d)*(?:\/[A-H][#b]?)?$/;
var RX_TRANSPOSE = /(^|[\s(|\[])([A-H][#b]?)([^\/\s)|\]\n]*)(?:\/([A-H][#b]?))?( *)(?=$|[\s)|\]])/g;
var RX_HIGHLIGHT = /(^|[\s(|\[])([A-H][#b]?(?:m|maj|min|dim|aug|sus|add|\+|\-|\d)*(?:\/[A-H][#b]?)?)(?=$|[\s)|\]])/g;

function isChordLine(line) {
    if (!line || line.trim().length === 0) return true;
    var cleanedLine = line.replace(/\s+-\s+/g, ' ');
    var tokens = cleanedLine.trim().split(RX_SEP);

    var hasAtLeastOneChord = false;
    for (var i = 0; i < tokens.length; i++) {
        var token = tokens[i];
        if (token.length === 0 || token === "-") continue;
        if (!RX_SINGLE_CHORD.test(token)) {
            return false;
        }
        hasAtLeastOneChord = true;
    }
    return hasAtLeastOneChord;
}

function shiftNote(note, semitones) {
    if (!(note in CHORD_MAP)) return note;
    var index = CHORD_MAP[note];
    var newIndex = (index + semitones) % 12;
    if (newIndex < 0) newIndex += 12;
    return CHORDS_SHARP[newIndex];
}

function transposeLine(line, semitones) {
    if (semitones === 0) return line;
    RX_TRANSPOSE.lastIndex = 0;
    return line.replace(RX_TRANSPOSE, function(match, prefix, root, suffix, bass, spaces) {
        var oldChord = root + suffix + (bass ? '/' + bass : '');
        var newRoot = shiftNote(root, semitones);
        var newBass = bass ? '/' + shiftNote(bass, semitones) : '';
        var newChord = newRoot + suffix + newBass;

        var diff = newChord.length - oldChord.length;
        var newSpaces = spaces;

        if (diff > 0) {
            if (spaces.length > 1) {
                var removeCount = Math.min(diff, spaces.length - 1);
                newSpaces = spaces.slice(removeCount);
            }
        } else if (diff < 0) {
            if (spaces.length > 0) {
                newSpaces = spaces + ' '.repeat(-diff);
            }
        }

        return prefix + newChord + newSpaces;
    });
}

function highlightChordsInLine(line) {
    var safeLine = line
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    RX_HIGHLIGHT.lastIndex = 0;
    return safeLine.replace(RX_HIGHLIGHT, '$1<span class="chord">$2</span>');
}

function changeTranspose(delta) {
    currentTranspose += delta;
    if (currentTranspose >= 12) currentTranspose -= 12;
    if (currentTranspose <= -12) currentTranspose += 12;
    updateTransposeDisplay();
    distributeColumns();
}

function updateTransposeDisplay() {
    var el = document.getElementById('transpose-display');
    if (!el) return;
    el.textContent = (currentTranspose > 0 ? '+' : '') + currentTranspose;
}

function cycleColumns() {
    currentColumns++;
    if (currentColumns > 5) {
        currentColumns = 3;
    }
    updateColumnsButton();
    distributeColumns();
}

function updateColumnsButton() {
    var btn = document.getElementById('btn-columns');
    if (btn) {
        btn.textContent = 'Столбцы: ' + currentColumns;
    }
}

function distributeColumns() {
    var wrapper = document.getElementById('song-text-wrapper');
    wrapper.innerHTML = '';

    var lines = currentRawText.replace(/\r\n/g, '\n').split('\n');
    var processedLines = [];
    for (var i = 0; i < lines.length; i++) {
        if (currentTranspose !== 0 && isChordLine(lines[i])) {
            processedLines.push(transposeLine(lines[i], currentTranspose));
        } else {
            processedLines.push(lines[i]);
        }
    }

    // --- НА ТЕЛЕФОНЕ ВЫВОДИМ ВСЮ ПЕСНЮ ЦЕЛИКОМ В ОДНУ КОЛОНКУ БЕЗ ОБРЕЗКИ ---
    if (typeof isMobileAppShell === 'function' && isMobileAppShell()) {
        wrapper.style.gap = '0';
        var preMobile = document.createElement('pre');
        preMobile.className = 'song-column';
        preMobile.style.fontSize = currentFontSize + 'px';

        var mobileHtmlLines = [];
        for (var m = 0; m < processedLines.length; m++) {
            if (isChordLine(processedLines[m]) && processedLines[m].trim().length > 0) {
                mobileHtmlLines.push(highlightChordsInLine(processedLines[m]));
            } else {
                mobileHtmlLines.push(
                    processedLines[m]
                        .replace(/&/g, "&amp;")
                        .replace(/</g, "&lt;")
                        .replace(/>/g, "&gt;")
                );
            }
        }
        preMobile.innerHTML = mobileHtmlLines.join('\n');
        wrapper.appendChild(preMobile);
        return;
    }
    // ----------------------------------------------------------------------

    wrapper.style.gap = currentColumns >= 4 ? '14px' : '24px';

    // ... дальше идёт код для ПК без изменений
    var wrapper = document.getElementById('song-text-wrapper');
    wrapper.innerHTML = '';
    wrapper.style.gap = currentColumns >= 4 ? '14px' : '24px';

    var columns = [];
    for (var c = 0; c < currentColumns; c++) {
        var pre = document.createElement('pre');
        pre.className = 'song-column';
        pre.style.fontSize = currentFontSize + 'px';
        if (currentColumns >= 4) {
            pre.style.paddingRight = '8px';
        }
        wrapper.appendChild(pre);
        columns.push(pre);
    }

    var lines = currentRawText.replace(/\r\n/g, '\n').split('\n');

    var processedLines = [];
    for (var i = 0; i < lines.length; i++) {
        if (currentTranspose !== 0 && isChordLine(lines[i])) {
            processedLines.push(transposeLine(lines[i], currentTranspose));
        } else {
            processedLines.push(lines[i]);
        }
    }

    var lineHeightPx = currentFontSize * 1.4;
    var availableHeight = columns[0].clientHeight || 600;

    var maxLinesPerColumn = Math.floor(availableHeight / lineHeightPx);
    if (maxLinesPerColumn < 1) maxLinesPerColumn = 1;

    var startIndex = 0;
    for (var c = 0; c < currentColumns; c++) {
        if (startIndex >= processedLines.length) {
            columns[c].innerHTML = '';
            continue;
        }

        var endIndex = Math.min(startIndex + maxLinesPerColumn, processedLines.length);

        if (c < currentColumns - 1 && endIndex < processedLines.length && endIndex > startIndex) {
            if (!isChordLine(processedLines[endIndex])) {
                endIndex--;
            }
        }

        var chunk = processedLines.slice(startIndex, endIndex);
        var htmlLines = [];
        for (var k = 0; k < chunk.length; k++) {
            if (isChordLine(chunk[k]) && chunk[k].trim().length > 0) {
                htmlLines.push(highlightChordsInLine(chunk[k]));
            } else {
                htmlLines.push(
                    chunk[k]
                        .replace(/&/g, "&amp;")
                        .replace(/</g, "&lt;")
                        .replace(/>/g, "&gt;")
                );
            }
        }

        columns[c].innerHTML = htmlLines.join('\n');
        startIndex = endIndex;
    }
}
