# Account access and licensing

- Public marketing lives at `/`, `/uygulamalar` and `/on-kayit`; the existing dashboard stays at `/ozet`. Why: visitors see the product without exposing tenant data.
- Pre-registration has no anonymous table access; a validated, rate-limited server action submits it, and platform-admin approval uses deterministic auth ids plus a row-locked atomic provisioning RPC. Why: retries never create duplicate companies or leak credentials.
- LicenseEditor is shared by approval and license editing; feature checks are mirrored in page guards, permission helpers and posting triggers. Why: modular sales must not be UI-only restrictions.
- Account opening uses native auth recovery mail and `/sifre-belirle`, with no plaintext password storage or email. Production SITE_URL supplies the allowed redirect origin. Why: production SMTP and managed auth mail remain compatible.
