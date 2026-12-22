---
name: ui-ux-pro-max
description: >-
  BusinessASSITANT HQ ve iş kolları (Etsy POD, Coniiwear, BIST) için profesyonel UI/UX tasarım
  sistemi skill'i. Arayüz tasarımı, dashboard yenilemesi, landing page veya bileşen iyileştirmesi
  yapılırken sıradan AI şablonları yerine yüksek kontrastlı, tutarlı ve dönüşüm odaklı UI üretmek
  için kullanılır.
---

# UI/UX Pro Max — Tasarım Sistemi & Arayüz Standartları

Bu skill, `BusinessASSITANT HQ` paneli ve tüm iş kolları için **sıradan/birbirine benzeyen AI arayüzlerini yasaklar**; yerine net görsel hiyerarşi, yüksek okunabilirlik ve modern ürün estetiği (Linear / Vercel / Stripe / FounderOS seviyesi) uygular.

## 1. Anti-Slop Kuralları (Asla Yapma)
- **Tek tip mor/gri şablon yok:** Her iş kolunun kendi anlamlı vurgu rengi vardır; rastgele neon gökkuşağı kullanma.
- **Buton kalabalığı yok:** Bir kartta veya üst barda en fazla **1 adet birincil (`btn-primary`)** aksiyon olsun; diğerleri `btn-secondary` veya `btn-ghost` kalır.
- **Sıkışık ve kırılan metin yok:** 1280px–1440px masaüstü ekranlarında üst bar butonları, rozetler ve metrikler asla 2 satıra kırılıp taşmamalı (`white-space: nowrap`, `flex-shrink: 0`).
- **Körü körüne şeffaflık yok:** Cam efekti (`backdrop-filter`) metin kontrastını düşürmemeli; koyu ve açık temada WCAG AA kontrastı (≥ 4.5:1) zorunludur.

## 2. Yüzey, Renk ve İş Kolu Vurgu Sistemi
3 katmanlı yüzey derinliği kullan:
1. **Canvas (`--bg`):** Derin obsidyen (`#060911`) / açık porselen (`#f3f6fb`) + iş koluna göre çok hafif üst ortam ışığı (ambient glow).
2. **Surface (`--bg-card`):** Katmanlı cam-yüzey + `1px solid var(--border)` + üst kenarda ince `inset 0 1px 0 rgba(255,255,255,0.06)` ışık çizgisi.
3. **Elevated (`--bg-elev`):** Form inputları, iç kartlar, dialoglar ve açılır menüler.

**İş Kolu Vurgu Paleti (`[data-venture]`):**
- **Hub / Holding:** Safir & Nötr Kurumsal (`#38bdf8` / `#f97316`)
- **Etsy POD (`etsy`):** Sıcak Terracotta / Turuncu (`#f97316`) + Kâr Zümrüdü (`#10b981`) + QA Moru (`#8b5cf6`)
- **Coniiwear (`coniiwear`):** Sokak Modası Zümrüt (`#10b981`)
- **Borsa / BIST (`bist`):** Finans Altın-Kehribar (`#f59e0b`)

## 3. Tipografi & Sayısal Disiplin
- **Başlıklar (`--font-serif` / Display):** `Plus Jakarta Sans`, kalınlık `700–800`, sıkı harf aralığı (`-0.025em`).
- **Gövde (`--font-sans`):** `Inter`, `14px` taban, `1.55` satır yüksekliği.
- **Sayılar, KPI, Fiyat, Kod (`--font-mono`):** `JetBrains Mono` + `font-variant-numeric: tabular-nums` (rakamlar kaymadan hizalanır).

## 4. Bileşen & Boşluk Sistemi (8px Grid)
- **Kart iç boşluğu:** `20px–24px`, kartlar arası boşluk `16px–20px`, köşe yuvarlaklığı: Kartlar `16px`, iç kutular `12px`, buton/input `10px`, rozet/filtre `999px`.
- **Bento KPI Kartları:** Üstte kısa büyük harfli etiket (`11px`, muted), ortada büyük tabular sayı (`28px–32px`), altta opsiyonel mini bağlam satırı.
- **Durum & Geri Bildirim:** Her etkileşimli eleman için net `:hover`, `:active` ve klavye `:focus-visible` halkası; boş ekranlar için yönlendirici Empty State kartı.

## 5. Zorunlu Doğrulama Kontrol Listesi
Her UI değişikliğinden sonra tarayıcıda şunları doğrula:
1. Koyu ve açık temada metin kontrastı ve okunabilirlik temiz mi?
2. `1280px` genişlikte üst bar, 6 ajanlı hat ve filtre pilleri tek satırda düzgün duruyor mu?
3. Konsolda sıfır JS/CSS hatası var mı?
