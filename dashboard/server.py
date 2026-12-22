"""
BusinessASSITANT HQ — Yerel Web Kontrol Paneli Sunucusu
Sıfır dış bağımlılıkla (Python standart kütüphanesi) çalışır.
Kullanım: python dashboard/server.py [--port 8765]
"""

from __future__ import annotations

import argparse
import base64
import concurrent.futures
import csv
import datetime
import io
import json
import mimetypes
import os
import re
import threading
import urllib.error
import urllib.parse
import urllib.request
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT_DIR = Path(__file__).resolve().parent.parent
COMPANY_DIR = ROOT_DIR / "company"
DELIVERABLES_DIR = COMPANY_DIR / "deliverables"
MEMORY_DIR = COMPANY_DIR / "memory"
STATIC_DIR = Path(__file__).resolve().parent / "static"

PROFILE_PATH = COMPANY_DIR / "profile.json"
AGENTS_PATH = COMPANY_DIR / "agents.json"
BOARD_PATH = COMPANY_DIR / "tasks" / "board.json"
ACTIVITY_PATH = COMPANY_DIR / "activity.json"
DECISIONS_PATH = MEMORY_DIR / "decisions.md"
ETSY_CANDIDATES_PATH = COMPANY_DIR / "etsy_pod" / "candidates.json"
ETSY_SHOPS_PATH = COMPANY_DIR / "etsy_pod" / "shops.json"
ETSY_CONFIG_PATH = COMPANY_DIR / "etsy_pod" / "config.json"
ETSY_LISTINGS_PATH = COMPANY_DIR / "etsy_pod" / "listings.json"
ETSY_CHECKLIST_PATH = COMPANY_DIR / "etsy_pod" / "checklist.json"
ETSY_APPROVALS_PATH = COMPANY_DIR / "etsy_pod" / "approvals.json"
ETSY_DESIGNS_DIR = COMPANY_DIR / "etsy_pod" / "designs"
ETSY_MOCKUPS_DIR = COMPANY_DIR / "etsy_pod" / "mockups"
ETSY_PACKS_DIR = COMPANY_DIR / "etsy_pod" / "mockup_packs"

TRADEMARK_WATCHLIST = [
    "disney", "marvel", "nike", "adidas", "taylor swift", "billie eilish", "metallica",
    "harry potter", "hogwarts", "star wars", "nba", "nfl", "mlb", "nhl", "barbie",
    "pokemon", "pikachu", "hello kitty", "sanrio", "lego", "pixar", "starbucks",
    "louis vuitton", "gucci", "chanel", "prada", "harley davidson", "coca cola", "pepsi",
    "nintendo", "mario", "zelda", "minecraft", "fortnite", "naruto", "one piece",
    "dragon ball", "anime", "stranger things", "wednesday addams", "squid game",
    "game of thrones", "netflix", "the office", "friends tv", "bluey", "peppa pig",
    "formula 1", "f1", "lando norris", "max verstappen", "ferrari", "porsche",
    "stanley cup", "lululemon", "crocs", "supreme", "off-white", "north face", "patagonia",
]

GENERIC_CTR_KILLER_TAGS = {"shirt", "tshirt", "t-shirt", "tee", "top", "clothing", "apparel", "gift", "mens shirt", "womens shirt"}
TURKISH_CHAR_RE = re.compile(r"[İıŞşĞğÜüÖöÇç]")

WATERMELON_DEFAULT_8 = ["Pepper", "Black", "Navy", "Ivory", "Moss", "Espresso", "Bay", "Blossom"]

CONSULTING_CONCEPT_CLUSTERS = [
    {
        "id": "CC-01",
        "concept": "Book Lovers & Cozy Reading Club",
        "trLabel": "Kitap Sever / BookTok Vintage Konsept",
        "ipRisk": "zero_risk",
        "ipBadge": "Sıfır Telif · Evergreen",
        "style": "Botanical / Line Art",
        "competition": 6800,
        "estDailySales": 2.4,
        "recommendedColor": "Ivory",
        "modelShops": ["ReaderCloset"],
        "whyItWins": "Ders 3'te önerilen en güçlü sıfır-telif konseptlerden biri. Hediye oranı yüksek, yıl boyu (Q1–Q4) satar, Comfort Colors Ivory & Pepper'da çok yüksek CTR alır.",
        "keywords": [
            {"kw": "bookish coffee club shirt", "comp": 4200, "vel": 1.8},
            {"kw": "retro library reading tee", "comp": 5900, "vel": 2.1},
            {"kw": "vintage bookworm floral shirt", "comp": 7400, "vel": 2.6},
            {"kw": "quiet reading club comfort colors", "comp": 3800, "vel": 1.5},
            {"kw": "my weekend is booked tee", "comp": 8900, "vel": 3.1},
        ],
    },
    {
        "id": "CC-02",
        "concept": "Gen-X 80s/90s Nostalgia & Sarcastic Retro",
        "trLabel": "Gen-X Nostalji & Esprili Retro",
        "ipRisk": "zero_risk",
        "ipBadge": "Sıfır Telif · Evergreen",
        "style": "Vintage / Retro Distressed",
        "competition": 7900,
        "estDailySales": 2.9,
        "recommendedColor": "Pepper",
        "modelShops": ["MidaGenX"],
        "whyItWins": "Ders 3'te Furkan'ın 'çok güçlü tek konsept' diye öne çıkardığı MidaGenX modeli. ABD'de 40-58 yaş alım gücü yüksek, esprili distressed tipografi çok hızlı üretilir.",
        "keywords": [
            {"kw": "gen x raised on hose water shirt", "comp": 4600, "vel": 2.4},
            {"kw": "retro 80s nostalgia sarcastic tee", "comp": 6200, "vel": 1.9},
            {"kw": "vintage cassette tape retro shirt", "comp": 7100, "vel": 2.2},
            {"kw": "feral gen x club comfort colors", "comp": 3400, "vel": 2.0},
            {"kw": "90s kid vintage distressed tee", "comp": 9200, "vel": 2.8},
        ],
    },
    {
        "id": "CC-03",
        "concept": "Sourdough Baker & Cozy Heritage Kitchen",
        "trLabel": "Ekşi Mayalı Ekmek & Retro Mutfak",
        "ipRisk": "zero_risk",
        "ipBadge": "Sıfır Telif · Evergreen",
        "style": "Vintage / Retro Distressed",
        "competition": 5400,
        "estDailySales": 1.9,
        "recommendedColor": "Pepper",
        "modelShops": ["vintagebydalton"],
        "whyItWins": "Rekabet <10k bandında, tutkulu mikro-hobi kitlesi. Comfort Colors Moss, Ivory ve Pepper'da çok yüksek dönüşüm ve sıfır telif riski.",
        "keywords": [
            {"kw": "sourdough baking club shirt", "comp": 4900, "vel": 2.1},
            {"kw": "in my sourdough era tee", "comp": 6300, "vel": 1.8},
            {"kw": "retro bread baker comfort colors", "comp": 3200, "vel": 1.4},
            {"kw": "vintage farmer market tote shirt", "comp": 7800, "vel": 2.0},
            {"kw": "homemade pasta club retro tee", "comp": 4100, "vel": 1.6},
        ],
    },
    {
        "id": "CC-04",
        "concept": "Dark Celestial, Botanical & Vintage Nature",
        "trLabel": "Mistik / Botanik & Karanlık Estetik",
        "ipRisk": "zero_risk",
        "ipBadge": "Sıfır Telif · Evergreen",
        "style": "Botanical / Line Art",
        "competition": 8400,
        "estDailySales": 2.3,
        "recommendedColor": "Pepper",
        "modelShops": ["TheMidnightMerchantt"],
        "whyItWins": "dükkanlar.txt içindeki TheMidnightMerchantt tarzı. Tek renk krem mürekkeple Pepper ve Black tişörtlerde inanılmaz şık ve zamansız durur.",
        "keywords": [
            {"kw": "vintage luna moth botanical shirt", "comp": 7600, "vel": 2.5},
            {"kw": "celestial tarot sun moon tee", "comp": 8900, "vel": 2.2},
            {"kw": "gothic wildflower comfort colors", "comp": 5200, "vel": 1.7},
            {"kw": "dark academia mushroom shirt", "comp": 6800, "vel": 2.0},
            {"kw": "retro apothecary herb tee", "comp": 4300, "vel": 1.5},
        ],
    },
    {
        "id": "CC-05",
        "concept": "Occupational Therapy, SLP & Cozy Educator",
        "trLabel": "Terapist / Öğretmen / Hemşire Meslek",
        "ipRisk": "zero_risk",
        "ipBadge": "Sıfır Telif · Evergreen",
        "style": "Groovy / Pastel",
        "competition": 7200,
        "estDailySales": 2.7,
        "recommendedColor": "Blossom",
        "modelShops": ["dreamould"],
        "whyItWins": "Ders 3'te bahsedilen meslek konsepti (OT/SLP/Hemşire). ABD'de kurum içi toplu alım ve hediye sezonu (Mayıs/Ağustos/Aralık) çok güçlü.",
        "keywords": [
            {"kw": "occupational therapy retro shirt", "comp": 6400, "vel": 2.6},
            {"kw": "speech therapy groovy comfort colors", "comp": 5100, "vel": 2.2},
            {"kw": "pediatric nurse vintage floral tee", "comp": 8300, "vel": 2.9},
            {"kw": "school counselor kindness shirt", "comp": 6900, "vel": 2.1},
            {"kw": "special ed teacher retro tee", "comp": 7700, "vel": 2.4},
        ],
    },
    {
        "id": "CC-06",
        "concept": "Retro Outdoor, Camping & Lake Life",
        "trLabel": "Retro Doğa, Kamp & Göl Yaşamı",
        "ipRisk": "zero_risk",
        "ipBadge": "Sıfır Telif · Evergreen",
        "style": "Vintage / Retro Distressed",
        "competition": 9100,
        "estDailySales": 2.1,
        "recommendedColor": "Moss",
        "modelShops": ["vintagebydalton"],
        "whyItWins": "Comfort Colors Moss, Espresso ve Bay renklerinin en çok parladığı niş. 10-20 varyasyonla derinleşmeye (balıkçılık, dağ, kamp, karavan) çok müsait.",
        "keywords": [
            {"kw": "vintage trout fishing club shirt", "comp": 5800, "vel": 2.0},
            {"kw": "retro camp more worry less tee", "comp": 6700, "vel": 1.8},
            {"kw": "national park hiking club shirt", "comp": 9500, "vel": 2.5},
            {"kw": "lake life retro sunset comfort colors", "comp": 8200, "vel": 2.2},
            {"kw": "kayak paddling vintage graphic tee", "comp": 4100, "vel": 1.5},
        ],
    },
    {
        "id": "CC-07",
        "concept": "Coffee, Matcha & Slow Morning Club",
        "trLabel": "Kahve, Matcha & Yavaş Sabahlar",
        "ipRisk": "zero_risk",
        "ipBadge": "Sıfır Telif · Evergreen",
        "style": "Minimalist Tipografi",
        "competition": 8800,
        "estDailySales": 2.2,
        "recommendedColor": "Espresso",
        "modelShops": ["ReaderCloset"],
        "whyItWins": "Espresso, Ivory ve Blossom renklerinde mükemmel uyum. Minimalist/vintage kafe estetiği yüksek hediye talebine sahip.",
        "keywords": [
            {"kw": "iced matcha club comfort colors", "comp": 4700, "vel": 2.3},
            {"kw": "vintage espresso martini club tee", "comp": 7900, "vel": 2.5},
            {"kw": "slow mornings coffee retro shirt", "comp": 5600, "vel": 1.7},
            {"kw": "local coffee snob vintage tee", "comp": 3900, "vel": 1.6},
            {"kw": "iced coffee aesthetic graphic shirt", "comp": 9400, "vel": 2.1},
        ],
    },
    {
        "id": "CC-08",
        "concept": "Sarcastic Dog & Cat Breed Club (Breed-Specific)",
        "trLabel": "Irk Bazlı Esprili Köpek & Kedi Kulübü",
        "ipRisk": "zero_risk",
        "ipBadge": "Sıfır Telif · Evergreen",
        "style": "90s Bootleg / Graphic",
        "competition": 6500,
        "estDailySales": 2.5,
        "recommendedColor": "Pepper",
        "modelShops": ["originalgangsterink"],
        "whyItWins": "90s Bootleg fotoğraf-kolaj tarzını **sıfır telif riskiyle** kullanmanın en kârlı yolu: ünlü yerine belirli köpek/kedi ırkları (Dachshund, Golden, Black Cat) ile 5-fotoğraf kolaj!",
        "keywords": [
            {"kw": "vintage dachshund bootleg shirt", "comp": 5300, "vel": 2.4},
            {"kw": "retro black cat social club tee", "comp": 7800, "vel": 2.7},
            {"kw": "90s golden retriever graphic shirt", "comp": 6100, "vel": 2.2},
            {"kw": "sarcastic cat mom comfort colors", "comp": 8600, "vel": 2.3},
            {"kw": "vintage french bulldog collage tee", "comp": 4800, "vel": 1.9},
        ],
    },
    {
        "id": "CC-09",
        "concept": "90s Music / Indie & Vintage Pop-Culture Bootleg",
        "trLabel": "90s Retro Müzik / Kültür (Kontrollü Risk)",
        "ipRisk": "controlled",
        "ipBadge": "Kontrollü IP Riski · Yüksek Hız",
        "style": "90s Bootleg / Graphic",
        "competition": 7400,
        "estDailySales": 4.2,
        "recommendedColor": "Pepper",
        "modelShops": ["LindaArtPrint", "eypdesigner", "finesttshop"],
        "whyItWins": "Ders 3 & 7'de işlenen hızlı satış modeli. F1/NBA/Disney/Netflix/Mega-Popstar kesinlikle hariç tutulur; yalnızca eRank'te rekabeti <10k ve satış kanıtlı niş temalar seçilir. Not: Resmi Etsy IP riski kurucu sorumluluğundadır.",
        "keywords": [
            {"kw": "90s country music festival retro shirt", "comp": 6100, "vel": 3.4},
            {"kw": "vintage acoustic vinyl record tee", "comp": 5400, "vel": 2.1},
            {"kw": "retro indie rock concert graphic shirt", "comp": 8200, "vel": 2.8},
            {"kw": "90s classic cinema aesthetic tee", "comp": 6900, "vel": 2.6},
            {"kw": "vintage cassette mixtape club shirt", "comp": 4700, "vel": 2.0},
        ],
    },
]


def recommend_etsy_concepts(max_comp: int = 10000, ip_mode: str = "zero_risk", min_daily: float = 1.0, style: str = "all") -> dict:
    style_l = (style or "all").strip().lower()
    ip_l = (ip_mode or "zero_risk").strip().lower()
    results = []
    for c in CONSULTING_CONCEPT_CLUSTERS:
        if ip_l == "zero_risk" and c["ipRisk"] != "zero_risk":
            continue
        if ip_l == "controlled" and c["ipRisk"] != "controlled":
            continue
        if style_l != "all" and style_l not in c["style"].lower():
            continue
        if c["estDailySales"] < min_daily:
            continue
        filtered_kws = [k for k in c["keywords"] if k["comp"] <= max_comp]
        if not filtered_kws and c["competition"] > max_comp:
            continue
        kws_out = []
        for k in (filtered_kws or c["keywords"]):
            q_enc = urllib.parse.quote_plus(k["kw"])
            kws_out.append({
                **k,
                "etsySearchUrl": f"https://www.etsy.com/search?q={q_enc}&explicit=1&is_best_seller=true",
                "erankUrl": f"https://erank.com/keyword-tool?q={q_enc}",
                "usptoUrl": f"https://tmsearch.uspto.gov/search/search-information",
            })
        comp_score = 40 if c["competition"] <= 7000 else (32 if c["competition"] <= 10000 else 22)
        vel_score = min(40, int(c["estDailySales"] * 14))
        ip_bonus = 20 if c["ipRisk"] == "zero_risk" else 10
        fit_score = min(100, comp_score + vel_score + ip_bonus)
        results.append({
            **c,
            "keywords": kws_out,
            "fitScore": fit_score,
            "matchCount": len(kws_out),
        })
    results.sort(key=lambda x: (-x["fitScore"], x["competition"]))
    return {
        "ok": True,
        "filters": {"maxCompetition": max_comp, "ipMode": ip_l, "minDailySales": min_daily, "style": style},
        "total": len(results),
        "concepts": results,
    }


