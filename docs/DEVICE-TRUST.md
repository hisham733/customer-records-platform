# Device Trust: Installing the Local Root Certificate

The server uses a locally issued certificate authority. Each device must trust its root certificate
before the browser will treat the site as secure and allow camera access.

## 1. Export the root certificate (on the server)

```
.\scripts\export-ca.ps1
```

This writes `D:\CustomerRecords\caddy-root.crt`. Send it to the device over a trusted channel (USB,
internal file share). Never send the root private key.

## 2. Record the fingerprint

`export-ca.ps1 -Install` prints the certificate fingerprint. Record it in
`docs/RUNBOOK.md` section 12 and compare it on each device before trusting.

## 3. Windows devices

Open an elevated Command Prompt:

```
certutil -addstore -f "ROOT" D:\CustomerRecords\caddy-root.crt
```

Verify in `certlm.msc` under Trusted Root Certification Authorities. Chrome and Edge use the Windows
store. Firefox may keep its own store: import the file under Settings → Privacy & Security →
Certificates → View Certificates → Authorities → Import.

## 4. Android devices

Settings → Security → Encryption & credentials → Install a certificate → CA certificate → install
`caddy-root.crt`. Android shows a warning that a third party could monitor traffic; that is expected
for a private CA.

Chrome on Android uses the system store. Firefox for Android does not; install the certificate in
Firefox's own settings if that browser is used.

## 5. iOS / iPadOS devices

1. Transfer `caddy-root.crt` to the device and open it.
2. Settings → Profile Downloaded → Install.
3. Settings → General → About → Certificate Trust Settings → enable full trust for the certificate.

## 6. Verify

Open `https://<SITE_ADDRESS>/`. There must be no security warning. If there is, do not use the camera
until trust is fixed: an insecure origin will not grant camera access.

## 7. Removing trust

Windows: `certutil -delstore "ROOT" <serial-or-subject>` or remove it in `certlm.msc`.
Android/iOS: remove the certificate under the same security screens used to install it.
