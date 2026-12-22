# Etsy POD Ajan Ekibi — Çalışma Sistemi & Üretim Bandı Planı

**Tarih:** 17 Aralık 2026  
**Hazırlayan:** Kerem (`@pod-gm`) & Atlas (`@ceo`)  
**Ekip:** `@pod-gm` Kerem · `@pod-hunter` Arda · `@pod-designer` Lina · `@pod-seo` Mert · `@pod-ops` Ece

---

## 1. Temel Prensip: "Tek Ajan = Tek İstasyon" Üretim Bandı

Ajanları dağınık sorularla değil, birbirine çıktı devreden **5 istasyonlu sabit bir üretim bandı** gibi kullanıyoruz:

| İstasyon | Sorumlu Ajan | Girdi | Somut Çıktı |
| :--- | :--- | :--- | :--- |
| **0. Temel & Hesap (Tek Seferlik)** | `@pod-ops` (Ece) | Kurucunun hedef pazarı (ABD) & Printify | Ban/askı önleyen Etsy açılış SOP'si + Net Kâr Marjı Tablosu (Comfort Colors 1717 / Bella+Canvas 3001) |
| **1. Mağaza & Outlier Avı** | `@pod-hunter` (Arda) | Etsy API / eRank verisi (`0–6 ay` / `6–12 ay`, `≥1/gün`) | Tek tarzlı model mağaza + telifsiz (USPTO temiz) 5 adet yüksek potansiyelli T-Shirt konsepti |
| **2. Tasarım & Mockup** | `@pod-designer` (Lina) | Arda'nın seçtiği 5 konsept + model mağaza tarzı | Her ürün için 2x daha iyi tasarım brief'i, AI görsel prompt'u (Ideogram/Midjourney/Kittl) + renk/mockup planı |
| **3. SEO & Listeleme** | `@pod-seo` (Mert) | Lina'nın 5 tasarımı | 140 karakter başlık + 13 adet (≤20 karakter) long-tail etiket + satış odaklı açıklama (kopyala-yapıştır hazır) |
| **4. Haftalık Kontrol & Ölçekleme** | `@pod-gm` (Kerem) | 7 günlük izlenme, favori, satış verisi | Kazanan tasarımın 5 yeni varyasyonunu tekrar banda sokma; tıklanmayanların mockup/başlığını revize etme |

---

## 2. Kurucunun Günlük/Haftalık Kullanım Rutini (Günde 45–60 Dk)

- **Pazartesi (`@pod-hunter` Arda):** 5 yeni telifsiz, hızlı satan T-Shirt fikri / model mağaza analizi.
- **Salı–Çarşamba (`@pod-designer` Lina):** 5 tasarımın prompt'ları → görsellerin üretimi + Comfort Colors 1717 mockup hazırlığı.
- **Perşembe (`@pod-seo` Mert):** 5 ürünün 140 karakter başlık + 13 etiket + açıklaması → Printify üzerinden Etsy'ye yükleme.
- **Pazar (`@pod-gm` Kerem + `@pod-ops` Ece):** Haftalık kâr, tıklama (CTR) ve favori değerlendirmesi → sonraki haftanın hedefi.

---

## 3. Etsy POD Paneline Eklenecek Sıradaki Araçlar

1. **Hesap Açılış & Net Kâr Hesaplayıcı (`@pod-ops` Ece):** Etsy kesintileri (%6.5 + ödeme + $0.20 + reklam) + Printify maliyeti sonrası net kârı anında hesaplama ve ban önleme checklist'i.
2. **Tasarım & 13 Etiket SEO Stüdyosu (`@pod-designer` Lina + `@pod-seo` Mert):** 140 karakter başlık sayacı, 13 etiket (≤20 karakter + tekrar kelime uyarısı) ve tasarım brief/prompt arşivi.
3. **Etsy Hesabı Açılınca (`@pod-hunter` Arda):** `⚙ Etsy API (Limitsiz)` bağlanıp gerçek 0–6 / 6–12 ay mağaza verilerinin canlı akıtılması.
