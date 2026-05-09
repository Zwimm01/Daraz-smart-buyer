/**
 * background.js — Service Worker (Manifest V3)
 * Handles: price history storage, pro unlock state, alarm-based cleanup
 */

"use strict";

// ─── Storage Keys ─────────────────────────────────────────────────────────────
const KEY_PRO          = "dsb_pro_unlocked";
const KEY_PRICE_HIST   = "dsb_price_history";  // { [asin/itemId]: [{price, date}] }
const KEY_ENABLED      = "dsb_enabled";

// ─── Install Defaults ─────────────────────────────────────────────────────────
chrome.runtime.onInstalled.addListener(function (details) {
  if (details.reason === "install") {
    chrome.storage.local.set({
      [KEY_ENABLED]:    true,
      [KEY_PRO]:        false,
      [KEY_PRICE_HIST]: {}
    });
    console.log("[DSB] Extension installed. Defaults set.");
  }
  // Weekly alarm to prune old price history (keep 90 days)
  chrome.alarms.create("dsb_prune_history", { periodInMinutes: 10080 });
});

// ─── Alarm Handler ────────────────────────────────────────────────────────────
chrome.alarms.onAlarm.addListener(function (alarm) {
  if (alarm.name === "dsb_prune_history") {
    pruneOldPriceHistory();
  }
});

// ─── Message Handler ─────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {

  // --- Get extension state ---
  if (msg.type === "GET_STATE") {
    chrome.storage.local.get([KEY_ENABLED, KEY_PRO], function (res) {
      sendResponse({
        enabled: res[KEY_ENABLED] !== false,
        pro:     res[KEY_PRO]     === true
      });
    });
    return true;
  }

  // --- Toggle enabled ---
  if (msg.type === "SET_ENABLED") {
    chrome.storage.local.set({ [KEY_ENABLED]: msg.value }, function () {
      updateBadge(msg.value);
      sendResponse({ ok: true });
    });
    return true;
  }

  // --- Unlock Pro (payment flow placeholder) ---
  if (msg.type === "UNLOCK_PRO") {
    // In production: verify payment receipt here before setting true
    chrome.storage.local.set({ [KEY_PRO]: true }, function () {
      sendResponse({ ok: true, pro: true });
    });
    return true;
  }

  // --- Check Pro status ---
  if (msg.type === "GET_PRO") {
    chrome.storage.local.get([KEY_PRO], function (res) {
      sendResponse({ pro: res[KEY_PRO] === true });
    });
    return true;
  }

  // --- Save a price data point for a product ---
  if (msg.type === "SAVE_PRICE") {
    // msg.data = { itemId, price, title }
    savePricePoint(msg.data, function (result) {
      sendResponse({ ok: true, history: result });
    });
    return true;
  }

  // --- Get price history for a product ---
  if (msg.type === "GET_PRICE_HISTORY") {
    chrome.storage.local.get([KEY_PRICE_HIST], function (res) {
      var hist = res[KEY_PRICE_HIST] || {};
      sendResponse({ history: hist[msg.itemId] || [] });
    });
    return true;
  }

});

// ─── Price History Helpers ────────────────────────────────────────────────────

function savePricePoint(data, callback) {
  chrome.storage.local.get([KEY_PRICE_HIST], function (res) {
    var hist = res[KEY_PRICE_HIST] || {};
    if (!hist[data.itemId]) hist[data.itemId] = [];

    var entry = { price: data.price, date: Date.now(), title: data.title };
    hist[data.itemId].push(entry);

    // Keep last 180 data points per product
    if (hist[data.itemId].length > 180) {
      hist[data.itemId] = hist[data.itemId].slice(-180);
    }

    chrome.storage.local.set({ [KEY_PRICE_HIST]: hist }, function () {
      callback(hist[data.itemId]);
    });
  });
}

function pruneOldPriceHistory() {
  var cutoff = Date.now() - (90 * 24 * 60 * 60 * 1000); // 90 days
  chrome.storage.local.get([KEY_PRICE_HIST], function (res) {
    var hist = res[KEY_PRICE_HIST] || {};
    Object.keys(hist).forEach(function (id) {
      hist[id] = hist[id].filter(function (p) { return p.date > cutoff; });
      if (hist[id].length === 0) delete hist[id];
    });
    chrome.storage.local.set({ [KEY_PRICE_HIST]: hist });
    console.log("[DSB] Price history pruned.");
  });
}

// ─── Badge Helper ─────────────────────────────────────────────────────────────
function updateBadge(enabled) {
  chrome.action.setBadgeText({ text: enabled ? "" : "OFF" });
  chrome.action.setBadgeBackgroundColor({ color: enabled ? "#f57224" : "#9ca3af" });
}

// Init badge on startup
chrome.storage.local.get([KEY_ENABLED], function (res) {
  updateBadge(res[KEY_ENABLED] !== false);
});
