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
1. Eski test konteyneri varsa durdur (volume içermez): `docker stop noxcloud && docker rm noxcloud`
2. Sırları üret: `./deploy/setup.sh` (.env.production dosyasını şifreler doldurulmuş olarak oluşturur; varsa dokunmaz). Sonra SITE_URL/SMTP alanlarını düzenle.
3. SMTP bilgilerini doldur (aşağıda).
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
6. Açık kayıt kapalıdır. İlk platform yöneticisi hesabını sunucuda yetkili kurulum yöneticisi hazırlamalıdır. Mevcut yönetici hesabı korunur. Yeni kurulum için `./deploy/bootstrap-admin.sh` komutunu kullanın; e-posta ve şifreyi ekrandan ister, şifreyi kaydetmez.

## 2. Manuel ayarlar
- **DNS:** `noxcloudapp.duckdns.org` → sunucu IP (DuckDNS). Oracle VCN'de yalnızca 80/443 açık olsun.
- **SMTP:** `SMTP_HOST/PORT/USER/PASS/ADMIN_EMAIL` (ör. Gmail uygulama şifresi, Brevo, Resend SMTP). Hesap açılışında şifre e-postaya yazılmaz; şifre belirleme bağlantısı gönderilir. `SITE_URL` doğru HTTPS adresi olmalıdır.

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
Otomatik günlük/haftalık/aylık/yıllık sunucu içi yedeklemeyi ve gece 03:00 cron görevini tek komutla kurmak için:
```bash
bash deploy/setup-backups.sh
```
Yedekler `/var/backups/noxcloud/{daily,weekly,monthly,yearly}` altında saklanır (7 gün, 4 hafta, 12 ay, yıllık arşiv) ve her başarılı yedekleme `/ayarlar` ekranındaki "Yedekleme durumu" sekmesine otomatik yansır. Acil geri yükleme için:
```bash
bash deploy/restore.sh /var/backups/noxcloud/daily/<dosya>.dump.gz
```

## YASAK komutlar
`docker compose down -v`, `docker volume prune`, `docker volume rm noxcloud_pgdata`, `init_schema.sql`'i dolu veritabanında elle çalıştırmak, `DROP/TRUNCATE` içeren migration.

## Şema
- `deploy/db/init_schema.sql`: `deploy/build-schema.sh` ile `drizzle/migrations`'tan üretilir (geliştirme verisi işlemleri 0012/0014 hariç). Yalnızca boş veritabanında bir kez uygulanır.
- Sonraki şema değişiklikleri: `deploy/migrations/NNNN_ad.sql` (bkz. oradaki README).

## Kontrollü hesap açılışı
- `/` tanıtım sayfasıdır, mevcut işletme özeti `/ozet` adresindedir.
- Ziyaretçi `/on-kayit` üzerinden yetkili ve şirket bilgilerini gönderir. Admin yalnızca inceler, uygulama/modül, kota ve süreyi seçip onaylar.
- Açık hesap kaydı ve Google ile giriş kapalıdır; SMTP şifre belirleme ve yenileme e-postaları için kullanılır.
- E-posta gönderimi başarısızsa şirket ikinci kez açılmaz; admin onaylanan başvurudan giriş e-postasını yeniden gönderebilir.
- Uygulama görselleri örnek şirket verileridir, gerçek müşteri kayıtları içermez.

- Şirket/yetkili bilgili şifre belirleme şablonu production SMTP ile kullanılır; Lovable Cloud ortamında varsayılan güvenli şifre yenileme e-postası kullanılır. Özel Cloud e-posta tasarımı için ayrıca gönderen alan adı tanımlanmalıdır.

## İsteğe bağlı pilot şirket
Sunucuda `bash deploy/seed-pilot.sh` çalıştırın (Python 3.9+ gerekir, ek paket gerekmez).
Platform yönetici girişiniz ve pilot için ayrı bir e-posta istenir; şifreler kaydedilmez.
Tüm uygulamaları açık **Atlas Dağıtım ve Ticaret — DEMO** şirketi normal başvuru/onay kurallarıyla açılır.
18 ürün/OEM, 8 cari, 3 hesap, altı aylık satışlar, alış faturaları, tahsilat/ödeme, çek/senet, kısmi iade, teklif/sipariş, POS, depo transferi, sayım ve 3 personelin maaş/avans/prim ödemeleri hazırlanır.
Şifre belirleme bağlantısı SMTP üzerinden gönderilir; gerçek teslimatı kontrol edin.
Yalnızca DEMO işaretli şirket doldurulur; mevcut şirketler, bakiyeler ve volume'ler değiştirilmez.
Aynı e-posta ile tekrar çalıştırmak aynı pilot şirketi ve aynı işlem anahtarlarını kullanır; sunucu güncellemesi pilot verilerini sıfırlamaz.
Bu kurulum otomatik deploy'a eklenmez; pilot erişimi sahip yetkilidir, yalnızca güvendiğiniz sunum kullanıcılarıyla paylaşın.