def calculate_tr_etsy_pricing(
    list_price_tl: float = 1100.0,
    discount_pct: float = 25.0,
    usd_tl: float = 40.5,
    base_cost_usd: float = 10.72,
    ship_cost_usd: float = 4.75,
    cust_ship_tl: float = 200.0,
) -> dict:
    usd_tl = max(10.0, float(usd_tl or 40.5))
    list_tl = max(200.0, float(list_price_tl or 1100.0))
    disc = max(0.0, min(60.0, float(discount_pct or 25.0)))
    sale_tl = round(list_tl * (1.0 - disc / 100.0), 2)
    cust_ship_tl = max(0.0, float(cust_ship_tl or 200.0))
    cust_ship_usd = round(cust_ship_tl / usd_tl, 2)
    gross_tl = round(sale_tl + cust_ship_tl, 2)

    # TR Etsy fees (Listing $0.20 + Transaction 6.5% + Payment TR ~6.5% + 3 TL + Regulatory ~1.1%)
    listing_fee_tl = round(0.20 * usd_tl, 2)
    transaction_fee_tl = round(gross_tl * 0.065, 2)
    payment_fee_tl = round(gross_tl * 0.065 + 3.0, 2)
    regulatory_fee_tl = round(gross_tl * 0.011, 2)
    etsy_fees_tl = round(listing_fee_tl + transaction_fee_tl + payment_fee_tl + regulatory_fee_tl, 2)

    prod_tl = round(float(base_cost_usd or 10.72) * usd_tl, 2)
    ship_tl = round(float(ship_cost_usd or 4.75) * usd_tl, 2)
    net_profit_tl = round(gross_tl - prod_tl - ship_tl - etsy_fees_tl, 2)
    net_profit_usd = round(net_profit_tl / usd_tl, 2)
    margin_pct = round((net_profit_tl / gross_tl) * 100.0, 1) if gross_tl > 0 else 0.0

    # Furkan's 2x size-up rule: 2XL (+$1.00 -> +2x), 3XL (+$2.50 -> +2x), 4XL (+$4.00 -> +2x)
    size_tiers = [
        {"size": "S – XL", "extraCostUsd": 0.0, "listPriceTl": round(list_tl), "salePriceTl": round(sale_tl)},
        {"size": "2XL", "extraCostUsd": 1.0, "listPriceTl": round(list_tl + 2.0 * 1.0 * usd_tl), "salePriceTl": round((list_tl + 2.0 * 1.0 * usd_tl) * (1 - disc / 100))},
        {"size": "3XL", "extraCostUsd": 2.5, "listPriceTl": round(list_tl + 2.0 * 2.5 * usd_tl), "salePriceTl": round((list_tl + 2.0 * 2.5 * usd_tl) * (1 - disc / 100))},
        {"size": "4XL", "extraCostUsd": 4.0, "listPriceTl": round(list_tl + 2.0 * 4.0 * usd_tl), "salePriceTl": round((list_tl + 2.0 * 4.0 * usd_tl) * (1 - disc / 100))},
    ]

    warnings = []
    if cust_ship_usd > 6.0:
        warnings.append(f"ABD kargo ${cust_ship_usd} (> $6.00)! Ders 5 kuralı: $6 üstü kargo Etsy görünürlüğünü düşürür.")
    if net_profit_tl < 150:
        warnings.append(f"Net kâr {net_profit_tl} TL — hedef ≥200 TL (~$5+) olmalı.")

    return {
        "ok": True,
        "usdTl": usd_tl,
        "listPriceTl": list_tl,
        "discountPct": disc,
        "salePriceTl": sale_tl,
        "custShipTl": cust_ship_tl,
        "custShipUsd": cust_ship_usd,
        "grossTl": gross_tl,
        "prodTl": prod_tl,
        "shipTl": ship_tl,
        "etsyFeesTl": etsy_fees_tl,
        "netProfitTl": net_profit_tl,
        "netProfitUsd": net_profit_usd,
        "marginPct": margin_pct,
        "sizeTiers": size_tiers,
        "everywhereElseRule": {"firstItemTl": round(12.5 * usd_tl), "additionalItemTl": round(5.0 * usd_tl)},
        "couponLadder": [
            {"name": "Günlük %25 İndirim (30 gün planla)", "pct": int(disc), "netProfitTl": net_profit_tl},
            {"name": "Favorileyenlere Otomatik Kupon", "pct": 30, "netProfitTl": round(net_profit_tl - list_tl * 0.05 * 0.86, 1)},
            {"name": "Sepeti Terk Edenlere Kupon", "pct": 35, "netProfitTl": round(net_profit_tl - list_tl * 0.10 * 0.86, 1)},
            {"name": "Tekrar Alım (Thank You) Kuponu", "pct": 35, "netProfitTl": round(net_profit_tl - list_tl * 0.10 * 0.86, 1)},
        ],
        "warnings": warnings,
    }


def list_available_watermelons() -> list[dict]:
    if not ETSY_MOCKUPS_DIR.exists():
        return []
    out = []
    for p in sorted(ETSY_MOCKUPS_DIR.glob("*.jpg")):
        color = p.stem
        out.append({
            "color": color,
            "label": color.replace("_", " "),
            "filename": p.name,
            "url": f"/api/etsy/mockups/base/{p.name}",
            "isDefault": color in WATERMELON_DEFAULT_8,
            "isHero": color == "Pepper",
        })
    return out


def _remove_light_background(rgba_img, threshold: int = 238):
    # Remove near-white solid background cleanly when user uploads a non-transparent design
    px = rgba_img.load()
    w, h = rgba_img.size
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    avg_alpha = sum(c[3] for c in corners) / 4.0
    avg_lum = sum((c[0] + c[1] + c[2]) / 3.0 for c in corners) / 4.0
    if avg_alpha < 40 or avg_lum < threshold:
        return rgba_img  # Already transparent or dark background
    new_data = []
    for r, g, b, a in rgba_img.getdata():
        if a > 0 and r >= threshold and g >= threshold and b >= threshold:
            new_data.append((r, g, b, 0))
        else:
            new_data.append((r, g, b, a))
    out = rgba_img.copy()
    out.putdata(new_data)
    return out


def _make_chart_image(kind: str, out_path: Path, colors_list: list[str]) -> None:
    from PIL import Image, ImageDraw, ImageFont
    img = Image.new("RGB", (1400, 1400), (14, 24, 25))
    draw = ImageDraw.Draw(img)
    try:
        font_lg = ImageFont.truetype("arialbd.ttf", 52)
        font_md = ImageFont.truetype("arial.ttf", 34)
        font_sm = ImageFont.truetype("arial.ttf", 26)
    except Exception:
        font_lg = ImageFont.load_default()
        font_md = ImageFont.load_default()
        font_sm = ImageFont.load_default()

    # Outer champagne gold border
    draw.rectangle([36, 36, 1364, 1364], outline=(216, 189, 138), width=4)

    if kind == "size":
        draw.text((80, 90), "COMFORT COLORS 1717", fill=(216, 189, 138), font=font_lg)
        draw.text((80, 165), "UNISEX HEAVYWEIGHT SIZE CHART (INCHES)", fill=(235, 243, 242), font=font_md)
        headers = ["SIZE", "WIDTH (in)", "LENGTH (in)", "FIT GUIDE"]
        rows = [
            ["S", "18.25", "26.62", "Relaxed / True to size"],
            ["M", "20.25", "28.00", "Relaxed / True to size"],
            ["L", "22.00", "29.37", "Classic / Slight oversize"],
            ["XL", "24.00", "30.75", "Oversized comfort fit"],
            ["2XL", "26.00", "31.62", "Generous oversized fit"],
            ["3XL", "27.75", "32.50", "Generous oversized fit"],
            ["4XL", "29.75", "33.50", "Generous oversized fit"],
        ]
        xs = [90, 320, 620, 920]
        y = 280
        draw.rectangle([70, y - 15, 1330, y + 55], fill=(24, 46, 48))
        for i, h_txt in enumerate(headers):
            draw.text((xs[i], y), h_txt, fill=(216, 189, 138), font=font_md)
        y += 95
        for idx, r in enumerate(rows):
            if idx % 2 == 1:
                draw.rectangle([70, y - 14, 1330, y + 50], fill=(18, 34, 36))
            for i, val in enumerate(r):
                draw.text((xs[i], y), val, fill=(235, 243, 242), font=font_md if i == 0 else font_sm)
            y += 90
        draw.text((80, 1140), "TIP: Size up 1-2 sizes for an effortless oversized streetwear look.", fill=(120, 212, 200), font=font_sm)
        draw.text((80, 1200), "100% Ring-Spun US Cotton · 6.1 oz Garment-Dyed · Pre-Shrunk", fill=(165, 188, 186), font=font_sm)
    else:
        draw.text((80, 90), "COMFORT COLORS 1717", fill=(216, 189, 138), font=font_lg)
        draw.text((80, 165), "AVAILABLE GARMENT-DYED COLORS", fill=(235, 243, 242), font=font_md)
        swatch_hex = {
            "Pepper": (74, 73, 70), "Black": (30, 30, 32), "Navy": (34, 45, 68),
            "Ivory": (238, 232, 218), "Moss": (94, 102, 82), "Espresso": (78, 60, 52),
            "Bay": (152, 178, 168), "Blossom": (228, 190, 194), "Orchid": (196, 174, 204),
            "White": (244, 244, 242), "Crimson": (146, 48, 56), "Blue_Jean": (108, 128, 148),
            "Crunchberry": (196, 98, 114), "Flo_Blue": (118, 148, 186), "Yam": (184, 106, 62),
        }
        cols = 3
        cell_w, cell_h = 400, 195
        for idx, cname in enumerate(colors_list[:15]):
            r = idx // cols
            c = idx % cols
            x0 = 95 + c * cell_w
            y0 = 265 + r * cell_h
            rgb = swatch_hex.get(cname, (120, 130, 130))
            draw.rounded_rectangle([x0, y0, x0 + 340, y0 + 115], radius=16, fill=rgb, outline=(216, 189, 138), width=2)
            label = cname.replace("_", " ") + ("  ★ #1" if cname == "Pepper" else "")
            draw.text((x0 + 8, y0 + 128), label, fill=(235, 243, 242), font=font_sm)
        draw.text((80, 1275), "Garment-dyed fabric gives each tee a unique soft vintage finish.", fill=(120, 212, 200), font=font_sm)

    img.save(out_path, "JPEG", quality=92)


def generate_watermelon_mockup_pack(
    design_b64: str = "",
    design_file: str = "",
    colors: list[str] | None = None,
    cover_color: str = "Pepper",
    opacity: float = 0.88,
    collar_offset_pct: float = 21.5,
    scale_pct: float = 34.0,
    auto_remove_bg: bool = True,
    pack_name: str = "",
) -> dict:
    try:
        from PIL import Image, ImageChops, ImageEnhance
        import zipfile
    except Exception as exc:
        return {"ok": False, "error": f"Pillow kütüphanesi eksik: {exc}"}

    # Load design image
    design_img = None
    if design_b64:
        raw_b64 = design_b64.split(",", 1)[-1]
        try:
            design_img = Image.open(io.BytesIO(base64.b64decode(raw_b64))).convert("RGBA")
        except Exception as exc:
            return {"ok": False, "error": f"Görsel okunamadı: {exc}"}
    elif design_file:
        target = (ETSY_DESIGNS_DIR / os.path.basename(design_file)).resolve()
        if ETSY_DESIGNS_DIR.resolve() in target.parents and target.is_file():
            design_img = Image.open(target).convert("RGBA")
    if design_img is None:
        return {"ok": False, "error": "Lütfen şeffaf PNG tasarım yükleyin veya AI ile görsel üretin."}

    if auto_remove_bg:
        design_img = _remove_light_background(design_img)

    # Trim transparent margins so collar alignment is exact
    bbox = design_img.getbbox()
    if bbox:
        design_img = design_img.crop(bbox)

    available = {p.stem: p for p in ETSY_MOCKUPS_DIR.glob("*.jpg")} if ETSY_MOCKUPS_DIR.exists() else {}
    if not available:
        return {"ok": False, "error": "company/etsy_pod/mockups/ klasöründe Watermelon Mocks görselleri bulunamadı."}

    selected = [c for c in (colors or WATERMELON_DEFAULT_8) if c in available]
    if not selected:
        selected = [c for c in WATERMELON_DEFAULT_8 if c in available] or list(available.keys())[:8]
    selected = selected[:8]
    if cover_color not in available:
        cover_color = selected[0]

    op = max(0.70, min(1.0, float(opacity or 0.88)))
    top_pct = max(16.0, min(32.0, float(collar_offset_pct or 21.5))) / 100.0
    width_pct = max(22.0, min(44.0, float(scale_pct or 34.0))) / 100.0

    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", (pack_name or "pack").strip())[:24] or "pack"
    pack_id = f"MP-{datetime.datetime.now().strftime('%Y%m%d-%H%M%S')}-{slug}"
    out_dir = ETSY_PACKS_DIR / pack_id
    out_dir.mkdir(parents=True, exist_ok=True)

    outputs = []
    out_size = 1600

    def render_on_color(color_key: str) -> Image.Image:
        base = Image.open(available[color_key]).convert("RGB").resize((out_size, out_size), Image.LANCZOS)
        max_w = int(out_size * width_pct)
        max_h = int(out_size * 0.42)
        dw, dh = design_img.size
        ratio = min(max_w / max(1, dw), max_h / max(1, dh))
        nw, nh = max(1, int(dw * ratio)), max(1, int(dh * ratio))
        d_resized = design_img.resize((nw, nh), Image.LANCZOS)

        # Apply Furkan's realism trick: 85-92% opacity so fabric texture shows through
        r, g, b, a = d_resized.split()
        a = a.point(lambda v: int(v * op))
        d_final = Image.merge("RGBA", (r, g, b, a))

        x = int(out_size * 0.49 - nw / 2)
        y = int(out_size * top_pct)

        # Subtle fabric texture modulation (blend slightly with underlying shirt luminance)
        patch = base.crop((x, y, x + nw, y + nh)).convert("RGB")
        # Gentle light-only multiply on bright shirts, direct alpha composite on dark shirts
        composed = base.convert("RGBA")
        composed.alpha_composite(d_final, (x, y))
        return composed.convert("RGB")

    # Slot 0: High-CTR Cropped Thumbnail (no face, no legs — design dominates!)
    cover_full = render_on_color(cover_color)
    crop_box = (int(out_size * 0.11), int(out_size * 0.11), int(out_size * 0.87), int(out_size * 0.87))
    thumb_img = cover_full.crop(crop_box).resize((1600, 1600), Image.LANCZOS)
    thumb_fname = f"01_THUMBNAIL_{cover_color}.jpg"
    thumb_img.save(out_dir / thumb_fname, "JPEG", quality=92)
    outputs.append({
        "slot": 1,
        "kind": "thumbnail",
        "label": f"Kapak Thumbnail ({cover_color.replace('_', ' ')} · Yakın Kırpma)",
        "color": cover_color,
        "filename": thumb_fname,
        "url": f"/api/etsy/mockups/packs/{pack_id}/{thumb_fname}",
    })

    # Slots 2..9: 8 Color Mockups
    for idx, ckey in enumerate(selected, start=2):
        im_out = cover_full if ckey == cover_color else render_on_color(ckey)
        fname = f"{idx:02d}_Mockup_{ckey}.jpg"
        im_out.save(out_dir / fname, "JPEG", quality=91)
        outputs.append({
            "slot": idx,
            "kind": "mockup",
            "label": f"{ckey.replace('_', ' ')} (Comfort Colors 1717)",
            "color": ckey,
            "filename": fname,
            "url": f"/api/etsy/mockups/packs/{pack_id}/{fname}",
        })

    # Slot 9 & 10: Size Chart + 15-Color Chart
    size_fname = "09_Size_Chart_CC1717.jpg"
    color_fname = "10_Color_Chart_15Colors.jpg"
    _make_chart_image("size", out_dir / size_fname, list(available.keys()))
    _make_chart_image("color", out_dir / color_fname, list(available.keys()))
    outputs.append({"slot": 9, "kind": "chart", "label": "Beden Tablosu (CC 1717)", "color": "Chart", "filename": size_fname, "url": f"/api/etsy/mockups/packs/{pack_id}/{size_fname}"})
    outputs.append({"slot": 10, "kind": "chart", "label": "15 Renk Kartelası", "color": "Chart", "filename": color_fname, "url": f"/api/etsy/mockups/packs/{pack_id}/{color_fname}"})

    # Bundle all 10 images into a 1-click ZIP
    zip_fname = f"{pack_id}_10_Gorsel.zip"
    zip_path = out_dir / zip_fname
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for item in outputs:
            zf.write(out_dir / item["filename"], arcname=item["filename"])

    with DATA_LOCK:
        append_activity("pod-designer", f"10 Görsellik Watermelon Mocks paketi üretildi ({pack_id})", f"Kapak: {cover_color} · Opaklık %{int(op*100)} · {len(selected)} renk")

    return {
        "ok": True,
        "packId": pack_id,
        "coverColor": cover_color,
        "opacity": op,
        "count": len(outputs),
        "zipUrl": f"/api/etsy/mockups/packs/{pack_id}/{zip_fname}",
        "images": outputs,
    }


