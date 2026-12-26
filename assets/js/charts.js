"use strict";
/* assets/js/charts.js — dependency-free canvas bar chart */
(function (g) {
  function barChart(canvas, labels, values, colors) {
    if (!canvas || !canvas.getContext) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth || 520, h = 220;
    canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.height = h + "px";
    const ctx = canvas.getContext("2d"); ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const max = Math.max.apply(null, values.concat([1]));
    const pad = 34, bw = (w - pad * 2) / Math.max(values.length, 1);
    ctx.strokeStyle = "#3a4034"; ctx.beginPath(); ctx.moveTo(pad, h - 30); ctx.lineTo(w - pad, h - 30); ctx.stroke();
    values.forEach((v, i) => {
      const bh = ((h - 70) * v) / max, x = pad + i * bw + bw * 0.18, y = h - 30 - bh;
      ctx.fillStyle = colors[i] || "#d9a441";
      ctx.fillRect(x, y, bw * 0.64, Math.max(bh, 2)); /* square bars, flat ink */
      ctx.fillStyle = "#e8e6dc"; ctx.font = "700 14px ui-monospace, monospace"; ctx.textAlign = "center";
      ctx.fillText(String(v), x + bw * 0.32, y - 7);
      ctx.fillStyle = "#9a9d90"; ctx.font = "11px ui-monospace, monospace";
      ctx.fillText(labels[i], x + bw * 0.32, h - 12);
    });
  }
  g.CG = g.CG || {}; Object.assign(g.CG, { barChart });
})(typeof globalThis !== "undefined" ? globalThis : this);
