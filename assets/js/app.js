"use strict";
/* assets/js/app.js — UI wiring for all 8 modules. Logic lives in
   scanner.js / rules.js; persistence in store.js; charts in charts.js. */
(function () {
  const { $, esc, debounce, download, fmtDate, RULES, SAMPLE_FILES, scanCode,
    severityCounts, checkGitignore, analyseDeps, barChart, store } = window.CG;
  let state = store.load();
  const persist = () => store.save(state);
  const status = (msg) => { $("status").textContent = msg; };
  const allRules = () => RULES.concat(state.customRules);
  const activeRules = () => allRules().filter((r) => !state.disabledRules.includes(r.id));

  /* ---------- Navigation (buttons, keyboard friendly) ---------- */
  function goto(view) {
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + view));
    document.querySelectorAll(".nav-btn").forEach((b) => {
      const on = b.dataset.view === view;
      b.classList.toggle("active", on);
      if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    $("nav-list").classList.remove("open");
    $("nav-toggle").setAttribute("aria-expanded", "false");
    if (view === "dashboard") renderDashboard();
    if (view === "report") renderReport();
    if (view === "history") renderHistory();
    $("main").focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }
  document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => goto(b.dataset.view)));
  document.querySelectorAll("[data-goto]").forEach((b) => b.addEventListener("click", () => goto(b.dataset.goto)));
  $("nav-toggle").addEventListener("click", () => {
    const open = $("nav-list").classList.toggle("open");
    $("nav-toggle").setAttribute("aria-expanded", String(open));
  });

  /* ---------- 1. Dashboard ---------- */
  function renderDashboard() {
    const totals = { critical: 0, high: 0, medium: 0, low: 0 };
    state.scans.forEach((s) => ["critical", "high", "medium", "low"].forEach((k) => { totals[k] += s.counts[k] || 0; }));
    const totalFindings = totals.critical + totals.high + totals.medium + totals.low;
    $("dash-stats").innerHTML =
      '<div class="stat"><b>' + state.scans.length + '</b><span>Total scans</span></div>' +
      '<div class="stat"><b>' + totalFindings + '</b><span>Total findings</span></div>' +
      '<div class="stat crit"><b>' + totals.critical + '</b><span>Critical findings</span></div>' +
      '<div class="stat"><b>' + activeRules().length + "/" + allRules().length + '</b><span>Rules active</span></div>';
    $("dash-chart-empty").hidden = state.scans.length > 0;
    barChart($("dash-chart"), ["Critical", "High", "Medium", "Low"],
      [totals.critical, totals.high, totals.medium, totals.low],
      ["#ff2b2b", "#e06a35", "#e0a63c", "#6d6b64"]);
    $("dash-recent").innerHTML = state.scans.length
      ? "<table><thead><tr><th>When</th><th>Files</th><th>Findings</th></tr></thead><tbody>" +
        state.scans.slice(-5).reverse().map((s) =>
          "<tr><td>" + esc(fmtDate(s.at)) + "</td><td>" + esc(s.files.join(", ")) + "</td><td>" +
          s.counts.total + " (" + s.counts.critical + " critical)</td></tr>").join("") + "</tbody></table>"
      : '<p class="empty">No scans yet. Your recent scans will appear here — findings metadata only, never your code.</p>';
  }

  /* ---------- 2. Scanner (multi-file) ---------- */
  let fileSeq = 0;
  function addFileBlock(name, content) {
    fileSeq++;
    const wrap = document.createElement("div");
    wrap.className = "file-block";
    wrap.innerHTML =
      '<div class="file-head"><label>File name <input class="file-name" value="' + esc(name || ("file" + fileSeq + ".js")) +
      '" aria-label="File name"></label><button type="button" class="ghost remove-file">Remove</button></div>' +
      '<label class="visually-hidden" for="code-' + fileSeq + '">Code for ' + esc(name || "file") + '</label>' +
      '<textarea id="code-' + fileSeq + '" class="file-code" rows="10" spellcheck="false" placeholder="Paste code here… it never leaves this browser."></textarea>';
    wrap.querySelector(".file-code").value = content || "";
    wrap.querySelector(".remove-file").addEventListener("click", () => {
      if (document.querySelectorAll(".file-block").length <= 1) { status("Keep at least one file block. Use Clear code to empty it."); return; }
      wrap.remove();
    });
    $("file-blocks").appendChild(wrap);
    return wrap;
  }
  addFileBlock("app.js", "");
  $("add-file").addEventListener("click", () => { addFileBlock("", ""); status("Added a file block. Name it and paste its code."); });
  $("clear-code").addEventListener("click", () => {
    document.querySelectorAll(".file-code").forEach((t) => { t.value = ""; });
    $("scan-results").innerHTML = ""; status("Code cleared from the page. Nothing was stored.");
  });

  function findingHTML(f, i, stamp) {
    return '<article class="finding ' + f.severity + (stamp ? " stamp" : "") +
      '" style="--i:' + Math.min(i || 0, 14) + '"><h3><span class="sev ' + f.severity + '">' + f.severity +
      "</span>" + esc(f.rule) + "</h3>" +
      "<p><strong>" + esc(f.file) + "</strong> · line " + f.line +
      (f.entropy ? ' · <span class="flag">entropy ' + f.entropy + " bits/char</span>" : "") + "</p>" +
      '<p class="snippet">' + esc(f.snippet) + "</p>" +
      "<p><strong>Why it matters:</strong> " + esc(f.why) + "</p>" +
      "<p><strong>Fix:</strong> " + esc(f.fix) + "</p></article>";
  }
  function renderFindings(el, findings, emptyMsg) {
    el.innerHTML = findings.length ? findings.map((f, i) => findingHTML(f, i, false)).join("")
      : '<article class="card"><h2>No findings</h2><p class="empty">' + esc(emptyMsg) + "</p></article>";
  }

  function runScan() {
    const files = Array.from(document.querySelectorAll(".file-block")).map((b) => ({
      name: b.querySelector(".file-name").value.trim() || "untitled",
      content: b.querySelector(".file-code").value
    })).filter((f) => f.content.trim());
    if (!files.length) { status("Paste some code first, or load the labelled sample."); return; }
    const findings = scanCode(files, activeRules(), { redact: state.redact });
    /* Signature interaction: sweep line over each code block while the
       findings stamp in as exhibits. Purely visual — results and the
       status line are in the DOM immediately. */
    document.querySelectorAll(".file-block").forEach((b) => {
      b.classList.remove("scanning"); void b.offsetWidth; b.classList.add("scanning");
      setTimeout(() => b.classList.remove("scanning"), 1150);
    });
    const counts = severityCounts(findings);
    state.lastFindings = findings;
    state.lastScanMeta = { at: new Date().toISOString(), files: files.map((f) => f.name), counts };
    state.scans.push(state.lastScanMeta);
    if (state.scans.length > 100) state.scans = state.scans.slice(-100);
    persist();
    $("scan-results").innerHTML =
      '<article class="card summary-stamp" data-exhibit="Result"><h2>Scan complete — ' + counts.total + " finding(s)</h2><p>" +
      '<span class="sev critical">critical ' + counts.critical + '</span><span class="sev high">high ' + counts.high +
      '</span><span class="sev medium">medium ' + counts.medium + '</span><span class="sev low">low ' + counts.low +
      "</span></p><p class=\"help\">Scanned " + files.length + " file(s) locally with " + activeRules().length +
      " active rules. Full export is in Findings Report.</p></article>" +
      (findings.length ? findings.map((f, i) => findingHTML(f, i, true)).join("")
        : '<article class="card summary-stamp" data-exhibit="Result"><h2>Clean scan — nothing matched</h2><p class="empty">No rule matched. That is a good sign, not a guarantee — pattern scanners cannot see logic flaws.</p></article>');
    status("Scan complete: " + counts.total + " finding(s), " + counts.critical + " critical. Code stayed in your browser.");
    $("scan-results").scrollIntoView({ behavior: "smooth" });
  }
  $("scan-btn").addEventListener("click", runScan);

  /* ---------- 3. Sample ---------- */
  $("sample-preview").textContent = SAMPLE_FILES.map((f) => "// ===== " + f.name + " =====\n" + f.content).join("\n\n");
  $("load-sample").addEventListener("click", () => {
    $("file-blocks").innerHTML = "";
    SAMPLE_FILES.forEach((f) => addFileBlock(f.name, f.content));
    goto("scanner"); runScan();
    status("Sample (fake secrets) loaded and scanned. Compare findings with the preview.");
  });

  /* ---------- 4. .gitignore checker ---------- */
  $("gitignore-sample").addEventListener("click", () => {
    $("gitignore-input").value = "node_modules/\n*.log\n# TODO: add more\n";
    status("Weak sample .gitignore loaded (demo). Press Check.");
  });
  $("gitignore-check").addEventListener("click", () => {
    const r = checkGitignore($("gitignore-input").value, window.CG.RECOMMENDED_GITIGNORE);
    $("gitignore-out").innerHTML = "<h2>Result</h2>" +
      (r.missing.length
        ? "<p><strong>" + r.missing.length + " protective entr" + (r.missing.length === 1 ? "y" : "ies") + " missing:</strong></p><p>" +
          r.missing.map((m) => "<code>" + esc(m) + "</code>").join(" · ") + "</p>"
        : '<p class="ok">[OK] All recommended entries are present.</p>') +
      "<h3>Improved .gitignore</h3><pre class=\"code-preview\" tabindex=\"0\">" + esc(r.improved) + "</pre>" +
      '<div class="actions"><button class="ghost" id="gi-copy">Copy improved</button>' +
      '<button class="ghost" id="gi-download">Download .gitignore</button></div>' +
      '<p class="help">Note: .gitignore does not untrack files already committed. If a secret was committed, rotate it and purge history — ignoring it now is not enough.</p>';
    $("gi-copy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(r.improved); status("Improved .gitignore copied."); }
      catch (e) { status("Copy failed here — select the text manually or download it."); }
    });
    $("gi-download").addEventListener("click", () => download(".gitignore", r.improved));
    status("Checked .gitignore: " + r.missing.length + " missing entr" + (r.missing.length === 1 ? "y." : "ies."));
  });

  /* ---------- 5. Dependency risk ---------- */
  $("deps-sample").addEventListener("click", () => {
    $("deps-input").value = JSON.stringify({ name: "sample-app", dependencies: { express: "^4.18.2", lodash: "*", "left-pad": "latest", "my-lib": "github:someone/my-lib", react: "^18.2.0" }, devDependencies: { jest: "^29.0.0", "old-tool": "0.9.1" } }, null, 2);
    status("Sample package.json loaded (demo). Press Analyse.");
  });
  $("deps-check").addEventListener("click", () => {
    let pkg;
    try { pkg = JSON.parse($("deps-input").value); }
    catch (e) { status("That is not valid JSON. Paste the full package.json content."); $("deps-input").focus(); return; }
    const rows = analyseDeps(pkg);
    if (!rows.length) { $("deps-out").innerHTML = '<h2>Result</h2><p class="empty">No dependencies found in that package.json.</p>'; return; }
    const flagged = rows.filter((r) => r.flags.length).length;
    $("deps-out").innerHTML = "<h2>Result — " + rows.length + " dependencies, " + flagged + " flagged</h2>" +
      "<table><thead><tr><th>Package</th><th>Version</th><th>Risk flags</th></tr></thead><tbody>" +
      rows.map((r) => "<tr><td><strong>" + esc(r.name) + "</strong><br><small>" + esc(r.group) + "</small></td><td><code>" +
        esc(r.version) + "</code></td><td>" +
        (r.flags.length ? r.flags.map((f) => '<span class="flag">[FLAG] ' + esc(f) + "</span>").join("<br>") : '<span class="ok">[OK] Pinned range</span>') +
        "</td></tr>").join("") + "</tbody></table>" +
      '<p class="help">Version-pattern heuristics only — no CVE data. Run <code>npm audit</code> for known vulnerabilities.</p>';
    status("Analysed " + rows.length + " dependencies; " + flagged + " flagged.");
  });

  /* ---------- 6. Findings report ---------- */
  function filteredFindings() {
    const sev = $("report-filter").value;
    const q = $("report-search").value.trim().toLowerCase();
    return state.lastFindings.filter((f) =>
      (!sev || f.severity === sev) &&
      (!q || (f.file + " " + f.rule + " " + f.snippet).toLowerCase().includes(q)));
  }
  function renderReport() {
    const list = filteredFindings();
    $("report-body").innerHTML = state.lastFindings.length
      ? '<article class="card"><h2>Latest scan — showing ' + list.length + " of " + state.lastFindings.length + " finding(s)</h2>" +
        (state.lastScanMeta ? '<p class="help">' + esc(fmtDate(state.lastScanMeta.at)) + " · files: " + esc(state.lastScanMeta.files.join(", ")) + "</p>" : "") +
        "</article>" + (list.length ? list.map((f, i) => findingHTML(f, i, false)).join("") : '<p class="empty">No findings match this filter/search.</p>')
      : '<article class="card"><h2>No report yet</h2><p class="empty">Run a scan first — or load the labelled sample — and the report will appear here.</p></article>';
  }
  $("report-filter").addEventListener("change", renderReport);
  $("report-search").addEventListener("input", debounce(renderReport, 250));
  $("export-md").addEventListener("click", () => {
    if (!state.lastFindings.length) { status("Run a scan first."); return; }
    const c = severityCounts(state.lastFindings);
    const md = "# CodeGuard Findings Report\n\nGenerated: " + new Date().toISOString() +
      "\n\nFindings: " + c.total + " (critical " + c.critical + ", high " + c.high + ", medium " + c.medium + ", low " + c.low + ")\n\n" +
      state.lastFindings.map((f) => "## [" + f.severity.toUpperCase() + "] " + f.rule + "\n- File: `" + f.file + "` line " + f.line +
        "\n- Snippet: `" + f.snippet.replace(/`/g, "'") + "`\n- Why: " + f.why + "\n- Fix: " + f.fix + "\n").join("\n") +
      "\n_Rule-based local scan by CodeGuard. Verify each finding; false positives are possible._\n";
    download("codeguard-report.md", md, "text/markdown"); status("Markdown report downloaded.");
  });
  $("export-json").addEventListener("click", () => {
    if (!state.lastFindings.length) { status("Run a scan first."); return; }
    download("codeguard-report.json", JSON.stringify({ generatedAt: new Date().toISOString(), meta: state.lastScanMeta, findings: state.lastFindings }, null, 2), "application/json");
    status("JSON report downloaded.");
  });
  $("print-report").addEventListener("click", () => { goto("report"); setTimeout(() => window.print(), 150); });

  /* ---------- 7. Rules library ---------- */
  function renderRules() {
    const q = ($("rules-search").value || "").trim().toLowerCase();
    const list = allRules().filter((r) => !q || (r.name + " " + r.id + " " + r.why).toLowerCase().includes(q));
    $("rules-list").innerHTML = list.length ? list.map((r) => {
      const custom = state.customRules.some((c) => c.id === r.id);
      return '<div class="rule-row"><input type="checkbox" data-rule="' + esc(r.id) + '"' +
        (state.disabledRules.includes(r.id) ? "" : " checked") + ' aria-label="Enable rule ' + esc(r.name) + '">' +
        "<div><strong><span class=\"sev " + r.severity + '">' + r.severity + "</span>" + esc(r.name) + "</strong>" +
        (custom ? ' <span class="sev low">custom</span>' : "") +
        "<p>" + esc(r.why) + "</p><p><strong>Fix:</strong> " + esc(r.fix) + "</p>" +
        '<p class="pattern">/' + esc(r.pattern) + "/i</p></div>" +
        (custom ? '<button class="ghost danger" data-del-rule="' + esc(r.id) + '">Delete</button>' : "<span></span>") + "</div>";
    }).join("") : '<p class="empty">No rules match that search.</p>';
    document.querySelectorAll("[data-rule]").forEach((cb) => cb.addEventListener("change", () => {
      const id = cb.dataset.rule;
      state.disabledRules = cb.checked ? state.disabledRules.filter((x) => x !== id) : state.disabledRules.concat(id);
      persist(); status("Rule " + (cb.checked ? "enabled" : "disabled") + ". It applies to the next scan.");
    }));
    document.querySelectorAll("[data-del-rule]").forEach((btn) => btn.addEventListener("click", () => {
      state.customRules = state.customRules.filter((r) => r.id !== btn.dataset.delRule);
      persist(); renderRules(); status("Custom rule deleted.");
    }));
  }
  $("rules-search").addEventListener("input", debounce(renderRules, 250));
  $("custom-rule-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const pattern = String(fd.get("pattern") || "").trim();
    try { new RegExp(pattern); } catch (err) { status("Invalid regex: " + err.message); return; }
    state.customRules.push({
      id: "custom-" + Date.now(), name: String(fd.get("name")).trim(), pattern,
      severity: String(fd.get("severity")), why: "Custom rule added by you.",
      fix: String(fd.get("fix") || "Review this match and remove the sensitive value.").trim()
    });
    persist(); e.target.reset(); renderRules();
    status("Custom rule added and enabled for the next scan.");
  });

  /* ---------- 8. History & settings ---------- */
  function renderHistory() {
    $("history-list").innerHTML = state.scans.length
      ? "<table><thead><tr><th>When</th><th>Files</th><th>Critical</th><th>Total</th></tr></thead><tbody>" +
        state.scans.slice().reverse().map((s) => "<tr><td>" + esc(fmtDate(s.at)) + "</td><td>" + esc(s.files.join(", ")) +
          "</td><td>" + s.counts.critical + "</td><td>" + s.counts.total + "</td></tr>").join("") + "</tbody></table>"
      : '<p class="empty">No scan history yet.</p>';
    $("set-redact").checked = state.redact;
  }
  $("set-redact").addEventListener("change", (e) => {
    state.redact = e.target.checked; persist();
    status(state.redact ? "Redaction on: secret values are masked in findings." : "Redaction off. Be careful sharing reports — they may contain real secrets.");
  });
  $("history-clear").addEventListener("click", () => {
    state.scans = []; state.lastFindings = []; state.lastScanMeta = null; persist();
    renderHistory(); renderDashboard(); status("Scan history cleared from this browser.");
  });
  $("export-btn").addEventListener("click", () => {
    download("codeguard-backup.json", JSON.stringify(state, null, 2), "application/json");
    status("Backup exported (settings, rules, redacted history — no source code).");
  });
  $("import-file").addEventListener("change", (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!data || !Array.isArray(data.scans)) throw new Error("shape");
        state = Object.assign(store.defaults(), data); persist();
        renderHistory(); renderDashboard(); renderRules();
        status("Backup imported successfully.");
      } catch (err) { status("Import failed: that file is not a valid CodeGuard backup."); }
    };
    reader.readAsText(file); e.target.value = "";
  });
  $("wipe-btn").addEventListener("click", () => {
    if (!window.confirm("Delete all CodeGuard data from this browser? This cannot be undone.")) return;
    state = store.wipe(); renderHistory(); renderDashboard(); renderRules(); renderReport();
    status("All CodeGuard data deleted from this browser.");
  });

  renderDashboard(); renderRules(); renderReport(); renderHistory();
})();