def calculate_etsy_profit(price_usd: float, blank: str = "Comfort Colors 1717") -> dict:
    price = max(10.0, float(price_usd or 29.99))
    b = (blank or "").lower()
    if "bella" in b or "3001" in b:
        prod_cost, ship_cost, provider = 10.25, 4.50, "Printify (Monster Digital / SwiftPOD)"
    elif "18000" in b or "sweat" in b or "hoodie" in b:
        prod_cost, ship_cost, provider = 16.50, 5.50, "Printify (Monster Digital)"
    else:
        prod_cost, ship_cost, provider = 13.25, 4.75, "Printify (SwiftPOD / Monster Digital)"

    listing_fee = 0.20
    transaction_fee = round(price * 0.065, 2)
    payment_fee = round(price * 0.04 + 0.25, 2)
    etsy_fees = round(listing_fee + transaction_fee + payment_fee, 2)
    total_cost = round(prod_cost + ship_cost + etsy_fees, 2)
    net_profit = round(price - total_cost, 2)
    margin_pct = round((net_profit / price) * 100, 1) if price > 0 else 0.0
    return {
        "priceUsd": round(price, 2),
        "prodCost": prod_cost,
        "shipCost": ship_cost,
        "etsyFees": etsy_fees,
        "totalCost": total_cost,
        "netProfit": net_profit,
        "marginPct": margin_pct,
        "provider": provider,
    }


def run_pod_qa_audit(item: dict) -> dict:
    title = str(item.get("title", "")).strip()
    slogan = str(item.get("slogan", "")).strip()
    prompt_txt = str(item.get("prompt", "") or item.get("designPrompt", "")).strip()
    desc = str(item.get("description", "")).strip()
    blank = str(item.get("blank", "Comfort Colors 1717")).strip()
    style = str(item.get("styleType", "") or item.get("style", "")).strip()
    price_usd = float(item.get("priceUsd") or 29.99)
    tags_raw = item.get("tags") or []
    if isinstance(tags_raw, str):
        tags = [t.strip() for t in tags_raw.split(",") if t.strip()]
    else:
        tags = [str(t).strip() for t in tags_raw if str(t).strip()]

    blob = " ".join([title, slogan, prompt_txt, desc, " ".join(tags)]).lower()
    tm_hits = [w for w in TRADEMARK_WATCHLIST if re.search(r"\b" + re.escape(w) + r"\b", blob)]

    gates = []
    # Gate 1: Trademark & Copyright (30)
    if tm_hits:
        g1_score, g1_status = 0, "fail"
        g1_detail = f"KIRMIZI ÇİZGİ: Riskli marka/IP tespit edildi ({', '.join(tm_hits[:4])}). Kesinlikle temizlenmeli."
    else:
        g1_score, g1_status = 30, "pass"
        g1_detail = "Yasaklı marka/telif listesi temiz (USPTO manuel son kontrol önerilir)."
    gates.append({"id": "trademark", "name": "USPTO / Telif Güvenliği", "score": g1_score, "max": 30, "status": g1_status, "detail": g1_detail})

    # Gate 2: Etsy SEO Technical + Lesson 6 Audit Rules (25)
    t_len = len(title)
    over_tags = [t for t in tags if len(t) > 20]
    unique_tags = len({t.lower() for t in tags})
    tr_chars_found = sorted(set(TURKISH_CHAR_RE.findall(title + " " + " ".join(tags))))
    generic_hits = [t for t in tags if t.lower() in GENERIC_CTR_KILLER_TAGS]

    # Duplicate title check against existing listings (Lesson 6 rule)
    dup_title = False
    try:
        existing_l = read_json(ETSY_LISTINGS_PATH, {"listings": []}).get("listings", [])
        norm_t = re.sub(r"\s+", " ", title.lower()).strip()
        if norm_t:
            dup_title = any(
                re.sub(r"\s+", " ", str(x.get("title", "")).lower()).strip() == norm_t
                and str(x.get("id", "")) != str(item.get("id", ""))
                for x in existing_l
            )
    except Exception:
        dup_title = False

    seo_issues = []
    g2_score = 25
    if t_len < 120 or t_len > 140:
        g2_score -= 6
        seo_issues.append(f"Başlık {t_len} krk (Ders 6 hedefi: 130–140)")
    if len(tags) != 13:
        g2_score -= 8
        seo_issues.append(f"{len(tags)}/13 etiket (tümü dolmalı)")
    if over_tags:
        g2_score -= 5
        seo_issues.append(f"{len(over_tags)} etiket >20 krk")
    if unique_tags < len(tags):
        g2_score -= 3
        seo_issues.append("tekrar eden etiket var")
    if tr_chars_found:
        g2_score -= 7
        seo_issues.append(f"Türkçe karakter tespit edildi ({''.join(tr_chars_found)}) — İngilizce karakter kullan")
    if generic_hits:
        g2_score -= 5
        seo_issues.append(f"CTR öldüren genel etiket ({', '.join(generic_hits[:3])})")
    if dup_title:
        g2_score -= 6
        seo_issues.append("Aynı başlık mağazada zaten var (Ders 6: her ürüne farklı başlık)")
    g2_score = max(0, g2_score)
    g2_status = "pass" if g2_score >= 21 else ("warn" if g2_score >= 13 else "fail")
    g2_detail = "130–140 krk başlık, 13/13 yüksek niyetli etiket, sıfır Türkçe karakter ve özgün başlık doğrulandı." if not seo_issues else "Eksikler: " + " · ".join(seo_issues)
    gates.append({"id": "seo", "name": "Etsy SEO + Ders 6 Denetimi", "score": g2_score, "max": 25, "status": g2_status, "detail": g2_detail})

    # Gate 3: Profit & Pricing (20)
    profit = calculate_etsy_profit(price_usd, blank)
    if profit["netProfit"] >= 7.0 and profit["marginPct"] >= 25.0:
        g3_score, g3_status = 20, "pass"
        g3_detail = f"Net kâr ${profit['netProfit']} (%{profit['marginPct']} marj) — sağlıklı eşik üstünde."
    elif profit["netProfit"] >= 4.5:
        g3_score, g3_status = 12, "warn"
        g3_detail = f"Net kâr ${profit['netProfit']} (%{profit['marginPct']} marj) — fiyatı $29.99–$32.99 bandına çekmek önerilir."
    else:
        g3_score, g3_status = 4, "fail"
        g3_detail = f"Net kâr çok düşük (${profit['netProfit']} / %{profit['marginPct']}). Reklam payı kalmıyor."
    gates.append({"id": "profit", "name": "Net Kâr & Fiyat Güvenliği", "score": g3_score, "max": 20, "status": g3_status, "detail": g3_detail})

    # Gate 4: Design & Originality (15)
    g4_score = 0
    if len(prompt_txt) >= 60:
        g4_score += 10
    elif len(prompt_txt) >= 25:
        g4_score += 5
    if style:
        g4_score += 5
    g4_status = "pass" if g4_score >= 14 else ("warn" if g4_score >= 8 else "fail")
    g4_detail = f"Tarz ({style or 'Belirsiz'}) ve DTG baskı prompt'u hazır." if g4_score >= 14 else "DTG baskı prompt'u kısa veya tarz eksik."
    gates.append({"id": "design", "name": "Tasarım & 2x Özgünlük", "score": g4_score, "max": 15, "status": g4_status, "detail": g4_detail})

    # Gate 5: Listing & Mockup Readiness (10)
    g5_score = 0
    if len(desc) >= 80:
        g5_score += 6
    elif len(desc) >= 30:
        g5_score += 3
    if blank:
        g5_score += 4
    g5_status = "pass" if g5_score >= 9 else ("warn" if g5_score >= 5 else "fail")
    g5_detail = f"{blank or 'Blank seçilmedi'} açıklaması ve kargo/bakım detayları hazır." if g5_score >= 9 else "Ürün açıklaması veya blank bilgisi zenginleştirilmeli."
    gates.append({"id": "listing", "name": "Listeleme & Blank Hazırlığı", "score": g5_score, "max": 10, "status": g5_status, "detail": g5_detail})

    total = sum(g["score"] for g in gates)
    if tm_hits or total < 55:
        verdict = "RED"
    elif total >= 82 and all(g["status"] != "fail" for g in gates):
        verdict = "GEÇTİ"
    else:
        verdict = "REVİZE"

    return {
        "score": total,
        "verdict": verdict,
        "passed": verdict == "GEÇTİ",
        "tmHits": tm_hits,
        "profit": profit,
        "gates": gates,
        "checkedAt": now_iso(),
        "checkedBy": "Selim (@pod-qa)",
    }


def _clean_tag_20(raw: str) -> str:
    txt = re.sub(r"[^a-zA-Z0-9\s\-]", "", str(raw or "")).strip().lower()
    txt = re.sub(r"\s+", " ", txt)
    if len(txt) <= 20:
        return txt
    words = txt.split()
    out = ""
    for w in words:
        cand = f"{out} {w}".strip()
        if len(cand) <= 20:
            out = cand
        else:
            break
    return out or txt[:20].strip()


def build_fallback_etsy_pack(niche: str, style: str, blank: str, angle: str = "") -> dict:
    clean_niche = re.sub(r"\s+", " ", niche.strip()) or "Sourdough Baker"
    short_niche = " ".join(clean_niche.split()[:3])
    style_short = style.split("/")[0].strip() if style else "Vintage"
    slogan = f"{short_niche.title()} Club" if len(short_niche.split()) <= 2 else short_niche.title()
    title_parts = [
        f"{style_short} {clean_niche.title()} Shirt",
        f"Retro {short_niche.title()} Tee",
        f"{blank} Heavyweight Unisex T-Shirt",
        f"Gift for {short_niche.title()} Lovers",
    ]
    title = ", ".join(title_parts)[:140]
    raw_tags = [
        f"{short_niche} shirt",
        f"{short_niche} tee",
        f"vintage {short_niche}",
        f"{short_niche} gift",
        f"{short_niche} lover",
        f"retro {short_niche}",
        f"{style_short} graphic tee",
        "comfort colors 1717" if "comfort" in blank.lower() else "bella canvas 3001",
        "garment dyed shirt",
        "unisex vintage tee",
        "aesthetic graphic",
        "trendy gift shirt",
        "casual cotton tee",
    ]
    tags = []
    seen = set()
    for rt in raw_tags:
        ct = _clean_tag_20(rt)
        if ct and ct not in seen:
            seen.add(ct)
            tags.append(ct)
    extra_pool = ["retro t shirt", "oversized tee", "gift for her", "gift for him", "heavyweight tee", "custom graphic"]
    for ep in extra_pool:
        if len(tags) >= 13:
            break
        ct = _clean_tag_20(ep)
        if ct and ct not in seen:
            seen.add(ct)
            tags.append(ct)

    angle_note = f" Creative differentiator: {angle}." if angle else ""
    design_prompt = (
        f"2D flat vector t-shirt graphic design ONLY on solid transparent/clean background, NO mockup, NO shirt, NO model. "
        f"Theme: '{slogan}' ({clean_niche}). Style: {style}, crisp distressed vintage screenprint ink texture, "
        f"balanced retro badge typography, limited 3-color muted heritage palette (cream, terracotta, charcoal), "
        f"high contrast for dark garment DTG printing, 4500x5400px 300 DPI print-ready artwork.{angle_note}"
    )
    description = (
        f"{title}\n\n"
        f"✨ Elevate your everyday wardrobe with this original {style_short} {clean_niche.title()} graphic tee.\n\n"
        f"👕 WHY YOU'LL LOVE IT:\n"
        f"• Printed on genuine {blank} (100% ring-spun US cotton, garment-dyed heavyweight comfort)\n"
        f"• Crisp eco-friendly DTG ink designed to stay vibrant wash after wash\n"
        f"• Relaxed unisex fit — size up 1–2 sizes for a trendy oversized look\n"
        f"• Thoughtful gift for {clean_niche.lower()} enthusiasts, birthdays, and holidays\n\n"
        f"📦 PROCESSING & SHIPPING:\n"
        f"Made to order in 2–4 business days. Fast tracked US shipping.\n\n"
        f"🧼 CARE INSTRUCTIONS:\n"
        f"Wash inside out in cold water with similar colors. Tumble dry low or hang dry. Do not iron directly over print."
    )
    return {
        "slogan": slogan,
        "title": title,
        "tags": tags[:13],
        "description": description,
        "designPrompt": design_prompt,
        "source": "Akıllı Şablon Motoru",
    }


def run_etsy_pod_pipeline(niche: str, style: str, blank: str, price_usd: float = 29.99, angle: str = "") -> dict:
    # Step 1: Arda (@pod-hunter) pre-validation
    niche_clean = re.sub(r"\s+", " ", (niche or "").strip())
    if not niche_clean:
        return {"ok": False, "error": "Niş veya anahtar kelime zorunludur."}

    # Step 2 & 3: Lina (@pod-designer) + Mert (@pod-seo) — try Gemini AI first, fallback cleanly
    pack = None
    ai_used = False
    if _get_gemini_api_key():
        ai_res = ai_generate_etsy_pack(niche_clean, style, blank)
        if ai_res.get("ok") and isinstance(ai_res.get("pack"), dict):
            pack = ai_res["pack"]
            pack["source"] = "Gemini AI (gemini-4-hydrogen)"
            ai_used = True
    if not pack:
        pack = build_fallback_etsy_pack(niche_clean, style, blank, angle)

    # Normalize tags to <=20 chars & unique 13
    norm_tags = []
    seen = set()
    for t in (pack.get("tags") or []):
        ct = _clean_tag_20(t)
        if ct and ct not in seen:
            seen.add(ct)
            norm_tags.append(ct)
    if len(norm_tags) < 13:
        fb = build_fallback_etsy_pack(niche_clean, style, blank, angle)["tags"]
        for t in fb:
            if len(norm_tags) >= 13:
                break
            if t not in seen:
                seen.add(t)
                norm_tags.append(t)

    # Step 4: Ece (@pod-ops) profit calculation
    profit = calculate_etsy_profit(price_usd, blank)

    # Step 5: Selim (@pod-qa) 5-gate audit
    listing_payload = {
        "title": str(pack.get("title", "")).strip()[:140],
        "slogan": str(pack.get("slogan", "")).strip(),
        "niche": niche_clean,
        "styleType": style,
        "blank": blank,
        "priceUsd": profit["priceUsd"],
        "prompt": str(pack.get("designPrompt", "") or pack.get("prompt", "")).strip(),
        "description": str(pack.get("description", "")).strip(),
        "tags": norm_tags[:13],
        "angle": angle,
    }
    qa = run_pod_qa_audit(listing_payload)

    trace = [
        {"agent": "pod-hunter", "name": "Arda", "status": "done", "summary": f"Niş hedeflendi: '{niche_clean}' ({style})"},
        {"agent": "pod-designer", "name": "Lina", "status": "done", "summary": f"Özgün slogan '{listing_payload['slogan']}' + 300 DPI DTG prompt hazırlandı ({pack.get('source')})"},
        {"agent": "pod-seo", "name": "Mert", "status": "done", "summary": f"{len(listing_payload['title'])} krk başlık + {len(listing_payload['tags'])}/13 etiket + açıklama üretildi"},
        {"agent": "pod-ops", "name": "Ece", "status": "done", "summary": f"${profit['priceUsd']} satış → ${profit['netProfit']} net kâr (%{profit['marginPct']} marj) · {profit['provider']}"},
        {"agent": "pod-qa", "name": "Selim", "status": "done" if qa["verdict"] == "GEÇTİ" else "warn", "summary": f"5 Kapılı QA Denetimi: {qa['score']}/100 ({qa['verdict']}) → Kurucu Onayına gönderildi"},
    ]

    ts = now_iso()
    with DATA_LOCK:
        l_store = read_json(ETSY_LISTINGS_PATH, {"nextId": 101, "listings": []})
        lid = f"EL-{int(l_store.get('nextId', 101))}"
        l_store["nextId"] = int(l_store.get("nextId", 101)) + 1
        listing_obj = {
            "id": lid,
            **listing_payload,
            "views": 0,
            "clicks": 0,
            "favorites": 0,
            "sales": 0,
            "status": "pending_approval",
            "qaScore": qa["score"],
            "qaVerdict": qa["verdict"],
            "createdAt": ts,
            "updatedAt": ts,
        }
        listing_obj.update(diagnose_etsy_listing(listing_obj))
        l_store.setdefault("listings", []).insert(0, listing_obj)
        write_json(ETSY_LISTINGS_PATH, l_store)

        a_store = read_json(ETSY_APPROVALS_PATH, {"nextId": 101, "approvals": []})
        aid = f"AP-{int(a_store.get('nextId', 101))}"
        a_store["nextId"] = int(a_store.get("nextId", 101)) + 1
        approval_obj = {
            "id": aid,
            "listingId": lid,
            "venture": "etsy",
            "type": "etsy_listing_pack",
            "status": "pending",
            "founderNote": "",
            "aiUsed": ai_used,
            "source": pack.get("source", ""),
            "item": listing_payload,
            "profit": profit,
            "qa": qa,
            "pipelineTrace": trace,
            "createdAt": ts,
            "updatedAt": ts,
        }
        a_store.setdefault("approvals", []).insert(0, approval_obj)
        write_json(ETSY_APPROVALS_PATH, a_store)

        append_activity(
            "pod-qa",
            f"6 Ajanlı Zincir tamamlandı → Onay Bekliyor ({aid} · QA {qa['score']}/100)",
            f"{listing_payload['title'][:75]} · Net Kâr: ${profit['netProfit']}",
        )

    return {"ok": True, "approval": approval_obj, "listing": listing_obj}

