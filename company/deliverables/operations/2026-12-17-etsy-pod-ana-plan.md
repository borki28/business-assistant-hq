# Etsy POD T-Shirt — Sıfırdan Kurulum & Veri Odaklı Niş Avı Ana Planı

**Tarih:** 17 Aralık 2026  
**Hazırlayan:** Atlas (`@ceo`)  
**Kapsam:** Sıfırdan Etsy mağazası + POD tedarikçi kurulumu, yalnızca **T-Shirt** odaklı, **veri ve outlier (kısa sürede çok satan / düşük rekabetli)** metodolojiyle ürünleştirme.

---

## 1. Temel Strateji: "Tahmin Değil, Kanıtlanmış Talep + Düşük Rekabet"

Sıfırdan bir Etsy POD mağazasında en büyük hata, önce mağazayı açıp "beğendiğimiz" tasarımları yüklemektir. Bizim izleyeceğimiz akış tam tersi olacak:

> **Adım 1 (Veri Filtresi):** eRank / EverBee / Alura gibi araçlarla yüksek talep + düşük rekabetli niş ve anahtar kelimeleri süz.  
> **Adım 2 (Etsy Doğrulaması):** Bulunan anahtar kelimeleri Etsy arama sonuçlarında incele; **yeni yüklenip (≤ 3–6 ay) kısa sürede yüksek satış ivmesi yakalamış** "outlier" tişörtleri tespit et.  
> **Adım 3 (Hukuki & Marka Filtresi):** USPTO / Trademark ve telif riski olan (ünlü, dizi, film, spor takımı, tescilli slogan) nişleri anında ele.  
> **Adım 4 (2x Daha İyi Üretim):** Kazanan tasarımın *konseptini/mesajını* al (birebir kopyalama!), daha temiz tipografi/illüstrasyon, daha iyi tişört kalıbı (örn. Bella+Canvas 3001 / Comfort Colors 1717) ve daha yüksek tıklama alan (CTR) mockup ile pazara çık.  
> **Adım 5 (Altyapı & Ölçekleme):** Mağaza, Printify/Gelato entegrasyonu, fiyatlandırma/kâr marjı ve haftalık düzenli yükleme sistemini oturt.

---

## 2. eRank + Etsy Doğrulama Filtre Kriterleri (Özet Çerçeve)

| Aşama | Araç | Hedef Filtre / Sinyal | Neden Önemli? |
| :--- | :--- | :--- | :--- |
| **1. Anahtar Kelime Keşfi** | eRank (Keyword Tool / Trend Buzz) | Ortalama Aylık Arama **≥ 500–1.000+**, Etsy Rekabeti **≤ 5.000** (ideal **< 2.000**), Yüksek CTR (**≥ %100+**) | Talep var ama dev mağazalarla boğulmamış alanları yakalar. |
| **2. Etsy Hızlı Satış (Outlier) Kontrolü** | Etsy Arama + EverBee / Alura (ücretsiz Chrome eklentisi) | **Listing yaşı ≤ 180 gün** (ideal ≤ 90 gün), aylık satış tahmini yüksek, **"Bestseller" / "Popular now" / "20+ in carts"** rozetleri | Yeni bir satıcının da sıfır otoriteyle satış alabildiğini kanıtlar. |
| **3. Mağaza Yaşı / Yorum Kontrolü** | Etsy Ürün Sayfası | Satış yapan mağazanın **düşük toplam satışla** (veya yeni açılmışken) bu ürünü sattırabilmesi; son 30 günde taze yorumlar | Satışın sadece dev mağaza otoritesinden değil, tasarım/niş talebinden geldiğini doğrular. |
| **4. Telif / Trademark Elemesi** | USPTO TESS + Google | Sıfır tescilli marka, karakter, şarkı sözü veya tescilli slogan | Mağaza kapanma (suspension) riskini sıfıra indirir. |

---

