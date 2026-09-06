(function () {
    'use strict';

    // ── Element Selectors ──
    var $ = function (id) { return document.getElementById(id); };

    var views = {
        create: $('view-create'),
        pay: $('view-pay'),
        error: $('view-error')
    };

    var form             = $('create-form');
    var upiIdInput       = $('upi-id');
    var bankSelect       = $('upi-bank');
    var customBankInput  = $('upi-custom-bank');
    var customSelectWrap = $('custom-select-wrap');
    var customSelectTrigger = $('custom-select-trigger');
    var selectedBankLabel = $('selected-bank-label');
    var customSelectMenu = $('custom-select-menu');
    var payeeNameInput   = $('payee-name');
    var amountInput      = $('amount');
    var remarkInput      = $('remark');
    var clearProfileBtn  = $('btn-clear-profile');
    var amountChips      = document.querySelectorAll('.chip');

    var resultSection    = $('result');
    var resultLinkInput  = $('result-link');
    var copyBtn          = $('btn-copy');
    var shareBtn         = $('btn-share');
    var newBtn           = $('btn-new');

    var payRemark        = $('pay-remark');
    var payAmount        = $('pay-amount');
    var payToNameRow     = $('pay-to-name-row');
    var payToName        = $('pay-to-name');
    var payToId          = $('pay-to-id');
    var payBtn           = $('pay-btn');
    var payBtnAmount     = $('pay-btn-amount');
    var payQrContainer   = $('pay-qr');
    var copyVpaBtn       = $('btn-copy-vpa');
    var copyVpaText      = $('copy-vpa-text');
    var payShareBtn      = $('btn-pay-share');
    var toastEl          = $('toast');

    var currentPayParams = null;
    var currentCreatedParams = null;
    var currentCompactUrl = '';
    var STORAGE_KEY = 'upipay_profile';
    var toastTimer = null;

    // ── Routing ──
    function route() {
        var hash = window.location.hash || '';
        hideAllViews();

        if (hash.indexOf('#pay?') === 0 || hash.indexOf('#p?') === 0 || hash.indexOf('#p/') === 0 || hash.indexOf('#pay/') === 0) {
            var params = parseParams(hash);
            if (params) {
                renderPayView(params);
                showView('pay');
            } else {
                showView('error');
            }
        } else {
            showView('create');
        }
    }

    function showView(name) {
        if (views[name]) views[name].hidden = false;
    }

    function hideAllViews() {
        Object.keys(views).forEach(function (k) {
            if (views[k]) views[k].hidden = true;
        });
    }

    window.addEventListener('hashchange', route);

    // ── Parameter Parsing & URL Building ──
    function parseParams(input) {
        if (!input) return null;
        var raw = String(input).trim().replace(/^#/, '');

        // 1. Positional compact format: p/... or pay/...
        if (raw.indexOf('p/') === 0 || raw.indexOf('pay/') === 0) {
            var prefix = raw.indexOf('p/') === 0 ? 'p/' : 'pay/';
            var segments = raw.slice(prefix.length).split('/');
            var am = (segments[0] || '').trim();
            var pa = (segments[1] || '').trim();
            var tn = segments[2] ? decodeURIComponent(segments[2].trim()) : 'Payment';
            var pn = segments[3] ? decodeURIComponent(segments[3].trim()) : '';

            try { pa = decodeURIComponent(pa); } catch (_) {}
            pa = pa.replace(/%40/gi, '@');

            var amountNum = parseFloat(am);
            if (!pa || pa.indexOf('@') === -1 || isNaN(amountNum) || amountNum <= 0) {
                return null;
            }
            return {
                pa: pa,
                pn: pn,
                am: am,
                tn: tn || 'Payment'
            };
        }

        // 2. Standard Query String format: pay?... or p?... or ?...
        var qs = raw;
        if (qs.indexOf('pay?') === 0) qs = qs.slice(4);
        if (qs.indexOf('p?') === 0) qs = qs.slice(2);
        if (qs.indexOf('?') === 0) qs = qs.slice(1);

        var sp = new URLSearchParams(qs);
        var pa = (sp.get('pa') || '').trim();
        var pn = (sp.get('pn') || '').trim();
        var am = (sp.get('am') || '').trim();
        var tn = (sp.get('tn') || '').trim();

        try { pa = decodeURIComponent(pa); } catch (_) {}
        pa = pa.replace(/%40/gi, '@');

        var amountNum = parseFloat(am);
        if (!pa || pa.indexOf('@') === -1 || isNaN(amountNum) || amountNum <= 0) {
            return null;
        }

        return {
            pa: pa,
            pn: pn,
            am: am,
            tn: tn || 'Payment'
        };
    }

    function getBaseUrl() {
        var href = window.location.href.split('#')[0];
        if (window.location.protocol.indexOf('http') === 0 && href.endsWith('/index.html')) {
            return href.slice(0, -10);
        }
        return href;
    }

    function buildCompactHash(params) {
        var cleanAm = String(params.am || '').trim();
        var cleanPa = String(params.pa || '').trim();
        var tn = (params.tn || '').trim();
        var pn = (params.pn || '').trim();

        var parts = ['#p', cleanAm, cleanPa];
        if (pn) {
            parts.push(encodeURIComponent(tn || 'Payment'));
            parts.push(encodeURIComponent(pn));
        } else if (tn && tn.toLowerCase() !== 'payment') {
            parts.push(encodeURIComponent(tn));
        }

        return parts.join('/');
    }

    function buildUpiParamString(p) {
        if (!p) return '';
        var cleanPa = String(p.pa || '').trim();
        try { cleanPa = decodeURIComponent(cleanPa); } catch (_) {}
        cleanPa = cleanPa.replace(/%40/gi, '@');

        // Only supply payee name (pn) if it contains non-numeric characters (actual name).
        // If pn is pure digits (e.g. mobile number 9450032563), omit it so bank/NPCI auto-resolves verified account holder's name.
        var rawPn = (p.pn && String(p.pn).trim()) || '';
        var isNumericOnly = /^\d+$/.test(rawPn);
        var hasValidName = rawPn.length > 0 && !isNumericOnly;

        var num = parseFloat(p.am);
        var cleanAm = !isNaN(num) && num > 0 ? num.toFixed(2) : String(p.am || '');

        var parts = [
            'pa=' + cleanPa
        ];

        if (hasValidName) {
            parts.push('pn=' + encodeURIComponent(rawPn));
        }

        parts.push('am=' + cleanAm);
        parts.push('cu=INR');

        if (p.tn && String(p.tn).trim()) {
            parts.push('tn=' + encodeURIComponent(String(p.tn).trim()));
        }

        return parts.join('&');
    }

    function upiLink(pa, am, tn, pn) {
        var paramStr = buildUpiParamString({ pa: pa, am: am, tn: tn, pn: pn });
        return 'upi://pay?' + paramStr;
    }

    // Indian Number Formatting
    function formatCurrency(n) {
        return n.toLocaleString('en-IN', {
            minimumFractionDigits: n % 1 ? 2 : 2,
            maximumFractionDigits: 2
        });
    }

    function formatShortCurrency(n) {
        return n.toLocaleString('en-IN', {
            minimumFractionDigits: n % 1 ? 2 : 0,
            maximumFractionDigits: 2
        });
    }

    function getDeviceUpiUrls(paramStr) {
        var isAndroid = /Android/i.test(navigator.userAgent);
        var isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);

        if (isAndroid) {
            return {
                any: 'intent://pay?' + paramStr + '#Intent;scheme=upi;end;',
                gpay: 'intent://pay?' + paramStr + '#Intent;scheme=upi;package=com.google.android.apps.nbu.paisa.user;end;',
                phonepe: 'intent://pay?' + paramStr + '#Intent;scheme=upi;package=com.phonepe.app;end;',
                paytm: 'intent://pay?' + paramStr + '#Intent;scheme=upi;package=net.one97.paytm;end;',
                bhim: 'intent://pay?' + paramStr + '#Intent;scheme=upi;package=in.org.npci.upiapp;end;'
            };
        } else if (isIOS) {
            return {
                any: 'upi://pay?' + paramStr,
                gpay: 'tez://upi/pay?' + paramStr,
                phonepe: 'phonepe://pay?' + paramStr,
                paytm: 'paytmmp://pay?' + paramStr,
                bhim: 'upi://pay?' + paramStr
            };
        } else {
            return {
                any: 'upi://pay?' + paramStr,
                gpay: 'upi://pay?' + paramStr,
                phonepe: 'upi://pay?' + paramStr,
                paytm: 'upi://pay?' + paramStr,
                bhim: 'upi://pay?' + paramStr
            };
        }
    }

    // ── Render Pay View ──
    function renderPayView(p) {
        currentPayParams = p;
        var num = parseFloat(p.am);

        payRemark.textContent    = p.tn;
        payAmount.textContent    = formatCurrency(num);
        payBtnAmount.textContent = formatShortCurrency(num);
        payToId.textContent      = p.pa;

        if (p.pn && p.pn.trim()) {
            payToName.textContent = p.pn.trim();
            payToNameRow.hidden = false;
        } else {
            payToName.textContent = '';
            payToNameRow.hidden = true;
        }

        var noteVpa = $('note-vpa');
        if (noteVpa) noteVpa.textContent = p.pa;

        var paramStr = buildUpiParamString(p);
        var urls = getDeviceUpiUrls(paramStr);

        if (payBtn) payBtn.href = urls.any;
        var btnPhonepe = $('app-btn-phonepe');
        var btnGpay    = $('app-btn-gpay');
        var btnPaytm   = $('app-btn-paytm');
        var btnBhim    = $('app-btn-bhim');

        if (btnPhonepe) btnPhonepe.href = urls.phonepe;
        if (btnGpay)    btnGpay.href    = urls.gpay;
        if (btnPaytm)   btnPaytm.href   = urls.paytm;
        if (btnBhim)    btnBhim.href    = urls.bhim;

        var qrLink = 'upi://pay?' + paramStr;
        renderQrCode(payQrContainer, qrLink, 220);
    }

    // QR Code Generator with Canvas Rendering
    function renderQrCode(container, data, size) {
        if (!container) return;
        container.innerHTML = '';

        try {
            if (typeof qrcode === 'undefined') {
                container.textContent = 'QR Code Generator unavailable';
                return;
            }

            var qr = qrcode(0, 'M');
            qr.addData(data);
            qr.make();

            var count = qr.getModuleCount();
            var cell = Math.floor(size / count);
            var actual = cell * count;

            var canvas = document.createElement('canvas');
            canvas.width = actual;
            canvas.height = actual;
            canvas.setAttribute('aria-label', 'UPI Payment QR Code');

            var ctx = canvas.getContext('2d');
            for (var r = 0; r < count; r++) {
                for (var c = 0; c < count; c++) {
                    ctx.fillStyle = qr.isDark(r, c) ? '#0F172A' : '#FFFFFF';
                    ctx.fillRect(c * cell, r * cell, cell, cell);
                }
            }

            container.appendChild(canvas);
        } catch (_) {
            container.textContent = 'Failed to generate QR code';
        }
    }

    // ── Profile Storage (LocalStorage) ──
    function loadProfile() {
        try {
            var raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                if (clearProfileBtn) clearProfileBtn.hidden = true;
                return false;
            }

            var p = JSON.parse(raw);
            if (p && p.username) {
                upiIdInput.value = p.username;
                if (clearProfileBtn) clearProfileBtn.hidden = false;
            }

            if (p && p.name && payeeNameInput) {
                payeeNameInput.value = p.name;
            }

            if (p && p.bank) {
                bankSelect.value = p.bank;
                if (p.bank === 'other' && p.customBank) {
                    customBankInput.value = p.customBank;
                    customBankInput.hidden = false;
                } else {
                    customBankInput.hidden = true;
                }
                updateCustomSelectUI();
            }
            return !!(p && p.username);
        } catch (_) {
            return false;
        }
    }

    function saveProfile(username, bank, customBank, name) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                username: username,
                bank: bank,
                customBank: customBank || '',
                name: name || ''
            }));
            if (clearProfileBtn) clearProfileBtn.hidden = false;
        } catch (_) {}
    }

    if (clearProfileBtn) {
        clearProfileBtn.addEventListener('click', function () {
            try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
            upiIdInput.value = '';
            if (payeeNameInput) payeeNameInput.value = '';
            bankSelect.selectedIndex = 0;
            customBankInput.value = '';
            customBankInput.hidden = true;
            clearProfileBtn.hidden = true;
            clearError('upi-id');
            clearError('payee-name');
            updateCustomSelectUI();
            upiIdInput.focus();
            showToast('Saved profile cleared');
        });
    }

    // Handle Provider Selector
    bankSelect.addEventListener('change', function () {
        var isOther = this.value === 'other';
        customBankInput.hidden = !isOther;
        if (isOther) customBankInput.focus();
        clearError('upi-id');
        updateCustomSelectUI();
    });

    // ── Custom Dropdown Component ──
    function initCustomSelect() {
        if (!customSelectMenu || !bankSelect) return;
        customSelectMenu.innerHTML = '';

        var optgroups = bankSelect.querySelectorAll('optgroup');
        optgroups.forEach(function (group) {
            var groupHeader = document.createElement('div');
            groupHeader.className = 'menu-group-label';
            groupHeader.textContent = group.label;
            customSelectMenu.appendChild(groupHeader);

            var options = group.querySelectorAll('option');
            options.forEach(function (opt) {
                var item = document.createElement('div');
                item.className = 'menu-item';
                item.setAttribute('role', 'option');
                item.dataset.value = opt.value;

                var text = opt.textContent.trim();
                var handle = opt.value;
                var tag = '';

                var match = text.match(/\(([^)]+)\)/);
                if (match) {
                    tag = match[1];
                } else if (opt.value === 'other') {
                    handle = 'Other handle...';
                    tag = 'Custom';
                }

                item.innerHTML = 
                    '<div class="menu-item-info">' +
                        '<span class="menu-item-handle">' + escapeText(handle) + '</span>' +
                        (tag ? '<span class="menu-item-tag">' + escapeText(tag) + '</span>' : '') +
                    '</div>' +
                    '<svg class="menu-item-check" viewBox="0 0 256 256" width="14" height="14" fill="currentColor" aria-hidden="true" style="display:none;">' +
                        '<path d="M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z"/>' +
                    '</svg>';

                item.addEventListener('click', function () {
                    bankSelect.value = this.dataset.value;
                    updateCustomSelectUI();
                    bankSelect.dispatchEvent(new Event('change'));
                    closeCustomMenu();
                });

                customSelectMenu.appendChild(item);
            });
        });

        if (customSelectTrigger) {
            customSelectTrigger.addEventListener('click', function (e) {
                e.stopPropagation();
                var willOpen = customSelectMenu.hidden;
                if (willOpen) {
                    openCustomMenu();
                } else {
                    closeCustomMenu();
                }
            });
        }

        document.addEventListener('click', function (e) {
            if (customSelectWrap && !customSelectWrap.contains(e.target)) {
                closeCustomMenu();
            }
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                closeCustomMenu();
            }
        });

        updateCustomSelectUI();
    }

    function openCustomMenu() {
        if (!customSelectMenu || !customSelectTrigger) return;
        customSelectMenu.hidden = false;
        customSelectTrigger.setAttribute('aria-expanded', 'true');
        var selectedItem = customSelectMenu.querySelector('.menu-item.selected');
        if (selectedItem) {
            selectedItem.scrollIntoView({ block: 'nearest' });
        }
    }

    function closeCustomMenu() {
        if (!customSelectMenu || !customSelectTrigger) return;
        customSelectMenu.hidden = true;
        customSelectTrigger.setAttribute('aria-expanded', 'false');
    }

    function updateCustomSelectUI() {
        if (!bankSelect || !selectedBankLabel) return;
        var selectedOpt = bankSelect.options[bankSelect.selectedIndex];
        if (selectedOpt) {
            selectedBankLabel.textContent = selectedOpt.textContent;
        }

        if (customSelectMenu) {
            var items = customSelectMenu.querySelectorAll('.menu-item');
            items.forEach(function (item) {
                var isSelected = item.dataset.value === bankSelect.value;
                item.classList.toggle('selected', isSelected);
                var check = item.querySelector('.menu-item-check');
                if (check) check.style.display = isSelected ? 'block' : 'none';
            });
        }
    }

    function escapeText(str) {
        return String(str || '').replace(/[&<>"']/g, function (m) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
        });
    }

    // ── Smart Auto-Split for Pasted UPI IDs ──
    upiIdInput.addEventListener('input', function () {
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
                        customBankInput.hidden = true;
                        found = true;
                        break;
                    }
                }
                if (!found) {
                    bankSelect.value = 'other';
                    customBankInput.hidden = false;
                    customBankInput.value = handle;
                }
                updateCustomSelectUI();
            }
        }
        clearError('upi-id');
    });

    // ── Quick Amount Chips ──
    amountChips.forEach(function (chip) {
        chip.addEventListener('click', function () {
            var val = this.dataset.amount;
            amountInput.value = val;
            updateActiveChip(val);
            clearError('amount');
        });
    });

    amountInput.addEventListener('input', function () {
        updateActiveChip(this.value);
        clearError('amount');
    });

    function updateActiveChip(val) {
        amountChips.forEach(function (chip) {
            if (chip.dataset.amount === String(val)) {
                chip.classList.add('active');
            } else {
                chip.classList.remove('active');
            }
        });
    }

    remarkInput.addEventListener('input', function () {
        clearError('remark');
    });

    if (payeeNameInput) {
        payeeNameInput.addEventListener('input', function () {
            clearError('payee-name');
        });
    }

    // ── Form Validation & Generation ──
    form.addEventListener('submit', function (e) {
        e.preventDefault();

        var username   = upiIdInput.value.trim();
        var payeeName  = payeeNameInput ? payeeNameInput.value.trim() : '';
        var bank       = bankSelect.value;
        var customBank = customBankInput.value.trim().toLowerCase();
        var amount     = amountInput.value.trim();
        var remark     = remarkInput.value.trim();

        var isValid = true;

        // UPI ID validation
        if (!username) {
            showError('upi-id', 'Enter your UPI username');
            isValid = false;
        } else if (!/^[a-zA-Z0-9.\-_]{2,50}$/.test(username)) {
            showError('upi-id', 'Only letters, numbers, dots, and hyphens allowed');
            isValid = false;
        } else if (bank === 'other') {
            if (!customBank) {
                showError('upi-id', 'Enter bank handle (e.g. oksbi)');
                isValid = false;
            } else if (!/^[a-zA-Z0-9]{2,30}$/.test(customBank)) {
                showError('upi-id', 'Invalid bank handle format');
                isValid = false;
            } else {
                clearError('upi-id');
            }
        } else {
            clearError('upi-id');
        }

        // Payee Name validation (optional, format checked if provided)
        if (payeeName && !/^[a-zA-Z0-9\s.\-_&']{2,60}$/.test(payeeName)) {
            showError('payee-name', 'Name can only contain letters, numbers, spaces, and .-_&');
            isValid = false;
        } else {
            clearError('payee-name');
        }

        // Amount validation
        var amtNum = parseFloat(amount);
        if (!amount || isNaN(amtNum) || amtNum < 1 || amtNum > 100000) {
            showError('amount', 'Amount must be between \u20B91 and \u20B91,00,000');
            isValid = false;
        } else {
            clearError('amount');
        }

        // Remark validation
        if (!remark) {
            showError('remark', 'Enter a payment remark or description');
            isValid = false;
        } else {
            clearError('remark');
        }

        if (!isValid) return;

        // Determine handle and full VPA
        var handle = bank === 'other' ? customBank : bank;
        var fullUpiId = username + '@' + handle;

        // Persist profile
        saveProfile(username, bank, customBank, payeeName);

        // Construct shareable compact link
        currentCreatedParams = {
            pa: fullUpiId,
            pn: payeeName,
            am: amount,
            tn: remark
        };

        currentCompactUrl = getBaseUrl() + buildCompactHash(currentCreatedParams);

        resultLinkInput.value = currentCompactUrl;
        resultSection.hidden = false;
        resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    function showError(fieldId, message) {
        var el = $(fieldId);
        var target = fieldId === 'upi-id' ? el.closest('.upi-input-group') : (fieldId === 'amount' ? el.closest('.amount-input-group') : el);
        if (target) target.classList.add('invalid');

        var errEl = $(fieldId + '-error');
        if (errEl) errEl.textContent = message;
    }

    function clearError(fieldId) {
        var el = $(fieldId);
        var target = fieldId === 'upi-id' ? el.closest('.upi-input-group') : (fieldId === 'amount' ? el.closest('.amount-input-group') : el);
        if (target) target.classList.remove('invalid');

        var errEl = $(fieldId + '-error');
        if (errEl) errEl.textContent = '';
    }

    // ── Clipboard & Sharing ──
    function copyTextToClipboard(text, successMsg) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () {
                showToast(successMsg || 'Copied to clipboard');
            }).catch(function () {
                fallbackCopy(text, successMsg);
            });
        } else {
            fallbackCopy(text, successMsg);
        }
    }

    function fallbackCopy(text, successMsg) {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
            showToast(successMsg || 'Copied to clipboard');
        } catch (_) {}
        document.body.removeChild(ta);
    }

    function shareLink(params, url) {
        if (!params) return;
        var num = parseFloat(params.am);
        var formatted = formatCurrency(num);
        var payeeDisplay = (params.pn && params.pn.trim()) ? params.pn.trim() + ' (' + params.pa + ')' : params.pa;

        var shareData = {
            title: 'Pay \u20B9' + formatted + ' via UPIPay',
            text: params.tn + ' - Pay \u20B9' + formatted + ' to ' + payeeDisplay,
            url: url
        };

        if (navigator.share) {
            navigator.share(shareData).catch(function () {});
        } else {
            copyTextToClipboard(url, 'Payment link copied!');
        }
    }

    // Result Card Listeners
    copyBtn.addEventListener('click', function () {
        var link = resultLinkInput.value;
        copyTextToClipboard(link, 'Payment link copied!');

        var btn = this;
        var textEl = btn.querySelector('.copy-text');
        if (textEl) textEl.textContent = 'Copied!';
        btn.classList.add('copied');

        setTimeout(function () {
            if (textEl) textEl.textContent = 'Copy';
            btn.classList.remove('copied');
        }, 2000);
    });



    shareBtn.addEventListener('click', function () {
        if (currentCreatedParams) {
            shareLink(currentCreatedParams, resultLinkInput.value);
        } else {
            var link = resultLinkInput.value;
            if (navigator.share) {
                navigator.share({ title: 'Pay via UPIPay', url: link }).catch(function () {});
            } else {
                copyTextToClipboard(link, 'Link copied!');
            }
        }
    });

    newBtn.addEventListener('click', function () {
        amountInput.value = '';
        remarkInput.value = '';
        updateActiveChip('');
        clearError('amount');
        clearError('remark');
        currentCreatedParams = null;
        currentCompactUrl = '';
        resultSection.hidden = true;

        var hasSavedProfile = loadProfile();
        window.scrollTo({ top: 0, behavior: 'smooth' });

        if (hasSavedProfile) {
            amountInput.focus();
        } else {
            upiIdInput.focus();
        }
    });

    // Pay View Listeners
    if (copyVpaBtn) {
        copyVpaBtn.addEventListener('click', function () {
            if (currentPayParams && currentPayParams.pa) {
                copyTextToClipboard(currentPayParams.pa, 'UPI ID copied!');
                if (copyVpaText) copyVpaText.textContent = 'Copied!';
                copyVpaBtn.classList.add('copied');

                setTimeout(function () {
                    if (copyVpaText) copyVpaText.textContent = 'Copy';
                    copyVpaBtn.classList.remove('copied');
                }, 2000);
            }
        });
    }

    if (payShareBtn) {
        payShareBtn.addEventListener('click', function () {
            if (currentPayParams) {
                shareLink(currentPayParams, window.location.href);
            }
        });
    }

    // Desktop Click Interception (On mobile, native anchor tags trigger intents directly)
    function handleDesktopPayClick(e) {
        var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
        if (!isMobile) {
            e.preventDefault();
            showToast('\uD83D\uDCF1 Phone se neeche diya gaya QR code scan karein ya UPI ID copy karein');
            var qrSection = document.querySelector('.qr-section');
            if (qrSection) {
                qrSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }
    }

    if (payBtn) {
        payBtn.addEventListener('click', handleDesktopPayClick);
    }

    var quickAppBtns = document.querySelectorAll('.btn-app-quick');
    quickAppBtns.forEach(function (btn) {
        btn.addEventListener('click', handleDesktopPayClick);
    });

    // Toast Utility
    function showToast(msg) {
        if (!toastEl) return;
        toastEl.textContent = msg;
        toastEl.hidden = false;
        toastEl.classList.add('show');

        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            toastEl.classList.remove('show');
            setTimeout(function () { toastEl.hidden = true; }, 250);
        }, 2200);
    }

    // Initial Setup
    initCustomSelect();
    loadProfile();
    route();

})();