DATA_LOCK = threading.Lock()


def _get_gemini_api_key() -> str:
    cfg = read_json(ETSY_CONFIG_PATH, {})
    return str(cfg.get("geminiApiKey", "")).strip() or os.environ.get("GEMINI_API_KEY", "").strip()


def _make_gemini_client():
    api_key = _get_gemini_api_key()
    if not api_key:
        return None, "Gemini API anahtarı tanımlı değil. Sağ üstten ⚙ Gemini AI butonundan ekle."
    try:
        from google import genai
        return genai.Client(api_key=api_key), ""
    except Exception as exc:
        return None, f"google-genai SDK yüklenemedi: {exc}"


def ai_generate_etsy_pack(niche: str, style: str, blank: str) -> dict:
    client, err = _make_gemini_client()
    if not client:
        return {"ok": False, "needsKey": True, "error": err}
    prompt = (
        f"You are an expert Etsy Print-on-Demand T-Shirt strategist, designer, and SEO specialist.\n"
        f"Niche/Topic: {niche}\nStyle: {style}\nBlank: {blank}\n\n"
        "Create ONE original, trademark-free, high-converting Etsy t-shirt product package.\n"
        "Return ONLY valid JSON with these exact keys:\n"
        '{"slogan": "...", "title": "...", "tags": ["tag1", ... 13 items], "description": "...", "designPrompt": "..."}\n'
        "Rules:\n"
        "- title: max 140 chars, include main buyer keyword in first 40 chars and include the blank name.\n"
        "- tags: EXACTLY 13 tags, EACH tag max 20 characters, no duplicate tags, high buyer-intent long-tail phrases.\n"
        "- designPrompt: detailed English DTG print-ready 2D vector/graphic prompt (no mockup, no shirt, crisp edges, 4500x5400px 300 DPI).\n"
        "- description: persuasive English Etsy description with fabric, fit, care bullets.\n"
        "- Zero trademarked brands, movies, celebrities, or copyrighted quotes."
    )
    try:
        interaction = client.interactions.create(model="gemini-4-hydrogen", input=prompt)
        raw = (interaction.output_text or "").strip()
        m = re.search(r"\{[\s\S]*\}", raw)
        parsed = json.loads(m.group(0) if m else raw)
        tags = [str(t).strip()[:20] for t in (parsed.get("tags") or []) if str(t).strip()][:13]
        return {
            "ok": True,
            "slogan": str(parsed.get("slogan", "")).strip(),
            "title": str(parsed.get("title", "")).strip()[:140],
            "tags": tags,
            "description": str(parsed.get("description", "")).strip(),
            "designPrompt": str(parsed.get("designPrompt", "")).strip(),
        }
    except Exception as exc:
        return {"ok": False, "error": f"Gemini SEO/Tasarım hatası: {exc}"}


def ai_generate_design_image(prompt_text: str) -> dict:
    client, err = _make_gemini_client()
    if not client:
        return {"ok": False, "needsKey": True, "error": err}
    try:
        interaction = client.interactions.create(
            model="gemini-nano-banana-2.1",
            input=prompt_text,
            response_modalities=["image"],
        )
        img = getattr(interaction, "output_image", None)
        if not img or not getattr(img, "data", None):
            return {"ok": False, "error": "Görsel verisi dönmedi. Prompt'u sadeleştirip tekrar dene."}
        ETSY_DESIGNS_DIR.mkdir(parents=True, exist_ok=True)
        mime = str(getattr(img, "mime_type", "image/png") or "image/png")
        ext = "png" if "png" in mime else ("webp" if "webp" in mime else "jpg")
        fname = f"design-{int(datetime.datetime.now().timestamp())}.{ext}"
        out_path = ETSY_DESIGNS_DIR / fname
        raw_bytes = base64.b64decode(img.data) if isinstance(img.data, str) else img.data
        out_path.write_bytes(raw_bytes)
        append_activity("pod-designer", "AI ile tişört tasarım görseli üretildi", fname)
        return {"ok": True, "fileName": fname, "imageUrl": f"/api/etsy/designs/{fname}"}
    except Exception as exc:
        return {"ok": False, "error": f"Gemini Görsel üretim hatası: {exc}"}


def ai_analyze_competitor_image(image_b64: str, mime_type: str, note: str = "") -> dict:
    client, err = _make_gemini_client()
    if not client:
        return {"ok": False, "needsKey": True, "error": err}
    clean_b64 = image_b64.split(",", 1)[-1].strip()
    instruction = (
        "Sen bir Etsy Print-on-Demand Tasarım Direktörüsün (@pod-designer Lina). "
        "Bu rakip Etsy mağazası/ürün ekran görüntüsünü Türkçe olarak analiz et:\n"
        "1) Baskın Tasarım Tarzı & Font Ailesi\n"
        "2) Renk Paleti & Tişört Kalıbı/Mockup Stili\n"
        "3) Bu mağaza tek bir tutarlı tarza sahip mi? (Evet/Hayır + neden)\n"
        "4) Birebir kopyalamadan aynı kanıtlanmış tarzda telifsiz 5 yeni T-Shirt fikri (İngilizce slogan + kısa açıklama).\n"
        + (f"Kullanıcı notu: {note}" if note else "")
    )
    try:
        interaction = client.interactions.create(
            model="gemini-4-hydrogen",
            input=[
                {"type": "image", "mime_type": mime_type or "image/png", "data": clean_b64},
                {"type": "text", "text": instruction},
            ],
        )
        return {"ok": True, "analysis": (interaction.output_text or "").strip()}
    except Exception as exc:
        return {"ok": False, "error": f"Görsel analiz hatası: {exc}"}


def diagnose_etsy_listing(item: dict) -> dict:
    """Etsy POD 14-21 günlük veri karar ağacına göre otomatik tanı ve sorumlu ajan üretir."""
    views = max(0, int(item.get("views") or 0))
    clicks = max(0, int(item.get("clicks") or 0))
    favs = max(0, int(item.get("favorites") or 0))
    sales = max(0, int(item.get("sales") or 0))
    ctr = round((clicks / views) * 100, 2) if views > 0 else 0.0

    if sales >= 1:
        return {"ctr": ctr, "diagnosis": "ALTIN KAZANAN — 5 VARYASYON ÜRET", "owner": "@pod-gm", "level": "win"}
    if views < 50:
        return {"ctr": ctr, "diagnosis": "İZLENME DÜŞÜK — BAŞLIK & 13 ETİKETİ DEĞİŞTİR", "owner": "@pod-seo", "level": "verify"}
    if ctr < 1.5:
        return {"ctr": ctr, "diagnosis": "CTR DÜŞÜK (<%1.5) — 1. MOCKUP'I DEĞİŞTİR", "owner": "@pod-designer", "level": "test"}
    if clicks >= 10 or favs >= 3:
        return {"ctr": ctr, "diagnosis": "TIK VAR SATIŞ YOK — FİYAT / KARGO TEST ET", "owner": "@pod-ops", "level": "pass"}
    return {"ctr": ctr, "diagnosis": "VERİ TOPLANIYOR (14 GÜN BEKLE)", "owner": "@pod-gm", "level": "verify"}


def _parse_human_int(raw) -> int:
    s = str(raw or "").strip().lower().replace(",", "").replace("+", "")
    if not s:
        return 0
    m = re.search(r"(\d+(?:\.\d+)?)\s*([km])?", s)
    if not m:
        return 0
    val = float(m.group(1))
    suf = m.group(2)
    if suf == "k":
        val *= 1000
    elif suf == "m":
        val *= 1_000_000
    return max(0, int(round(val)))