## 3. 5 Fazlı Uygulama Yol Haritası & Departman Görevleri

### Faz 1 — Veri Odaklı Niş & Outlier Avı Sistemi (`T-105` · `@cro`)
- eRank (ücretsiz/pro) + EverBee/Alura + Etsy arama filtresi için adım adım **Niş Avı SOP (Standart İş Prosedürü)** oluşturulması.
- **Niş Skorlama Matrisi** (Talep, Rekabet, Hızlı Satış İvmesi, Trademark Güvenliği, Tasarım Uygulanabilirliği — 100 üzerinden puanlama).
- İlk hedef için **5–8 aday T-Shirt alt nişi** (evergreen + mikro-trend karışımı) çıkarılıp test listesine alınması.

### Faz 2 — Mağaza, Tedarikçi & Kâr Marjı Altyapısı (`T-112` · `@coo` & `@cso`)
- Türkiye'den Etsy mağazası açılış checklist'i (Etsy Payments / banka / vergi & hesap sağlığı kuralları — suspension önleme rehberi).
- POD tedarikçi seçimi (**Printify** — Monster Digital / SwiftPOD, Bella+Canvas 3001 & Comfort Colors 1717 karşılaştırması).
- **Net Kâr Marjı Tablosu:** Ürün maliyeti + ABD kargo + Etsy %6.5 işlem + ödeme kesintisi + $0.20 listeleme + Offsite Ads/Etsy Ads payı sonrası hedeflenen minimum net kâr ($6–$10/tişört).

### Faz 3 — Tasarım, Mockup & Etsy SEO Üretim Hattı (`T-113` · `@cmo`)
- Seçilen ve Etsy'de doğrulanan ilk nişlerden **10 adet T-Shirt tasarım brief'i** (hedef kitle, mesaj, stil, renk paleti, tişört rengi).
- Tıklama oranını (CTR) artıran **10 görsellik listeleme şablonu** (ana mockup, beden tablosu, kumaş/renk kartelası, bakım talimatı).
- **140 karakter Etsy SEO başlık + 13 etiket (tag) + açıklama** üretim şablonu.

### Faz 4 — Yerel Panelde Etsy POD Çalışma Modülü (`T-114` · `@cto`)
- Mevcut yerel web panelimize (`dashboard/`) veya ayrı araca:
  - Bulunan nişleri ve outlier ürünleri skorlayıp kaydetme tablosu,
  - Otomatik Etsy POD Kâr Marjı Hesaplayıcı,
  - 13 Etiket (20 karakter limiti kontrolü) + 140 karakter başlık doğrulayıcı eklenmesi.

### Faz 5 — Lansman, İlk 20 Ürün & İlk Satış Rutini (`T-108` devamı · `@coo` & `@cmo`)
- Mağazayı tek seferde değil, algoritmayı besleyecek şekilde **günde 1–2 veya haftada 5–7 ürün** düzeniyle ilk 20–30 listelemeye ulaştırma.
- İlk 30 gün düşük bütçeli ($2–$5/gün) Etsy Ads test kuralı + kazananları ölçekleme, satmayanları revize etme/eleme döngüsü.

---

## 4. Hemen Atılacak İlk Adım

Şu an **Faz 1 (`T-105`)** ile başlıyoruz:
1. `@cro` (Mira) **eRank + Etsy Outlier Niş Avı Rehberi & Skorlama Tablosu**nu ve ilk araştırılacak **aday T-shirt niş kategorilerini** hazırlayacak.
2. Sen eRank / Etsy üzerinde bu filtrelerle tarama yapıp bulduğun aday nişleri / linkleri buraya attıkça, birlikte her birini skorlayıp **kazanan 2–3 ana nişi** seçeceğiz.
3. Kazanan nişler netleştiğinde **Faz 2 (Mağaza + Printify + Fiyatlandırma)** ve **Faz 3 (İlk 10 Tasarım + SEO)** paketlerini peş peşe devreye alacağız.
