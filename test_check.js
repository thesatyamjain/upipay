const assert = require('assert');

// ── Minimal extract of pure logic for verification ──
function parseParams(qs) {
    var sp = new URLSearchParams(qs);
    var pa = (sp.get('pa') || '').trim();
    var pn = (sp.get('pn') || '').trim();
    var am = (sp.get('am') || '').trim();
    var tn = (sp.get('tn') || '').trim();

    try { pa = decodeURIComponent(pa); } catch (_) {}
    if (pa.indexOf('%40') !== -1) {
        pa = pa.replace(/%40/gi, '@');
    }

    if (!pa || pa.indexOf('@') === -1 || !am || isNaN(+am) || +am <= 0) return null;
    return { pa: pa, pn: pn, am: am, tn: tn || 'Payment' };
}

function upiLink(pa, am, tn, pn) {
    var cleanPa = String(pa || '').trim();
    try { cleanPa = decodeURIComponent(cleanPa); } catch (_) {}
    cleanPa = cleanPa.replace(/%40/gi, '@');

    var name = (pn && String(pn).trim()) || cleanPa.split('@')[0] || '';
    var parts = [
        'pa=' + cleanPa,
        'pn=' + encodeURIComponent(name),
        'am=' + encodeURIComponent(am),
        'cu=INR'
    ];

    if (tn && tn.trim()) {
        parts.push('tn=' + encodeURIComponent(tn.trim()));
    }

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

// 1. parseParams tests
assert.deepStrictEqual(parseParams('pa=test%40oksbi&pn=Rahul%20Sharma&am=500&tn=Chai'), {
    pa: 'test@oksbi',
    pn: 'Rahul Sharma',
    am: '500',
    tn: 'Chai'
});
// Double encoded case:
assert.deepStrictEqual(parseParams('pa=test%2540oksbi&am=500&tn=Chai'), {
    pa: 'test@oksbi',
    pn: '',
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
assert.strictEqual(link, 'upi://pay?pa=9450032563@upi&pn=9450032563&am=1&cu=INR&tn=Payment');
assert(!link.includes('%40'), 'UPI link MUST NOT contain %40 in payee VPA');

// Custom Payee Name in upiLink:
var linkWithName = upiLink('user@oksbi', '500', 'Freelance Work', 'Rahul Sharma');
assert.strictEqual(linkWithName, 'upi://pay?pa=user@oksbi&pn=Rahul%20Sharma&am=500&cu=INR&tn=Freelance%20Work');

// If someone passes %40 to upiLink, it should sanitize to @
var sanitizedLink = upiLink('9450032563%40upi', '1', 'Payment');
assert.strictEqual(sanitizedLink, 'upi://pay?pa=9450032563@upi&pn=9450032563&am=1&cu=INR&tn=Payment');

// 3. Indian number formatting
assert.strictEqual(fmt(500), '500');
assert.strictEqual(fmt(1500.5), '1,500.50');
assert.strictEqual(fmt(100000), '1,00,000');

// 4. escapeHtml tests
assert.strictEqual(escapeHtml('<script>alert("xss")</script>'), '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');

// 5. Share data - must not duplicate URL in text field
function buildShareData(p, url) {
    var n = +p.am;
    var formatted = fmt(n);
    return {
        title: 'Pay \u20B9' + formatted + ' via UPIPay',
        text: p.tn + ' - Pay \u20B9' + formatted + ' to ' + p.pa,
        url: url
    };
}
var sampleUrl = 'https://example.com/#pay?pa=test@upi&am=100';
var shareObj = buildShareData({ pa: 'test@upi', am: '100', tn: 'Coffee' }, sampleUrl);
assert.strictEqual(shareObj.url, sampleUrl);
assert(!shareObj.text.includes(sampleUrl), 'share text MUST NOT contain url (avoids duplicate links in WhatsApp/OS share intent)');

// 6. Cross-validate DOM IDs between index.html and app.js
const fs = require('fs');
const htmlContent = fs.readFileSync('index.html', 'utf8');
const appJsContent = fs.readFileSync('app.js', 'utf8');

const idRegex = /\$\('([^']+)'\)/g;
let match;
const idsInAppJs = [];
while ((match = idRegex.exec(appJsContent)) !== null) {
    idsInAppJs.push(match[1]);
}

const uniqueIds = Array.from(new Set(idsInAppJs));
uniqueIds.forEach(function (id) {
    assert(
        htmlContent.includes('id="' + id + '"'),
        'ID "' + id + '" referenced in app.js must exist in index.html'
    );
});

console.log('All tests passed successfully (including DOM cross-checks).');
