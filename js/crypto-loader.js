function getSecretMasterKey() {
    return localStorage.getItem('sbc_master_key') || "";
}

function openMasterKeyPrompt() {
    var current = getSecretMasterKey();
    if (current) {
        if (confirm("Личный режим активен. Выйти из него?")) {
            localStorage.removeItem('sbc_master_key');
            window._loadedArtistPackUrl = null;
            alert("Личный режим отключён. Теперь отображаются только аккорды.");
        }
    } else {
        var pass = prompt("Введите мастер-пароль для доступа к личным текстам:");
        if (pass && pass.trim()) {
            localStorage.setItem('sbc_master_key', pass.trim());
            window._loadedArtistPackUrl = null;
            alert("Пароль сохранён! Теперь будут открываться полные тексты песен.");
        }
    }
}

// Секретный вход: 3 быстрых нажатия (мышкой или пальцем на телефоне) по иконке кота в футере
document.addEventListener('DOMContentLoaded', function() {
    var footerCatSvg = document.querySelector('.footer-logo .sbc-logo');
    if (footerCatSvg) {
        var tapCount = 0;
        var tapTimer = null;

        footerCatSvg.addEventListener('click', function(event) {
            event.stopPropagation();
            tapCount++;

            if (tapTimer) {
                clearTimeout(tapTimer);
            }

            if (tapCount >= 3) {
                tapCount = 0;
                openMasterKeyPrompt();
            } else {
                tapTimer = setTimeout(function() {
                    tapCount = 0;
                }, 600); // 600 мс на серию из 3 нажатий
            }
        });
    }
});

// Расшифровка AES-256-CBC (совместима со скриптами build_site_bases.ps1 и change_password.ps1)
async function decryptArtistPack(base64Payload, password) {
    var binaryStr = atob(base64Payload);
    var bytes = new Uint8Array(binaryStr.length);
    for (var i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
    }

    var salt = bytes.slice(0, 16);
    var iv = bytes.slice(16, 32);
    var ciphertext = bytes.slice(32);

    var enc = new TextEncoder();
    var keyMaterial = await crypto.subtle.importKey(
        "raw",
        enc.encode(password),
        { name: "PBKDF2" },
        false,
        ["deriveKey"]
    );

    var key = await crypto.subtle.deriveKey(
        {
            name: "PBKDF2",
            salt: salt,
            iterations: 100000,
            hash: "SHA-256"
        },
        keyMaterial,
        { name: "AES-CBC", length: 256 },
        false,
        ["decrypt"]
    );

    var decryptedBuffer = await crypto.subtle.decrypt(
        { name: "AES-CBC", iv: iv },
        key,
        ciphertext
    );

    var jsonStr = new TextDecoder().decode(decryptedBuffer);
    return JSON.parse(jsonStr);
}
