# BusinessASSITANT HQ — Dijital Şirket Başlangıç Rehberi

Hoş geldin! Dijital şirketin kuruldu ve tüm departman ajanların göreve hazır.

## Ajanlarla Nasıl Çalışırsın?

### 1. Yönetici / CEO Modu (Geniş İşler & Çoklu Departman)
Büyük bir hedefin veya birden fazla alanı ilgilendiren bir işin olduğunda doğrudan yaz veya `@ceo` kullan:
> `@ceo Yeni ürünüm için lansman planı çıkar: teknik checklist'i @cto, sosyal medya metinlerini @cmo, ilk 20 potansiyel müşteri mailini @cso hazırlasın.`

CEO (Atlas) işi alt görevlere böler, görev panosuna (`company/tasks/board.json`) işler, ilgili uzmanları devreye alır ve tüm çıktıları sana özetler.

### 2. Doğrudan Departman Modu (Hızlı & Odaklı İşler)
Doğrudan bir departmanla çalışmak istediğinde etiketini kullan:
- **`@cto`** (Kaan): Kod yazma, teknik mimari, hata ayıklama, otomasyon scriptleri
- **`@cmo`** (Selin): LinkedIn/X/Instagram içerikleri, reklam & web metinleri, içerik takvimi
- **`@cso`** (Emre): Müşteri teklifleri, outreach e-postaları, satış stratejisi, itiraz karşılama
- **`@coo`** (Deniz): Haftalık planlama, görev önceliklendirme, SOP dokümanları, toplantı özetleri
- **`@cro`** (Mira): Pazar araştırması, rakip analizi, sektör trendleri, karar destek raporları

## Yerel Web Kontrol Paneli

Web panelini açmak için proje klasöründeki `start-hq.bat` dosyasına çift tıklayabilir veya terminalde şu komutu çalıştırabilirsin:

```powershell
python dashboard/server.py
```

Ardından tarayıcıda **http://127.0.0.1:8765** adresini aç.
Panelden görev ekleyebilir, Kanban kartlarını sürükleyip durum değiştirebilir, üretilen raporları okuyabilir ve her ajan için hazır Antigravity komutlarını tek tıkla kopyalayabilirsin.
