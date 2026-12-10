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
    function applyAutoBarre(lines) {
        var stringLineIndices = [];
        var hasOpenStrings = false;

        for (var i = 0; i < lines.length; i++) {
            if (lines[i].indexOf('|') !== -1) {
                stringLineIndices.push(i);
                var hasSkull = lines[i].indexOf('💀') !== -1;
                var isMuted = /^\s*[xXхХ]/.test(lines[i]) || /\|\s*[xXхХ]\s*\|/.test(lines[i]);
                if (!hasSkull && !isMuted) {
                    hasOpenStrings = true;
                }
            }
        }

        // Если все струны уже зажаты (уже стоит баррэ) — не меняем сетку
        if (!hasOpenStrings || stringLineIndices.length === 0) {
            return { lines: lines, barreApplied: false };
        }

        var resultLines = lines.slice();
        for (var j = 0; j < stringLineIndices.length; j++) {
            var idx = stringLineIndices[j];
            var line = resultLines[idx];

            // Пропускаем заглушённые струны (X)
            if (/^\s*[xXхХ]/.test(line) || /\|\s*[xXхХ]\s*\|/.test(line)) {
                continue;
            }

            // Ставим баррэ (💀) в первую ячейку "| - - - |" -> "| - 💀 - |"
            resultLines[idx] = line.replace(/\|\s*-\s*-\s*-\s*\|/, '| - 💀 - |');
        }

        return { lines: resultLines, barreApplied: true };
    }

    // Сдвиг номеров ладов + автоматическое баррэ при необходимости
    function shiftDiagramFrets(diagram, shift, useBarre) {
        if (!shift) return diagram;

        var lines = diagram.split('\n');
        var barreApplied = false;

        if (useBarre) {
            var barreRes = applyAutoBarre(lines);
            lines = barreRes.lines;
            barreApplied = barreRes.barreApplied;
        }

        var hasFretNumbers = false;

        var shiftedLines = lines.map(function (line) {
            if (line.indexOf('|') !== -1) {
                return line.replace(/(^|\s)(\d{1,2})(?=\s|$|fr|лад)/gi, function (m, pre, num) {
                    hasFretNumbers = true;
                    var nextFret = parseInt(num, 10) + shift;
                    return pre + Math.max(1, nextFret);
                });
            }
            return line.replace(/\b(\d{1,2})\b/g, function (num) {
                hasFretNumbers = true;
                var nextFret = parseInt(num, 10) + shift;
                return String(Math.max(1, nextFret));
            });
        });

        var result = shiftedLines.join('\n');

        // Если в исходной схеме не было номеров ладов — добавляем их снизу
        if (!hasFretNumbers) {
            var startFret = 1 + shift;
            if (startFret < 1) startFret = 1;
            var fretLabels = [];
            for (var f = 0; f < 4; f++) {
                var fNum = startFret + f;
                fretLabels.push(fNum < 10 ? '  ' + fNum + '   ' : '  ' + fNum + '  ');
            }
            result += '\n' + fretLabels.join('');
        }

        if (barreApplied) {
            result += '\n[Баррэ на ' + Math.max(1, 1 + shift) + ' ладу]';
        }

        return result;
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
