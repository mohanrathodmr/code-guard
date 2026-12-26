"use strict";
/* assets/js/utils.js — DOM + formatting helpers */
(function (g) {
  const $ = (id) => document.getElementById(id);
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function debounce(fn, wait) {
    let t; return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), wait || 250); };
  }
  function download(filename, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type || "text/plain" }));
    a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }
  function fmtDate(iso) {
    const d = new Date(iso); return isNaN(d) ? String(iso) : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  }
  g.CG = g.CG || {}; Object.assign(g.CG, { $, esc, debounce, download, fmtDate });
  if (typeof module !== "undefined" && module.exports) module.exports = { esc, debounce, fmtDate };
})(typeof globalThis !== "undefined" ? globalThis : this);
