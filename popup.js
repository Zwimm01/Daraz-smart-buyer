/**
 * popup.js — Daraz Smart Buyer popup controller
 */

"use strict";

var KEY_ENABLED = "dsb_enabled";

var toggleEl   = document.getElementById("toggle");
var statusCard = document.getElementById("status-card");
var unlockBtn  = document.getElementById("unlock-btn");
var proStatus  = document.getElementById("pro-status");
var headerPro  = document.getElementById("header-pro");
var openDaraz  = document.getElementById("open-daraz");

// ── Load state ───────────────────────────────────────────────

chrome.storage.local.get([KEY_ENABLED], function (res) {
  toggleEl.checked = res[KEY_ENABLED] !== false;
});

chrome.runtime.sendMessage({ type: "GET_PRO" }, function (res) {
  var isPro = res && res.pro;
  if (isPro) {
    proStatus.textContent = "✓ Activated";
    proStatus.classList.add("unlocked");
    unlockBtn.textContent = "Pro Activated ✓";
    unlockBtn.disabled    = true;
    headerPro.classList.add("visible");
  }
});

// ── Check current tab ─────────────────────────────────────────
chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
  var url = (tabs[0] && tabs[0].url) || "";
  var isDaraz   = /daraz\.(pk|com\.bd|lk|com\.np|com\.mm|com)/i.test(url);
  var isProduct = /\.html/i.test(url) && isDaraz;

  if (isProduct) {
    statusCard.className = "status-card on-product";
    statusCard.innerHTML = '<span class="status-icon">✅</span>Product page detected — intelligence panel is active on this page.';
  } else if (isDaraz) {
    statusCard.className = "status-card on-amazon";
    statusCard.innerHTML = '<span class="status-icon">🛒</span>You\'re on Daraz but not on a product page. Navigate to a product listing.';
  }
});

// ── Toggle ────────────────────────────────────────────────────
toggleEl.addEventListener("change", function () {
  var enabled = toggleEl.checked;
  chrome.runtime.sendMessage({ type: "SET_ENABLED", value: enabled });
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    if (tabs[0] && tabs[0].id) {
      chrome.tabs.sendMessage(tabs[0].id, { type: "SET_ENABLED", value: enabled })
        .catch(function () {}); // tab may not have content script
    }
  });
});

// ── Pro unlock ────────────────────────────────────────────────
unlockBtn.addEventListener("click", function () {
  if (unlockBtn.disabled) return;
  // In production: open Stripe/payment URL here
  var ok = window.confirm(
    "Pro unlock — payment gateway not connected in this MVP build.\n\n" +
    "Click OK to activate Pro for demo/testing."
  );
  if (!ok) return;

  chrome.runtime.sendMessage({ type: "UNLOCK_PRO" }, function (res) {
    if (res && res.ok) {
      proStatus.textContent = "✓ Activated";
      proStatus.classList.add("unlocked");
      unlockBtn.textContent = "Pro Activated ✓";
      unlockBtn.disabled    = true;
      headerPro.classList.add("visible");
      // Reload the active tab so content.js re-runs with pro mode
      chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        if (tabs[0]) chrome.tabs.reload(tabs[0].id);
      });
    }
  });
});

// ── Open Daraz ────────────────────────────────────────────────
openDaraz.addEventListener("click", function () {
  chrome.tabs.create({ url: "https://www.daraz.lk" });
});
