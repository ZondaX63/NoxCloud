# NoxCloud — Bağımsız Production Kurulumu (Oracle Cloud)

Lovable Cloud geliştirme ortamı olarak kalır. Bu yığın kendi PostgreSQL, Auth (GoTrue), REST (PostgREST) ve Storage servisleriyle Lovable'a bağımlı olmadan çalışır.

## Yapı
| Servis | Konteyner | Yerel port (yalnızca 127.0.0.1) |
|---|---|---|
| Web | noxcloud_app | 3100 |
| Auth | noxcloud_auth | 9910 |
| REST | noxcloud_rest | 3110 |
| Storage | noxcloud_storage | 5010 |
| PostgreSQL | noxcloud_db | dışarı kapalı |

Kalıcı veri: `noxcloud_pgdata` (veritabanı) ve `noxcloud_storage` (ürün görselleri) named volume'leri.

## 1. Tek seferlik hazırlık
1. Eski test konteynerini durdur (volume içermez): `docker compose -f docker-compose.yml down`
2. Sırları üret: `cp .env.production.example .env.production && ./deploy/generate-keys.sh` → çıkan değerleri `.env.production` içindeki boş alanlara yapıştır. `chmod 600 .env.production`
3. SMTP ve Google bilgilerini doldur (aşağıda).
4. Caddyfile'a **yalnızca** şu bloğu ekle (NoxStock/GhostPower bloklarına dokunma), sonra `sudo systemctl reload caddy` (veya Caddy konteynerinde `caddy reload`):
```caddy
noxcloudapp.duckdns.org {
    handle_path /auth/v1/* {
        reverse_proxy 127.0.0.1:9910
    }
    handle_path /rest/v1/* {
        reverse_proxy 127.0.0.1:3110
    }
    handle_path /storage/v1/* {
        reverse_proxy 127.0.0.1:5010
    }
    handle {
        reverse_proxy 127.0.0.1:3100
    }
}
```
> Caddy Docker içinde çalışıyorsa `127.0.0.1` yerine `host.docker.internal` (extra_hosts: host-gateway) kullan.
5. İlk başlatma: `./deploy/deploy.sh` — boş veritabanını otomatik kurar.
6. İlk kullanıcıyı uygulamadan kaydet, sonra platform yöneticisi yap:
```bash
docker exec -it noxcloud_db psql -U supabase_admin -c "INSERT INTO public.user_roles(user_id, role) SELECT id,'platform_admin' FROM auth.users WHERE email='SENIN@MAILIN' ON CONFLICT DO NOTHING;"
```

## 2. Manuel ayarlar
- **DNS:** `noxcloudapp.duckdns.org` → sunucu IP (DuckDNS). Oracle VCN'de yalnızca 80/443 açık olsun.
- **SMTP:** `SMTP_HOST/PORT/USER/PASS/ADMIN_EMAIL` (ör. Gmail uygulama şifresi, Brevo, Resend SMTP). Test için geçici `MAILER_AUTOCONFIRM=true`.
- **Google OAuth:** Google Cloud Console → OAuth Client (Web). Authorized JavaScript origin: `https://noxcloudapp.duckdns.org`; Redirect URI: `https://noxcloudapp.duckdns.org/auth/v1/callback`. `GOOGLE_ENABLED=true`, Client ID/Secret'ı gir.
- **Döviz kuru otomatiği (opsiyonel):** crontab: `0 16 * * 1-5 curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://noxcloudapp.duckdns.org/api/public/jobs/fx-rates`
- **GitHub Secrets** (repo → Settings → Environments → production): `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_PORT` (ops.), `DEPLOY_PATH` (sunucudaki repo klasörü).

## 3. Güncelleme
- Otomatik: `main`'e push → testler + build → geçerse SSH ile `./deploy/deploy.sh`.
- Elle: `./deploy/deploy.sh` (yalnızca uygulama + yeni migration'lar). Servis imajlarını da yenilemek için `./deploy/deploy.sh --services`.
- Script sağlık kontrolü yapar; başarısızsa otomatik olarak `noxcloud-app:previous` imajına döner.

## 4. Elle geri dönüş
```bash
docker tag noxcloud-app:previous noxcloud-app:latest
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --no-deps app
```

## 5. Yedek
```bash
docker exec noxcloud_db pg_dump -U supabase_admin -Fc postgres > noxcloud_$(date +%F).dump
```

## YASAK komutlar
`docker compose down -v`, `docker volume prune`, `docker volume rm noxcloud_pgdata`, `init_schema.sql`'i dolu veritabanında elle çalıştırmak, `DROP/TRUNCATE` içeren migration.

## Şema
- `deploy/db/init_schema.sql`: `deploy/build-schema.sh` ile `drizzle/migrations`'tan üretilir (geliştirme verisi işlemleri 0012/0014 hariç). Yalnızca boş veritabanında bir kez uygulanır.
- Sonraki şema değişiklikleri: `deploy/migrations/NNNN_ad.sql` (bkz. oradaki README).
