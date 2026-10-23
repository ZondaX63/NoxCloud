# Noxstock

NoxStock isimli SaaS uygulaması: muhasebe, stok takibi, müşteri/tedarikçi cari takibi, kasa-banka hesapları ve ticari operasyon yönetimi.

Faz 1: Çekirdek şemayı ve tenant izolasyonu için RLS politikalarını kur.
- Çoklu şirket (multi-tenancy) destekli veritabanı şeması ve Row Level Security (RLS) politikaları (products, product_oem_codes, business_partners, accounts, account_transactions, documents, document_items, stock_movements).
- Ürün & Stok Yönetimi: SKU, barkod, birim, KDV oranı, alış ve satış fiyatları, stok miktarı, kritik stok seviyesi ve OEM kodları ile arama.
- Cari Hesaplar: Müşteri ve tedarikçi ayrımı, bakiye takibi, vergi no/dairesi, kredi limiti ve iskonto kademeleri.
- Kasa & Banka Hesapları: Nakit, banka ve kredi kartı hesapları; para giriş, çıkış ve virman işlemleri (mükerrer kayıt önleme ve bakiye güvenliği).
- Dashboard: Kasa bakiyeleri, kritik stok uyarıları ve son hareketler.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/1ed8ed0e-3b06-4d85-865f-9b4a22429337).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Docker ile sunucuda çalıştırma

```bash
git clone <repo-url> noxcloud && cd noxcloud
docker compose up -d --build
```

Uygulama `http://SUNUCU_IP:3000` adresinde açılır. Port `APP_PORT` ile değiştirilebilir.
Bağlantı ayarları depodaki `.env` dosyasından okunur (yalnızca herkese açık anahtarlar içerir).

Güncelleme: `git pull && docker compose up -d --build`
Loglar: `docker compose logs -f noxcloud`
