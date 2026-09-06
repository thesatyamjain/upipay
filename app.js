(function () {
    'use strict';

    // ── Elements ──
    var $ = function (id) { return document.getElementById(id); };

    var views = { create: $('view-create'), pay: $('view-pay'), error: $('view-error') };
    var form         = $('create-form');
    var resultEl     = $('result');
    var resultLink   = $('result-link');
    var resultQr     = $('result-qr');
    var payRemark    = $('pay-remark');
    var payAmount    = $('pay-amount');
    var payToId      = $('pay-to-id');
    var payBtn       = $('pay-btn');
    var payBtnAmt    = $('pay-btn-amount');
    var payQr        = $('pay-qr');
    var payDesktopH  = $('pay-desktop-hint');
    var payShareBtn   = $('btn-pay-share');
    var payDownloadBtn = $('btn-pay-download');
    var resultDownloadBtn = $('btn-download-result');

    var currentPayParams = null;
    var currentCreatedParams = null;

    // ── Routing ──
    function route() {
        var hash = location.hash || '';
        hide('create'); hide('pay'); hide('error');

        if (hash.indexOf('#pay?') === 0) {
            var p = parseParams(hash.slice(5));
            if (p) { renderPay(p); show('pay'); }
            else   { show('error'); }
        } else {
            show('create');
        }
    }

    function show(k) { views[k].hidden = false; }
    function hide(k) { views[k].hidden = true;  }

    window.addEventListener('hashchange', route);

    // ── Parse ──
    function parseParams(qs) {
        var sp = new URLSearchParams(qs);
        var pa = (sp.get('pa') || '').trim();
        var am = (sp.get('am') || '').trim();
        var tn = (sp.get('tn') || '').trim();

        try { pa = decodeURIComponent(pa); } catch (_) {}
        if (pa.indexOf('%40') !== -1) {
            pa = pa.replace(/%40/gi, '@');
        }

        if (!pa || pa.indexOf('@') === -1 || !am || isNaN(+am) || +am <= 0) return null;
        return { pa: pa, am: am, tn: tn || 'Payment' };
    }

    // ── Render pay view ──
    function renderPay(p) {
        currentPayParams = p;
        payRemark.textContent = p.tn;
        var n = +p.am;
        payAmount.textContent  = fmt(n);
        payBtnAmt.textContent  = fmt(n);
        payToId.textContent    = p.pa;

        var upi = upiLink(p.pa, p.am, p.tn);
        payBtn.href = upi;

        renderQr(payQr, upi, 200);
    }

    function upiLink(pa, am, tn) {
        var cleanPa = String(pa || '').trim();
        try { cleanPa = decodeURIComponent(cleanPa); } catch (_) {}
        cleanPa = cleanPa.replace(/%40/gi, '@');

        var name = cleanPa.split('@')[0] || '';
        var n = parseFloat(am);
        var cleanAm = !isNaN(n) && n > 0 ? n.toFixed(2) : String(am || '');

        var parts = [
            'pa=' + cleanPa,
            'pn=' + encodeURIComponent(name),
            'am=' + encodeURIComponent(cleanAm),
            'cu=INR'
        ];
        if (tn && tn.trim()) {
            parts.push('tn=' + encodeURIComponent(tn.trim()));
        }
        return 'upi://pay?' + parts.join('&');
    }

    // Indian number format
    function fmt(n) {
        return n.toLocaleString('en-IN', {
            minimumFractionDigits: n % 1 ? 2 : 0,
            maximumFractionDigits: 2
        });
    }

    // Bank handle dropdown & custom input
    var bankSelect = $('upi-bank');
    var customBank = $('upi-custom-bank');
    var clearProfileBtn = $('btn-clear-profile');
    var STORAGE_KEY = 'upipay_profile';

    function loadProfile() {
        try {
            var raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                if (clearProfileBtn) clearProfileBtn.hidden = true;
                return false;
            }
            var p = JSON.parse(raw);
            if (p && p.username) {
                $('upi-id').value = p.username;
                if (clearProfileBtn) clearProfileBtn.hidden = false;
            }
            if (p && p.bank) {
                bankSelect.value = p.bank;
                if (p.bank === 'other' && p.customBank) {
                    customBank.value = p.customBank;
                    customBank.hidden = false;
                } else {
                    customBank.hidden = true;
                }
            }
            return !!(p && p.username);
        } catch (_) {
            return false;
        }
    }

    function saveProfile(username, bank, customBankVal) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                username: username,
                bank: bank,
                customBank: customBankVal || ''
            }));
            if (clearProfileBtn) clearProfileBtn.hidden = false;
        } catch (_) {}
    }

    if (clearProfileBtn) {
        clearProfileBtn.addEventListener('click', function () {
            try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
            $('upi-id').value = '';
            bankSelect.selectedIndex = 0;
            customBank.value = '';
            customBank.hidden = true;
            clearProfileBtn.hidden = true;
            clr('upi-id');
            $('upi-id').focus();
            toast('Saved details cleared');
        });
    }

    bankSelect.addEventListener('change', function () {
        var isOther = this.value === 'other';
        customBank.hidden = !isOther;
        if (isOther) customBank.focus();
        clr('upi-id');
    });

    // ── Form submit ──
    form.addEventListener('submit', function (e) {
        e.preventDefault();

        var username = $('upi-id').value.trim();
        var bank     = bankSelect.value;
        var amount   = $('amount').value.trim();
        var remark   = $('remark').value.trim();
        var ok = true;

        // Validate username (alphanumeric + dots + hyphens + underscores)
        if (!username || !/^[a-zA-Z0-9._-]+$/.test(username)) {
            err('upi-id', 'Enter your UPI username (letters, numbers, dots)');
            ok = false;
        } else if (bank === 'other') {
            var customVal = (customBank.value || '').trim().toLowerCase();
            if (!customVal || !/^[a-zA-Z0-9]+$/.test(customVal)) {
                err('upi-id', 'Enter valid bank handle (e.g. oksbi)');
                ok = false;
            } else {
                bank = customVal;
                clr('upi-id');
            }
        } else {
            clr('upi-id');
        }

        var upiId = username + '@' + bank;

        // Validate amount
        var amN = +amount;
        if (!amount || isNaN(amN) || amN < 1 || amN > 100000) {
            err('amount', 'Amount must be between \u20B91 and \u20B91,00,000'); ok = false;
        } else clr('amount');

        // Validate remark
        if (!remark) { err('remark', 'Enter a remark for the payment'); ok = false; }
        else clr('remark');

        if (!ok) return;

        // Save profile on device
        saveProfile(username, bankSelect.value, customBank.value);

        // Build link
        var sp = new URLSearchParams();
        sp.set('pa', upiId);
        sp.set('am', amount);
        sp.set('tn', remark);

        var link = location.origin + location.pathname + '#pay?' + sp.toString();

        currentCreatedParams = { pa: upiId, am: amount, tn: remark };
        resultLink.value = link;
        resultEl.hidden = false;
        resultEl.scrollIntoView({ behavior: 'smooth', block: 'center' });

        renderQr(resultQr, link, 180);
    });

    // ── Field errors ──
    function err(id, msg) {
        var el = $(id);
        var target = id === 'upi-id' ? el.closest('.upi-input-group') : el;
        if (target) target.classList.add('invalid');
        var errEl = $(id + '-error');
        if (errEl) errEl.textContent = msg;
    }
    function clr(id) {
        var el = $(id);
        var target = id === 'upi-id' ? el.closest('.upi-input-group') : el;
        if (target) target.classList.remove('invalid');
        var errEl = $(id + '-error');
        if (errEl) errEl.textContent = '';
    }

    // Auto-detect and split if user pastes full UPI ID with @
    $('upi-id').addEventListener('input', function () {
        var val = this.value.trim();
        if (val.indexOf('@') !== -1) {
            var parts = val.split('@');
            this.value = parts[0];
            var handle = (parts[1] || '').toLowerCase();
            if (handle) {
                var found = false;
                for (var i = 0; i < bankSelect.options.length; i++) {
                    if (bankSelect.options[i].value === handle) {
                        bankSelect.selectedIndex = i;
                        customBank.hidden = true;
                        found = true;
                        break;
                    }
                }
                if (!found) {
                    bankSelect.value = 'other';
                    customBank.hidden = false;
                    customBank.value = handle;
                }
            }
        }
        clr('upi-id');
    });

    customBank.addEventListener('input', function () { clr('upi-id'); });
    ['amount', 'remark'].forEach(function (id) {
        $(id).addEventListener('input', function () { clr(id); });
    });

    // ── Clipboard & Toast Helper ──
    function copyText(text, successMsg) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () {
                toast(successMsg);
            }).catch(function () {
                legacyCopy(text, successMsg);
            });
        } else {
            legacyCopy(text, successMsg);
        }
    }

    function legacyCopy(text, successMsg) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
            toast(successMsg);
        } catch (_) {
            toast('Failed to copy');
        }
        document.body.removeChild(ta);
    }

    // ── Standalone Payment HTML Page Generator ──
    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getQrDataUrl(data, size) {
        try {
            var qr = qrcode(0, 'M');
            qr.addData(data);
            qr.make();
            var count = qr.getModuleCount();
            var cell = Math.floor(size / count);
            var actual = cell * count;
            var canvas = document.createElement('canvas');
            canvas.width = actual;
            canvas.height = actual;
            var ctx = canvas.getContext('2d');
            for (var r = 0; r < count; r++) {
                for (var c = 0; c < count; c++) {
                    ctx.fillStyle = qr.isDark(r, c) ? '#1A1A2E' : '#FFFFFF';
                    ctx.fillRect(c * cell, r * cell, cell, cell);
                }
            }
            return canvas.toDataURL('image/png');
        } catch (_) {
            return '';
        }
    }

    function generateStandalonePaymentHtml(p) {
        var n = +p.am;
        var formattedAmt = fmt(n);
        var upi = upiLink(p.pa, p.am, p.tn);
        var qrImg = getQrDataUrl(upi, 200);

        return '<!DOCTYPE html>\n' +
'<html lang="en">\n' +
'<head>\n' +
'    <meta charset="UTF-8">\n' +
'    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1">\n' +
'    <title>Pay \u20B9' + escapeHtml(formattedAmt) + ' to ' + escapeHtml(p.pa) + ' \u2014 UPIPay</title>\n' +
'    <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap">\n' +
'    <style>\n' +
'        *, *::before, *::after { margin: 0; padding: 0; box-sizing: border-box; }\n' +
'        :root {\n' +
'            --bg: #F8F9FA;\n' +
'            --card: #FFFFFF;\n' +
'            --accent: #5B4CDB;\n' +
'            --text: #1A1A2E;\n' +
'            --text-2: #5A5A72;\n' +
'            --text-muted: #8E8EA0;\n' +
'            --border: #E2E2EC;\n' +
'            --success: #2D9F6F;\n' +
'            --r: 16px;\n' +
'            --r-sm: 12px;\n' +
'            --font: \'Satoshi\', -apple-system, BlinkMacSystemFont, \'Segoe UI\', sans-serif;\n' +
'        }\n' +
'        body {\n' +
'            font-family: var(--font);\n' +
'            background: var(--bg);\n' +
'            color: var(--text);\n' +
'            min-height: 100dvh;\n' +
'            display: flex;\n' +
'            justify-content: center;\n' +
'            align-items: center;\n' +
'            padding: 24px 16px;\n' +
'            -webkit-font-smoothing: antialiased;\n' +
'        }\n' +
'        .container { width: 100%; max-width: 420px; margin: 0 auto; }\n' +
'        .card {\n' +
'            background: var(--card);\n' +
'            border-radius: var(--r);\n' +
'            padding: 32px 24px;\n' +
'            box-shadow: 0 1px 3px rgba(26,26,46,.06), 0 6px 16px rgba(26,26,46,.04);\n' +
'            text-align: center;\n' +
'        }\n' +
'        .pay-header { margin-bottom: 20px; }\n' +
'        .logo { font-size: 24px; font-weight: 700; letter-spacing: -0.02em; }\n' +
'        .logo span { color: var(--accent); }\n' +
'        .pay-remark {\n' +
'            display: inline-block;\n' +
'            font-size: 14px;\n' +
'            font-weight: 600;\n' +
'            color: var(--accent);\n' +
'            background: rgba(91,76,219,.08);\n' +
'            padding: 6px 16px;\n' +
'            border-radius: 20px;\n' +
'            margin-bottom: 20px;\n' +
'            word-break: break-word;\n' +
'            max-width: 100%;\n' +
'        }\n' +
'        .pay-amount-wrap {\n' +
'            display: flex;\n' +
'            align-items: baseline;\n' +
'            justify-content: center;\n' +
'            gap: 4px;\n' +
'            margin-bottom: 24px;\n' +
'        }\n' +
'        .pay-currency { font-size: 32px; font-weight: 600; color: var(--text-muted); }\n' +
'        .pay-amount { font-size: 48px; font-weight: 700; letter-spacing: -0.03em; line-height: 1; }\n' +
'        .pay-to {\n' +
'            display: flex;\n' +
'            flex-direction: column;\n' +
'            gap: 2px;\n' +
'            margin-bottom: 28px;\n' +
'            padding: 16px;\n' +
'            background: var(--bg);\n' +
'            border-radius: var(--r-sm);\n' +
'        }\n' +
'        .pay-to-label { font-size: 13px; color: var(--text-muted); font-weight: 500; }\n' +
'        .pay-to-id { font-size: 16px; font-weight: 600; word-break: break-all; }\n' +
'        .btn-pay {\n' +
'            display: flex;\n' +
'            align-items: center;\n' +
'            justify-content: center;\n' +
'            width: 100%;\n' +
'            height: 56px;\n' +
'            background: var(--success);\n' +
'            color: #fff;\n' +
'            font-size: 18px;\n' +
'            font-weight: 700;\n' +
'            border-radius: var(--r-sm);\n' +
'            text-decoration: none;\n' +
'            margin-bottom: 8px;\n' +
'            transition: background .15s, transform .1s;\n' +
'        }\n' +
'        .btn-pay:hover { background: #268B5E; }\n' +
'        .btn-pay:active { transform: scale(.97); }\n' +
'        .pay-desktop-hint { display: none; }\n' +
'        .qr-wrap { display: flex; justify-content: center; margin: 16px 0 4px; }\n' +
'        .qr-wrap img { border-radius: var(--r-sm); display: block; max-width: 100%; height: auto; }\n' +
'        .qr-label { font-size: 13px; color: var(--text-muted); text-align: center; }\n' +
'        .qr-label-desktop { display: none; }\n' +
'        .qr-label-mobile { display: block; }\n' +
'        .footer { text-align: center; margin-top: 24px; font-size: 13px; color: var(--text-muted); font-weight: 500; }\n' +
'        .pay-note { font-size: 12px; color: var(--text-muted); background: rgba(91,76,219,.04); border: 1px dashed var(--border); padding: 10px 14px; border-radius: var(--r-sm); margin-top: 20px; line-height: 1.4; text-align: center; }\n' +
'        @media (min-width: 768px) {\n' +
'            .btn-pay { background: var(--text-muted); pointer-events: none; }\n' +
'            .pay-desktop-hint { display: block; font-size: 14px; color: var(--text-2); margin-bottom: 12px; font-weight: 500; }\n' +
'            .qr-label-desktop { display: block; }\n' +
'            .qr-label-mobile { display: none; }\n' +
'        }\n' +
'    </style>\n' +
'</head>\n' +
'<body>\n' +
'    <main class="container">\n' +
'        <div class="card">\n' +
'            <header class="pay-header">\n' +
'                <div class="logo">UPI<span>Pay</span></div>\n' +
'            </header>\n' +
'            <p class="pay-remark">' + escapeHtml(p.tn) + '</p>\n' +
'            <div class="pay-amount-wrap">\n' +
'                <span class="pay-currency">&#8377;</span>\n' +
'                <span class="pay-amount">' + escapeHtml(formattedAmt) + '</span>\n' +
'            </div>\n' +
'            <div class="pay-to">\n' +
'                <div style="display:flex;justify-content:space-between;align-items:center;">\n' +
'                    <span class="pay-to-label">Pay to</span>\n' +
'                    <button type="button" onclick="navigator.clipboard.writeText(\'' + escapeHtml(p.pa) + '\');this.textContent=\'Copied!\';setTimeout(()=>this.textContent=\'Copy UPI ID\',2000)" style="background:none;border:none;color:#5B4CDB;font-size:12px;font-family:inherit;cursor:pointer;font-weight:600;">Copy UPI ID</button>\n' +
'                </div>\n' +
'                <span class="pay-to-id">' + escapeHtml(p.pa) + '</span>\n' +
'            </div>\n' +
'            <p class="pay-desktop-hint">UPI payments work on mobile only. Scan the QR below.</p>\n' +
'            <a href="' + upi.replace(/"/g, '&quot;') + '" class="btn-pay">Pay &#8377;' + escapeHtml(formattedAmt) + '</a>\n' +
(qrImg ? '            <div class="qr-wrap"><img src="' + qrImg + '" width="200" height="200" alt="UPI QR Code"></div>\n' : '') +
'            <p class="qr-label qr-label-mobile">Or scan QR to pay from another device</p>\n' +
'            <p class="qr-label qr-label-desktop">Scan this QR code with your UPI app to pay</p>\n' +
'            <p class="pay-note">Note: Apne hi account par payment karne par UPI apps error dikhati hain. Kisi doosre UPI account ya phone se pay karein.</p>\n' +
'        </div>\n' +
'        <footer class="footer">\n' +
'            <p>Direct Bank Transfer \u2022 UPIPay</p>\n' +
'        </footer>\n' +
'    </main>\n' +
'</body>\n' +
'</html>';
    }

    // ── Download Payment Page (.html) ──
    function downloadPaymentPage(p) {
        if (!p) return;
        var htmlContent = generateStandalonePaymentHtml(p);
        var blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
        var url = URL.createObjectURL(blob);
        var safePa = (p.pa || '').split('@')[0].replace(/[^a-zA-Z0-9_-]/g, '');
        var safeAm = (p.am || '').toString().replace(/[^0-9.]/g, '').replace('.', '_');
        var filename = 'UPIPay-' + (safePa || 'payment') + '-' + safeAm + '.html';

        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
        toast('Payment page downloaded (.html)!');
    }

    // ── Share Payment Page (URL) ──
    function sharePaymentPage(p, pageUrl) {
        if (!p) return;
        var url = pageUrl || window.location.href;
        var n = +p.am;
        var formatted = fmt(n);
        var shareData = {
            title: 'Pay \u20B9' + formatted + ' via UPIPay',
            text: p.tn + ' - Pay \u20B9' + formatted + ' to ' + p.pa + '\n' + url,
            url: url
        };

        if (navigator.share) {
            navigator.share(shareData).catch(function () {});
        } else {
            copyText(url, 'Payment page link copied!');
        }
    }

    // ── Copy ──
    $('btn-copy').addEventListener('click', function () {
        var btn = this;
        var link = resultLink.value;
        copyText(link, 'Link copied!');
        btn.textContent = 'Copied';
        btn.classList.add('btn-copied');
        setTimeout(function () { btn.textContent = 'Copy'; btn.classList.remove('btn-copied'); }, 2000);
    });

    // ── Share (Result View) ──
    $('btn-share').addEventListener('click', function () {
        if (currentCreatedParams) {
            sharePaymentPage(currentCreatedParams, resultLink.value);
        } else {
            var link = resultLink.value;
            if (navigator.share) {
                navigator.share({ title: 'Pay via UPIPay', text: 'Tap to pay:', url: link }).catch(function () {});
            } else {
                copyText(link, 'Link copied to clipboard!');
            }
        }
    });

    // ── Download (Result View) ──
    if (resultDownloadBtn) {
        resultDownloadBtn.addEventListener('click', function () {
            if (currentCreatedParams) {
                downloadPaymentPage(currentCreatedParams);
            }
        });
    }

    // ── Share & Download (Pay View) ──
    if (payShareBtn) {
        payShareBtn.addEventListener('click', function () {
            if (currentPayParams) {
                sharePaymentPage(currentPayParams, window.location.href);
            }
        });
    }

    if (payDownloadBtn) {
        payDownloadBtn.addEventListener('click', function () {
            if (currentPayParams) {
                downloadPaymentPage(currentPayParams);
            }
        });
    }

    // ── Copy UPI ID ──
    var copyVpaBtn = $('btn-copy-vpa');
    if (copyVpaBtn) {
        copyVpaBtn.addEventListener('click', function () {
            if (currentPayParams && currentPayParams.pa) {
                copyText(currentPayParams.pa, 'UPI ID copied!');
            }
        });
    }

    // ── New ──
    $('btn-new').addEventListener('click', function () {
        $('amount').value = '';
        $('remark').value = '';
        clr('amount');
        clr('remark');
        currentCreatedParams = null;
        var hasProfile = loadProfile();
        resultEl.hidden = true;
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (hasProfile) {
            $('amount').focus();
        } else {
            $('upi-id').focus();
        }
    });

    // ── QR (uses qrcode-generator CDN) ──
    function renderQr(container, data, size) {
        container.innerHTML = '';
        try {
            var qr = qrcode(0, 'M');
            qr.addData(data);
            qr.make();

            var count    = qr.getModuleCount();
            var cell     = Math.floor(size / count);
            var actual   = cell * count;
            var canvas   = document.createElement('canvas');
            canvas.width = actual;
            canvas.height = actual;
            var ctx = canvas.getContext('2d');

            for (var r = 0; r < count; r++) {
                for (var c = 0; c < count; c++) {
                    ctx.fillStyle = qr.isDark(r, c) ? '#1A1A2E' : '#FFFFFF';
                    ctx.fillRect(c * cell, r * cell, cell, cell);
                }
            }
            container.appendChild(canvas);
        } catch (_) {
            container.textContent = 'QR unavailable';
        }
    }

    // ── Toast ──
    var toastTimer;
    function toast(msg) {
        var el = document.querySelector('.toast');
        if (!el) {
            el = document.createElement('div');
            el.className = 'toast';
            document.body.appendChild(el);
        }
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2500);
    }

    // ── Boot ──
    var hasProfile = loadProfile();
    route();
    if (hasProfile && (!location.hash || location.hash === '#create')) {
        $('amount').focus();
    }
})();
