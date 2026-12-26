"use strict";
/* assets/js/store.js — localStorage state. Stores findings metadata
   (redacted) + settings + custom rules. Never stores source code. */
(function (g) {
  const KEY = "codeguard-v1";
  const defaults = () => ({ scans: [], disabledRules: [], customRules: [], redact: true, lastFindings: [], lastScanMeta: null });
  function load() {
    try { return Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY) || "{}")); }
    catch (e) { return defaults(); }
  }
  function save(state) { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked: app still works in-memory */ } }
  function wipe() { try { localStorage.removeItem(KEY); } catch (e) {} return defaults(); }
  g.CG = g.CG || {}; Object.assign(g.CG, { store: { load, save, wipe, defaults, KEY } });
})(typeof globalThis !== "undefined" ? globalThis : this);
