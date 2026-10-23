# NoxStock Roadmap
- [x] Faz 1: Şema/RLS, ürün+OEM, cari, kasa-banka, özet
- [x] Faz 2: Alış/satış faturası, iadeler, sipariş, teklif; stok + cari entegrasyonu, iptal, yazdırma
- [x] Faz 3: TCMB kurları (günlük otomatik + elle), dövizli ürün fiyatı, faturaya kur sabitleme
- [x] Faz 4: Fatura bazlı tahsilat/ödeme ve iptal, çek-senet vade/sonuç takibi, atomik POS satışı
- [x] Faz 5: Sabit maliyetli tahmini kâr/zarar raporu, şirket üyeleri ve rol yönetimi

## Orijinal NoxStock özelliklerini tamamlama — sırayla
- [x] Genişletme Faz 1: Ürün kartı, otomatik/manuel fiyat, iskonto, marka/kategori, çapraz kodlar, tedarikçiler, görseller, Excel
- [x] Genişletme Faz 2: 8 KPI, satış grafiği, üst bar, gruplu menü, bildirimler ve tema
- [x] Genişletme Faz 3: Barkod POS, nakit/banka/cari, hızlı müşteri, iskonto, termal fiş
- [x] Genişletme Faz 4: Cari ekstre/geçmiş/açılış, tam teklif-sipariş dönüşümü, faturaya bağlı irsaliye, personel
- [x] Genişletme Faz 5: Stok hareketleri, sayım fişleri, barkod/raf etiketleri
- [x] Genişletme Faz 6: Şirket/fatura ayarları, denetim kayıtları, kayıtlı güvenilir yedeği yeni şirkete geri yükleme
- Önceki kur kararı korunur: TCMB Döviz Satış, ek marj yok, cari ve faturalar TRY.
- Kullanıcı talebi: Genişletme Faz 2–6 aynı çalışma içinde sırayla tamamlanacak; güvenlik ve uçtan uca kontroller korunacak.
- Sınırlar: Türkçe arayüz; irsaliye mevcut fatura stok hareketini tekrar yazmaz; kısmi belge dönüşümü yok. Yedekte görsel dosyaları, üyelikler ve şirketin vergi kimliği aktarılmaz; dış JSON içe yüklenmez. Termal çıktı hazırlanır, fiziksel yazıcı testi yapılmadı.

## Nox Cloud Master Roadmap — sırayla
- [x] Paket 6a: Vade takibi & alacak/borç yaşlandırma, bekleyen çek/senet vadeleri
- [x] Paket 6b: Kritik stok & satın alma önerisi (satış hızı, tedarikçi grubu, CSV)
- [ ] Paket 3: İadeyi orijinal faturaya bağlama sihirbazı (kısmi iade)
- [ ] Paket 5: Global arama (ürün/OEM/cari/belge no)
- [ ] Paket 4.2: Müşteri notları ve takip görevleri
- [ ] Paket 7: Çoklu depo ve depolar arası transfer
- [ ] Paket 6c: Uygulama içi bildirim merkezi (kritik stok, vade)
