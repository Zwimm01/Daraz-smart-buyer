/**
 * Daraz Smart Buyer — content.js
 * Full purchasing intelligence engine for Daraz product pages.
 *
 * Modules:
 *  A. Page detection
 *  B. Product data extraction
 *  C. Market comparison (search scraping)
 *  D. Free scoring engine
 *  E. Pro analysis (fake reviews, seller history, scam detection, quality AI)
 *  F. Price tracking
 *  G. UI rendering
 *  H. Boot & SPA navigation
 */

(function () {
  "use strict";

  // ═══════════════════════════════════════════════════════════════════════════
  // CONSTANTS & CONFIG
  // ═══════════════════════════════════════════════════════════════════════════

  var PANEL_ID    = "dsb-panel";
  var TOGGLE_ID   = "dsb-toggle";
  var KEY_ENABLED = "dsb_enabled";
  var KEY_PRO     = "dsb_pro_unlocked";

  var DARAZ_MALL_SIGNALS = [
    "lazmall", "daraz mall", "official store",
    "authorized dealer", "genuine seller", "daraz express"
  ];

  var RISKY_SELLER_PATTERNS = [
    "trading", "international", "global direct", "wholesale",
    "enterprise", "suppliers", "outlet", "bazaar"
  ];

  var MARKET_COMPARE_LIMIT = 5; // number of similar products to scrape

  // ═══════════════════════════════════════════════════════════════════════════
  // MODULE A — PAGE DETECTION
  // ═══════════════════════════════════════════════════════════════════════════

  function isProductPage() {
    var path = location.pathname;
    var hasProductPath = /\.html/i.test(path) || /-i\d{5,}-s\d+/i.test(path);
    var hasProductDOM  = !!(
      document.querySelector(".pdp-product-title") ||
      document.querySelector('[class*="pdp-title"]') ||
      document.querySelector('[class*="title--wrap"]') ||
      document.querySelector(".product-title")
    );
    return hasProductPath && hasProductDOM;
  }

  function extractItemId() {
    // Daraz item IDs appear in URL: -i123456789-s9876543.html
    var match = location.pathname.match(/-i(\d{6,})-s/);
    if (match) return match[1];
    // Fallback: query param
    var sp = new URLSearchParams(location.search);
    return sp.get("item") || sp.get("id") || "unknown";
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODULE B — PRODUCT DATA EXTRACTION
  // ═══════════════════════════════════════════════════════════════════════════

  function extractProductData() {
    return {
      itemId:        extractItemId(),
      title:         extractTitle(),
      price:         extractPrice(),
      originalPrice: extractOriginalPrice(),
      discount:      extractDiscount(),
      seller:        extractSeller(),
      sellerBadge:   extractSellerBadge(),
      isMall:        extractIsMall(),
      rating:        extractRating(),
      reviewCount:   extractReviewCount(),
      soldCount:     extractSoldCount(),
      availability:  extractAvailability(),
      category:      extractCategory(),
      brand:         extractBrand(),
      reviewTexts:   extractReviewTexts(),
      reviewDates:   extractReviewDates(),
    };
  }

  function extractTitle() {
    var els = [
      document.querySelector(".pdp-product-title"),
      document.querySelector('[class*="pdp-title"]'),
      document.querySelector('[class*="title--wrap"] h1'),
      document.querySelector(".product-title"),
      document.querySelector("h1")
    ];
    for (var i = 0; i < els.length; i++) {
      if (els[i] && els[i].textContent.trim()) return els[i].textContent.trim();
    }
    return "Unknown Product";
  }

  function extractPrice() {
    var selectors = [
      ".pdp-price_type_normal",
      ".pdp-price_color_orange",
      ".pdp-price",
      '[class*="pdp-price"]',
      '[class*="price--current"]',
      ".product-price-value",
      '[class*="price_sale"]',
      '[class*="priceSale"]'
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el && el.textContent.trim()) {
        var raw = el.textContent.trim();
        var num = parseFloat(raw.replace(/[^0-9.]/g, ""));
        if (!isNaN(num) && num > 0) return { raw: raw, value: num };
      }
    }
    return { raw: "N/A", value: null };
  }

  function extractOriginalPrice() {
    var selectors = [
      ".pdp-price_type_deleted",
      '[class*="price--del"]',
      '[class*="price_origin"]',
      ".origin-block",
      '[class*="originalPrice"]'
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el && el.textContent.trim()) {
        var raw = el.textContent.trim();
        var num = parseFloat(raw.replace(/[^0-9.]/g, ""));
        if (!isNaN(num) && num > 0) return { raw: raw, value: num };
      }
    }
    return null;
  }

  function extractDiscount() {
    // Try direct discount element
    var selectors = [
      ".pdp-product-price__discount",
      '[class*="discount--percent"]',
      '[class*="price--discount"]',
      ".price-discount"
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el && el.textContent.trim()) {
        var match = el.textContent.match(/(\d+)/);
        if (match) return parseInt(match[1], 10);
      }
    }
    // Calculate from prices
    var orig = extractOriginalPrice();
    var sale = extractPrice();
    if (orig && sale.value && orig.value > sale.value && orig.value > 0) {
      return Math.round(((orig.value - sale.value) / orig.value) * 100);
    }
    return 0;
  }

  function extractSeller() {
    var selectors = [
      ".seller-name__detail-name",
      ".seller-info-name",
      '[class*="seller-name"]',
      ".pdp-seller-info a",
      ".pdp-product-seller--title",
      ".mod-seller-name a",
      '[class*="sellerName"]'
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el && el.textContent.trim()) return el.textContent.trim();
    }
    return "Unknown Seller";
  }

  function extractSellerBadge() {
    var selectors = [
      ".seller-name__detail-badges",
      '[class*="seller-badge"]',
      ".pdp-mod-product-badge-icon",
      '[class*="lazMall"]',
      '[class*="lazmall"]'
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el) {
        var txt = el.textContent.trim().toLowerCase();
        if (txt) return txt;
        var img = el.querySelector("img");
        if (img && img.alt) return img.alt.toLowerCase();
      }
    }
    return "";
  }

  function extractIsMall() {
    var signals = [
      document.querySelector('[class*="lazmall"]'),
      document.querySelector('[class*="lazMall"]'),
      document.querySelector('[class*="LazMall"]'),
      document.querySelector(".pdp-product-badge--lazmall"),
      document.querySelector('img[alt*="LazMall"]'),
      document.querySelector('img[alt*="Daraz Mall"]')
    ];
    for (var i = 0; i < signals.length; i++) {
      if (signals[i]) return true;
    }
    var badge = document.querySelector(".seller-name__detail-badges");
    if (badge && /lazmall|daraz mall/i.test(badge.textContent)) return true;
    return false;
  }

  function extractRating() {
    var selectors = [
      ".pdp-review-summary-rating",
      ".score-average",
      '[class*="score-average"]',
      '[class*="rating-average"]',
      ".rate--number--lzBxKHW",
      '[class*="review-summary-average"]'
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el) {
        var match = el.textContent.match(/(\d+(\.\d+)?)/);
        if (match) {
          var v = parseFloat(match[1]);
          if (v > 0 && v <= 5) return v;
        }
      }
    }
    return null;
  }

  function extractReviewCount() {
    var selectors = [
      ".pdp-review-summary-ratings-count",
      '[class*="score--count"]',
      '[class*="review-count"]',
      ".rating-count",
      '[class*="ratingCount"]'
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el) {
        var text = el.textContent.replace(/,/g, "");
        var kMatch = text.match(/(\d+(\.\d+)?)k/i);
        if (kMatch) return Math.round(parseFloat(kMatch[1]) * 1000);
        var match = text.match(/(\d+)/);
        if (match) return parseInt(match[1], 10);
      }
    }
    return 0;
  }

  function extractSoldCount() {
    // "X sold" indicators on Daraz
    var all = document.querySelectorAll('[class*="sold"], [class*="Sold"]');
    for (var i = 0; i < all.length; i++) {
      var match = all[i].textContent.match(/(\d[\d,]*)/);
      if (match) return parseInt(match[1].replace(/,/g, ""), 10);
    }
    return null;
  }

  function extractAvailability() {
    var selectors = [
      ".quantity-content",
      ".pd-stock-quantity",
      '[class*="stock-num"]',
      '[class*="stock"]',
      ".product-stock"
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el && el.textContent.trim()) return el.textContent.trim();
    }
    var btn = document.querySelector(".add-to-cart-buy-now-btn, .btn-cart-add, [class*='add-to-cart']");
    if (btn && (btn.disabled || btn.classList.contains("disabled"))) return "Out of Stock";
    return "In Stock";
  }

  function extractCategory() {
    // Breadcrumbs
    var crumbs = document.querySelectorAll('.breadcrumb a, [class*="breadcrumb"] a');
    if (crumbs.length > 1) return crumbs[crumbs.length - 2].textContent.trim();
    return "";
  }

  function extractBrand() {
    var selectors = [
      '[class*="brand-name"]',
      ".pdp-product-brand",
      '[data-attr="brand"] a'
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el && el.textContent.trim()) return el.textContent.trim();
    }
    return "";
  }

  function extractReviewTexts() {
    // Grab visible review text snippets for fake-review heuristics
    var reviews = [];
    var els = document.querySelectorAll('.review-content, [class*="review-item"] [class*="content"], [class*="item--content"]');
    els.forEach(function (el) {
      var txt = el.textContent.trim();
      if (txt.length > 5) reviews.push(txt.toLowerCase());
    });
    return reviews; // may be empty if not loaded
  }

  function extractReviewDates() {
    var dates = [];
    var els = document.querySelectorAll('[class*="review-date"], [class*="date--review"]');
    els.forEach(function (el) {
      var txt = el.textContent.trim();
      if (txt) dates.push(txt);
    });
    return dates;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODULE C — MARKET COMPARISON (search scraping)
  // ═══════════════════════════════════════════════════════════════════════════

  function buildSearchQuery(title) {
    var stop = ["with","for","and","the","a","an","in","of","to","-","&","buy","online","pk","bd","lk","best"];
    var words = title.split(/\s+/)
      .map(function (w) { return w.replace(/[^a-zA-Z0-9]/g, ""); })
      .filter(function (w) { return w.length > 2 && !stop.includes(w.toLowerCase()); })
      .slice(0, 4);
    return words.join("+");
  }

  /**
   * Fetch similar product prices from Daraz search results.
   * Returns Promise<{ prices: number[], products: [{title, price, rating, url}] }>
   */
  function fetchMarketData(data) {
    return new Promise(function (resolve) {
      var query = buildSearchQuery(data.title);
      var origin = location.origin; // e.g. https://www.daraz.lk
      var url = origin + "/catalog/?q=" + query + "&sort=popularity";

      fetch(url, { credentials: "omit" })
        .then(function (r) { return r.text(); })
        .then(function (html) {
          var parser = new DOMParser();
          var doc    = parser.parseFromString(html, "text/html");
          var items  = [];
          var prices = [];

          // Daraz search result cards
          var cards = doc.querySelectorAll('[class*="gridItem"], [class*="c-item"], .item');
          cards.forEach(function (card) {
            if (items.length >= MARKET_COMPARE_LIMIT) return;

            var titleEl  = card.querySelector('[class*="title"], [class*="name"]');
            var priceEl  = card.querySelector('[class*="price"]');
            var ratingEl = card.querySelector('[class*="rating"], [class*="score"]');
            var linkEl   = card.querySelector("a[href]");

            if (!priceEl) return;

            var priceText = priceEl.textContent.replace(/[^0-9.]/g, "");
            var priceVal  = parseFloat(priceText);
            if (isNaN(priceVal) || priceVal <= 0) return;

            var ratingVal = null;
            if (ratingEl) {
              var rm = ratingEl.textContent.match(/(\d+(\.\d+)?)/);
              if (rm) ratingVal = parseFloat(rm[1]);
            }

            items.push({
              title:  titleEl ? titleEl.textContent.trim().slice(0, 60) : "Similar Product",
              price:  priceVal,
              rating: ratingVal,
              url:    linkEl ? (origin + linkEl.getAttribute("href")) : origin
            });
            prices.push(priceVal);
          });

          resolve({ prices: prices, products: items });
        })
        .catch(function () {
          resolve({ prices: [], products: [] }); // graceful fallback
        });
    });
  }

  /**
   * Compute market statistics from scraped prices.
   */
  function computeMarketStats(currentPrice, prices) {
    if (!prices || prices.length === 0) {
      return { avg: null, min: null, max: null, position: "unknown", deviation: 0 };
    }
    var sorted = prices.slice().sort(function (a, b) { return a - b; });
    var sum    = sorted.reduce(function (a, b) { return a + b; }, 0);
    var avg    = sum / sorted.length;
    var min    = sorted[0];
    var max    = sorted[sorted.length - 1];
    var deviation = currentPrice ? Math.round(((currentPrice - avg) / avg) * 100) : 0;

    var position = "average";
    if (deviation > 30)       position = "overpriced";
    else if (deviation > 15)  position = "slightly_high";
    else if (deviation < -30) position = "very_cheap";
    else if (deviation < -15) position = "good_deal";

    return { avg: avg, min: min, max: max, position: position, deviation: deviation };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODULE D — FREE SCORING ENGINE
  // ═══════════════════════════════════════════════════════════════════════════

  function computeFreeScore(data, marketStats) {
    var score = 50; // neutral start
    var flags = [];

    // 1. Seller trust
    if (data.isMall) {
      score += 20;
      flags.push({ icon: "🏅", text: "LazMall / Official Store — highest trust tier", severity: "good", weight: 20 });
    } else {
      var badge = (data.sellerBadge || "").toLowerCase();
      var isTrustedBadge = DARAZ_MALL_SIGNALS.some(function (s) { return badge.includes(s); });
      if (isTrustedBadge) {
        score += 10;
        flags.push({ icon: "✅", text: "Verified official or authorized seller", severity: "good", weight: 10 });
      } else {
        score -= 15;
        var isRisky = RISKY_SELLER_PATTERNS.some(function (p) { return data.seller.toLowerCase().includes(p); });
        if (isRisky) {
          score -= 10;
          flags.push({ icon: "⚠️", text: "Seller name matches unverified reseller patterns", severity: "high", weight: -25 });
        } else {
          flags.push({ icon: "🏪", text: "Third-party seller — no official badge", severity: "warn", weight: -15 });
        }
      }
    }

    // 2. Rating
    if (data.rating === null) {
      score -= 12;
      flags.push({ icon: "⭐", text: "No rating — new or unreviewed product", severity: "warn", weight: -12 });
    } else if (data.rating < 3.5) {
      score -= 25;
      flags.push({ icon: "⭐", text: "Poor rating: " + data.rating + "/5 — many buyers disappointed", severity: "high", weight: -25 });
    } else if (data.rating < 4.0) {
      score -= 10;
      flags.push({ icon: "⭐", text: "Below-average rating: " + data.rating + "/5", severity: "warn", weight: -10 });
    } else if (data.rating >= 4.5) {
      score += 15;
      flags.push({ icon: "⭐", text: "Excellent rating: " + data.rating + "/5", severity: "good", weight: 15 });
    } else {
      score += 8;
      flags.push({ icon: "⭐", text: "Good rating: " + data.rating + "/5", severity: "good", weight: 8 });
    }

    // 3. Review volume
    if (data.reviewCount === 0) {
      score -= 15;
      flags.push({ icon: "💬", text: "No reviews yet — buy with caution", severity: "warn", weight: -15 });
    } else if (data.reviewCount < 20) {
      score -= 12;
      flags.push({ icon: "💬", text: "Very few reviews: " + data.reviewCount + " — limited buyer feedback", severity: "warn", weight: -12 });
    } else if (data.reviewCount < 100) {
      score -= 4;
      flags.push({ icon: "💬", text: "Limited reviews: " + data.reviewCount, severity: "info", weight: -4 });
    } else if (data.reviewCount >= 500) {
      score += 12;
      flags.push({ icon: "💬", text: "Well-reviewed: " + data.reviewCount.toLocaleString() + " ratings", severity: "good", weight: 12 });
    } else {
      score += 5;
      flags.push({ icon: "💬", text: data.reviewCount.toLocaleString() + " customer ratings", severity: "info", weight: 5 });
    }

    // 4. Discount pattern (surface-level free check)
    if (data.discount >= 80) {
      score -= 15;
      flags.push({ icon: "🏷️", text: data.discount + "% discount — verify the original price is legitimate", severity: "high", weight: -15 });
    } else if (data.discount >= 60) {
      score -= 7;
      flags.push({ icon: "🏷️", text: data.discount + "% off — unusually high, check if original price is inflated", severity: "warn", weight: -7 });
    } else if (data.discount > 0) {
      flags.push({ icon: "🏷️", text: data.discount + "% discount applied", severity: "info", weight: 0 });
    }

    // 5. Market price position
    if (marketStats.position === "overpriced") {
      score -= 15;
      flags.push({ icon: "💰", text: "Priced " + Math.abs(marketStats.deviation) + "% above market average — overpriced", severity: "high", weight: -15 });
    } else if (marketStats.position === "slightly_high") {
      score -= 6;
      flags.push({ icon: "💰", text: "Slightly above market average (+"+marketStats.deviation+"%)", severity: "warn", weight: -6 });
    } else if (marketStats.position === "good_deal") {
      score += 10;
      flags.push({ icon: "💰", text: "Below market average (" + marketStats.deviation + "%) — good value", severity: "good", weight: 10 });
    } else if (marketStats.position === "very_cheap") {
      score -= 10;
      flags.push({ icon: "💰", text: "Far below market average — verify product quality", severity: "warn", weight: -10 });
    } else if (marketStats.position === "average") {
      flags.push({ icon: "💰", text: "Priced near market average — fair pricing", severity: "info", weight: 0 });
    }

    // 6. Sold count signal
    if (data.soldCount !== null) {
      if (data.soldCount >= 1000) {
        score += 8;
        flags.push({ icon: "🔥", text: data.soldCount.toLocaleString() + " sold — popular product", severity: "good", weight: 8 });
      } else if (data.soldCount < 10) {
        score -= 5;
        flags.push({ icon: "📦", text: "Very low sales count — unproven product", severity: "warn", weight: -5 });
      }
    }

    // 7. Availability
    var avail = (data.availability || "").toLowerCase();
    if (avail.includes("out of stock")) {
      score -= 5;
      flags.push({ icon: "📦", text: "Currently out of stock", severity: "warn", weight: -5 });
    } else if (/only\s*\d+\s*(left|remain)/i.test(avail)) {
      flags.push({ icon: "📦", text: "Limited stock shown — common urgency tactic", severity: "info", weight: 0 });
    } else {
      flags.push({ icon: "📦", text: "In stock and available", severity: "good", weight: 0 });
    }

    score = Math.max(0, Math.min(100, Math.round(score)));

    var label, color, verdict;
    if (score >= 75) {
      label   = "Strong Buy";   color = "great";   verdict = "✅";
    } else if (score >= 58) {
      label   = "Low Risk";     color = "low";     verdict = "🟢";
    } else if (score >= 40) {
      label   = "Medium Risk";  color = "medium";  verdict = "🟡";
    } else if (score >= 25) {
      label   = "High Risk";    color = "high";    verdict = "🔴";
    } else {
      label   = "Avoid";        color = "avoid";   verdict = "⛔";
    }

    return { score: score, label: label, color: color, verdict: verdict, flags: flags };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODULE E — PRO ANALYSIS ENGINE
  // ═══════════════════════════════════════════════════════════════════════════

  // --- E1: Fake Review Detection ---
  function analyzeFakeReviews(reviewTexts, reviewDates, reviewCount, rating) {
    var signals = [];
    var fakeScore = 0; // 0 = clean, 100 = very suspicious

    if (reviewTexts.length === 0) {
      return {
        fakeScore: 0,
        signals: [{ text: "No on-page review text available to analyze", severity: "info" }],
        verdict: "Insufficient data"
      };
    }

    // A. Repetition check — too many identical or near-identical reviews
    var counts = {};
    reviewTexts.forEach(function (r) {
      var key = r.slice(0, 40);
      counts[key] = (counts[key] || 0) + 1;
    });
    var maxRepeat = Math.max.apply(null, Object.values(counts));
    var repeatRatio = maxRepeat / reviewTexts.length;
    if (repeatRatio > 0.4) {
      fakeScore += 35;
      signals.push({ text: "High review repetition detected (" + Math.round(repeatRatio * 100) + "% similar)", severity: "high" });
    } else if (repeatRatio > 0.25) {
      fakeScore += 15;
      signals.push({ text: "Some repetitive review patterns found", severity: "warn" });
    }

    // B. Very short reviews (generic filler)
    var shortReviews = reviewTexts.filter(function (r) { return r.length < 15; });
    var shortRatio = shortReviews.length / reviewTexts.length;
    if (shortRatio > 0.6) {
      fakeScore += 25;
      signals.push({ text: Math.round(shortRatio * 100) + "% of visible reviews are very short (possible bot activity)", severity: "high" });
    } else if (shortRatio > 0.4) {
      fakeScore += 10;
      signals.push({ text: "Many low-effort reviews visible", severity: "warn" });
    }

    // C. Generic keyword overload (fake review language)
    var fakeKeywords = ["good product", "nice product", "best product", "very good", "excellent product",
                        "recommended", "love it", "great quality", "five star", "happy with purchase"];
    var genericCount = reviewTexts.filter(function (r) {
      return fakeKeywords.some(function (k) { return r.includes(k); });
    }).length;
    var genericRatio = genericCount / reviewTexts.length;
    if (genericRatio > 0.5) {
      fakeScore += 20;
      signals.push({ text: "Over " + Math.round(genericRatio * 100) + "% of reviews use generic language typical of fake reviews", severity: "high" });
    }

    // D. Rating vs review count mismatch
    // Very high rating (>=4.8) with very high volume is suspicious unless mall seller
    if (rating >= 4.8 && reviewCount > 1000) {
      fakeScore += 10;
      signals.push({ text: "Near-perfect rating with high volume — cross-check review quality", severity: "warn" });
    }

    // E. Date burst detection (all on same date pattern)
    if (reviewDates.length > 3) {
      var dateCounts = {};
      reviewDates.forEach(function (d) {
        dateCounts[d] = (dateCounts[d] || 0) + 1;
      });
      var maxDateCount = Math.max.apply(null, Object.values(dateCounts));
      if (maxDateCount / reviewDates.length > 0.5) {
        fakeScore += 20;
        signals.push({ text: "Review burst detected — many reviews posted on same date", severity: "high" });
      }
    }

    fakeScore = Math.min(100, fakeScore);

    var verdict;
    if (fakeScore >= 60)     verdict = "High fake probability";
    else if (fakeScore >= 35) verdict = "Some suspicious patterns";
    else                      verdict = "Reviews appear mostly genuine";

    if (signals.length === 0) {
      signals.push({ text: "No obvious fake review patterns detected", severity: "good" });
    }

    return { fakeScore: fakeScore, signals: signals, verdict: verdict };
  }

  // --- E2: Seller Trust Intelligence ---
  function analyzeSellerTrust(data) {
    var trustScore = 50;
    var signals = [];

    if (data.isMall) {
      trustScore = 90;
      signals.push({ text: "LazMall seller — Daraz-verified official store", severity: "good" });
      return { trustScore: trustScore, signals: signals, verdict: "Highly Trusted" };
    }

    var sellerLower = data.seller.toLowerCase();

    // Known risk patterns
    var riskyCount = RISKY_SELLER_PATTERNS.filter(function (p) { return sellerLower.includes(p); }).length;
    if (riskyCount > 0) {
      trustScore -= riskyCount * 12;
      signals.push({ text: "Seller name contains " + riskyCount + " unverified reseller keyword(s)", severity: "high" });
    }

    // Rating signal
    if (data.rating >= 4.5) { trustScore += 15; signals.push({ text: "Seller product is highly rated", severity: "good" }); }
    else if (data.rating >= 4.0) { trustScore += 8; signals.push({ text: "Seller product has good rating", severity: "good" }); }
    else if (data.rating !== null && data.rating < 3.5) { trustScore -= 20; signals.push({ text: "Low product rating — seller may lack quality control", severity: "high" }); }

    // Review volume as proxy for seller experience
    if (data.reviewCount >= 500) { trustScore += 10; signals.push({ text: "High review volume indicates experienced seller", severity: "good" }); }
    else if (data.reviewCount < 20) { trustScore -= 10; signals.push({ text: "Very low reviews — seller is new or unproven", severity: "warn" }); }

    // Sold count signal
    if (data.soldCount >= 1000) { trustScore += 8; signals.push({ text: "Over " + data.soldCount.toLocaleString() + " units sold — reliable track record", severity: "good" }); }

    trustScore = Math.max(0, Math.min(100, Math.round(trustScore)));
    var verdict = trustScore >= 70 ? "Trustworthy" : trustScore >= 45 ? "Moderate Trust" : "Low Trust";

    return { trustScore: trustScore, signals: signals, verdict: verdict };
  }

  // --- E3: Price Track & Inflation Detection ---
  function analyzePriceIntelligence(data, marketStats, history) {
    var signals = [];

    // Market deviation
    if (marketStats.avg) {
      if (marketStats.deviation > 30) {
        signals.push({ text: "Current price is " + marketStats.deviation + "% above market average — consider alternatives", severity: "high" });
      } else if (marketStats.deviation < -30) {
        signals.push({ text: "Price is " + Math.abs(marketStats.deviation) + "% below market — verify authenticity", severity: "warn" });
      } else {
        signals.push({ text: "Price within normal market range (±" + Math.abs(marketStats.deviation) + "% from avg)", severity: "good" });
      }
    } else {
      signals.push({ text: "No market comparison data available for this search", severity: "info" });
    }

    // Historical price analysis
    if (history && history.length >= 3) {
      var histPrices = history.map(function (h) { return h.price; });
      var histAvg    = histPrices.reduce(function (a, b) { return a + b; }, 0) / histPrices.length;
      var histMin    = Math.min.apply(null, histPrices);
      var histMax    = Math.max.apply(null, histPrices);

      if (data.price.value) {
        var vsHist = Math.round(((data.price.value - histAvg) / histAvg) * 100);
        if (vsHist > 20) {
          signals.push({ text: "Price is " + vsHist + "% above your tracked historical average", severity: "high" });
        } else if (vsHist < -20) {
          signals.push({ text: "Price dropped " + Math.abs(vsHist) + "% from historical average — good time to buy", severity: "good" });
        } else {
          signals.push({ text: "Price is stable vs. your tracking history (±" + Math.abs(vsHist) + "%)", severity: "info" });
        }
        if (data.price.value <= histMin) {
          signals.push({ text: "Current price is at or below the lowest tracked price — best time to buy", severity: "good" });
        } else if (data.price.value >= histMax) {
          signals.push({ text: "Current price is at or above the highest tracked price", severity: "warn" });
        }
      }
    } else {
      signals.push({ text: "Not enough price history yet — check back after a few visits", severity: "info" });
    }

    return { signals: signals };
  }

  // --- E4: Scam / Deceptive Listing Detection ---
  function detectScamSignals(data, marketStats) {
    var signals = [];
    var scamScore = 0;

    // A. Inflated original price trick
    if (data.originalPrice && data.price.value) {
      var impliedDiscount = Math.round(((data.originalPrice.value - data.price.value) / data.originalPrice.value) * 100);
      if (impliedDiscount >= 80) {
        scamScore += 30;
        signals.push({ text: "Implied " + impliedDiscount + "% discount from original price — extremely likely inflated MRP", severity: "high" });
      } else if (impliedDiscount >= 60) {
        scamScore += 15;
        signals.push({ text: "Large " + impliedDiscount + "% discount from original — verify if original price is real", severity: "warn" });
      }
    }

    // B. Price too good vs market
    if (marketStats.position === "very_cheap" && !data.isMall) {
      scamScore += 20;
      signals.push({ text: "Price is far below market average for a non-official seller — counterfeit risk", severity: "high" });
    }

    // C. Title keyword stuffing (deceptive description signals)
    var titleWords = data.title.split(/\s+/).length;
    if (titleWords > 25) {
      scamScore += 10;
      signals.push({ text: "Product title is unusually long (" + titleWords + " words) — possible keyword stuffing", severity: "warn" });
    }

    // D. Perfect rating with no reviews
    if (data.reviewCount === 0 && data.rating !== null) {
      scamScore += 20;
      signals.push({ text: "Rating shown with zero reviews — data inconsistency", severity: "high" });
    }

    // E. Sold count vs rating mismatch
    if (data.soldCount > 5000 && data.reviewCount < 50) {
      scamScore += 15;
      signals.push({ text: "High sold count but very few reviews — unusual pattern", severity: "warn" });
    }

    // F. Unknown seller + high price + low reviews
    if (!data.isMall && data.reviewCount < 30 && marketStats.position === "overpriced") {
      scamScore += 15;
      signals.push({ text: "Unverified seller asking above-market price with few reviews — avoid", severity: "high" });
    }

    scamScore = Math.min(100, scamScore);
    var verdict = scamScore >= 50 ? "High scam signals" : scamScore >= 25 ? "Some deceptive signals" : "Listing appears legitimate";

    if (signals.length === 0) {
      signals.push({ text: "No deceptive listing patterns detected", severity: "good" });
    }

    return { scamScore: scamScore, signals: signals, verdict: verdict };
  }

  // --- E5: AI-Style Quality Prediction ---
  function predictQuality(data, fakeAnalysis, sellerTrust, marketStats) {
    // Weighted composite of all signals
    var weights = {
      rating:       0.25,
      reviewVolume: 0.15,
      sellerTrust:  0.20,
      fakeRisk:     0.20,
      priceValue:   0.10,
      soldSignal:   0.10
    };

    // Normalize each to 0–100
    var ratingScore   = data.rating ? (data.rating / 5) * 100 : 40;
    var reviewScore   = Math.min(100, (data.reviewCount / 500) * 100);
    var sellerScore   = sellerTrust.trustScore;
    var fakeRiskScore = 100 - fakeAnalysis.fakeScore; // invert: lower fake = higher quality
    var priceScore    = marketStats.position === "good_deal" ? 80 :
                        marketStats.position === "average"   ? 65 :
                        marketStats.position === "slightly_high" ? 50 :
                        marketStats.position === "overpriced"    ? 30 :
                        marketStats.position === "very_cheap"    ? 35 : 60;
    var soldScore     = data.soldCount ? Math.min(100, (data.soldCount / 1000) * 100) : 45;

    var composite = (
      ratingScore   * weights.rating +
      reviewScore   * weights.reviewVolume +
      sellerScore   * weights.sellerTrust +
      fakeRiskScore * weights.fakeRisk +
      priceScore    * weights.priceValue +
      soldScore     * weights.soldSignal
    );

    composite = Math.round(Math.max(0, Math.min(100, composite)));

    var prediction, explanation;
    if (composite >= 78) {
      prediction  = "High Quality";
      explanation = "Strong signals across rating, seller trust, review authenticity, and value.";
    } else if (composite >= 58) {
      prediction  = "Medium Quality";
      explanation = "Generally acceptable product but has some areas of concern worth noting.";
    } else {
      prediction  = "Low Quality";
      explanation = "Multiple quality risk factors detected. Consider alternatives.";
    }

    return { score: composite, prediction: prediction, explanation: explanation };
  }

  // --- E6: Best Alternatives ---
  function selectBestAlternatives(currentData, marketProducts) {
    if (!marketProducts || marketProducts.length === 0) return [];

    var currentPrice = currentData.price.value || 0;

    return marketProducts
      .filter(function (p) {
        // Exclude current product
        return p.url !== location.href && p.price !== currentPrice;
      })
      .map(function (p) {
        // Score each alternative
        var altScore = 0;
        if (p.rating >= 4.5)     altScore += 30;
        else if (p.rating >= 4)  altScore += 20;
        // Price proximity to current (within ±20% preferred)
        if (currentPrice > 0) {
          var priceDiff = Math.abs(p.price - currentPrice) / currentPrice;
          if (priceDiff <= 0.2)      altScore += 20;
          else if (priceDiff <= 0.4) altScore += 10;
        }
        // Price vs market average
        return Object.assign({}, p, { altScore: altScore });
      })
      .sort(function (a, b) { return b.altScore - a.altScore; })
      .slice(0, 3);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODULE F — PRICE TRACKING
  // ═══════════════════════════════════════════════════════════════════════════

  function trackPrice(data) {
    if (!data.price.value) return;
    chrome.runtime.sendMessage({
      type:   "SAVE_PRICE",
      data:   { itemId: data.itemId, price: data.price.value, title: data.title }
    });
  }

  function getPriceHistory(itemId) {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage({ type: "GET_PRICE_HISTORY", itemId: itemId }, function (res) {
        resolve(res ? res.history : []);
      });
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODULE G — UI RENDERING
  // ═══════════════════════════════════════════════════════════════════════════

  function runAnalysis() {
    var existing = document.getElementById(PANEL_ID);
    if (existing) existing.remove();

    var data = extractProductData();

    // Show skeleton panel immediately, then populate async
    injectSkeletonPanel();
    trackPrice(data);

    Promise.all([
      fetchMarketData(data),
      getPriceHistory(data.itemId),
      getProState()
    ]).then(function (results) {
      var marketResult = results[0];
      var priceHistory = results[1];
      var isPro        = results[2];

      var marketStats  = computeMarketStats(data.price.value, marketResult.prices);
      var freeScore    = computeFreeScore(data, marketStats);

      var proData = null;
      if (isPro) {
        var fakeAnalysis  = analyzeFakeReviews(data.reviewTexts, data.reviewDates, data.reviewCount, data.rating);
        var sellerTrust   = analyzeSellerTrust(data);
        var priceIntel    = analyzePriceIntelligence(data, marketStats, priceHistory);
        var scamDetection = detectScamSignals(data, marketStats);
        var qualityScore  = predictQuality(data, fakeAnalysis, sellerTrust, marketStats);
        var alternatives  = selectBestAlternatives(data, marketResult.products);
        proData = { fakeAnalysis, sellerTrust, priceIntel, scamDetection, qualityScore, alternatives };
      }

      renderFullPanel(data, freeScore, marketStats, marketResult.products, proData, isPro);
    });
  }

  function getProState() {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage({ type: "GET_PRO" }, function (res) {
        resolve(res ? res.pro : false);
      });
    });
  }

  function injectSkeletonPanel() {
    var existing = document.getElementById(PANEL_ID);
    if (existing) existing.remove();

    var panel = document.createElement("div");
    panel.id  = PANEL_ID;
    panel.innerHTML =
      '<div class="dsb-header">' +
        '<div class="dsb-header-top">' +
          '<span class="dsb-logo">🛡️ Smart Buyer</span>' +
          '<button class="dsb-close" title="Close">✕</button>' +
        '</div>' +
        '<div class="dsb-skeleton dsb-sk-badge"></div>' +
        '<div class="dsb-skeleton dsb-sk-line"></div>' +
      '</div>' +
      '<div class="dsb-body">' +
        '<div class="dsb-skeleton dsb-sk-block"></div>' +
        '<div class="dsb-skeleton dsb-sk-block dsb-sk-short"></div>' +
        '<div class="dsb-loading-msg">Analyzing product &amp; fetching market data…</div>' +
      '</div>';

    document.body.appendChild(panel);
    panel.querySelector(".dsb-close").addEventListener("click", function () {
      panel.classList.add("dsb-hide");
      setTimeout(function () { panel.remove(); }, 300);
    });

    requestAnimationFrame(function () {
      requestAnimationFrame(function () { panel.classList.add("dsb-visible"); });
    });
  }

  function renderFullPanel(data, freeScore, marketStats, marketProducts, proData, isPro) {
    var panel = document.getElementById(PANEL_ID);
    if (!panel) return;

    // Build meta grid
    var ratingDisplay  = data.rating ? data.rating + " ★" : "N/A";
    var reviewDisplay  = data.reviewCount ? data.reviewCount.toLocaleString() : "N/A";
    var discountDisplay= data.discount ? data.discount + "% off" : "None";
    var marketDisplay  = marketStats.avg ? "Avg: " + formatPrice(marketStats.avg, data.price.raw) : "N/A";

    // Build flags HTML
    var warnFlags = freeScore.flags.filter(function (f) { return f.severity !== "good"; });
    var goodFlags = freeScore.flags.filter(function (f) { return f.severity === "good"; });
    var allFlags  = warnFlags.concat(goodFlags);

    var flagsHTML = allFlags.map(function (f) {
      return '<li class="dsb-flag dsb-flag--' + f.severity + '">' +
               '<span class="dsb-flag-icon">' + f.icon + '</span>' +
               '<span class="dsb-flag-text">' + escapeHTML(f.text) + '</span>' +
             '</li>';
    }).join("");

    // Build pro section HTML
    var proHTML = "";
    if (isPro && proData) {
      proHTML = buildProHTML(proData, data);
    } else {
      proHTML = buildProUpsellHTML();
    }

    // Build alternatives HTML
    var altHTML = buildAlternativesHTML(isPro ? proData && proData.alternatives : null, data, marketProducts);

    // Score bar
    var scoreBarHTML =
      '<div class="dsb-score-bar-wrap">' +
        '<div class="dsb-score-bar-label"><span>Weak</span><span>Score: ' + freeScore.score + '/100</span><span>Strong</span></div>' +
        '<div class="dsb-score-track">' +
          '<div class="dsb-score-fill dsb-score-fill--' + freeScore.color + '" style="width:' + freeScore.score + '%"></div>' +
          '<div class="dsb-score-marker" style="left:' + freeScore.score + '%"></div>' +
        '</div>' +
      '</div>';

    panel.innerHTML =
      // Header
      '<div class="dsb-header dsb-header--' + freeScore.color + '">' +
        '<div class="dsb-header-top">' +
          '<span class="dsb-logo">🛡️ Smart Buyer</span>' +
          (isPro ? '<span class="dsb-pro-badge">PRO</span>' : '') +
          '<button class="dsb-close" title="Close">✕</button>' +
        '</div>' +
        '<div class="dsb-risk-badge dsb-badge--' + freeScore.color + '">' +
          '<span class="dsb-badge-verdict">' + freeScore.verdict + '</span>' +
          '<span class="dsb-badge-label">' + freeScore.label + '</span>' +
          '<span class="dsb-badge-score">' + freeScore.score + '/100</span>' +
        '</div>' +
        '<p class="dsb-title-preview">' + escapeHTML(truncate(data.title, 70)) + '</p>' +
      '</div>' +

      // Body
      '<div class="dsb-body">' +

        // Meta grid
        '<div class="dsb-product-meta">' +
          metaCell("Price",    data.price.raw) +
          metaCell("Rating",   ratingDisplay) +
          metaCell("Reviews",  reviewDisplay) +
          metaCell("Discount", discountDisplay) +
          metaCell("Seller",   truncate(data.seller, 28), true) +
          metaCell("Market",   marketDisplay, false, !marketStats.avg) +
        '</div>' +

        // Risk flags
        '<div class="dsb-section">' +
          '<div class="dsb-section-title">📊 Intelligence Signals</div>' +
          '<ul class="dsb-flags">' + flagsHTML + '</ul>' +
        '</div>' +

        scoreBarHTML +

        proHTML +
        altHTML +

      '</div>' +

      // Footer
      '<div class="dsb-footer">' +
        '<span class="dsb-disclaimer">Based on listing & market data</span>' +
        '<button class="dsb-refresh" title="Re-analyze">↻ Refresh</button>' +
      '</div>';

    // Wire events
    panel.querySelector(".dsb-close").addEventListener("click", function () {
      panel.classList.add("dsb-hide");
      setTimeout(function () { panel.remove(); }, 300);
    });
    panel.querySelector(".dsb-refresh").addEventListener("click", function () {
      panel.classList.add("dsb-hide");
      setTimeout(function () { panel.remove(); runAnalysis(); }, 250);
    });

    var proToggle = panel.querySelector(".dsb-unlock-btn");
    if (proToggle) {
      proToggle.addEventListener("click", function () {
        handleProUnlock();
      });
    }
  }

  function buildProHTML(proData, data) {
    var fa = proData.fakeAnalysis;
    var st = proData.sellerTrust;
    var pi = proData.priceIntel;
    var sd = proData.scamDetection;
    var qs = proData.qualityScore;

    var fakeSignalsHTML = fa.signals.map(function (s) {
      return '<li class="dsb-pro-signal dsb-signal--' + s.severity + '">' + escapeHTML(s.text) + '</li>';
    }).join("");

    var sellerSignalsHTML = st.signals.map(function (s) {
      return '<li class="dsb-pro-signal dsb-signal--' + s.severity + '">' + escapeHTML(s.text) + '</li>';
    }).join("");

    var priceSignalsHTML = pi.signals.map(function (s) {
      return '<li class="dsb-pro-signal dsb-signal--' + s.severity + '">' + escapeHTML(s.text) + '</li>';
    }).join("");

    var scamSignalsHTML = sd.signals.map(function (s) {
      return '<li class="dsb-pro-signal dsb-signal--' + s.severity + '">' + escapeHTML(s.text) + '</li>';
    }).join("");

    return (
      '<div class="dsb-pro-divider"><span>PRO ANALYSIS</span></div>' +

      // Quality Score
      '<div class="dsb-section">' +
        '<div class="dsb-section-title">🤖 AI Quality Prediction</div>' +
        '<div class="dsb-quality-card dsb-quality--' + (qs.score >= 70 ? 'high' : qs.score >= 50 ? 'medium' : 'low') + '">' +
          '<div class="dsb-quality-top">' +
            '<span class="dsb-quality-label">' + qs.prediction + '</span>' +
            '<span class="dsb-quality-score">' + qs.score + '/100</span>' +
          '</div>' +
          '<p class="dsb-quality-explain">' + escapeHTML(qs.explanation) + '</p>' +
        '</div>' +
      '</div>' +

      // Fake review analysis
      '<div class="dsb-section">' +
        '<div class="dsb-section-title">🔍 Review Authenticity</div>' +
        '<div class="dsb-pro-verdict dsb-pv--' + (fa.fakeScore >= 50 ? 'bad' : fa.fakeScore >= 25 ? 'warn' : 'good') + '">' +
          escapeHTML(fa.verdict) + ' <span class="dsb-pv-score">(' + fa.fakeScore + '/100 suspicion)</span>' +
        '</div>' +
        '<ul class="dsb-pro-signals">' + fakeSignalsHTML + '</ul>' +
      '</div>' +

      // Seller trust
      '<div class="dsb-section">' +
        '<div class="dsb-section-title">🏪 Seller Intelligence</div>' +
        '<div class="dsb-pro-verdict dsb-pv--' + (st.trustScore >= 70 ? 'good' : st.trustScore >= 45 ? 'warn' : 'bad') + '">' +
          escapeHTML(st.verdict) + ' <span class="dsb-pv-score">(' + st.trustScore + '/100 trust)</span>' +
        '</div>' +
        '<ul class="dsb-pro-signals">' + sellerSignalsHTML + '</ul>' +
      '</div>' +

      // Price intelligence
      '<div class="dsb-section">' +
        '<div class="dsb-section-title">💰 Price Intelligence</div>' +
        '<ul class="dsb-pro-signals">' + priceSignalsHTML + '</ul>' +
      '</div>' +

      // Scam detection
      '<div class="dsb-section">' +
        '<div class="dsb-section-title">🚨 Scam Detection</div>' +
        '<div class="dsb-pro-verdict dsb-pv--' + (sd.scamScore >= 50 ? 'bad' : sd.scamScore >= 25 ? 'warn' : 'good') + '">' +
          escapeHTML(sd.verdict) +
        '</div>' +
        '<ul class="dsb-pro-signals">' + scamSignalsHTML + '</ul>' +
      '</div>'
    );
  }

  function buildProUpsellHTML() {
    return (
      '<div class="dsb-upsell">' +
        '<div class="dsb-upsell-icon">💎</div>' +
        '<div class="dsb-upsell-title">Unlock Pro Intelligence</div>' +
        '<ul class="dsb-upsell-list">' +
          '<li>🔍 Fake review detection</li>' +
          '<li>🤖 AI quality prediction</li>' +
          '<li>🚨 Scam & deception alerts</li>' +
          '<li>💰 Price tracking & history</li>' +
          '<li>🏪 Deep seller trust analysis</li>' +
          '<li>⭐ Best alternative finder</li>' +
        '</ul>' +
        '<button class="dsb-unlock-btn">Unlock Pro — $1 one-time</button>' +
      '</div>'
    );
  }

  function buildAlternativesHTML(alternatives, data, marketProducts) {
    // Show alternatives whether pro or not (but limit to 1 for free, 3 for pro)
    var source = alternatives && alternatives.length > 0 ? alternatives : marketProducts;
    if (!source || source.length === 0) {
      var q = buildSearchQuery(data.title);
      return (
        '<div class="dsb-section dsb-alt-section">' +
          '<div class="dsb-section-title">🔍 Find Alternatives</div>' +
          '<div class="dsb-alt-note">Search <span class="dsb-alt-query">&ldquo;' + escapeHTML(q) + '&rdquo;</span> on Daraz to compare similar products.</div>' +
        '</div>'
      );
    }

    var limit = alternatives ? 3 : 1;
    var shown = source.slice(0, limit);

    var itemsHTML = shown.map(function (p) {
      var ratingStr = p.rating ? p.rating + "★" : "–";
      return '<a class="dsb-alt-item" href="' + escapeHTML(p.url) + '" target="_blank" rel="noopener">' +
               '<div class="dsb-alt-info">' +
                 '<div class="dsb-alt-name">' + escapeHTML(truncate(p.title, 45)) + '</div>' +
                 '<div class="dsb-alt-meta">' + escapeHTML(formatPrice(p.price, data.price.raw)) + ' · ' + ratingStr + '</div>' +
               '</div>' +
               '<span class="dsb-alt-arrow">→</span>' +
             '</a>';
    }).join("");

    return (
      '<div class="dsb-section dsb-alt-section">' +
        '<div class="dsb-section-title">⭐ Better Alternatives</div>' +
        '<div class="dsb-alt-list">' + itemsHTML + '</div>' +
        (!alternatives ? '<p class="dsb-alt-note-small">Upgrade to Pro for ranked alternatives</p>' : '') +
      '</div>'
    );
  }

  function handleProUnlock() {
    // Placeholder for real payment flow (Stripe, etc.)
    var confirmed = window.confirm(
      "Pro unlock (one-time $1) — payment gateway not connected in this MVP.\n\n" +
      "Click OK to activate Pro for demo purposes."
    );
    if (confirmed) {
      chrome.runtime.sendMessage({ type: "UNLOCK_PRO" }, function () {
        var panel = document.getElementById(PANEL_ID);
        if (panel) { panel.classList.add("dsb-hide"); setTimeout(function () { panel.remove(); runAnalysis(); }, 250); }
      });
    }
  }

  // ─── UI Helpers ───────────────────────────────────────────────────────────

  function metaCell(label, value, fullWidth, muted) {
    return '<div class="dsb-meta-item' + (fullWidth ? ' dsb-meta-full' : '') + '">' +
             '<span class="dsb-meta-label">' + escapeHTML(label) + '</span>' +
             '<span class="dsb-meta-value' + (muted ? ' dsb-meta-muted' : '') + '">' + escapeHTML(value || 'N/A') + '</span>' +
           '</div>';
  }

  function formatPrice(value, rawSample) {
    // Detect currency symbol from the raw sample
    if (!rawSample || rawSample === "N/A") return String(Math.round(value));
    var symbol = rawSample.replace(/[\d,.]/g, "").trim().split(" ")[0];
    return symbol + " " + Math.round(value).toLocaleString();
  }

  function escapeHTML(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function truncate(str, len) {
    if (!str) return "";
    return str.length > len ? str.slice(0, len) + "…" : str;
  }

  function buildSearchQuery(title) {
    var stop = ["with","for","and","the","a","an","in","of","to","-","&","buy","online","pk","bd","lk","best","new"];
    return title.split(/\s+/)
      .map(function (w) { return w.replace(/[^a-zA-Z0-9]/g, ""); })
      .filter(function (w) { return w.length > 2 && !stop.includes(w.toLowerCase()); })
      .slice(0, 4)
      .join("+");
  }

  // ─── Toggle Button ────────────────────────────────────────────────────────

  function injectToggleButton(enabled) {
    if (document.getElementById(TOGGLE_ID)) return;
    var btn = document.createElement("button");
    btn.id = TOGGLE_ID;
    btn.title = enabled ? "Disable Smart Buyer" : "Enable Smart Buyer";
    btn.innerHTML = enabled ? "🛡️" : "🛡️<span class='dsb-off'>OFF</span>";
    if (!enabled) btn.classList.add("dsb-toggle--off");

    btn.addEventListener("click", function () {
      chrome.storage.local.get([KEY_ENABLED], function (res) {
        var next = res[KEY_ENABLED] === false; // flip
        chrome.storage.local.set({ [KEY_ENABLED]: next }, function () {
          btn.title = next ? "Disable Smart Buyer" : "Enable Smart Buyer";
          btn.innerHTML = next ? "🛡️" : "🛡️<span class='dsb-off'>OFF</span>";
          btn.classList.toggle("dsb-toggle--off", !next);
          if (next) {
            runAnalysis();
          } else {
            var p = document.getElementById(PANEL_ID);
            if (p) { p.classList.add("dsb-hide"); setTimeout(function () { p.remove(); }, 300); }
          }
        });
      });
    });

    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MODULE H — BOOT & SPA NAVIGATION
  // ═══════════════════════════════════════════════════════════════════════════

  function init() {
    if (!isProductPage()) return;

    chrome.storage.local.get([KEY_ENABLED], function (result) {
      var enabled = result[KEY_ENABLED] !== false;
      injectToggleButton(enabled);
      if (enabled) runAnalysis();
    });
  }

  function boot() { setTimeout(init, 1000); }

  if (document.readyState === "complete") {
    boot();
  } else {
    window.addEventListener("load", boot);
  }

  // SPA navigation watcher
  var lastUrl = location.href;
  new MutationObserver(function () {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      var p = document.getElementById(PANEL_ID);
      if (p) p.remove();
      var t = document.getElementById(TOGGLE_ID);
      if (t) t.remove();
      setTimeout(init, 1500);
    }
  }).observe(document.body, { childList: true, subtree: true });

})();