def _parse_age_months(raw) -> tuple[int, int]:
    """eRank 'Opened / Age / Since' değerini (age_months, opened_year) olarak çözer."""
    s = str(raw or "").strip().lower()
    now_dt = datetime.datetime.now()
    if not s:
        return 12, now_dt.year
    # Örn: "6 months", "10 mo"
    m_mo = re.search(r"(\d+)\s*(?:month|months|mo|ay)", s)
    if m_mo:
        mo = max(1, int(m_mo.group(1)))
        yr = max(2005, now_dt.year - (mo // 12))
        return mo, yr
    # Örn: "180 days", "90 d"
    m_day = re.search(r"(\d+)\s*(?:day|days|gün)", s)
    if m_day:
        mo = max(1, int(round(int(m_day.group(1)) / 30.0)))
        yr = max(2005, now_dt.year - (mo // 12))
        return mo, yr
    # Örn: "2025", "Jan 2026", "2026-07-15"
    m_yr = re.search(r"(20\d{2})", s)
    if m_yr:
        yr = int(m_yr.group(1))
        month_names = {
            "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
            "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
        }
        mo_num = 6
        for k, v in month_names.items():
            if k in s:
                mo_num = v
                break
        m_iso = re.search(r"20\d{2}[-/](\d{1,2})", s)
        if m_iso:
            mo_num = max(1, min(12, int(m_iso.group(1))))
        diff = (now_dt.year - yr) * 12 + (now_dt.month - mo_num)
        return max(1, diff), yr
    # Saf sayı ise ay varsay
    if s.isdigit():
        mo = max(1, int(s))
        return mo, max(2005, now_dt.year - (mo // 12))
    return 12, now_dt.year


def import_erank_text(
    raw_text: str,
    style_type: str = "Vintage / Retro Distressed",
    niche: str = "eRank Import",
    age_range: str = "0_12",
    min_daily: float = 1.0,
) -> dict:
    """eRank CSV veya kopyala-yapıştır (TSV) verisini parse edip yaş + günlük satış filtresinden geçirir."""
    text = (raw_text or "").strip()
    if not text:
        return {"ok": False, "error": "eRank CSV veya tablo verisi boş."}

    # Ayırıcı tespiti (Tab mı, virgül mü, noktalı virgül mü?)
    first_line = text.splitlines()[0]
    if "\t" in first_line:
        delim = "\t"
    elif first_line.count(";") > first_line.count(","):
        delim = ";"
    else:
        delim = ","

    reader = csv.DictReader(io.StringIO(text), delimiter=delim)
    if not reader.fieldnames:
        return {"ok": False, "error": "Başlık satırı okunamadı."}

    def pick(row: dict, candidates: tuple[str, ...]) -> str:
        for k, v in row.items():
            if not k:
                continue
            kl = k.strip().lower()
            if any(c in kl for c in candidates):
                val = str(v or "").strip()
                if val:
                    return val
        return ""

    total_rows = 0
    added = 0
    updated = 0
    skipped_slow = 0
    skipped_age = 0
    skipped_invalid = 0

    with DATA_LOCK:
        store = read_json(ETSY_SHOPS_PATH, {"nextId": 101, "shops": []})
        by_name = {str(s.get("shopName", "")).lower(): s for s in store.get("shops", [])}
        ts = now_iso()

        for row in reader:
            total_rows += 1
            shop_name = pick(row, ("shop name", "shop", "store", "seller", "mağaza"))
            shop_url = pick(row, ("shop url", "store url", "url", "link"))
            if not shop_name and shop_url:
                m = re.search(r"etsy\.com/shop/([A-Za-z0-9_-]+)", shop_url, re.I)
                if m:
                    shop_name = m.group(1)
            shop_name = re.sub(r"\s+", "", shop_name)
            if not shop_name:
                skipped_invalid += 1
                continue

            if not shop_url:
                shop_url = f"https://www.etsy.com/shop/{shop_name}"

            sales = _parse_human_int(pick(row, ("total sales", "sales", "sold", "satış")))
            daily_raw = pick(row, ("daily sales", "sales/day", "avg daily", "günlük"))
            listings = max(1, _parse_human_int(pick(row, ("active listings", "listings", "products", "ürün"))) or 50)
            age_raw = pick(row, ("opened", "shop age", "age", "since", "created", "year", "yaş"))
            age_months, opened_year = _parse_age_months(age_raw)
            top_title = pick(row, ("top listing", "listing title", "title", "product", "keyword"))
            price_raw = pick(row, ("price", "avg price", "fiyat"))
            try:
                price_val = float(re.sub(r"[^\d.]", "", price_raw) or 28.99)
            except ValueError:
                price_val = 28.99

            if daily_raw:
                try:
                    daily = float(re.sub(r"[^\d.]", "", daily_raw) or 0)
                except ValueError:
                    daily = 0.0
                if sales == 0 and daily > 0:
                    sales = int(round(daily * age_months * 30))
            else:
                daily = (sales / max(1.0, age_months * 30)) if sales > 0 else 0.0

            if age_range != "all" and not _matches_age_range(age_months, age_range):
                skipped_age += 1
                continue

            if min_daily > 0 and daily < min_daily:
                skipped_slow += 1
                continue

            key = shop_name.lower()
            if key in by_name:
                target = by_name[key]
                if sales > 0:
                    target["totalSales"] = sales
                target["activeListings"] = listings
                target["shopAgeMonths"] = age_months
                target["openedYear"] = opened_year
                if top_title:
                    target["topProductTitle"] = top_title
                target["topProductPrice"] = price_val
                target["status"] = "benchmark"
                sc, verd = score_etsy_shop(target)
                target["score"] = sc
                target["verdict"] = verd
                target["updatedAt"] = ts
                updated += 1
            else:
                nid = int(store.get("nextId", 101))
                store["nextId"] = nid + 1
                obj = {
                    "id": f"SH-{nid}",
                    "shopName": shop_name,
                    "shopUrl": shop_url,
                    "niche": niche or "eRank Import",
                    "styleType": style_type or "Vintage / Retro Distressed",
                    "styleConsistency": "consistent",
                    "totalSales": sales,
                    "activeListings": listings,
                    "shopAgeMonths": age_months,
                    "openedYear": opened_year,
                    "replicability": "easy",
                    "mockupStyle": "Comfort Colors / Graphic Tee",
                    "designFormula": f"eRank verisi ({opened_year}): {sales:,} satış (~{daily:.1f} tişört/gün).",
                    "topProductTitle": top_title or f"{niche} — En Çok Satan Ürün",
                    "topProductPrice": price_val,
                    "status": "benchmark",
                    "createdAt": ts,
                    "updatedAt": ts,
                }
                sc, verd = score_etsy_shop(obj)
                obj["score"] = sc
                obj["verdict"] = verd
                store.setdefault("shops", []).insert(0, obj)
                by_name[key] = obj
                added += 1

        if added > 0 or updated > 0:
            write_json(ETSY_SHOPS_PATH, store)
            append_activity(
                "cro",
                f"eRank içe aktarma: +{added} yeni, {updated} güncellendi",
                f"{total_rows} satır tarandı ({skipped_slow} yavaş, {skipped_age} yaş dışı elendi).",
            )

    return {
        "ok": True,
        "totalRows": total_rows,
        "added": added,
        "updated": updated,
        "skippedSlow": skipped_slow,
        "skippedAge": skipped_age,
        "skippedInvalid": skipped_invalid,
    }


def _get_etsy_x_api_key() -> str:
    cfg = read_json(ETSY_CONFIG_PATH, {})
    ks = str(cfg.get("etsyApiKey", "")).strip() or os.environ.get("ETSY_API_KEY", "").strip()
    ss = str(cfg.get("etsySharedSecret", "")).strip() or os.environ.get("ETSY_SHARED_SECRET", "").strip()
    if not ks:
        return ""
    if ":" in ks or not ss:
        return ks
    return f"{ks}:{ss}"


def _etsy_api_get(endpoint: str, api_key: str) -> tuple[dict | None, str]:
    url = f"https://api.etsy.com/v3/application/{endpoint.lstrip('/')}"
    req = urllib.request.Request(
        url,
        headers={
            "x-api-key": api_key.strip(),
            "Accept": "application/json",
            "User-Agent": "BusinessAssistantHQ/1.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            return json.loads(resp.read().decode("utf-8", errors="replace")), ""
    except urllib.error.HTTPError as e:
        try:
            body = e.read().decode("utf-8", errors="replace")[:200]
        except OSError:
            body = str(e)
        return None, f"HTTP {e.code}: {body}"
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError) as e:
        return None, str(e)


def _matches_age_range(age_months: int, age_range: str) -> bool:
    if age_range == "0_6":
        return 0 < age_months <= 6
    if age_range == "6_12":
        return 6 < age_months <= 12
    if age_range == "0_12":
        return 0 < age_months <= 12
    if age_range == "0_24":
        return age_months <= 24
    return True


def live_scan_etsy_api(
    seed: str,
    style_key: str = "all",
    round_num: int = 1,
    age_range: str = "0_12",
    min_daily: float = 1.0,
    max_pages_per_round: int = 12,
) -> dict:
    """Resmi Etsy Open API v3 ile yapay mağaza sınırı olmadan çekebildiği kadar genç & hızlı mağaza tarar."""
    api_key = _get_etsy_x_api_key()
    if not api_key:
        return {"ok": False, "needsKey": True, "error": "Etsy Open API v3 Keystring + Shared Secret tanımlı değil."}

    mods = STYLE_MODIFIERS.get(style_key, [])
    style_word = mods[0] if mods else "comfort colors"
    kw = f"{seed} {style_word} shirt".strip()
    start_offset = max(0, (int(round_num) - 1) * max_pages_per_round * 100)

    shop_top_listing: dict[int, dict] = {}
    last_err = ""
    pages_scanned = 0
    for page_idx in range(max_pages_per_round):
        cur_offset = start_offset + (page_idx * 100)
        ep = f"listings/active?keywords={urllib.parse.quote_plus(kw)}&limit=100&offset={cur_offset}&sort_on=score"
        data, err = _etsy_api_get(ep, api_key)
        if err:
            last_err = err
            break
        results_page = (data or {}).get("results") or []
        if not results_page:
            break
        pages_scanned += 1
        for lst in results_page:
            sid = lst.get("shop_id")
            if sid and sid not in shop_top_listing:
                price_obj = lst.get("price") or {}
                amt = float(price_obj.get("amount") or 2899)
                div = float(price_obj.get("divisor") or 100)
                shop_top_listing[int(sid)] = {
                    "title": str(lst.get("title", ""))[:120],
                    "url": str(lst.get("url", "")),
                    "price": round(amt / max(1.0, div), 2),
                }
        if len(results_page) < 100:
            break

    if not shop_top_listing:
        return {"ok": False, "needsKey": False, "error": last_err or "Etsy API sonuç döndürmedi."}

    now_ts = datetime.datetime.now().timestamp()
    found: list[dict] = []

    def fetch_shop(sid: int):
        info, _ = _etsy_api_get(f"shops/{sid}", api_key)
        if not info or not info.get("shop_name"):
            return None
        created_ts = float(info.get("create_date") or info.get("created_timestamp") or 0)
        age_months = max(1, int((now_ts - created_ts) / (30 * 86400))) if created_ts > 0 else 24
        sales = int(info.get("transaction_sold_count") or 0)
        listings = max(1, int(info.get("listing_active_count") or 1))
        daily = sales / max(1.0, age_months * 30)
        if not _matches_age_range(age_months, age_range) or daily < max(0.0, float(min_daily)):
            return None
        top_lst = shop_top_listing.get(sid, {})
        opened_year = datetime.datetime.fromtimestamp(created_ts).year if created_ts > 0 else 2025
        shop_obj = {
            "shopName": str(info.get("shop_name")),
            "shopUrl": str(info.get("url") or f"https://www.etsy.com/shop/{info.get('shop_name')}"),
            "niche": seed,
            "styleType": STYLE_MODIFIERS.get(style_key, ["Vintage / Retro Distressed"])[0] if style_key != "all" else "Vintage / Retro Distressed",
            "styleConsistency": "consistent",
            "totalSales": sales,
            "activeListings": listings,
            "shopAgeMonths": age_months,
            "openedYear": opened_year,
            "replicability": "easy",
            "mockupStyle": "Comfort Colors / Graphic Tee",
            "designFormula": f"Etsy API canlı tarama ({seed}): {opened_year} açılışlı, {sales:,} satış (~{daily:.1f} tişört/gün).",
            "topProductTitle": top_lst.get("title", ""),
            "topProductUrl": top_lst.get("url", ""),
            "topProductPrice": top_lst.get("price", 28.99),
            "status": "benchmark",
        }
        sc, verd = score_etsy_shop(shop_obj)
        shop_obj["score"] = sc
        shop_obj["verdict"] = verd
        return shop_obj

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for res in pool.map(fetch_shop, list(shop_top_listing.keys())):
            if res:
                found.append(res)

    added = 0
    updated = 0
    with DATA_LOCK:
        store = read_json(ETSY_SHOPS_PATH, {"nextId": 101, "shops": []})
        by_name = {str(s.get("shopName", "")).lower(): s for s in store.get("shops", [])}
        ts = now_iso()
        for sh in found:
            key = sh["shopName"].lower()
            if key in by_name:
                target = by_name[key]
                if target.get("status") == "rejected":
                    continue
                target["totalSales"] = sh["totalSales"]
                target["activeListings"] = sh["activeListings"]
                target["shopAgeMonths"] = sh["shopAgeMonths"]
                target["openedYear"] = sh["openedYear"]
                if sh.get("topProductTitle"):
                    target["topProductTitle"] = sh["topProductTitle"]
                if sh.get("topProductUrl"):
                    target["topProductUrl"] = sh["topProductUrl"]
                target["topProductPrice"] = sh["topProductPrice"]
                target["score"] = sh["score"]
                target["verdict"] = sh["verdict"]
                target["updatedAt"] = ts
                updated += 1
                continue
            nid = int(store.get("nextId", 101))
            store["nextId"] = nid + 1
            sh["id"] = f"SH-{nid}"
            sh["createdAt"] = ts
            sh["updatedAt"] = ts
            store.setdefault("shops", []).insert(0, sh)
            by_name[key] = sh
            added += 1
        if added > 0 or updated > 0:
            write_json(ETSY_SHOPS_PATH, store)
            append_activity(
                "cro",
                f"Etsy API derin tarama: +{added} yeni, {updated} güncellendi",
                f"{seed} (Tur #{round_num}, {pages_scanned} sayfa / {len(shop_top_listing)} benzersiz mağaza incelendi)",
            )

    return {
        "ok": True,
        "added": added,
        "updated": updated,
        "inspectedShops": len(shop_top_listing),
        "matchedCount": len(found),
        "pagesScanned": pages_scanned,
        "round": round_num,
    }

STYLE_MODIFIERS = {
    "all": [],
    "vintage": ["vintage", "retro", "comfort colors"],
    "minimalist": ["minimalist", "aesthetic", "simple"],
    "bootleg": ["bootleg", "90s", "retro graphic"],
    "collegiate": ["varsity", "collegiate", "embroidered look"],
    "botanical": ["botanical", "line art", "cottagecore"],
    "groovy": ["groovy", "retro groovy", "pastel"],
}


def score_etsy_shop(shop: dict) -> tuple[int, str]:
    """Rakip mağazayı Tarz Tutarlılığı + Gençlik + Aylık Satış Hızı (≥30/ay) kapılarıyla 0-100 puanlar."""
    consistency = str(shop.get("styleConsistency", "none")).lower()
    if consistency == "none":
        return 0, "ELE (Tarz Yok)"

    sales = max(0, int(shop.get("totalSales") or 0))
    listings = max(1, int(shop.get("activeListings") or 1))
    age_months = max(0, int(shop.get("shopAgeMonths") or 0))
    rep = str(shop.get("replicability", "medium")).lower()

    if age_months > 36:
        return 25, "ESKİ MAĞAZA (PAS)"

    # Zorunlu Aylık Satış Hızı Kapısı (satış girildiyse)
    monthly_sales = (sales / age_months) if (sales > 0 and age_months > 0) else 0.0
    if sales > 0 and age_months > 0 and monthly_sales < 30:
        return 15, "ELE (Yavaş Satış)"

    score = 0
    # 1. Tarz Tutarlılığı (max 30)
    score += 30 if consistency == "consistent" else 12

    # 2. Aylık Satış Hızı & Verimlilik (max 35)
    if sales == 0:
        score += 12  # Henüz satış girilmedi
    else:
        if monthly_sales >= 200:
            score += 25
        elif monthly_sales >= 80:
            score += 20
        elif monthly_sales >= 30:
            score += 14
        ratio = sales / listings
        if ratio >= 30:
            score += 10
        elif ratio >= 10:
            score += 7
        else:
            score += 3

    # 3. Mağaza Gençliği (max 20)
    if age_months <= 0:
        score += 10
    elif age_months <= 12:
        score += 20
    elif age_months <= 24:
        score += 14
    else:
        score += 5

    # 4. Tekrarlanabilirlik (max 15)
    score += {"easy": 15, "medium": 9, "hard": 3}.get(rep, 8)

    score = max(0, min(100, score))
    if sales == 0:
        return score, "SATIŞ KONTROLÜ"
    if score >= 78:
        verdict = "ALTIN MODEL"
    elif score >= 58:
        verdict = "İNCELE"
    else:
        verdict = "PAS GEÇ"
    return score, verdict


def score_etsy_candidate(item: dict) -> tuple[int, str]:
    """100 puanlık Etsy POD Outlier (kısa sürede çok satan + düşük rekabet + tutarlı tarz) skoru hesaplar."""
    tm = str(item.get("trademarkStatus", "check")).lower()
    if tm == "risky":
        return 0, "ELE (Telif/Marka)"

    if str(item.get("shopStyleConsistency", "consistent")).lower() == "none":
        return 0, "ELE (Tarzsız Mağaza)"

    results = int(item.get("etsyResults") or 0)
    age_days = int(item.get("listingAgeDays") or 0)
    est_sales = int(item.get("estMonthlySales") or 0)
    signal = str(item.get("demandSignal", "steady")).lower()
    small_shop = bool(item.get("smallShopProof", False))

    score = 0
    # 1. Rekabet (max 30)
    if results <= 0:
        score += 12  # Henüz Etsy'de doğrulanmadı
    elif results <= 1500:
        score += 30
    elif results <= 4000:
        score += 24
    elif results <= 10000:
        score += 15
    elif results <= 25000:
        score += 7
    else:
        score += 2

    # 2. Tazelik / Hızlı Satış Yaşı (max 25)
    if age_days <= 0:
        score += 10  # Henüz doğrulanmadı
    elif age_days <= 45:
        score += 25
    elif age_days <= 90:
        score += 20
    elif age_days <= 180:
        score += 14
    elif age_days <= 365:
        score += 7
    else:
        score += 3

    # 3. Talep & Satış İvmesi (max 25)
    signal_pts = {
        "bestseller": 15,
        "in_carts": 13,
        "popular_now": 11,
        "steady": 7,
        "weak": 2,
    }.get(signal, 5)
    score += signal_pts

    if est_sales >= 50:
        score += 10
    elif est_sales >= 20:
        score += 7
    elif est_sales >= 10:
        score += 4
    elif est_sales > 0:
        score += 2

    # 4. Küçük Mağaza Kanıtı (max 10)
    if small_shop:
        score += 10

    # 5. Trademark Temizliği (max 10)
    score += 10 if tm == "clean" else 4

    score = max(0, min(100, score))

    if results <= 0 and age_days <= 0:
        verdict = "DOĞRULA"
    elif score >= 78:
        verdict = "HEMEN ÜRET"
    elif score >= 58:
        verdict = "TEST ET"
    else:
        verdict = "PAS GEÇ"

    return score, verdict


def build_etsy_links(keyword: str) -> dict:
    q = urllib.parse.quote_plus(keyword.strip())
    return {
        "etsySearch": f"https://www.etsy.com/search?q={q}",
        "etsyNewest": f"https://www.etsy.com/search?q={q}&order=date_desc",
        "etsyBestseller": f"https://www.etsy.com/search?q={q}&explicit=1&is_best_seller=true",
        "googleTrends": f"https://trends.google.com/trends/explore?geo=US&q={q}",
        "uspto": f"https://tmsearch.uspto.gov/search/search-results",
        "erank": f"https://erank.com/keyword-tool?keywords={q}",
    }


def _fetch_google_suggest(query: str) -> list[str]:
    url = (
        "https://suggestqueries.google.com/complete/search"
        f"?client=firefox&hl=en&gl=us&q={urllib.parse.quote_plus(query)}"
    )
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
            if isinstance(data, list) and len(data) >= 2 and isinstance(data[1], list):
                return [str(s).strip() for s in data[1] if str(s).strip()]
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        pass
    return []


ROUND_SALES_BANDS = [
    '("500 sales" OR "1,000 sales" OR "1,500 sales")',
    '("2,000 sales" OR "2,500 sales" OR "3,000 sales")',
    '("4,000 sales" OR "5,000 sales" OR "6,000 sales")',
    '("7,000 sales" OR "8,000 sales" OR "10,000 sales")',
]

ROUND_QUERY_ANGLES = [
    ["shirt", "t shirt", "comfort colors shirt", "funny {b} shirt", "vintage {b} shirt", "{b} gift shirt"],
    ["oversized {b} tee", "{b} era shirt", "{b} club shirt", "retro {b} tee", "{b} lover shirt", "cute {b} shirt"],
    ["aesthetic {b} shirt", "{b} graphic tee", "minimalist {b} shirt", "{b} crew shirt", "{b} mom shirt", "{b} dad shirt"],
    ["distressed {b} tee", "{b} vintage graphic", "funny {b} tee", "{b} comfort colors tee", "{b} apparel", "{b} society shirt"],
]


def build_shop_hunter_links(seed: str, style_key: str, round_num: int = 1, age_range: str = "0_12") -> dict:
    r = max(1, int(round_num))
    mods = STYLE_MODIFIERS.get(style_key, [])
    style_word = mods[(r - 1) % len(mods)] if mods else "comfort colors"
    sales_band = ROUND_SALES_BANDS[(r - 1) % len(ROUND_SALES_BANDS)]
    google_start = ((r - 1) // len(ROUND_SALES_BANDS)) * 10
    q_base = f"{seed} {style_word} shirt".strip()
    q_enc = urllib.parse.quote_plus(q_base)
    tbs_param = "qdr:m6" if age_range == "0_6" else "qdr:y"
    since_clause = '"On Etsy since 2026"' if age_range == "0_6" else '("On Etsy since 2025" OR "On Etsy since 2026")'
    google_young_2526 = urllib.parse.quote_plus(
        f'site:etsy.com/shop "{seed}" "comfort colors" {sales_band} {since_clause}'
    )
    google_new_2026 = urllib.parse.quote_plus(
        f'site:etsy.com/shop "{seed}" shirt {sales_band} "On Etsy since 2026"'
    )
    google_shops_q = urllib.parse.quote_plus(f'site:etsy.com/shop "{seed}" "{style_word}" shirt')
    return {
        "round": r,
        "salesBandLabel": sales_band.replace('"', "").replace("(", "").replace(")", ""),
        "etsyPage": r,
        "googleYoung2526": f"https://www.google.com/search?q={google_young_2526}&tbs={tbs_param}&start={google_start}",
        "googleNew2026": f"https://www.google.com/search?q={google_new_2026}&tbs=qdr:m6&start={google_start}",
        "googleShops": f"https://www.google.com/search?q={google_shops_q}&tbs={tbs_param}&start={(r - 1) * 10}",
        "etsyBestsellerShops": f"https://www.etsy.com/search?q={q_enc}&explicit=1&is_best_seller=true&page={r}",
        "etsyStarSellerShops": f"https://www.etsy.com/search?q={q_enc}&explicit=1&is_star_seller=true&page={r}",
        "etsyNewestShops": f"https://www.etsy.com/search?q={q_enc}&order=date_desc&page={r}",
    }


def discover_etsy_keywords(seed: str, style: str = "all", round_num: int = 1, age_range: str = "0_24") -> dict:
    clean_seed = " ".join(seed.strip().split())
    r = max(1, int(round_num))
    if not clean_seed:
        return {"seed": "", "style": style, "round": r, "suggestions": [], "source": "none"}

    base = clean_seed
    lower = base.lower()
    has_shirt = any(w in lower for w in ("shirt", "tee", "tshirt", "t-shirt"))
    style_key = style if style in STYLE_MODIFIERS else "all"
    mods = STYLE_MODIFIERS[style_key]
    angle_templates = ROUND_QUERY_ANGLES[(r - 1) % len(ROUND_QUERY_ANGLES)]

    queries = []
    for tmpl in angle_templates:
        if "{b}" in tmpl:
            q = tmpl.format(b=base)
        else:
            q = f"{base} {tmpl}" if not has_shirt else base
        if mods and r > 1 and mods[0] not in q.lower():
            q = f"{mods[(r - 1) % len(mods)]} {q}"
        queries.append(q)

    seen: set[str] = set()
    results: list[dict] = []

    def add_item(text: str, pattern: str) -> None:
        key = text.lower().strip()
        if not key or key in seen:
            return
        seen.add(key)
        word_count = len(text.split())
        specificity = "Yüksek (Long-Tail)" if word_count >= 5 else ("Orta" if word_count >= 4 else "Geniş (Rekabetli)")
        results.append(
            {
                "keyword": text,
                "pattern": pattern,
                "style": style_key,
                "wordCount": word_count,
                "specificity": specificity,
                "links": build_etsy_links(text),
            }
        )

    # Seçili tarza özel garanti başlangıç kombinasyonları (asla boş dönmez)
    if mods:
        for mod in mods:
            phrase = f"{mod} {base} shirt" if not has_shirt else f"{mod} {base}"
            add_item(phrase, f"style:{style_key}")
            if not has_shirt:
                add_item(f"{base} {mod} comfort colors tee", f"style:{style_key}")

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        futures = {pool.submit(_fetch_google_suggest, q): q for q in queries}
        for fut in concurrent.futures.as_completed(futures):
            pattern = futures[fut]
            suggestions = fut.result() or []
            for text in suggestions:
                add_item(text, pattern)

    results.sort(key=lambda x: (-x["wordCount"], x["keyword"]))
    with DATA_LOCK:
        shops_store = read_json(ETSY_SHOPS_PATH, {"nextId": 101, "shops": []})
        all_shops = shops_store.get("shops", [])

    def _is_eligible_shop(sh: dict) -> bool:
        verdict = str(sh.get("verdict", ""))
        if verdict.startswith("ELE") or verdict.startswith("ESKİ") or str(sh.get("status", "")) == "rejected":
            return False
        if str(sh.get("styleConsistency", "")).lower() == "none":
            return False
        if not _matches_age_range(int(sh.get("shopAgeMonths") or 0), age_range):
            return False
        return True

    STYLE_LABEL_MAP = {
        "vintage": "vintage",
        "minimalist": "minimalist",
        "bootleg": "bootleg",
        "collegiate": "collegiate",
        "botanical": "botanical",
        "groovy": "groovy",
    }

    seed_tokens = [t for t in clean_seed.lower().split() if len(t) >= 3]
    scored_shops: list[tuple[int, dict]] = []
    for sh in all_shops:
        if not _is_eligible_shop(sh):
            continue
        style_blob = str(sh.get("styleType", "")).lower()
        text_blob = f"{sh.get('shopName', '')} {sh.get('niche', '')} {style_blob} {sh.get('designFormula', '')}".lower()
        rel = 0
        if style_key != "all" and STYLE_LABEL_MAP.get(style_key, style_key) in style_blob:
            rel += 50
        token_hits = sum(1 for tok in seed_tokens if tok in text_blob)
        rel += token_hits * 35
        # Günlük satış hızı bonusu
        sales = int(sh.get("totalSales") or 0)
        age = max(1, int(sh.get("shopAgeMonths") or 12))
        daily = sales / (age * 30)
        if daily >= 1:
            rel += min(25, int(daily * 2))
        # Seçili tarz varsa sadece o tarza veya nişe yakın olanları öne al
        if style_key == "all" or rel >= 35:
            scored_shops.append((rel, sh))

    scored_shops.sort(key=lambda pair: (-pair[0], -(int(pair[1].get("score") or 0))))
    ordered_shops = [sh for _, sh in scored_shops]
    if len(ordered_shops) > 1 and r > 1:
        shift = ((r - 1) * 3) % len(ordered_shops)
        ordered_shops = ordered_shops[shift:] + ordered_shops[:shift]
    matched_shops = ordered_shops

    return {
        "seed": clean_seed,
        "style": style_key,
        "round": r,
        "count": len(results),
        "suggestions": results[:40],
        "seedLinks": build_etsy_links(clean_seed if has_shirt else f"{clean_seed} shirt"),
        "shopHunterLinks": build_shop_hunter_links(clean_seed, style_key, round_num=r, age_range=age_range),
        "matchedShops": matched_shops,
    }


def now_iso() -> str:
    return datetime.datetime.now().astimezone().isoformat(timespec="seconds")


def read_json(path: Path, default):
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return default


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    tmp_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp_path.replace(path)


def append_activity(agent: str, action: str, detail: str) -> None:
    activities = read_json(ACTIVITY_PATH, [])
    entry = {
        "id": f"act-{int(datetime.datetime.now().timestamp() * 1000)}",
        "agent": agent,
        "action": action,
        "detail": detail,
        "timestamp": now_iso(),
    }
    activities.insert(0, entry)
    write_json(ACTIVITY_PATH, activities[:100])


def list_deliverables() -> list[dict]:
    items: list[dict] = []
    if not DELIVERABLES_DIR.exists():
        return items
    for file_path in sorted(DELIVERABLES_DIR.rglob("*")):
        if not file_path.is_file() or file_path.name.startswith("."):
            continue
        rel = file_path.relative_to(ROOT_DIR).as_posix()
        dept = file_path.relative_to(DELIVERABLES_DIR).parts[0] if len(file_path.relative_to(DELIVERABLES_DIR).parts) > 1 else "genel"
        stat = file_path.stat()
        mtime = datetime.datetime.fromtimestamp(stat.st_mtime).astimezone().isoformat(timespec="seconds")
        items.append(
            {
                "name": file_path.name,
                "path": rel,
                "department": dept,
                "size": stat.st_size,
                "updatedAt": mtime,
            }
        )
    items.sort(key=lambda x: x["updatedAt"], reverse=True)
    return items


def resolve_safe_doc(rel_path: str) -> Path | None:
    if not rel_path:
        return None
    candidate = (ROOT_DIR / rel_path).resolve()
    allowed_roots = [DELIVERABLES_DIR.resolve(), MEMORY_DIR.resolve()]
    if any(candidate == root or root in candidate.parents for root in allowed_roots):
        if candidate.is_file():
            return candidate
    return None


class HQRequestHandler(BaseHTTPRequestHandler):
    server_version = "BusinessAssistantHQ/1.0"

    def log_message(self, format: str, *args) -> None:
        # Keep console output concise
        pass

    def _send_json(self, payload, status: int = HTTPStatus.OK) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _send_error_json(self, message: str, status: int = HTTPStatus.BAD_REQUEST) -> None:
        self._send_json({"error": message}, status=status)

    def _read_body_json(self) -> dict | None:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0 or length > 12_000_000:
            return None
        try:
            body = self.rfile.read(length).decode("utf-8")
            return json.loads(body)
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None

    def _serve_static(self, req_path: str) -> None:
        rel = "index.html" if req_path in ("", "/") else req_path.lstrip("/")
        target = (STATIC_DIR / rel).resolve()
        if STATIC_DIR.resolve() not in target.parents and target != STATIC_DIR.resolve():
            self.send_error(HTTPStatus.FORBIDDEN)
            return
        if not target.is_file():
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        content_type, _ = mimetypes.guess_type(str(target))
        if not content_type:
            content_type = "application/octet-stream"
        if content_type.startswith("text/") or content_type in ("application/javascript", "application/json"):
            content_type += "; charset=utf-8"
        data = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/state":
            with DATA_LOCK:
                profile = read_json(PROFILE_PATH, {})
                agents = read_json(AGENTS_PATH, [])
                board = read_json(BOARD_PATH, {"nextId": 101, "tasks": []})
                activity = read_json(ACTIVITY_PATH, [])
                deliverables = list_deliverables()
                decisions = DECISIONS_PATH.read_text(encoding="utf-8") if DECISIONS_PATH.exists() else ""
                etsy_data = read_json(ETSY_CANDIDATES_PATH, {"nextId": 101, "candidates": []})
                etsy_shops = read_json(ETSY_SHOPS_PATH, {"nextId": 101, "shops": []})
                etsy_listings = read_json(ETSY_LISTINGS_PATH, {"nextId": 101, "listings": []})
                etsy_checklist = read_json(ETSY_CHECKLIST_PATH, {"items": []})
                etsy_approvals = read_json(ETSY_APPROVALS_PATH, {"nextId": 101, "approvals": []})
                etsy_cfg = read_json(ETSY_CONFIG_PATH, {})
                has_etsy_api = bool(str(etsy_cfg.get("etsyApiKey", "")).strip() or os.environ.get("ETSY_API_KEY", "").strip())
                has_gemini_api = bool(_get_gemini_api_key())
            approvals_list = etsy_approvals.get("approvals", [])
            pending_cnt = sum(1 for a in approvals_list if a.get("status") == "pending")
            self._send_json(
                {
                    "profile": profile,
                    "agents": agents,
                    "tasks": board.get("tasks", []),
                    "activity": activity,
                    "deliverables": deliverables,
                    "decisions": decisions,
                    "etsyCandidates": etsy_data.get("candidates", []),
                    "etsyShops": etsy_shops.get("shops", []),
                    "etsyListings": etsy_listings.get("listings", []),
                    "etsyChecklist": etsy_checklist.get("items", []),
                    "etsyApprovals": approvals_list,
                    "pendingApprovalsCount": pending_cnt,
                    "hasEtsyApiKey": has_etsy_api,
                    "hasGeminiApiKey": has_gemini_api,
                    "serverTime": now_iso(),
                }
            )
            return

        if path == "/api/etsy/concepts/recommend":
            qs = parse_qs(parsed.query)
            try:
                max_comp = max(500, int((qs.get("maxCompetition") or ["10000"])[0]))
            except ValueError:
                max_comp = 10000
            ip_mode = (qs.get("ipMode") or ["zero_risk"])[0].strip()
            try:
                min_daily = max(0.0, float((qs.get("minDailySales") or ["1.0"])[0]))
            except ValueError:
                min_daily = 1.0
            style = (qs.get("style") or ["all"])[0].strip()
            self._send_json(recommend_etsy_concepts(max_comp=max_comp, ip_mode=ip_mode, min_daily=min_daily, style=style))
            return

        if path == "/api/etsy/mockups/list":
            self._send_json({"ok": True, "colors": list_available_watermelons(), "default8": WATERMELON_DEFAULT_8})
            return

        if path.startswith("/api/etsy/mockups/base/"):
            fname = os.path.basename(path.removeprefix("/api/etsy/mockups/base/"))
            target = (ETSY_MOCKUPS_DIR / fname).resolve()
            if ETSY_MOCKUPS_DIR.resolve() not in target.parents or not target.is_file():
                self.send_error(HTTPStatus.NOT_FOUND)
                return
            data = target.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "image/jpeg")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "public, max-age=3600")
            self.end_headers()
            self.wfile.write(data)
            return

        if path.startswith("/api/etsy/mockups/packs/"):
            rel = path.removeprefix("/api/etsy/mockups/packs/").strip("/")
            parts = [p for p in rel.split("/") if p]
            if len(parts) != 2:
                self.send_error(HTTPStatus.BAD_REQUEST)
                return
            target = (ETSY_PACKS_DIR / os.path.basename(parts[0]) / os.path.basename(parts[1])).resolve()
            if ETSY_PACKS_DIR.resolve() not in target.parents or not target.is_file():
                self.send_error(HTTPStatus.NOT_FOUND)
                return
            ctype, _ = mimetypes.guess_type(str(target))
            data = target.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", ctype or "application/octet-stream")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(data)
            return

        if path.startswith("/api/etsy/designs/"):
            fname = os.path.basename(path.removeprefix("/api/etsy/designs/"))
            target = (ETSY_DESIGNS_DIR / fname).resolve()
            if ETSY_DESIGNS_DIR.resolve() not in target.parents or not target.is_file():
                self.send_error(HTTPStatus.NOT_FOUND)
                return
            ctype, _ = mimetypes.guess_type(str(target))
            data = target.read_bytes()
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", ctype or "image/png")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(data)
            return

        if path == "/api/etsy/discover":
            qs = parse_qs(parsed.query)
            q = (qs.get("q") or [""])[0].strip()
            style = (qs.get("style") or ["all"])[0].strip().lower()
            age_range = (qs.get("ageRange") or ["0_24"])[0].strip().lower()
            try:
                round_num = max(1, int((qs.get("round") or ["1"])[0]))
            except ValueError:
                round_num = 1
            if not q:
                self._send_error_json("Arama kelimesi (q) zorunludur.", HTTPStatus.BAD_REQUEST)
                return
            data = discover_etsy_keywords(q, style=style, round_num=round_num, age_range=age_range)
            self._send_json(data)
            return

        if path == "/api/deliverables/content":
            qs = parse_qs(parsed.query)
            rel_path = (qs.get("path") or [""])[0]
            doc = resolve_safe_doc(rel_path)
            if not doc:
                self._send_error_json("Dosya bulunamadı veya erişim izni yok.", HTTPStatus.NOT_FOUND)
                return
            try:
                content = doc.read_text(encoding="utf-8")
            except OSError:
                self._send_error_json("Dosya okunamadı.", HTTPStatus.INTERNAL_SERVER_ERROR)
                return
            mtime = datetime.datetime.fromtimestamp(doc.stat().st_mtime).astimezone().isoformat(timespec="seconds")
            self._send_json({"path": rel_path, "name": doc.name, "content": content, "updatedAt": mtime})
            return

        self._serve_static(path)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/ai/config":
            payload = self._read_body_json()
            if not isinstance(payload, dict):
                self._send_error_json("Geçersiz JSON verisi.", HTTPStatus.BAD_REQUEST)
                return
            gkey = str(payload.get("geminiApiKey", "")).strip()
            with DATA_LOCK:
                cfg = read_json(ETSY_CONFIG_PATH, {})
                cfg["geminiApiKey"] = gkey
                cfg["updatedAt"] = now_iso()
                write_json(ETSY_CONFIG_PATH, cfg)
            ping_ok = False
            ping_msg = ""
            if gkey:
                client, err = _make_gemini_client()
                if client:
                    try:
                        resp = client.interactions.create(model="gemini-4-hydrogen", input="Reply with OK.")
                        ping_ok = bool(resp.output_text)
                        ping_msg = "Gemini AI (gemini-4-hydrogen + Nano Banana 2.1) bağlantısı doğrulandı!"
                    except Exception as exc:
                        ping_msg = f"Anahtar kaydedildi ama test başarısız: {exc}"
                else:
                    ping_msg = err
            self._send_json({"ok": True, "hasGeminiApiKey": bool(gkey), "pingOk": ping_ok, "pingMsg": ping_msg})
            return

        if parsed.path == "/api/ai/etsy-pack":
            payload = self._read_body_json() or {}
            res = ai_generate_etsy_pack(
                niche=str(payload.get("niche", "")).strip() or "Vintage Coffee",
                style=str(payload.get("style", "Vintage / Retro Distressed")).strip(),
                blank=str(payload.get("blank", "Comfort Colors 1717")).strip(),
            )
            self._send_json(res, HTTPStatus.OK if res.get("ok") else HTTPStatus.BAD_REQUEST)
            return

        if parsed.path == "/api/ai/generate-design":
            payload = self._read_body_json() or {}
            prompt_text = str(payload.get("prompt", "")).strip()
            if not prompt_text:
                self._send_error_json("Tasarım prompt'u zorunludur.", HTTPStatus.BAD_REQUEST)
                return
            res = ai_generate_design_image(prompt_text)
            self._send_json(res, HTTPStatus.OK if res.get("ok") else HTTPStatus.BAD_REQUEST)
            return

        if parsed.path == "/api/ai/analyze-competitor":
            payload = self._read_body_json() or {}
            img_b64 = str(payload.get("imageBase64", "")).strip()
            mime = str(payload.get("mimeType", "image/png")).strip()
            note = str(payload.get("note", "")).strip()
            if not img_b64:
                self._send_error_json("Ekran görüntüsü zorunludur.", HTTPStatus.BAD_REQUEST)
                return
            res = ai_analyze_competitor_image(img_b64, mime, note)
            self._send_json(res, HTTPStatus.OK if res.get("ok") else HTTPStatus.BAD_REQUEST)
            return

        if parsed.path == "/api/etsy/mockups/generate":
            payload = self._read_body_json() or {}
            res = generate_watermelon_mockup_pack(
                design_b64=str(payload.get("designBase64", "")).strip(),
                design_file=str(payload.get("designFile", "")).strip(),
                colors=payload.get("colors") if isinstance(payload.get("colors"), list) else None,
                cover_color=str(payload.get("coverColor", "Pepper")).strip() or "Pepper",
                opacity=float(payload.get("opacity") or 0.88),
                collar_offset_pct=float(payload.get("collarOffsetPct") or 21.5),
                scale_pct=float(payload.get("scalePct") or 34.0),
                auto_remove_bg=bool(payload.get("autoRemoveBg", True)),
                pack_name=str(payload.get("packName", "")).strip(),
            )
            self._send_json(res, HTTPStatus.CREATED if res.get("ok") else HTTPStatus.BAD_REQUEST)
            return

        if parsed.path == "/api/etsy/tr-pricing":
            payload = self._read_body_json() or {}
            res = calculate_tr_etsy_pricing(
                list_price_tl=float(payload.get("listPriceTl") or 1100.0),
                discount_pct=float(payload.get("discountPct") or 25.0),
                usd_tl=float(payload.get("usdTl") or 40.5),
                base_cost_usd=float(payload.get("baseCostUsd") or 10.72),
                ship_cost_usd=float(payload.get("shipCostUsd") or 4.75),
                cust_ship_tl=float(payload.get("custShipTl") or 200.0),
            )
            self._send_json(res)
            return

        if parsed.path == "/api/etsy/pipeline/run":
            payload = self._read_body_json() or {}
            res = run_etsy_pod_pipeline(
                niche=str(payload.get("niche", "")).strip(),
                style=str(payload.get("style", "Vintage / Retro Distressed")).strip(),
                blank=str(payload.get("blank", "Comfort Colors 1717")).strip(),
                price_usd=float(payload.get("priceUsd") or 29.99),
                angle=str(payload.get("angle", "")).strip(),
            )
            self._send_json(res, HTTPStatus.CREATED if res.get("ok") else HTTPStatus.BAD_REQUEST)
            return

        if parsed.path == "/api/etsy/qa-check":
            payload = self._read_body_json() or {}
            qa = run_pod_qa_audit(payload)
            if payload.get("submitForApproval"):
                ts = now_iso()
                with DATA_LOCK:
                    a_store = read_json(ETSY_APPROVALS_PATH, {"nextId": 101, "approvals": []})
                    aid = f"AP-{int(a_store.get('nextId', 101))}"
                    a_store["nextId"] = int(a_store.get("nextId", 101)) + 1
                    approval_obj = {
                        "id": aid,
                        "listingId": str(payload.get("listingId", "")).strip(),
                        "venture": "etsy",
                        "type": "etsy_listing_pack",
                        "status": "pending",
                        "founderNote": "",
                        "aiUsed": False,
                        "source": "Stüdyo Manuel Gönderim",
                        "item": {
                            "title": str(payload.get("title", "")).strip()[:140],
                            "slogan": str(payload.get("slogan", "")).strip(),
                            "niche": str(payload.get("niche", "")).strip(),
                            "styleType": str(payload.get("styleType", "Vintage / Retro Distressed")).strip(),
                            "blank": str(payload.get("blank", "Comfort Colors 1717")).strip(),
                            "priceUsd": qa["profit"]["priceUsd"],
                            "prompt": str(payload.get("prompt", "")).strip(),
                            "description": str(payload.get("description", "")).strip(),
                            "tags": payload.get("tags", []),
                        },
                        "profit": qa["profit"],
                        "qa": qa,
                        "pipelineTrace": [
                            {"agent": "pod-qa", "name": "Selim", "status": "done" if qa["passed"] else "warn", "summary": f"5 Kapılı QA Denetimi: {qa['score']}/100 ({qa['verdict']})"}
                        ],
                        "createdAt": ts,
                        "updatedAt": ts,
                    }
                    a_store.setdefault("approvals", []).insert(0, approval_obj)
                    write_json(ETSY_APPROVALS_PATH, a_store)
                    append_activity("pod-qa", f"Ürün paketi onay kuyruğuna eklendi ({aid})", f"QA {qa['score']}/100 ({qa['verdict']})")
                self._send_json({"ok": True, "qa": qa, "approval": approval_obj}, HTTPStatus.CREATED)
                return
            self._send_json({"ok": True, "qa": qa})
            return

        if parsed.path.startswith("/api/etsy/approvals/") and parsed.path.endswith("/decision"):
            aid = parsed.path.removeprefix("/api/etsy/approvals/").removesuffix("/decision").strip("/")
            payload = self._read_body_json() or {}
            decision = str(payload.get("decision", "")).strip().lower()
            note = str(payload.get("note", "")).strip()
            if decision not in ("approved", "revision", "rejected", "pending"):
                self._send_error_json("Geçersiz karar. approved | revision | rejected kullanın.", HTTPStatus.BAD_REQUEST)
                return
            with DATA_LOCK:
                a_store = read_json(ETSY_APPROVALS_PATH, {"nextId": 101, "approvals": []})
                target = next((x for x in a_store.get("approvals", []) if x.get("id") == aid), None)
                if not target:
                    self._send_error_json("Onay kaydı bulunamadı.", HTTPStatus.NOT_FOUND)
                    return
                target["status"] = decision
                target["founderNote"] = note
                target["decidedAt"] = now_iso()
                target["updatedAt"] = now_iso()
                write_json(ETSY_APPROVALS_PATH, a_store)

                # Sync listing status if linked
                lid = target.get("listingId")
                if lid:
                    l_store = read_json(ETSY_LISTINGS_PATH, {"nextId": 101, "listings": []})
                    l_item = next((x for x in l_store.get("listings", []) if x.get("id") == lid), None)
                    if l_item:
                        l_item["status"] = "ready" if decision == "approved" else decision
                        l_item["updatedAt"] = now_iso()
                        write_json(ETSY_LISTINGS_PATH, l_store)

                label_map = {"approved": "ONAYLANDI (Yayına Hazır)", "revision": "REVİZE İSTENDİ", "rejected": "REDDEDİLDİ", "pending": "BEKLEMEYE ALINDI"}
                append_activity("pod-gm", f"Kurucu Kararı ({aid}): {label_map[decision]}", note or (target.get("item", {}).get("title", "")[:70]))
            self._send_json({"ok": True, "approval": target})
            return

        if parsed.path == "/api/etsy/listings":
            payload = self._read_body_json()
            if not isinstance(payload, dict) or not str(payload.get("title", "")).strip():
                self._send_error_json("Etsy ürün başlığı zorunludur.", HTTPStatus.BAD_REQUEST)
                return
            with DATA_LOCK:
                store = read_json(ETSY_LISTINGS_PATH, {"nextId": 101, "listings": []})
                nid = int(store.get("nextId", 101))
                lid = f"EL-{nid}"
                store["nextId"] = nid + 1
                tags_raw = payload.get("tags", [])
                if isinstance(tags_raw, str):
                    tags = [t.strip() for t in tags_raw.split(",") if t.strip()][:13]
                elif isinstance(tags_raw, list):
                    tags = [str(t).strip() for t in tags_raw if str(t).strip()][:13]
                else:
                    tags = []
                ts = now_iso()
                obj = {
                    "id": lid,
                    "title": str(payload.get("title", "")).strip()[:140],
                    "niche": str(payload.get("niche", "")).strip(),
                    "styleType": str(payload.get("styleType", "Vintage / Retro Distressed")).strip(),
                    "blank": str(payload.get("blank", "Comfort Colors 1717")).strip(),
                    "priceUsd": float(payload.get("priceUsd") or 29.99),
                    "prompt": str(payload.get("prompt", "")).strip(),
                    "description": str(payload.get("description", "")).strip(),
                    "tags": tags,
                    "views": max(0, int(payload.get("views") or 0)),
                    "clicks": max(0, int(payload.get("clicks") or 0)),
                    "favorites": max(0, int(payload.get("favorites") or 0)),
                    "sales": max(0, int(payload.get("sales") or 0)),
                    "status": str(payload.get("status", "draft")).strip() or "draft",
                    "createdAt": ts,
                    "updatedAt": ts,
                }
                obj.update(diagnose_etsy_listing(obj))
                store.setdefault("listings", []).insert(0, obj)
                write_json(ETSY_LISTINGS_PATH, store)
                append_activity("pod-seo", f"Yeni Etsy ürün paketi kaydedildi ({lid})", obj["title"][:80])
            self._send_json(obj, HTTPStatus.CREATED)
            return

        if parsed.path == "/api/etsy/import-erank":
            payload = self._read_body_json()
            if not isinstance(payload, dict) or not str(payload.get("rawText", "")).strip():
                self._send_error_json("eRank CSV veya tablo metni zorunludur.", HTTPStatus.BAD_REQUEST)
                return
            res = import_erank_text(
                raw_text=str(payload.get("rawText", "")),
                style_type=str(payload.get("styleType", "Vintage / Retro Distressed")).strip(),
                niche=str(payload.get("niche", "eRank Import")).strip(),
                age_range=str(payload.get("ageRange", "0_12")).strip().lower(),
                min_daily=float(payload.get("minDaily") if payload.get("minDaily") is not None else 1.0),
            )
            self._send_json(res, HTTPStatus.OK if res.get("ok") else HTTPStatus.BAD_REQUEST)
            return

        if parsed.path == "/api/etsy/config":
            payload = self._read_body_json()
            if not isinstance(payload, dict):
                self._send_error_json("Geçersiz JSON verisi.", HTTPStatus.BAD_REQUEST)
                return
            api_key = str(payload.get("etsyApiKey", "")).strip()
            shared_secret = str(payload.get("etsySharedSecret", "")).strip()
            with DATA_LOCK:
                cfg = read_json(ETSY_CONFIG_PATH, {})
                cfg["etsyApiKey"] = api_key
                cfg["etsySharedSecret"] = shared_secret
                cfg["updatedAt"] = now_iso()
                write_json(ETSY_CONFIG_PATH, cfg)
            ping_ok = False
            ping_msg = ""
            full_key = _get_etsy_x_api_key()
            if full_key:
                res_ping, err_ping = _etsy_api_get("openapi-ping", full_key)
                if res_ping:
                    ping_ok = True
                    ping_msg = "Etsy Open API v3 bağlantısı doğrulandı!"
                else:
                    ping_msg = f"Anahtar kaydedildi ama ping başarısız: {err_ping}"
            self._send_json({"ok": True, "hasEtsyApiKey": bool(full_key), "pingOk": ping_ok, "pingMsg": ping_msg})
            return

        if parsed.path == "/api/etsy/live-scan":
            payload = self._read_body_json() or {}
            seed = str(payload.get("q", "")).strip() or "comfort colors"
            style = str(payload.get("style", "all")).strip().lower()
            age_range = str(payload.get("ageRange", "0_12")).strip().lower()
            min_daily = float(payload.get("minDaily") if payload.get("minDaily") is not None else 1.0)
            round_num = max(1, int(payload.get("round") or 1))
            res = live_scan_etsy_api(seed, style_key=style, round_num=round_num, age_range=age_range, min_daily=min_daily)
            self._send_json(res, HTTPStatus.OK if res.get("ok") else HTTPStatus.BAD_REQUEST)
            return

        if parsed.path == "/api/etsy/shops":
            payload = self._read_body_json()
            if not isinstance(payload, dict) or not str(payload.get("shopName", "")).strip():
                self._send_error_json("Mağaza adı zorunludur.", HTTPStatus.BAD_REQUEST)
                return

            with DATA_LOCK:
                store = read_json(ETSY_SHOPS_PATH, {"nextId": 101, "shops": []})
                next_id = int(store.get("nextId", 101))
                shop_id = f"SH-{next_id}"
                store["nextId"] = next_id + 1

                ts = now_iso()
                shop = {
                    "id": shop_id,
                    "shopName": str(payload.get("shopName", "")).strip(),
                    "shopUrl": str(payload.get("shopUrl", "")).strip(),
                    "niche": str(payload.get("niche", "")).strip(),
                    "styleType": str(payload.get("styleType", "Vintage / Retro Distressed")).strip(),
                    "styleConsistency": str(payload.get("styleConsistency", "consistent")).strip(),
                    "totalSales": max(0, int(payload.get("totalSales") or 0)),
                    "activeListings": max(1, int(payload.get("activeListings") or 1)),
                    "shopAgeMonths": max(0, int(payload.get("shopAgeMonths") or 0)),
                    "replicability": str(payload.get("replicability", "easy")).strip(),
                    "mockupStyle": str(payload.get("mockupStyle", "")).strip(),
                    "designFormula": str(payload.get("designFormula", "")).strip(),
                    "topProductTitle": str(payload.get("topProductTitle", "")).strip(),
                    "topProductUrl": str(payload.get("topProductUrl", "")).strip(),
                    "topProductPrice": float(payload.get("topProductPrice") or 28.99),
                    "status": str(payload.get("status", "benchmark")).strip(),
                    "createdAt": ts,
                    "updatedAt": ts,
                }
                score, verdict = score_etsy_shop(shop)
                shop["score"] = score
                shop["verdict"] = verdict
                store.setdefault("shops", []).insert(0, shop)
                write_json(ETSY_SHOPS_PATH, store)
                append_activity("cro", f"Model Etsy mağazası eklendi ({shop_id})", f"{shop['shopName']} — {verdict} ({score})")

            self._send_json(shop, HTTPStatus.CREATED)
            return

        if parsed.path == "/api/etsy/candidates":
            payload = self._read_body_json()
            if not isinstance(payload, dict) or not str(payload.get("keyword", "")).strip():
                self._send_error_json("Anahtar kelime / niş zorunludur.", HTTPStatus.BAD_REQUEST)
                return

            with DATA_LOCK:
                store = read_json(ETSY_CANDIDATES_PATH, {"nextId": 101, "candidates": []})
                next_id = int(store.get("nextId", 101))
                cand_id = f"EP-{next_id}"
                store["nextId"] = next_id + 1

                ts = now_iso()
                item = {
                    "id": cand_id,
                    "keyword": str(payload.get("keyword", "")).strip(),
                    "category": str(payload.get("category", "Genel T-Shirt")).strip() or "Genel T-Shirt",
                    "etsyResults": max(0, int(payload.get("etsyResults") or 0)),
                    "listingAgeDays": max(0, int(payload.get("listingAgeDays") or 0)),
                    "demandSignal": str(payload.get("demandSignal", "steady")).strip() or "steady",
                    "estMonthlySales": max(0, int(payload.get("estMonthlySales") or 0)),
                    "smallShopProof": bool(payload.get("smallShopProof", False)),
                    "trademarkStatus": str(payload.get("trademarkStatus", "check")).strip() or "check",
                    "priceUsd": float(payload.get("priceUsd") or 28.99),
                    "blank": str(payload.get("blank", "Comfort Colors 1717")).strip() or "Comfort Colors 1717",
                    "styleType": str(payload.get("styleType", "Vintage / Retro Distressed")).strip(),
                    "shopStyleConsistency": str(payload.get("shopStyleConsistency", "consistent")).strip(),
                    "referenceUrl": str(payload.get("referenceUrl", "")).strip(),
                    "designAngle": str(payload.get("designAngle", "")).strip(),
                    "status": str(payload.get("status", "candidate")).strip() or "candidate",
                    "createdAt": ts,
                    "updatedAt": ts,
                }
                score, verdict = score_etsy_candidate(item)
                item["score"] = score
                item["verdict"] = verdict

                store.setdefault("candidates", []).insert(0, item)
                write_json(ETSY_CANDIDATES_PATH, store)
                append_activity("cro", f"Etsy POD adayı eklendi ({cand_id})", f"{item['keyword']} — Skor: {score} ({verdict})")

            self._send_json(item, HTTPStatus.CREATED)
            return

        if parsed.path != "/api/tasks":
            self._send_error_json("Bilinmeyen uç nokta.", HTTPStatus.NOT_FOUND)
            return

        payload = self._read_body_json()
        if not isinstance(payload, dict) or not str(payload.get("title", "")).strip():
            self._send_error_json("Görev başlığı zorunludur.", HTTPStatus.BAD_REQUEST)
            return

        with DATA_LOCK:
            board = read_json(BOARD_PATH, {"nextId": 101, "tasks": []})
            next_id = int(board.get("nextId", 101))
            task_id = f"T-{next_id}"
            board["nextId"] = next_id + 1

            status = payload.get("status", "todo")
            if status not in ("todo", "in_progress", "review", "done"):
                status = "todo"
            priority = payload.get("priority", "medium")
            if priority not in ("low", "medium", "high"):
                priority = "medium"
            assignee = str(payload.get("assignee", "ceo")).strip() or "ceo"
            tags_raw = payload.get("tags", [])
            if isinstance(tags_raw, str):
                tags = [t.strip() for t in tags_raw.split(",") if t.strip()]
            elif isinstance(tags_raw, list):
                tags = [str(t).strip() for t in tags_raw if str(t).strip()]
            else:
                tags = []

            ts = now_iso()
            task = {
                "id": task_id,
                "title": str(payload["title"]).strip(),
                "description": str(payload.get("description", "")).strip(),
                "assignee": assignee,
                "status": status,
                "priority": priority,
                "tags": tags,
                "deliverable": str(payload.get("deliverable", "")).strip(),
                "createdAt": ts,
                "updatedAt": ts,
            }
            board.setdefault("tasks", []).insert(0, task)
            write_json(BOARD_PATH, board)
            append_activity(assignee, f"Yeni görev oluşturuldu ({task_id})", task["title"])

        self._send_json(task, HTTPStatus.CREATED)

    def do_PATCH(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/etsy/approvals/"):
            aid = parsed.path.removeprefix("/api/etsy/approvals/").strip()
            with DATA_LOCK:
                store = read_json(ETSY_APPROVALS_PATH, {"nextId": 101, "approvals": []})
                items = store.get("approvals", [])
                idx = next((i for i, x in enumerate(items) if x.get("id") == aid), None)
                if idx is None:
                    self._send_error_json("Onay kaydı bulunamadı.", HTTPStatus.NOT_FOUND)
                    return
                items.pop(idx)
                write_json(ETSY_APPROVALS_PATH, store)
            self._send_json({"deleted": aid})
            return

        if parsed.path.startswith("/api/etsy/listings/"):
            lid = parsed.path.removeprefix("/api/etsy/listings/").strip()
            payload = self._read_body_json()
            if not isinstance(payload, dict):
                self._send_error_json("Geçersiz JSON verisi.", HTTPStatus.BAD_REQUEST)
                return
            with DATA_LOCK:
                store = read_json(ETSY_LISTINGS_PATH, {"nextId": 101, "listings": []})
                target = next((x for x in store.get("listings", []) if x.get("id") == lid), None)
                if not target:
                    self._send_error_json("Ürün bulunamadı.", HTTPStatus.NOT_FOUND)
                    return
                for f in ("title", "niche", "styleType", "blank", "prompt", "description", "status"):
                    if f in payload and payload[f] is not None:
                        target[f] = str(payload[f]).strip()
                if "title" in target:
                    target["title"] = target["title"][:140]
                for nf in ("views", "clicks", "favorites", "sales"):
                    if nf in payload and payload[nf] is not None:
                        target[nf] = max(0, int(payload[nf] or 0))
                if "priceUsd" in payload and payload["priceUsd"] is not None:
                    target["priceUsd"] = float(payload["priceUsd"] or 29.99)
                if "tags" in payload:
                    tr = payload["tags"]
                    target["tags"] = [t.strip() for t in (tr.split(",") if isinstance(tr, str) else tr) if str(t).strip()][:13]
                target.update(diagnose_etsy_listing(target))
                target["updatedAt"] = now_iso()
                write_json(ETSY_LISTINGS_PATH, store)
            self._send_json(target)
            return

        if parsed.path.startswith("/api/etsy/checklist/"):
            cid = parsed.path.removeprefix("/api/etsy/checklist/").strip()
            payload = self._read_body_json()
            if not isinstance(payload, dict):
                self._send_error_json("Geçersiz JSON verisi.", HTTPStatus.BAD_REQUEST)
                return
            with DATA_LOCK:
                store = read_json(ETSY_CHECKLIST_PATH, {"items": []})
                target = next((x for x in store.get("items", []) if x.get("id") == cid), None)
                if not target:
                    self._send_error_json("Checklist maddesi bulunamadı.", HTTPStatus.NOT_FOUND)
                    return
                target["done"] = bool(payload.get("done", False))
                write_json(ETSY_CHECKLIST_PATH, store)
            self._send_json(target)
            return

        if parsed.path.startswith("/api/etsy/shops/"):
            shop_id = parsed.path.removeprefix("/api/etsy/shops/").strip()
            payload = self._read_body_json()
            if not isinstance(payload, dict):
                self._send_error_json("Geçersiz JSON verisi.", HTTPStatus.BAD_REQUEST)
                return

            with DATA_LOCK:
                store = read_json(ETSY_SHOPS_PATH, {"nextId": 101, "shops": []})
                shops = store.get("shops", [])
                target = next((s for s in shops if s.get("id") == shop_id), None)
                if not target:
                    self._send_error_json("Mağaza bulunamadı.", HTTPStatus.NOT_FOUND)
                    return

                for field in ("shopName", "shopUrl", "niche", "styleType", "styleConsistency", "replicability", "mockupStyle", "designFormula", "topProductTitle", "topProductUrl", "status"):
                    if field in payload and payload[field] is not None:
                        target[field] = str(payload[field]).strip()
                if "topProductPrice" in payload and payload["topProductPrice"] is not None:
                    target["topProductPrice"] = float(payload["topProductPrice"] or 28.99)
                for int_field in ("totalSales", "activeListings", "shopAgeMonths"):
                    if int_field in payload and payload[int_field] is not None:
                        target[int_field] = max(0, int(payload[int_field] or 0))

                score, verdict = score_etsy_shop(target)
                target["score"] = score
                target["verdict"] = verdict
                target["updatedAt"] = now_iso()
                write_json(ETSY_SHOPS_PATH, store)
                append_activity("cro", f"Model mağaza güncellendi ({shop_id})", f"{target['shopName']} → {verdict} ({score})")

            self._send_json(target)
            return

        if parsed.path.startswith("/api/etsy/candidates/"):
            cand_id = parsed.path.removeprefix("/api/etsy/candidates/").strip()
            payload = self._read_body_json()
            if not isinstance(payload, dict):
                self._send_error_json("Geçersiz JSON verisi.", HTTPStatus.BAD_REQUEST)
                return

            with DATA_LOCK:
                store = read_json(ETSY_CANDIDATES_PATH, {"nextId": 101, "candidates": []})
                items = store.get("candidates", [])
                target = next((c for c in items if c.get("id") == cand_id), None)
                if not target:
                    self._send_error_json("Aday bulunamadı.", HTTPStatus.NOT_FOUND)
                    return

                for field in ("keyword", "category", "demandSignal", "trademarkStatus", "blank", "styleType", "shopStyleConsistency", "referenceUrl", "designAngle", "status"):
                    if field in payload and payload[field] is not None:
                        target[field] = str(payload[field]).strip()
                for int_field in ("etsyResults", "listingAgeDays", "estMonthlySales"):
                    if int_field in payload and payload[int_field] is not None:
                        target[int_field] = max(0, int(payload[int_field] or 0))
                if "priceUsd" in payload and payload["priceUsd"] is not None:
                    target["priceUsd"] = float(payload["priceUsd"] or 28.99)
                if "smallShopProof" in payload:
                    target["smallShopProof"] = bool(payload["smallShopProof"])

                score, verdict = score_etsy_candidate(target)
                target["score"] = score
                target["verdict"] = verdict
                target["updatedAt"] = now_iso()
                write_json(ETSY_CANDIDATES_PATH, store)
                append_activity("cro", f"Etsy POD adayı güncellendi ({cand_id})", f"{target['keyword']} → Skor: {score} ({verdict})")

            self._send_json(target)
            return

        if not parsed.path.startswith("/api/tasks/"):
            self._send_error_json("Bilinmeyen uç nokta.", HTTPStatus.NOT_FOUND)
            return

        task_id = parsed.path.removeprefix("/api/tasks/").strip()
        payload = self._read_body_json()
        if not isinstance(payload, dict):
            self._send_error_json("Geçersiz JSON verisi.", HTTPStatus.BAD_REQUEST)
            return

        with DATA_LOCK:
            board = read_json(BOARD_PATH, {"nextId": 101, "tasks": []})
            tasks = board.get("tasks", [])
            target = next((t for t in tasks if t.get("id") == task_id), None)
            if not target:
                self._send_error_json("Görev bulunamadı.", HTTPStatus.NOT_FOUND)
                return

            old_status = target.get("status")
            for field in ("title", "description", "assignee", "deliverable"):
                if field in payload and payload[field] is not None:
                    target[field] = str(payload[field]).strip()
            if "status" in payload and payload["status"] in ("todo", "in_progress", "review", "done"):
                target["status"] = payload["status"]
            if "priority" in payload and payload["priority"] in ("low", "medium", "high"):
                target["priority"] = payload["priority"]
            if "tags" in payload:
                tags_raw = payload["tags"]
                if isinstance(tags_raw, str):
                    target["tags"] = [t.strip() for t in tags_raw.split(",") if t.strip()]
                elif isinstance(tags_raw, list):
                    target["tags"] = [str(t).strip() for t in tags_raw if str(t).strip()]

            target["updatedAt"] = now_iso()
            write_json(BOARD_PATH, board)

            if old_status != target.get("status"):
                status_labels = {
                    "todo": "Yapılacak",
                    "in_progress": "Devam Ediyor",
                    "review": "İncelemede",
                    "done": "Tamamlandı",
                }
                append_activity(
                    target.get("assignee", "coo"),
                    f"Görev durumu güncellendi ({task_id})",
                    f"{target['title']} → {status_labels.get(target['status'], target['status'])}",
                )

        self._send_json(target)

    def do_PUT(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path != "/api/profile":
            self._send_error_json("Bilinmeyen uç nokta.", HTTPStatus.NOT_FOUND)
            return

        payload = self._read_body_json()
        if not isinstance(payload, dict):
            self._send_error_json("Geçersiz JSON verisi.", HTTPStatus.BAD_REQUEST)
            return

        with DATA_LOCK:
            profile = read_json(PROFILE_PATH, {})
            for field in ("companyName", "tagline", "founder", "mission", "brandVoice"):
                if field in payload and payload[field] is not None:
                    profile[field] = str(payload[field]).strip()
            if "activeFocus" in payload:
                raw_focus = payload["activeFocus"]
                if isinstance(raw_focus, str):
                    profile["activeFocus"] = [line.strip() for line in raw_focus.splitlines() if line.strip()]
                elif isinstance(raw_focus, list):
                    profile["activeFocus"] = [str(x).strip() for x in raw_focus if str(x).strip()]
            profile["updatedAt"] = now_iso()
            write_json(PROFILE_PATH, profile)
            append_activity("ceo", "Şirket profili güncellendi", profile.get("companyName", "BusinessASSITANT HQ"))

        self._send_json(profile)

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/etsy/approvals/"):
            aid = parsed.path.removeprefix("/api/etsy/approvals/").strip()
            with DATA_LOCK:
                store = read_json(ETSY_APPROVALS_PATH, {"nextId": 101, "approvals": []})
                items = store.get("approvals", [])
                idx = next((i for i, x in enumerate(items) if x.get("id") == aid), None)
                if idx is None:
                    self._send_error_json("Onay kaydı bulunamadı.", HTTPStatus.NOT_FOUND)
                    return
                items.pop(idx)
                write_json(ETSY_APPROVALS_PATH, store)
            self._send_json({"deleted": aid})
            return

        if parsed.path.startswith("/api/etsy/listings/"):
            lid = parsed.path.removeprefix("/api/etsy/listings/").strip()
            with DATA_LOCK:
                store = read_json(ETSY_LISTINGS_PATH, {"nextId": 101, "listings": []})
                items = store.get("listings", [])
                idx = next((i for i, x in enumerate(items) if x.get("id") == lid), None)
                if idx is None:
                    self._send_error_json("Ürün bulunamadı.", HTTPStatus.NOT_FOUND)
                    return
                items.pop(idx)
                write_json(ETSY_LISTINGS_PATH, store)
            self._send_json({"deleted": lid})
            return

        if parsed.path.startswith("/api/etsy/shops/"):
            shop_id = parsed.path.removeprefix("/api/etsy/shops/").strip()
            with DATA_LOCK:
                store = read_json(ETSY_SHOPS_PATH, {"nextId": 101, "shops": []})
                shops = store.get("shops", [])
                idx = next((i for i, s in enumerate(shops) if s.get("id") == shop_id), None)
                if idx is None:
                    self._send_error_json("Mağaza bulunamadı.", HTTPStatus.NOT_FOUND)
                    return
                removed = shops.pop(idx)
                write_json(ETSY_SHOPS_PATH, store)
                append_activity("cro", f"Model mağaza silindi ({shop_id})", removed.get("shopName", ""))
            self._send_json({"deleted": shop_id})
            return

        if parsed.path.startswith("/api/etsy/candidates/"):
            cand_id = parsed.path.removeprefix("/api/etsy/candidates/").strip()
            with DATA_LOCK:
                store = read_json(ETSY_CANDIDATES_PATH, {"nextId": 101, "candidates": []})
                items = store.get("candidates", [])
                idx = next((i for i, c in enumerate(items) if c.get("id") == cand_id), None)
                if idx is None:
                    self._send_error_json("Aday bulunamadı.", HTTPStatus.NOT_FOUND)
                    return
                removed = items.pop(idx)
                write_json(ETSY_CANDIDATES_PATH, store)
                append_activity("cro", f"Etsy POD adayı silindi ({cand_id})", removed.get("keyword", ""))
            self._send_json({"deleted": cand_id})
            return

        if not parsed.path.startswith("/api/tasks/"):
            self._send_error_json("Bilinmeyen uç nokta.", HTTPStatus.NOT_FOUND)
            return

        task_id = parsed.path.removeprefix("/api/tasks/").strip()
        with DATA_LOCK:
            board = read_json(BOARD_PATH, {"nextId": 101, "tasks": []})
            tasks = board.get("tasks", [])
            idx = next((i for i, t in enumerate(tasks) if t.get("id") == task_id), None)
            if idx is None:
                self._send_error_json("Görev bulunamadı.", HTTPStatus.NOT_FOUND)
                return
            removed = tasks.pop(idx)
            write_json(BOARD_PATH, board)
            append_activity(removed.get("assignee", "coo"), f"Görev silindi ({task_id})", removed.get("title", ""))

        self._send_json({"deleted": task_id})


def main() -> None:
    parser = argparse.ArgumentParser(description="BusinessASSITANT HQ Yerel Web Paneli")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8765")))
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), HQRequestHandler)
    print(f"BusinessASSITANT HQ Paneli hazir: http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nSunucu kapatiliyor...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
