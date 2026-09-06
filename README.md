# UPIPay

A lightweight, zero-backend static web application for creating and fulfilling Unified Payments Interface (UPI) payment links and QR codes.

UPIPay runs entirely in the browser. It requires no servers, databases, third-party link shorteners, or tracking scripts. All payment parameters are encoded directly in the URL hash, ensuring complete privacy, zero downtime risk, and immediate offline availability.

---

## Features

- **Zero-Backend Architecture**: 100% client-side execution. No user data, payment amounts, or VPAs are ever logged or transmitted to an external server.
- **Ultra-Compact URL Hash**: Generates short, human-readable URLs using positional hashing (`#p/[amount]/[vpa]/[remark]/[name]`), keeping links as short as 20–28 characters without third-party redirection services.
- **NPCI Specification Compliance**: Generates strict `upi://pay` deep links formatted according to NPCI standards (literal `@` in payee handle, ISO-4217 `cu=INR`, and two-decimal numeric amounts).
- **Adaptive Payment Fulfillment**:
  - **Mobile**: Direct 1-tap deep link opening the payer's default UPI application (PhonePe, Google Pay, Paytm, BHIM, Cred, etc.).
  - **Desktop**: Real-time vector-sharp QR code rendering for desktop-to-mobile scanning.
- **Categorized Bank & App Handles**: Pre-configured handles divided by application ecosystem (Google Pay, PhonePe, Paytm, BHIM, Amazon Pay, Major Banks, Fintech Apps) with automatic handle pasting and splitting.
- **Payee Name Support**: Optional custom name or business title displayed prominently on the checkout card and passed into the UPI payment intent.
- **Local Profile Persistence**: Saves merchant/creator credentials in `localStorage` for returning visits, with one-click profile clearing.

---

## URL Specification

UPIPay supports two client-side URL hash formats:

### 1. Compact Positional Format (Default)

```text
https://<domain>/#p/<amount>/<vpa>/<remark>/<name>
```

| Parameter | Required | Description | Example |
| :--- | :--- | :--- | :--- |
| `amount` | Yes | Numeric amount in INR | `500` or `1500.50` |
| `vpa` | Yes | Payee UPI ID / VPA | `9450032563@upi` |
| `remark` | Optional | Transaction note / payment purpose | `DesignServices` |
| `name` | Optional | Payee or business display name | `Rahul%20Sharma` |

**Examples:**
- Minimal: `https://domain.com/#p/100/9450032563@upi`
- With Remark: `https://domain.com/#p/250/user@oksbi/Coffee`
- Full: `https://domain.com/#p/1500/store@icici/Order%2042/Merchant%20Store`

### 2. Standard Query Parameter Format (Backward-Compatible)

```text
https://<domain>/#pay?pa=<vpa>&am=<amount>&tn=<remark>&pn=<name>
```

---

## Project Structure

```text
upipay/
├── index.html              # Core application layout and semantic containers
├── style.css               # Design system, typography, and responsive rules
├── app.js                  # Routing, state handling, QR rendering, and event listeners
├── test_check.js           # Automated test suite and DOM cross-validation
├── LICENSE                 # MIT License
├── README.md               # Project documentation
├── .gitignore              # Git ignore configuration
└── .github/
    └── workflows/
        └── ci.yml          # GitHub Actions CI workflow
```

---

## Local Development

Because UPIPay uses vanilla web technologies without build steps or compilers, you can run it using any static file server:

### Using Python:
```bash
python -m http.server 8000
```

### Using Node.js:
```bash
npx serve .
```

Navigate to `http://localhost:8000` in your web browser.

---

## Running Tests

UPIPay includes an automated verification script that tests:
- Positional compact hash encoding and decoding.
- Legacy query string parameter parsing.
- NPCI literal `@` compliance in `upi://pay` URIs.
- Indian currency comma formatting (`1,00,000.00`).
- Cross-validation between DOM element IDs in `index.html` and JavaScript bindings in `app.js`.

Execute the test suite with Node.js:

```bash
node test_check.js
```

---

## Deployment

UPIPay can be deployed to any static site hosting provider:

- **GitHub Pages**: Set the repository source to the root branch (`main`).
- **Cloudflare Pages / Vercel / Netlify**: Deploy directly with root directory `./` and no build command.

---

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for full details.
