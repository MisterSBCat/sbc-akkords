(function () {
    var tooltipEl = null;
    var hideTimer = null;
    var currentChordName = null;

    function isMobileView() {
        return window.matchMedia('(max-width: 768px)').matches;
    }

    function createTooltip() {
        if (tooltipEl) return tooltipEl;

        tooltipEl = document.createElement('div');
        tooltipEl.id = 'chord-popup-tooltip';
        tooltipEl.innerHTML =
            '<div class="chord-popup-header">' +
                '<span id="chord-popup-title"></span>' +
                '<button type="button" id="chord-popup-close" title="Закрыть">✕</button>' +
            '</div>' +
            '<pre id="chord-popup-diagram"></pre>';

        document.body.appendChild(tooltipEl);

        document.getElementById('chord-popup-close').addEventListener('click', function (e) {
            e.stopPropagation();
            hideTooltip(true);
        });

        tooltipEl.addEventListener('mouseenter', function () {
            if (!isMobileView() && hideTimer) {
                clearTimeout(hideTimer);
                hideTimer = null;
            }
        });

        tooltipEl.addEventListener('mouseleave', function () {
            if (!isMobileView()) {
                scheduleHide();
            }
        });

        return tooltipEl;
    }

    // Проверка: открытый ли это аккорд, и постановка баррэ в 1-ю ячейку грифа при сдвиге
    // Автоматическое баррэ для формата "1| - | 💀 | - | - |"
    // Сдвиг всех ячеек струны на +1 лад вправо и постановка баррэ (💀) на 1-м ладу
    function shiftStringsRightWithBarre(diagram) {
        var lines = diagram.split('\n');

        var shiftedLines = lines.map(function (line) {
            var firstPipe = line.indexOf('|');
            var lastPipe = line.lastIndexOf('|');

            // Верхнюю строку с номерами ладов ("   1   2   3   4") не трогаем
            if (firstPipe === -1 || lastPipe <= firstPipe) {
                return line;
            }

            var prefix = line.slice(0, firstPipe); // Номер струны ("1", "2"...)
            var inner = line.slice(firstPipe + 1, lastPipe); // Содержимое между крайними "|"
            var cells = inner.split('|');

            if (cells.length < 2) return line;

            // Проверяем, не заглушена ли струна целиком (например, " X " или " x ")
            var isMuted = cells.some(function (c) {
                return /^\s*[xXхХ]\s*$/.test(c);
            });

            if (isMuted) {
                return line; // Заглушённую струну не зажимаем
            }

            // Сдвигаем ячейки вправо на 1 позицию (последняя уходит, первая становится " 💀 ")
            var shiftedCells = [' 💀 '];
            for (var i = 0; i < cells.length - 1; i++) {
                shiftedCells.push(cells[i]);
            }

            return prefix + '|' + shiftedCells.join('|') + '|';
        });

        return shiftedLines.join('\n');
    }

    function lookupInDb(db, chordName) {
        if (db[chordName]) return { dbKey: chordName, diagram: db[chordName] };

        var alt = null;
        if (chordName.charAt(0) === 'H') {
            alt = 'B' + chordName.slice(1);
        } else if (chordName.charAt(0) === 'B' && chordName.charAt(1) !== 'b') {
            alt = 'H' + chordName.slice(1);
        }

        if (alt && db[alt]) {
            return { dbKey: alt, diagram: db[alt] };
        }
        return null;
    }

    function findChordDiagram(rawChord) {
        var db = (typeof CHORDS_DB !== 'undefined') ? CHORDS_DB : window.CHORDS_DB;
        if (!db || !rawChord) return null;

        var clean = rawChord.trim();

        // 1. Точное совпадение в базе (если аккорд не содержит #, чтобы для # строилось баррэ)
        if (clean.indexOf('#') === -1) {
            var exact = lookupInDb(db, clean);
            if (exact) return { name: clean, diagram: exact.diagram };
        }

        // 2. Без слэш-баса
        var noBass = clean.split('/')[0];
        if (noBass.indexOf('#') === -1) {
            var exactNoBass = lookupInDb(db, noBass);
            if (exactNoBass) return { name: clean, diagram: exactNoBass.diagram };
        }

        // 3. Разбираем ноту, # или b и суффикс
        var match = noBass.match(/^([A-H])([#b]?)(.*)$/);
        if (!match) return null;

        var root = match[1];
        var accidental = match[2];
        var suffix = match[3];

        if (accidental === '#') {
            if (root === 'E') {
                var fMatch = lookupInDb(db, 'F' + suffix);
                if (fMatch) return { name: clean + ' (F' + suffix + ')', diagram: fMatch.diagram };
            }
            if (root === 'H' || root === 'B') {
                var cMatch = lookupInDb(db, 'C' + suffix);
                if (cMatch) return { name: clean + ' (C' + suffix + ')', diagram: cMatch.diagram };
            }

            var baseSharp = lookupInDb(db, root + suffix);
            if (baseSharp) {
                return {
                    name: clean + ' (баррэ от ' + baseSharp.dbKey + ')',
                    diagram: shiftStringsRightWithBarre(baseSharp.diagram)
                };
            }
        }

        if (accidental === 'b') {
            // Переводим бемоль в диез предыдущей ноты (например, Bb -> A#, Eb -> D#, Ab -> G#)
            var flatToSharpMap = {
                'D': 'C#',
                'E': 'D#',
                'G': 'F#',
                'A': 'G#',
                'B': 'A#',
                'H': 'A#'
            };
            if (root === 'F') {
                var eMatch = lookupInDb(db, 'E' + suffix);
                if (eMatch) return { name: clean + ' (E' + suffix + ')', diagram: eMatch.diagram };
            }
            if (root === 'C') {
                var hMatch = lookupInDb(db, 'H' + suffix);
                if (hMatch) return { name: clean + ' (H' + suffix + ')', diagram: hMatch.diagram };
            }
            if (flatToSharpMap[root]) {
                return findChordDiagram(flatToSharpMap[root] + suffix);
            }
        }

        return null;
    }

    function lookupInDb(db, chordName) {
        if (db[chordName]) return { dbKey: chordName, diagram: db[chordName] };

        var alt = null;
        if (chordName.charAt(0) === 'H') {
            alt = 'B' + chordName.slice(1);
        } else if (chordName.charAt(0) === 'B' && chordName.charAt(1) !== 'b') {
            alt = 'H' + chordName.slice(1);
        }

        if (alt && db[alt]) {
            return { dbKey: alt, diagram: db[alt] };
        }
        return null;
    }

    function findChordDiagram(rawChord) {
        var db = (typeof CHORDS_DB !== 'undefined') ? CHORDS_DB : window.CHORDS_DB;
        if (!db || !rawChord) return null;

        var clean = rawChord.trim();

        // 1. Точное совпадение в базе
        var exact = lookupInDb(db, clean);
        if (exact) return { name: clean, diagram: exact.diagram };

        // 2. Без слэш-баса
        var noBass = clean.split('/')[0];
        var exactNoBass = lookupInDb(db, noBass);
        if (exactNoBass) return { name: clean, diagram: exactNoBass.diagram };

        // 3. Разбираем ноту, # или b и суффикс
        var match = noBass.match(/^([A-H])([#b]?)(.*)$/);
        if (!match) return null;

        var root = match[1];
        var accidental = match[2];
        var suffix = match[3];

        if (accidental === '#') {
            if (root === 'E') {
                var fMatch = lookupInDb(db, 'F' + suffix);
                if (fMatch) return { name: clean + ' (F' + suffix + ')', diagram: fMatch.diagram };
            }
            if (root === 'H' || root === 'B') {
                var cMatch = lookupInDb(db, 'C' + suffix);
                if (cMatch) return { name: clean + ' (C' + suffix + ')', diagram: cMatch.diagram };
            }

            var baseSharp = lookupInDb(db, root + suffix);
            if (baseSharp) {
                return {
                    name: clean + ' (+1 лад от ' + baseSharp.dbKey + ')',
                    diagram: shiftDiagramFrets(baseSharp.diagram, 1, true)
                };
            }
        }

        if (accidental === 'b') {
            if (root === 'F') {
                var eMatch = lookupInDb(db, 'E' + suffix);
                if (eMatch) return { name: clean + ' (E' + suffix + ')', diagram: eMatch.diagram };
            }
            if (root === 'C') {
                var hMatch = lookupInDb(db, 'H' + suffix);
                if (hMatch) return { name: clean + ' (H' + suffix + ')', diagram: hMatch.diagram };
            }

            var baseFlat = lookupInDb(db, root + suffix);
            if (baseFlat) {
                return {
                    name: clean + ' (-1 лад от ' + baseFlat.dbKey + ')',
                    diagram: shiftDiagramFrets(baseFlat.diagram, -1, false)
                };
            }
        }

        return null;
    }

    function positionTooltip(targetEl) {
        var popup = createTooltip();
        var rect = targetEl.getBoundingClientRect();

        popup.style.display = 'block';
        popup.style.visibility = 'hidden';

        var popupW = popup.offsetWidth;
        var popupH = popup.offsetHeight;
        var margin = 8;

        var left = rect.right + margin;
        if (left + popupW > window.innerWidth - margin) {
            left = rect.left - popupW - margin;
        }
        if (left < margin) {
            left = Math.max(margin, Math.min(window.innerWidth - popupW - margin, rect.left + (rect.width - popupW) / 2));
        }

        var top = rect.top - 6;
        if (left >= rect.left - popupW && left <= rect.right) {
            top = rect.bottom + margin;
            if (top + popupH > window.innerHeight - margin) {
                top = rect.top - popupH - margin;
            }
        } else {
            if (top + popupH > window.innerHeight - margin) {
                top = window.innerHeight - popupH - margin;
            }
        }

        if (top < margin) top = margin;

        popup.style.left = Math.round(left) + 'px';
        popup.style.top = Math.round(top) + 'px';
        popup.style.visibility = 'visible';
    }

    function showTooltipForChord(chordSpan) {
        if (hideTimer) {
            clearTimeout(hideTimer);
            hideTimer = null;
        }

        var rawText = chordSpan.textContent.trim();
        var found = findChordDiagram(rawText);

        var popup = createTooltip();
        var titleEl = document.getElementById('chord-popup-title');
        var diagEl = document.getElementById('chord-popup-diagram');

        if (found) {
            titleEl.textContent = 'Аккорд: ' + found.name;
            diagEl.innerHTML = found.diagram.replace(/💀/g, '<span class="chord-skull">💀</span>');
        } else {
            titleEl.textContent = 'Аккорд: ' + rawText;
            diagEl.textContent = 'Схема для этого аккорда\nпока не добавлена в базу.';
        }

        currentChordName = rawText;
        positionTooltip(chordSpan);
    }

    function scheduleHide() {
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(function () {
            hideTooltip(true);
        }, 120);
    }

    function hideTooltip(force) {
        if (!tooltipEl) return;
        if (force) {
            tooltipEl.style.display = 'none';
            currentChordName = null;
        }
    }

    document.addEventListener('mouseover', function (e) {
        if (isMobileView()) return;
        var chordEl = e.target.closest('#song-text-wrapper .chord');
        if (chordEl) {
            showTooltipForChord(chordEl);
        }
    });

    document.addEventListener('mouseout', function (e) {
        if (isMobileView()) return;
        var chordEl = e.target.closest('#song-text-wrapper .chord');
        if (chordEl) {
            scheduleHide();
        }
    });

    document.addEventListener('click', function (e) {
        var chordEl = e.target.closest('#song-text-wrapper .chord');
        if (chordEl && isMobileView()) {
            e.stopPropagation();
            if (tooltipEl && tooltipEl.style.display === 'block' && currentChordName === chordEl.textContent.trim()) {
                hideTooltip(true);
            } else {
                showTooltipForChord(e.target.closest('#song-text-wrapper .chord'));
            }
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') hideTooltip(true);
    });
})();
