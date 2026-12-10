(function () {
    var tooltipEl = null;
    var hideTimer = null;
    var currentChordName = null;

    function isMobileView() {
        return window.matchMedia('(max-width: 768px)').matches || ('ontouchstart' in window && window.innerWidth <= 900);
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

        // На ПК не закрываем окно, если курсор перешёл с аккорда на саму карточку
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

    // Поиск аккорда в CHORDS_DB с учётом H/B и слэш-басов (например, Am/G -> Am)
    function findChordDiagram(rawChord) {
        if (typeof CHORDS_DB === 'undefined' || !rawChord) return null;

        var clean = rawChord.trim();
        if (CHORDS_DB[clean]) return { name: clean, diagram: CHORDS_DB[clean] };

        // Убираем басовую ноту после слэша (C/G -> C)
        var noBass = clean.split('/')[0];
        if (CHORDS_DB[noBass]) return { name: noBass, diagram: CHORDS_DB[noBass] };

        // Замена европейской H на B и наоборот (Hm <-> Bm, H7 <-> B7)
        var altName = null;
        if (noBass.charAt(0) === 'H') {
            altName = 'B' + noBass.slice(1);
        } else if (noBass.charAt(0) === 'B' && noBass.charAt(1) !== 'b') {
            altName = 'H' + noBass.slice(1);
        }

        if (altName && CHORDS_DB[altName]) {
            return { name: clean + ' (' + altName + ')', diagram: CHORDS_DB[altName] };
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

        // По умолчанию ставим справа от аккорда, если не влезает — слева
        var left = rect.right + margin;
        if (left + popupW > window.innerWidth - margin) {
            left = rect.left - popupW - margin;
        }
        // Если на узком экране не влезает ни справа, ни слева — ставим по центру под/над аккордом
        if (left < margin) {
            left = Math.max(margin, Math.min(window.innerWidth - popupW - margin, rect.left + (rect.width - popupW) / 2));
        }

        var top = rect.top - 6;
        if (left >= rect.left - popupW && left <= rect.right) {
            // Если окно встало по горизонтали над/под аккордом — сдвигаем ниже или выше текста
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
            diagEl.textContent = found.diagram;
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

    // Делегирование событий на весь контейнер текста песни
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

    // На мобильном открываем по нажатию на аккорд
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

    // Закрываем подсказку при закрытии окна песни (Esc или кнопка Закрыть)
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') hideTooltip(true);
    });
})();
