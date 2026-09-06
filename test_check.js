const assert = require('assert');

// ── Minimal extract of pure logic for verification ──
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

function upiLink(pa, am, tn) {
    var cleanPa = String(pa || '').trim();
    try { cleanPa = decodeURIComponent(cleanPa); } catch (_) {}
    cleanPa = cleanPa.replace(/%40/gi, '@');

    var name = cleanPa.split('@')[0] || '';
    var parts = [
        'pa=' + cleanPa,
        'pn=' + encodeURIComponent(name),
        'am=' + encodeURIComponent(am),
        'tn=' + encodeURIComponent(tn),
        'cu=INR'
    ];
    return 'upi://pay?' + parts.join('&');
}

function fmt(n) {
    return n.toLocaleString('en-IN', {
        minimumFractionDigits: n % 1 ? 2 : 0,
        maximumFractionDigits: 2
    });
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function generateStandalonePaymentHtml(p) {
    var n = +p.am;
    var formattedAmt = fmt(n);
    var upi = upiLink(p.pa, p.am, p.tn);
    return '<!DOCTYPE html>\n<html><title>Pay ' + escapeHtml(formattedAmt) + '</title>' +
        '<p class="pay-remark">' + escapeHtml(p.tn) + '</p>' +
        '<span class="pay-amount">' + escapeHtml(formattedAmt) + '</span>' +
        '<span class="pay-to-id">' + escapeHtml(p.pa) + '</span>' +
        '<a href="' + upi.replace(/"/g, '&quot;') + '" class="btn-pay">Pay ' + escapeHtml(formattedAmt) + '</a>' +
        '</html>';
}

// 1. parseParams tests
assert.deepStrictEqual(parseParams('pa=test%40oksbi&am=500&tn=Chai'), {
    pa: 'test@oksbi',
    am: '500',
    tn: 'Chai'
});
// Double encoded case:
assert.deepStrictEqual(parseParams('pa=test%2540oksbi&am=500&tn=Chai'), {
    pa: 'test@oksbi',
    am: '500',
    tn: 'Chai'
});
assert.strictEqual(parseParams('pa=invalid&am=500'), null, 'Missing @ in pa should return null');
assert.strictEqual(parseParams('pa=test@oksbi&am=-50'), null, 'Negative amount should return null');
assert.strictEqual(parseParams('pa=test@oksbi&am=abc'), null, 'Non-numeric amount should return null');

// Default remark
assert.strictEqual(parseParams('pa=test@oksbi&am=250').tn, 'Payment');

// 2. upiLink tests - MUST have literal @ and NEVER %40
var link = upiLink('9450032563@upi', '1', 'Payment');
assert.strictEqual(link, 'upi://pay?pa=9450032563@upi&pn=9450032563&am=1&tn=Payment&cu=INR');
assert(!link.includes('%40'), 'UPI link MUST NOT contain %40 in payee VPA');

// If someone passes %40 to upiLink, it should sanitize to @
var sanitizedLink = upiLink('9450032563%40upi', '1', 'Payment');
assert.strictEqual(sanitizedLink, 'upi://pay?pa=9450032563@upi&pn=9450032563&am=1&tn=Payment&cu=INR');

// 3. Indian number formatting
assert.strictEqual(fmt(500), '500');
assert.strictEqual(fmt(1500.5), '1,500.50');
assert.strictEqual(fmt(100000), '1,00,000');

// 4. escapeHtml tests
assert.strictEqual(escapeHtml('<script>alert("xss")</script>'), '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');

// 5. generateStandalonePaymentHtml tests
var html = generateStandalonePaymentHtml({ pa: 'user@okhdfcbank', am: '750', tn: 'Dinner <bill>' });
assert(html.includes('user@okhdfcbank'));
assert(html.includes('Dinner &lt;bill&gt;'));
assert(html.includes('upi://pay?pa=user@okhdfcbank'));
assert(!html.includes('user%40okhdfcbank'));
assert(html.includes('750'));

console.log('All tests passed successfully.');
