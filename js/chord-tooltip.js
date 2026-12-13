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

    // Проверка: есть ли уже баррэ на 1-м ладу (все незаглушённые струны имеют 💀 в первой ячейке)
    function hasFirstFretBarre(lines) {
        var activeStrings = 0;
        var barredStrings = 0;

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i];
            var firstPipe = line.indexOf('|');
            var lastPipe = line.lastIndexOf('|');
            if (firstPipe === -1 || lastPipe <= firstPipe) continue;

            var cells = line.slice(firstPipe + 1, lastPipe).split('|');
            if (cells.length < 2) continue;

            var isMuted = cells.some(function (c) {
                return /^\s*[xXхХ]\s*$/.test(c);
            });
            if (isMuted) continue;

            activeStrings++;
            if (cells[0].indexOf('💀') !== -1) {
                barredStrings++;
            }
        }

        return activeStrings > 0 && activeStrings === barredStrings;
    }

    // Сдвиг для диеза (#):
    // - Если в базовом аккорде уже есть баррэ на 1-м ладу -> прибавляем +1 к номерам ладов
    // - Если аккорд открытый -> сдвигаем ячейки на 1 лад вправо и ставим баррэ (💀) на 1-м ладу
    function buildSharpDiagram(diagram) {
        var lines = diagram.split('\n');

        if (hasFirstFretBarre(lines)) {
            return lines.map(function (line) {
                if (line.indexOf('|') !== -1) return line;
                return line.replace(/\b(\d{1,2})\b/g, function (num) {
                    return String(parseInt(num, 10) + 1);
                });
            }).join('\n');
        }

        return lines.map(function (line) {
            var firstPipe = line.indexOf('|');
            var lastPipe = line.lastIndexOf('|');

            if (firstPipe === -1 || lastPipe <= firstPipe) {
                return line;
            }

            var prefix = line.slice(0, firstPipe);
            var inner = line.slice(firstPipe + 1, lastPipe);
            var cells = inner.split('|');

            if (cells.length < 2) return line;

            var isMuted = cells.some(function (c) {
                return /^\s*[xXхХ]\s*$/.test(c);
            });

            if (isMuted) {
                return line;
            }

            var shiftedCells = [' 💀 '];
            for (var i = 0; i < cells.length - 1; i++) {
                shiftedCells.push(cells[i]);
            }

            return prefix + '|' + shiftedCells.join('|') + '|';
        }).join('\n');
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

        var clean = rawChord.replace(/[()\[\]]/g, '').trim();
        var noBass = clean.split('/')[0].trim();

        var match = noBass.match(/^([A-H])([#b]?)(.*)$/);

        if (match && match[2] === '#') {
            var root = match[1];
            var suffix = match[3];

            if (root === 'E') {
                var fMatch = lookupInDb(db, 'F' + suffix);
                if (fMatch) return { name: clean, diagram: fMatch.diagram };
            }
            if (root === 'H' || root === 'B') {
                var cMatch = lookupInDb(db, 'C' + suffix);
                if (cMatch) return { name: clean, diagram: cMatch.diagram };
            }

            var baseSharp = lookupInDb(db, root + suffix);
            if (baseSharp) {
                return {
                    name: clean,
                    diagram: buildSharpDiagram(baseSharp.diagram)
                };
            }
        }

        if (match && match[2] === 'b') {
            var flatRoot = match[1];
            var flatSuffix = match[3];
            var flatToSharpMap = {
                'D': 'C#',
                'E': 'D#',
                'G': 'F#',
                'A': 'G#',
                'B': 'A#',
                'H': 'A#'
            };
            if (flatRoot === 'F') {
                var eMatch = lookupInDb(db, 'E' + flatSuffix);
                if (eMatch) return { name: clean, diagram: eMatch.diagram };
            }
            if (flatRoot === 'C') {
                var hMatch = lookupInDb(db, 'H' + flatSuffix);
                if (hMatch) return { name: clean, diagram: hMatch.diagram };
            }
            if (flatToSharpMap[flatRoot]) {
                var fromSharp = findChordDiagram(flatToSharpMap[flatRoot] + flatSuffix);
                if (fromSharp) {
                    return { name: clean, diagram: fromSharp.diagram };
                }
            }
        }

        var exact = lookupInDb(db, clean);
        if (exact) return { name: clean, diagram: exact.diagram };

        var exactNoBass = lookupInDb(db, noBass);
        if (exactNoBass) return { name: clean, diagram: exactNoBass.diagram };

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
            titleEl.textContent = '' + found.name;
                    if (found) {
                        titleEl.textContent = found.name;
                        var cleanDiagram = found.diagram.replace(/^\r?\n/, '');
                        diagEl.innerHTML = cleanDiagram.replace(/💀/g, '<span class="chord-skull">💀</span>');
                    }
            diagEl.innerHTML = found.diagram.replace(/💀/g, '<span class="chord-skull">💀</span>');
        } else {
            titleEl.textContent = '' + rawText;
                    if (found) {
                        titleEl.textContent = found.name;
                        var cleanDiagram = found.diagram.replace(/^\r?\n/, '');
                        diagEl.innerHTML = cleanDiagram.replace(/💀/g, '<span class="chord-skull">💀</span>');
                    }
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
                showTooltipForChord(chordEl);
            }
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') hideTooltip(true);
    });
})();
