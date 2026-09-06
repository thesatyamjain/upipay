(function () {
    'use strict';

    // ── Elements ──
    var $ = function (id) { return document.getElementById(id); };

    var views = { create: $('view-create'), pay: $('view-pay'), error: $('view-error') };
    var form         = $('create-form');
    var resultEl     = $('result');
    var resultLink   = $('result-link');
    var payRemark    = $('pay-remark');
    var payAmount    = $('pay-amount');
    var payToId      = $('pay-to-id');
    var payBtn       = $('pay-btn');
    var payBtnAmt    = $('pay-btn-amount');
    var payQr        = $('pay-qr');
    var payDesktopH  = $('pay-desktop-hint');
    var payShareBtn   = $('btn-pay-share');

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

    // ── Share Payment Page (URL) ──
    function sharePaymentPage(p, pageUrl) {
        if (!p) return;
        var url = pageUrl || window.location.href;
        var n = +p.am;
        var formatted = fmt(n);
        var shareData = {
            title: 'Pay \u20B9' + formatted + ' via UPIPay',
            text: p.tn + ' - Pay \u20B9' + formatted + ' to ' + p.pa,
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

    // ── Share (Pay View) ──
    if (payShareBtn) {
        payShareBtn.addEventListener('click', function () {
            if (currentPayParams) {
                sharePaymentPage(currentPayParams, window.location.href);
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
