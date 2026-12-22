(() => {
  const state = {
    profile: {},
    agents: [],
    tasks: [],
    activity: [],
    deliverables: [],
    etsyCandidates: [],
    etsyShops: [],
    etsyListings: [],
    etsyChecklist: [],
    etsyApprovals: [],
    pendingApprovalsCount: 0,
    approvalFilter: "pending",
    hubMode: "graph", // "graph" | "bento"
    caiZoom: 1,
    caiFilter: "all", // "all" | "etsy" | "coniiwear" | "bist"
    hasEtsyApiKey: false,
    hasGeminiApiKey: false,
    activeVenture: null, // null (Ana Ekran) | "etsy" | "coniiwear" | "bist"
    activeView: "hub",
    boardFilter: "all",
    etsyFilter: "all",
    shopFilter: "active",
    discoverRound: 1,
    lastSeed: "",
    shopRotation: 0,
    expandedShopIds: new Set(),
    activeDocPath: null,
  };

  const VIEW_META = {
    hub: ["İş Kolları", "Çalışmak istediğin iş kolunu seç ve doğrudan çalışma alanına geç"],
    etsy: ["Etsy POD Sistemi", "Hızlı satan genç mağazalar, 0–6 ay / 6–12 ay filtreleri, eRank & Etsy API"],
    "etsy-studio": ["Tasarım & SEO Stüdyosu", "@pod-designer Lina & @pod-seo Mert — 140 krk başlık, 13 etiket ve AI görsel prompt"],
    "etsy-ops": ["Kâr & Açılış Merkezi", "@pod-ops Ece — Net kâr hesaplayıcı ve ban önleyen güvenli Etsy/Printify açılış checklist'i"],
    "etsy-approvals": ["Onay Kuyruğu & Zincir Üretim", "@pod-qa Selim — 6 ajanlı tek tık üretim hattı, 5 kapılı QA denetimi ve Human-in-the-Loop onay kapısı"],
    "etsy-perf": ["Performans & Ölçekleme", "@pod-gm Kerem — 14–21 günlük veriye göre otomatik tanı ve kazananı 5x çoğaltma"],
    coniiwear: ["Coniiwear", "Instagram Reels, DM satış akışı ve Shopier dönüşüm çalışma alanı"],
    bist: ["Borsa (BIST)", "Şirket/sektör araştırması, bilanço özeti ve portföy takip çalışma alanı"],
    overview: ["Genel Bakış", "Şirket özeti, aktif öncelikler ve canlı ajan akışı"],
    board: ["Görev Panosu", "Departman görevlerini yönetin, sürükleyip bırakın veya Antigravity'ye gönderin"],
    agents: ["Ajan Kadrosu", "CEO ve 5 uzman departman ajanınız — tek tıkla komut kopyalayın"],
    deliverables: ["Çıktılar & Hafıza", "Ajanların ürettiği raporlar, taslaklar ve stratejik kararlar"],
  };

  const PRIORITY_LABELS = { high: "Yüksek", medium: "Orta", low: "Düşük" };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderMarkdownSafe(md) {
    const escaped = escapeHtml(md);
    const lines = escaped.split(/\r?\n/);
    let html = "";
    let inCode = false;
    let inList = false;

    for (const line of lines) {
      if (line.startsWith("```")) {
        if (inList) { html += "</ul>"; inList = false; }
        html += inCode ? "</code></pre>" : "<pre><code>";
        inCode = !inCode;
        continue;
      }
      if (inCode) {
        html += line + "\n";
        continue;
      }

      const inline = (txt) =>
        txt
          .replace(/`([^`]+)`/g, "<code>$1</code>")
          .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
          .replace(/\*([^*]+)\*/g, "<em>$1</em>");

      if (/^###\s+/.test(line)) {
        if (inList) { html += "</ul>"; inList = false; }
        html += `<h3>${inline(line.replace(/^###\s+/, ""))}</h3>`;
      } else if (/^##\s+/.test(line)) {
        if (inList) { html += "</ul>"; inList = false; }
        html += `<h2>${inline(line.replace(/^##\s+/, ""))}</h2>`;
      } else if (/^#\s+/.test(line)) {
        if (inList) { html += "</ul>"; inList = false; }
        html += `<h1>${inline(line.replace(/^#\s+/, ""))}</h1>`;
      } else if (/^&gt;\s?/.test(line)) {
        if (inList) { html += "</ul>"; inList = false; }
        html += `<blockquote>${inline(line.replace(/^&gt;\s?/, ""))}</blockquote>`;
      } else if (/^[-*]\s+/.test(line)) {
        if (!inList) { html += "<ul>"; inList = true; }
        html += `<li>${inline(line.replace(/^[-*]\s+/, ""))}</li>`;
      } else if (line.trim() === "") {
        if (inList) { html += "</ul>"; inList = false; }
      } else {
        if (inList) { html += "</ul>"; inList = false; }
        html += `<p>${inline(line)}</p>`;
      }
    }
    if (inList) html += "</ul>";
    if (inCode) html += "</code></pre>";
    return html;
  }

  function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("tr-TR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg || "Panoya kopyalandı!");
    } catch {
      window.prompt("Kopyalamak için Ctrl+C yap:", text);
    }
  }

  function getAgent(id) {
    return state.agents.find((a) => a.id === id) || {
      id: id || "ceo",
      handle: "@" + (id || "ceo"),
      name: (id || "CEO").toUpperCase(),
      badge: (id || "CEO").toUpperCase(),
      color: "#6366f1",
    };
  }

  async function fetchState() {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) throw new Error("API hatası");
      const data = await res.json();
      state.profile = data.profile || {};
      state.agents = data.agents || [];
      state.tasks = data.tasks || [];
      state.activity = data.activity || [];
      state.deliverables = data.deliverables || [];
      state.etsyCandidates = data.etsyCandidates || [];
      state.etsyShops = data.etsyShops || [];
      state.etsyListings = data.etsyListings || [];
      state.etsyChecklist = data.etsyChecklist || [];
      state.etsyApprovals = data.etsyApprovals || [];
      state.pendingApprovalsCount = Number(data.pendingApprovalsCount || 0);
      state.hasEtsyApiKey = Boolean(data.hasEtsyApiKey);
      state.hasGeminiApiKey = Boolean(data.hasGeminiApiKey);
      renderAll();
    } catch (err) {
      console.error(err);
    }
  }

  function renderAll() {
    renderHeaderAndBadges();
    renderHubAndVentures();
    renderConstellation();
    renderOverview();
    renderEtsyHunter();
    renderEtsyStudio();
    renderEtsyChecklist();
    renderEtsyApprovals();
    renderEtsyPerf();
    renderBoard();
    renderAgents();
    renderDeliverablesList();
    populateAssigneeSelect();
  }

  function renderHubAndVentures() {
    const activeShops = (state.etsyShops || []).filter((s) => !isRejectedShop(s)).length;
    const cwTasks = getVentureTasks("coniiwear");
    const bistTasks = getVentureTasks("bist");

    const eStat = document.getElementById("hub-etsy-stat");
    const cStat = document.getElementById("hub-coniiwear-stat");
    const bStat = document.getElementById("hub-bist-stat");
    if (eStat) eStat.textContent = `${activeShops} sayfa · ${state.pendingApprovalsCount} onay bekliyor`;
    if (cStat) cStat.textContent = `${cwTasks.length} görev · ${cwTasks.filter((t) => t.status === "done").length} tamamlandı`;
    if (bStat) bStat.textContent = `${bistTasks.length} görev · ${bistTasks.filter((t) => t.status === "done").length} tamamlandı`;

    const hAgents = document.getElementById("hub-kpi-agents");
    const hAppr = document.getElementById("hub-kpi-approvals");
    const hDone = document.getElementById("hub-kpi-done");
    if (hAgents) hAgents.textContent = String((state.agents || []).length);
    if (hAppr) hAppr.textContent = String(state.pendingApprovalsCount || 0);
    if (hDone) hDone.textContent = String((state.tasks || []).filter((t) => t.status === "done").length);

    // Hub Bento Live Activity Pulse Feed
    const pulseEl = document.getElementById("hub-activity-feed");
    if (pulseEl) {
      const recent = (state.activity || []).slice(0, 4);
      if (!recent.length) {
        pulseEl.innerHTML = `<li class="muted" style="font-size:13px">Henüz aktivite kaydı yok.</li>`;
      } else {
        pulseEl.innerHTML = recent.map((act) => {
          const ag = getAgent(act.agent);
          return `
            <li class="hub-pulse-item">
              <span class="hub-pulse-badge">${escapeHtml(ag.badge)}</span>
              <div class="hub-pulse-body">
                <strong>${escapeHtml(act.action || "")}</strong>
                <span>${escapeHtml(act.detail || "")}</span>
              </div>
              <time class="hub-pulse-time">${escapeHtml(formatDate(act.timestamp))}</time>
            </li>
          `;
        }).join("");
      }
    }

    // Ana ekranda her iş kolunun Genel Müdürünü göster
    [
      { elId: "hub-gm-etsy", gmId: "pod-gm" },
      { elId: "hub-gm-coniiwear", gmId: "conii-gm" },
      { elId: "hub-gm-bist", gmId: "bist-gm" },
    ].forEach(({ elId, gmId }) => {
      const box = document.getElementById(elId);
      const gm = state.agents.find((a) => a.id === gmId);
      if (!box || !gm) return;
      box.innerHTML = `
        <div class="venture-gm-avatar" style="background:${escapeHtml(gm.color)}">${escapeHtml(gm.badge)}</div>
        <div class="venture-gm-meta">
          <strong>Genel Müdür: ${escapeHtml(gm.name)} (${escapeHtml(gm.handle)})</strong>
          <span>${escapeHtml(gm.role)}</span>
        </div>
      `;
    });

    const renderSimpleTasks = (elId, list) => {
      const box = document.getElementById(elId);
      if (!box) return;
      box.innerHTML = "";
      if (list.length === 0) {
        box.innerHTML = `<div class="muted">Henüz görev yok. Sağ üstten + Yeni Görev ekleyebilirsin.</div>`;
        return;
      }
      list.forEach((t) => {
        const div = document.createElement("div");
        div.className = "simple-list-item";
        div.innerHTML = `
          <div>
            <strong style="font-size:13.5px">${escapeHtml(t.title)}</strong>
            <div class="muted">${escapeHtml(t.id)} · ${escapeHtml(t.status)}</div>
          </div>
          <button type="button" class="mini-btn">Düzenle</button>
        `;
        div.querySelector("button").addEventListener("click", () => openTaskDialog(t));
        box.appendChild(div);
      });
    };

    const renderSimpleDocs = (elId, keyword) => {
      const box = document.getElementById(elId);
      if (!box) return;
      const docs = (state.deliverables || []).filter((d) => d.name.toLowerCase().includes(keyword));
      box.innerHTML = "";
      if (docs.length === 0) {
        box.innerHTML = `<div class="muted">Bu iş kolu için henüz belge oluşturulmadı.</div>`;
        return;
      }
      docs.forEach((doc) => {
        const div = document.createElement("div");
        div.className = "simple-list-item";
        div.innerHTML = `
          <div>
            <strong style="font-size:13px">${escapeHtml(doc.name)}</strong>
            <div class="muted">${escapeHtml(doc.department.toUpperCase())}</div>
          </div>
          <button type="button" class="mini-btn">Oku</button>
        `;
        div.querySelector("button").addEventListener("click", () => {
          switchView("deliverables");
          loadDeliverable(doc.path);
        });
        box.appendChild(div);
      });
    };

    renderSimpleTasks("coniiwear-tasks-list", cwTasks);
    renderSimpleDocs("coniiwear-docs-list", "coniiwear");
    renderSimpleTasks("bist-tasks-list", bistTasks);
    renderSimpleDocs("bist-docs-list", "bist");
  }

  const VENTURES = {
    etsy: {
      id: "etsy",
      name: "Etsy POD Sistemi",
      badge: "POD",
      color: "#ea580c",
      gmId: "pod-gm",
      defaultView: "etsy",
      keywords: ["etsy", "pod", "printify", "erank"],
      nav: [
        { view: "etsy", label: "Mağaza & Ürün Avcısı" },
        { view: "etsy-approvals", label: "Onay Kuyruğu & Zincir" },
        { view: "etsy-studio", label: "Tasarım & SEO Stüdyosu" },
        { view: "etsy-ops", label: "Kâr & Açılış Merkezi" },
        { view: "etsy-perf", label: "Performans & Ölçekleme" },
        { view: "board", label: "Görev Panosu" },
        { view: "agents", label: "Etsy POD Ekibi" },
        { view: "deliverables", label: "Belgeler & Çıktılar" },
      ],
    },
    coniiwear: {
      id: "coniiwear",
      name: "Coniiwear",
      badge: "CW",
      color: "#10b981",
      gmId: "conii-gm",
      defaultView: "coniiwear",
      keywords: ["coniiwear", "shopier", "reels"],
      nav: [
        { view: "coniiwear", label: "Coniiwear Paneli" },
        { view: "board", label: "Görev Panosu" },
        { view: "agents", label: "Coniiwear Ekibi" },
        { view: "deliverables", label: "Belgeler & Çıktılar" },
      ],
    },
    bist: {
      id: "bist",
      name: "Borsa (BIST)",
      badge: "BIST",
      color: "#d97706",
      gmId: "bist-gm",
      defaultView: "bist",
      keywords: ["bist", "borsa", "portföy", "hisse"],
      nav: [
        { view: "bist", label: "Borsa Paneli" },
        { view: "board", label: "Görev Panosu" },
        { view: "agents", label: "Borsa Ekibi" },
        { view: "deliverables", label: "Belgeler & Çıktılar" },
      ],
    },
  };

  function getVentureAgents(vId) {
    if (!vId) return state.agents;
    return state.agents.filter((a) => a.venture === vId);
  }

  function getVentureTasks(vId) {
    if (!vId) return state.tasks;
    const v = VENTURES[vId];
    if (!v) return state.tasks;
    const agentIds = new Set(getVentureAgents(vId).map((a) => a.id));
    return state.tasks.filter((t) => {
      if (agentIds.has(t.assignee)) return true;
      const blob = `${t.title || ""} ${t.description || ""} ${(t.tags || []).join(" ")}`.toLowerCase();
      return v.keywords.some((kw) => blob.includes(kw));
    });
  }

  function getVentureDocs(vId) {
    if (!vId) return state.deliverables;
    const v = VENTURES[vId];
    if (!v) return state.deliverables;
    return (state.deliverables || []).filter((d) => {
      const name = String(d.name || "").toLowerCase();
      return v.keywords.some((kw) => name.includes(kw));
    });
  }

  function renderVentureSidebar() {
    const v = state.activeVenture ? VENTURES[state.activeVenture] : null;
    const navEl = document.getElementById("venture-nav");
    const logoEl = document.getElementById("sidebar-brand-logo");
    const nameEl = document.getElementById("company-name");
    const tagEl = document.getElementById("company-tagline");
    if (!v || !navEl) return;

    const gm = state.agents.find((a) => a.id === v.gmId);
    if (logoEl) {
      logoEl.textContent = v.badge;
      logoEl.style.background = v.color;
    }
    if (nameEl) nameEl.textContent = v.name;
    if (tagEl) tagEl.textContent = gm ? `GM: ${gm.name} (${gm.handle})` : "İş Kolu";

    const vTasks = getVentureTasks(v.id);
    const vAgents = getVentureAgents(v.id);
    const vDocs = getVentureDocs(v.id);
    const vShops = (state.etsyShops || []).filter((s) => !isRejectedShop(s)).length;

    navEl.innerHTML = "";
    v.nav.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nav-item" + (state.activeView === item.view ? " active" : "");
      btn.dataset.view = item.view;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(state.activeView === item.view));
      let badgeVal = null;
      if (item.view === "etsy") badgeVal = vShops;
      else if (item.view === "etsy-approvals") badgeVal = state.pendingApprovalsCount;
      else if (item.view === "board") badgeVal = vTasks.length;
      else if (item.view === "agents") badgeVal = vAgents.length;
      else if (item.view === "deliverables") badgeVal = vDocs.length;
    btn.innerHTML = `<span class="nav-dot"></span> ${escapeHtml(item.label)}${badgeVal !== null ? `<span class="nav-badge">${badgeVal}</span>` : ""}`;
      btn.addEventListener("click", () => switchView(item.view));
      navEl.appendChild(btn);
    });
  }

  function enterVenture(vId) {
    const v = VENTURES[vId];
    if (!v) return;
    state.activeVenture = vId;
    document.documentElement.dataset.venture = vId;
    document.getElementById("app-shell")?.classList.remove("cai-spatial-active");
    state.boardFilter = "all";
    state.activeDocPath = null;
    const shell = document.getElementById("app-shell");
    if (shell) shell.classList.remove("hub-mode");
    document.getElementById("btn-toggle-sidebar")?.classList.remove("hidden");
    document.getElementById("btn-refresh")?.classList.remove("hidden");
    document.getElementById("btn-new-task")?.classList.remove("hidden");
    document.getElementById("btn-hub-theme")?.classList.add("hidden");
    renderAll();
    switchView(v.defaultView);
  }

  function exitToHub() {
    state.activeVenture = null;
    document.documentElement.dataset.venture = "hub";
    document.getElementById("app-shell")?.classList.toggle("cai-spatial-active", state.hubMode === "graph");
    document.getElementById("etsy-agent-pipeline")?.classList.add("hidden");
    state.boardFilter = "all";
    state.activeDocPath = null;
    const shell = document.getElementById("app-shell");
    if (shell) shell.classList.add("hub-mode");
    document.getElementById("btn-toggle-sidebar")?.classList.add("hidden");
    document.getElementById("btn-refresh")?.classList.add("hidden");
    document.getElementById("btn-new-task")?.classList.add("hidden");
    document.getElementById("btn-hub-theme")?.classList.remove("hidden");
    switchView("hub");
    renderHubAndVentures();
  }

  function renderEtsyPipelineBar() {
    const bar = document.getElementById("etsy-agent-pipeline");
    if (!bar) return;
    if (state.activeVenture !== "etsy") {
      bar.classList.add("hidden");
      return;
    }
    bar.classList.remove("hidden");

    const shopsCnt = (state.etsyShops || []).filter((s) => !isRejectedShop(s)).length;
    const listingsCnt = (state.etsyListings || []).length;
    const chkTotal = (state.etsyChecklist || []).length;
    const chkDone = (state.etsyChecklist || []).filter((c) => c.done).length;
    const winnersCnt = (state.etsyListings || []).filter((x) => Number(x.sales || 0) >= 1).length;

    const steps = [
      {
        num: "01",
        name: "Arda",
        handle: "@pod-hunter",
        role: "Mağaza & Ürün Avcısı",
        metric: `${shopsCnt} sayfa`,
        color: "#f97316",
        view: "etsy",
        docPath: "company/deliverables/operations/2026-12-17-etsy-pod-ana-plan.md",
      },
      {
        num: "02",
        name: "Lina",
        handle: "@pod-designer",
        role: "Tasarım & Mockup",
        metric: `${listingsCnt} tasarım`,
        color: "#ec4899",
        view: "etsy-studio",
        docPath: "company/deliverables/marketing/2026-12-17-etsy-pod-tasarim-ve-mockup-sistemi.md",
      },
      {
        num: "03",
        name: "Mert",
        handle: "@pod-seo",
        role: "Etsy SEO & Ads",
        metric: `${listingsCnt} SEO`,
        color: "#14b8a6",
        view: "etsy-studio",
        docPath: "company/deliverables/marketing/2026-12-17-etsy-pod-seo-ve-ads-sistemi.md",
      },
      {
        num: "04",
        name: "Ece",
        handle: "@pod-ops",
        role: "Printify & Kâr",
        metric: `${chkDone}/${chkTotal} açılış`,
        color: "#eab308",
        view: "etsy-ops",
        docPath: "company/deliverables/operations/2026-12-17-etsy-pod-acilis-printify-ve-kar-sop.md",
      },
      {
        num: "05",
        name: "Selim",
        handle: "@pod-qa",
        role: "QA Kontrol & Onay",
        metric: `${state.pendingApprovalsCount} onay`,
        color: "#8b5cf6",
        view: "etsy-approvals",
        docPath: "company/deliverables/operations/2026-12-17-etsy-pod-ana-plan.md",
      },
      {
        num: "06",
        name: "Kerem",
        handle: "@pod-gm",
        role: "Genel Müdür · Ölçek",
        metric: `${winnersCnt} kazanan`,
        color: "#10b981",
        view: "etsy-perf",
        docPath: "company/deliverables/operations/2026-12-17-etsy-pod-haftalik-yonetim-ve-olcekleme-sop.md",
      },
    ];

    bar.innerHTML = "";
    steps.forEach((st) => {
      const card = document.createElement("div");
      card.className = "pipeline-card" + (state.activeView === st.view ? " active" : "");
      card.style.setProperty("--agent-color", st.color);
      card.setAttribute("role", "button");
      card.tabIndex = 0;
      card.innerHTML = `
        <div class="pipeline-step-row">
          <span class="pipeline-num-chip"><i class="pipeline-color-dot" style="background:${st.color}"></i>${st.num}</span>
          <span>${escapeHtml(st.handle)}</span>
        </div>
        <div class="pipeline-agent-name">${escapeHtml(st.name)}</div>
        <div class="pipeline-role">${escapeHtml(st.role)}</div>
        <div class="pipeline-metric">
          <strong>${escapeHtml(st.metric)}</strong>
          <button type="button" class="pipeline-doc-btn" title="Bu ajanın SOP ve çıktısını oku">SOP ↗</button>
        </div>
      `;
      card.addEventListener("click", (e) => {
        if (e.target.closest(".pipeline-doc-btn")) return;
        switchView(st.view);
      });
      card.addEventListener("keydown", (e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.target.closest(".pipeline-doc-btn")) {
          e.preventDefault();
          switchView(st.view);
        }
      });
      card.querySelector(".pipeline-doc-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        switchView("deliverables");
        loadDeliverable(st.docPath);
      });
      bar.appendChild(card);
    });
  }

  function renderHeaderAndBadges() {
    renderVentureSidebar();
    renderEtsyPipelineBar();
    const apPill = document.getElementById("btn-topbar-approvals");
    const apTxt = document.getElementById("topbar-approvals-text");
    if (apPill && apTxt) {
      const showPill = state.activeVenture === "etsy" || state.pendingApprovalsCount > 0;
      apPill.classList.toggle("hidden", !showPill);
      apPill.classList.toggle("has-pending", state.pendingApprovalsCount > 0);
      apTxt.textContent = state.pendingApprovalsCount > 0
        ? `Onay Bekleyen: ${state.pendingApprovalsCount}`
        : "Onay Kuyruğu: 0";
    }
    const aiBadge = document.getElementById("pipe-ai-mode-badge");
    if (aiBadge) {
      aiBadge.textContent = state.hasGeminiApiKey ? "Gemini AI Aktif" : "Şablon Motoru";
    }
    const apiBtn = document.getElementById("btn-etsy-api-cfg");
    if (apiBtn) {
      apiBtn.textContent = state.hasEtsyApiKey ? "Etsy API Bağlı" : "Etsy API (Limitsiz)";
    }
    const gemBtn = document.getElementById("btn-gemini-api-cfg");
    if (gemBtn) {
      gemBtn.textContent = state.hasGeminiApiKey ? "✓ Gemini AI Bağlı" : "⚙ Gemini AI";
    }
  }

  /* ==================== ETSY STUDIO, OPS & PERF ==================== */
  function updateStudioCounters() {
    const titleEl = document.getElementById("studio-title");
    const tagsEl = document.getElementById("studio-tags");
    const tCount = document.getElementById("studio-title-count");
    const tgCount = document.getElementById("studio-tags-count");
    const tgPrev = document.getElementById("studio-tags-preview");
    if (!titleEl || !tagsEl) return;

    const len = titleEl.value.length;
    if (tCount) tCount.textContent = `${len} / 140`;

    const tags = tagsEl.value.split(",").map((s) => s.trim()).filter(Boolean);
    const over = tags.filter((t) => t.length > 20).length;
    const seenTags = new Set();
    const dupes = [];
    tags.forEach((t) => {
      const k = t.toLowerCase();
      if (seenTags.has(k)) dupes.push(t);
      seenTags.add(k);
    });
    if (tgCount) tgCount.textContent = `${tags.length} / 13 etiket${over ? ` (${over} uzun!)` : ""}`;
    if (tgPrev) {
      tgPrev.innerHTML = tags.slice(0, 15).map((t, i) => {
        const bad = t.length > 20 || i >= 13;
        return `<span class="verdict-badge ${bad ? "verdict-pass" : "verdict-win"}">${escapeHtml(t)} (${t.length}/20)</span>`;
      }).join("");
    }

    const auditEl = document.getElementById("mert-seo-audit");
    if (auditEl) {
      const issues = [];
      const titleLower = titleEl.value.toLowerCase();
      if (len < 60) issues.push("Başlık kısa (ideal 100–140 krk)");
      if (!titleLower.includes("comfort") && !titleLower.includes("bella") && !titleLower.includes("gildan")) {
        issues.push("Başlıkta blank adı (Comfort Colors / Bella Canvas) yok");
      }
      if (tags.length < 13) issues.push(`${13 - tags.length} eksik etiket`);
      if (over > 0) issues.push(`${over} etiket 20 karakteri aşıyor`);
      if (dupes.length > 0) issues.push(`Tekrarlanan etiket: ${dupes.join(", ")}`);
      auditEl.innerHTML = issues.length
        ? `<strong>@pod-seo Mert Denetim:</strong> ${escapeHtml(issues.join(" · "))}`
        : `<strong class="accent-green">✓ @pod-seo Mert Onayı: Başlık ve 13 etiket Etsy SEO standardına %100 uygun!</strong>`;
    }
  }

  function renderEtsyStudio() {
    const box = document.getElementById("studio-listings-list");
    const cnt = document.getElementById("studio-list-count");
    if (!box) return;
    const list = state.etsyListings || [];
    if (cnt) cnt.textContent = list.length;
    box.innerHTML = "";
    if (list.length === 0) {
      box.innerHTML = `<div class="muted">Henüz kaydedilmiş tasarım/SEO paketi yok. Soldaki formdan ilk ürün paketini oluşturabilirsin.</div>`;
      return;
    }
    list.forEach((item) => {
      const div = document.createElement("div");
      div.className = "simple-list-item";
      div.style.flexDirection = "column";
      div.style.alignItems = "stretch";
      div.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
          <strong style="font-size:13.5px">${escapeHtml(item.title)}</strong>
          <span class="muted">$${escapeHtml(item.priceUsd ?? 29.99)}</span>
        </div>
        <div class="muted">${escapeHtml(item.id)} · ${escapeHtml(item.blank || "Comfort Colors 1717")} · ${(item.tags || []).length}/13 etiket</div>
        <div class="discover-actions" style="margin-top:4px">
          <button type="button" class="mini-btn btn-copy-listing">Printify/Etsy'ye Kopyala</button>
          <button type="button" class="mini-btn btn-edit-listing">Düzenle</button>
          <button type="button" class="mini-btn btn-del-listing">Sil</button>
        </div>
      `;
      div.querySelector(".btn-copy-listing").addEventListener("click", () => {
        const txt = `TITLE:\n${item.title}\n\nTAGS (13):\n${(item.tags || []).join(", ")}\n\nDESCRIPTION:\n${item.description || ""}\n\nDESIGN PROMPT:\n${item.prompt || ""}`;
        copyText(txt, `${item.id} tam SEO & tasarım paketi kopyalandı!`);
      });
      div.querySelector(".btn-edit-listing").addEventListener("click", () => {
        document.getElementById("studio-id").value = item.id;
        document.getElementById("studio-niche").value = item.niche || "";
        document.getElementById("studio-blank").value = item.blank || "Comfort Colors 1717";
        document.getElementById("studio-price").value = item.priceUsd ?? 29.99;
        document.getElementById("studio-title").value = item.title || "";
        document.getElementById("studio-tags").value = (item.tags || []).join(", ");
        document.getElementById("studio-prompt").value = item.prompt || "";
        document.getElementById("studio-desc").value = item.description || "";
        updateStudioCounters();
      });
      div.querySelector(".btn-del-listing").addEventListener("click", async () => {
        await fetch(`/api/etsy/listings/${encodeURIComponent(item.id)}`, { method: "DELETE" });
        showToast(`${item.id} silindi.`);
        fetchState();
      });
      box.appendChild(div);
    });
  }

  function updateProfitCalculator() {
    const price = Number(document.getElementById("calc-price")?.value || 0);
    const custShip = Number(document.getElementById("calc-cust-ship")?.value || 0);
    const cost = Number(document.getElementById("calc-cost")?.value || 0);
    const ship = Number(document.getElementById("calc-ship")?.value || 0);
    const adsPct = Number(document.getElementById("calc-ads")?.value || 0) / 100;
    const feePct = Number(document.getElementById("calc-fee-pct")?.value || 0) / 100;
    const discPct = Number(document.getElementById("calc-discount")?.value || 0) / 100;

    const gross = price + custShip;
    const etsyFees = gross * feePct + 0.45; // %6.5 + %3 + $0.25 + $0.20 listeleme
    const adsCost = gross * adsPct;
    const totalCost = cost + ship + etsyFees + adsCost;
    const net = gross - totalCost;
    const margin = gross > 0 ? (net / gross) * 100 : 0;
    const denom = Math.max(0.1, 1 - feePct - adsPct);
    const breakeven = (cost + ship + 0.45) / denom;
    const listPrice = discPct > 0 && discPct < 0.8 ? price / (1 - discPct) : price;

    const netEl = document.getElementById("calc-net-profit");
    const marEl = document.getElementById("calc-margin");
    const beEl = document.getElementById("calc-breakeven");
    const lpEl = document.getElementById("calc-list-price");
    const verEl = document.getElementById("calc-verdict");
    const brkEl = document.getElementById("calc-breakdown");
    if (!netEl) return;

    netEl.textContent = `$${net.toFixed(2)}`;
    marEl.textContent = `%${margin.toFixed(1)}`;
    beEl.textContent = `$${breakeven.toFixed(2)}`;
    if (lpEl) lpEl.textContent = `$${listPrice.toFixed(2)}`;
    if (verEl) {
      if (net >= 7) {
        verEl.textContent = "SAĞLAM ($7+)";
        verEl.className = "verdict-badge verdict-win";
      } else if (net >= 4) {
        verEl.textContent = "SINIRDA";
        verEl.className = "verdict-badge verdict-test";
      } else {
        verEl.textContent = "ZARAR RİSKİ";
        verEl.className = "verdict-badge verdict-pass";
      }
    }
    if (brkEl) {
      brkEl.textContent = `Ciro: $${gross.toFixed(2)} · Printify+Kargo: $${(cost + ship).toFixed(2)} · Etsy Kesinti: $${etsyFees.toFixed(2)} · Reklam: $${adsCost.toFixed(2)}`;
    }
  }

  function renderEtsyChecklist() {
    const box = document.getElementById("etsy-checklist-box");
    const prog = document.getElementById("checklist-progress");
    if (!box) return;
    const items = state.etsyChecklist || [];
    const doneCnt = items.filter((i) => i.done).length;
    if (prog) prog.textContent = `${doneCnt} / ${items.length}`;
    box.innerHTML = "";
    items.forEach((it) => {
      const label = document.createElement("label");
      label.className = "simple-list-item";
      label.style.cursor = "pointer";
      label.innerHTML = `
        <div style="display:flex;align-items:flex-start;gap:10px">
          <input type="checkbox" ${it.done ? "checked" : ""} style="margin-top:3px" />
          <div>
            <div class="muted" style="font-size:11px">${escapeHtml(it.group || "")}</div>
            <div style="font-size:13px;${it.done ? "text-decoration:line-through;opacity:0.65" : ""}">${escapeHtml(it.text)}</div>
          </div>
        </div>
      `;
      label.querySelector("input").addEventListener("change", async (e) => {
        await fetch(`/api/etsy/checklist/${encodeURIComponent(it.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ done: e.target.checked }),
        });
        fetchState();
      });
      box.appendChild(label);
    });
  }

  function renderEtsyPerf() {
    const box = document.getElementById("etsy-perf-list");
    if (!box) return;
    const list = state.etsyListings || [];
    const totalViews = list.reduce((s, x) => s + Number(x.views || 0), 0);
    const totalClicks = list.reduce((s, x) => s + Number(x.clicks || 0), 0);
    const totalSales = list.reduce((s, x) => s + Number(x.sales || 0), 0);
    const avgCtr = totalViews > 0 ? ((totalClicks / totalViews) * 100).toFixed(1) : "0";
    const winners = list.filter((x) => Number(x.sales || 0) >= 1).length;

    const cEl = document.getElementById("perf-kpi-count");
    const ctrEl = document.getElementById("perf-kpi-ctr");
    const sEl = document.getElementById("perf-kpi-sales");
    const wEl = document.getElementById("perf-kpi-winners");
    if (cEl) cEl.textContent = list.length;
    if (ctrEl) ctrEl.textContent = `${totalViews.toLocaleString("tr-TR")} · %${avgCtr}`;
    if (sEl) sEl.textContent = totalSales;
    if (wEl) wEl.textContent = winners;

    box.innerHTML = "";
    if (list.length === 0) {
      box.innerHTML = `<div class="muted">Henüz takip edilen ürün yok. <strong>Tasarım &amp; SEO Stüdyosu</strong>ndan ürün eklediğinde 14–21 günlük tanı kartları burada otomatik oluşur.</div>`;
      return;
    }
    list.forEach((item) => {
      const lvlClass = item.level === "win" ? "verdict-win" : item.level === "test" ? "verdict-test" : item.level === "pass" ? "verdict-pass" : "verdict-verify";
      const row = document.createElement("div");
      row.className = "simple-list-item";
      row.style.flexDirection = "column";
      row.style.alignItems = "stretch";
      row.style.gap = "10px";
      row.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <strong>${escapeHtml(item.id)} — ${escapeHtml(item.title)}</strong>
          <span class="verdict-badge ${lvlClass}">${escapeHtml(item.diagnosis || "VERİ BEKLİYOR")} (${escapeHtml(item.owner || "@pod-gm")})</span>
        </div>
        <div class="field-row">
          <label class="field"><span>İzlenme</span><input type="number" min="0" class="pf-views" value="${escapeHtml(item.views || 0)}" /></label>
          <label class="field"><span>Tıklama (CTR: %${escapeHtml(item.ctr || 0)})</span><input type="number" min="0" class="pf-clicks" value="${escapeHtml(item.clicks || 0)}" /></label>
          <label class="field"><span>Favori</span><input type="number" min="0" class="pf-favs" value="${escapeHtml(item.favorites || 0)}" /></label>
          <label class="field"><span>Satış</span><input type="number" min="0" class="pf-sales" value="${escapeHtml(item.sales || 0)}" /></label>
          <div style="display:flex;align-items:flex-end;gap:6px">
            <button type="button" class="btn btn-primary btn-sm btn-save-perf">Güncelle</button>
            <button type="button" class="btn btn-secondary btn-sm btn-copy-diag">Ajana Gönder</button>
          </div>
        </div>
      `;
      row.querySelector(".btn-save-perf").addEventListener("click", async () => {
        await fetch(`/api/etsy/listings/${encodeURIComponent(item.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            views: Number(row.querySelector(".pf-views").value || 0),
            clicks: Number(row.querySelector(".pf-clicks").value || 0),
            favorites: Number(row.querySelector(".pf-favs").value || 0),
            sales: Number(row.querySelector(".pf-sales").value || 0),
          }),
        });
        showToast(`${item.id} performansı güncellendi ve tanı yenilendi.`);
        fetchState();
      });
      row.querySelector(".btn-copy-diag").addEventListener("click", () => {
        const p = `${item.owner || "@pod-gm"} ${item.id} ("${item.title}") ürününde 14-21 günlük veri: ${item.views} izlenme, ${item.clicks} tık (%${item.ctr} CTR), ${item.favorites} favori, ${item.sales} satış. Tanı: ${item.diagnosis}. Hemen aksiyon planı ve revizyonu üret.`;
        copyText(p, `${item.owner || "@pod-gm"} aksiyon komutu kopyalandı!`);
      });
      box.appendChild(row);
    });
  }

  /* ==================== ETSY POD HUNTER ==================== */
  const SIGNAL_LABELS = {
    bestseller: "Bestseller",
    in_carts: "20+ Sepette",
    popular_now: "Popular Now",
    steady: "Taze Yorum",
    weak: "Zayıf",
  };

  const TM_LABELS = {
    clean: "TM Temiz",
    check: "TM Kontrol",
    risky: "TM RİSKLİ",
  };

  function calcEtsyScoreLocal(item) {
    if (item.trademarkStatus === "risky") return { score: 0, verdict: "ELE (Telif/Marka)" };
    if (item.shopStyleConsistency === "none") return { score: 0, verdict: "ELE (Tarzsız Mağaza)" };
    const results = Number(item.etsyResults) || 0;
    const age = Number(item.listingAgeDays) || 0;
    const sales = Number(item.estMonthlySales) || 0;
    let score = 0;

    if (results <= 0) score += 12;
    else if (results <= 1500) score += 30;
    else if (results <= 4000) score += 24;
    else if (results <= 10000) score += 15;
    else if (results <= 25000) score += 7;
    else score += 2;

    if (age <= 0) score += 10;
    else if (age <= 45) score += 25;
    else if (age <= 90) score += 20;
    else if (age <= 180) score += 14;
    else if (age <= 365) score += 7;
    else score += 3;

    const sigPts = { bestseller: 15, in_carts: 13, popular_now: 11, steady: 7, weak: 2 };
    score += sigPts[item.demandSignal] ?? 5;

    if (sales >= 50) score += 10;
    else if (sales >= 20) score += 7;
    else if (sales >= 10) score += 4;
    else if (sales > 0) score += 2;

    if (item.smallShopProof) score += 10;
    score += item.trademarkStatus === "clean" ? 10 : 4;
    score = Math.max(0, Math.min(100, score));

    let verdict = "PAS GEÇ";
    if (results <= 0 && age <= 0) verdict = "DOĞRULA";
    else if (score >= 78) verdict = "HEMEN ÜRET";
    else if (score >= 58) verdict = "TEST ET";
    return { score, verdict };
  }

  function verdictClass(verdict) {
    if (verdict === "HEMEN ÜRET" || verdict === "ALTIN MODEL") return "verdict-win";
    if (verdict === "TEST ET" || verdict === "İNCELE") return "verdict-test";
    if (verdict === "DOĞRULA" || verdict === "SATIŞ KONTROLÜ") return "verdict-verify";
    return "verdict-pass";
  }

  function calcShopScoreLocal(shop) {
    if (shop.styleConsistency === "none") return { score: 0, verdict: "ELE (Tarz Yok)" };
    const sales = Math.max(0, Number(shop.totalSales) || 0);
    const listings = Math.max(1, Number(shop.activeListings) || 1);
    const age = Math.max(0, Number(shop.shopAgeMonths) || 0);

    if (age > 36) return { score: 25, verdict: "ESKİ MAĞAZA (PAS)" };
    const monthlySales = sales > 0 && age > 0 ? sales / age : 0;
    if (sales > 0 && age > 0 && monthlySales < 30) return { score: 15, verdict: "ELE (Yavaş Satış)" };

    let score = shop.styleConsistency === "consistent" ? 30 : 12;
    if (sales === 0) {
      score += 12;
    } else {
      if (monthlySales >= 200) score += 25;
      else if (monthlySales >= 80) score += 20;
      else if (monthlySales >= 30) score += 14;
      const ratio = sales / listings;
      if (ratio >= 30) score += 10;
      else if (ratio >= 10) score += 7;
      else score += 3;
    }

    if (age <= 0) score += 10;
    else if (age <= 12) score += 20;
    else if (age <= 24) score += 14;
    else score += 5;

    const repPts = { easy: 15, medium: 9, hard: 3 };
    score += repPts[shop.replicability] ?? 8;
    score = Math.max(0, Math.min(100, score));
    if (sales === 0) return { score, verdict: "SATIŞ KONTROLÜ" };
    const verdict = score >= 78 ? "ALTIN MODEL" : score >= 58 ? "İNCELE" : "PAS GEÇ";
    return { score, verdict };
  }

  function isRejectedShop(shop) {
    const v = String(shop.verdict || "");
    return shop.status === "rejected" || v.startsWith("ELE") || v.startsWith("ESKİ") || v === "PAS GEÇ";
  }

  function renderEtsyShops() {
    const container = document.getElementById("etsy-shops-accordion");
    if (!container) return;
    const allShops = state.etsyShops || [];
    const styleSel = document.getElementById("shop-filter-style")?.value || "all";
    const minDaily = Number(document.getElementById("shop-filter-daily")?.value ?? 1);
    const ageRange = document.getElementById("shop-filter-age")?.value || "0_24";

    const shops = allShops
      .filter((sh) => {
        if (state.shopFilter === "rejected") return isRejectedShop(sh);
        if (state.shopFilter === "active" && isRejectedShop(sh)) return false;
        if (state.shopFilter === "ALTIN MODEL" && sh.verdict !== "ALTIN MODEL") return false;
        if (styleSel !== "all" && sh.styleType !== styleSel) return false;
        const age = Number(sh.shopAgeMonths || 0);
        if (ageRange === "0_6" && (age <= 0 || age > 6)) return false;
        if (ageRange === "6_12" && (age <= 6 || age > 12)) return false;
        if (ageRange === "0_12" && (age <= 0 || age > 12)) return false;
        if (ageRange === "0_24" && age > 24) return false;
        const sales = Number(sh.totalSales || 0);
        const daily = sales > 0 && age > 0 ? sales / (age * 30) : null;
        if (minDaily > 0 && daily !== null && daily < minDaily) return false;
        return true;
      })
      .sort((a, b) => {
        const da = Number(a.totalSales || 0) / Math.max(1, Number(a.shopAgeMonths || 12) * 30);
        const db = Number(b.totalSales || 0) / Math.max(1, Number(b.shopAgeMonths || 12) * 30);
        return db - da;
      });

    const rotatedShops = shops.length > 1 && state.shopRotation > 0
      ? (() => {
          const shift = (state.shopRotation * 3) % shops.length;
          return [...shops.slice(shift), ...shops.slice(0, shift)];
        })()
      : shops;

    container.innerHTML = "";
    if (rotatedShops.length === 0) {
      container.innerHTML = `<div class="muted" style="text-align:center;padding:24px;border:1px dashed var(--border);border-radius:10px">Bu filtrede sayfa yok. Yukarıdan tarz/hız filtresini gevşetebilir veya yeni sayfa tarayabilirsin.</div>`;
      return;
    }

    rotatedShops.forEach((shop) => {
      const sales = Number(shop.totalSales || 0);
      const age = Number(shop.shopAgeMonths || 0);
      const monthly = sales > 0 && age > 0 ? Math.round(sales / age) : 0;
      const daily = sales > 0 && age > 0 ? (sales / (age * 30)).toFixed(1) : null;
      const ratio = shop.activeListings ? (sales / Number(shop.activeListings)).toFixed(1) : "0";
      const isOpen = state.expandedShopIds.has(shop.id);

      const topProductTitle = shop.topProductTitle || `${shop.niche || shop.styleType} — En Çok Satan Tişört`;
      const topProductUrl = shop.topProductUrl || (shop.shopUrl ? `${shop.shopUrl}?sort_order=relevance` : `https://www.etsy.com/search?q=${encodeURIComponent(shop.shopName)}&is_best_seller=true`);
      const topProductPrice = shop.topProductPrice ? `$${shop.topProductPrice}` : "$28.99";

      const item = document.createElement("div");
      item.className = "shop-acc-item" + (isOpen ? " open" : "");
      item.innerHTML = `
        <div class="shop-acc-row" role="button" tabindex="0" aria-expanded="${isOpen}">
          <div class="shop-acc-main">
            <span class="shop-acc-chevron" aria-hidden="true">▸</span>
            <span class="shop-acc-name">${escapeHtml(shop.shopName)}</span>
          </div>
          <div class="shop-acc-actions">
            ${shop.shopUrl ? `<a class="link-pill link-pill-accent btn-etsy-direct" href="${escapeHtml(shop.shopUrl)}" target="_blank" rel="noopener noreferrer">Etsy ↗</a>` : ""}
            <button type="button" class="mini-btn btn-edit-shop">Düzenle</button>
            ${!isRejectedShop(shop) ? `<button type="button" class="mini-btn btn-reject-shop" title="Kara listeye al ve gizle">Ele ✕</button>` : ""}
          </div>
        </div>
        <div class="shop-acc-drawer">
          <div class="shop-acc-drawer-inner">
            <div class="shop-acc-content">
              <div class="shop-detail-card">
                <h4>En Çok Satan Ürün &amp; Tasarım Formülü</h4>
                <div class="top-product-title">${escapeHtml(topProductTitle)} <span class="muted">(${escapeHtml(topProductPrice)})</span></div>
                <div class="muted">${escapeHtml(shop.designFormula || "Tutarlı vitrin tarzı — mağazanın en çok satan ürününü inceleyip tasarım formülünü not al.")}</div>
                ${shop.mockupStyle ? `<div class="muted"><strong>Kalıp / Mockup:</strong> ${escapeHtml(shop.mockupStyle)}</div>` : ""}
                <div class="discover-actions" style="margin-top:4px">
                  <a class="btn btn-primary btn-sm" href="${escapeHtml(topProductUrl)}" target="_blank" rel="noopener noreferrer">En Çok Satan Ürünü Gör ↗</a>
                  <button type="button" class="btn btn-secondary btn-sm btn-clone-style">Bu Tarzda 5 Ürün Üret</button>
                </div>
              </div>
              <div class="shop-detail-card">
                <h4>Mağaza İstatistikleri</h4>
                <div class="shop-stat-grid">
                  <div class="shop-stat-box"><span>Toplam Satış</span><strong>${sales > 0 ? sales.toLocaleString("tr-TR") : "Girilmedi"}</strong></div>
                  <div class="shop-stat-box"><span>Günlük Hız</span><strong>${daily ? `~${daily} / gün` : "—"}</strong></div>
                  <div class="shop-stat-box"><span>Aylık Satış</span><strong>${monthly ? `~${monthly} / ay` : "—"}</strong></div>
                  <div class="shop-stat-box"><span>Mağaza Yaşı</span><strong>${age ? `${age} ay` : "—"} ${shop.openedYear ? `(${shop.openedYear})` : ""}</strong></div>
                  <div class="shop-stat-box"><span>Ürün / Verimlilik</span><strong>${Number(shop.activeListings || 1)} (${ratio}/ürün)</strong></div>
                  <div class="shop-stat-box"><span>Tarz</span><strong>${escapeHtml(shop.styleType || "—")}</strong></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      const row = item.querySelector(".shop-acc-row");
      const toggleOpen = () => {
        if (state.expandedShopIds.has(shop.id)) {
          state.expandedShopIds.delete(shop.id);
          item.classList.remove("open");
          row.setAttribute("aria-expanded", "false");
        } else {
          state.expandedShopIds.add(shop.id);
          item.classList.add("open");
          row.setAttribute("aria-expanded", "true");
        }
      };

      row.addEventListener("click", (e) => {
        if (e.target.closest(".shop-acc-actions")) return;
        toggleOpen();
      });
      row.addEventListener("keydown", (e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.target.closest(".shop-acc-actions")) {
          e.preventDefault();
          toggleOpen();
        }
      });

      item.querySelector(".btn-edit-shop").addEventListener("click", (e) => {
        e.stopPropagation();
        openShopDialog(shop);
      });

      const rejBtn = item.querySelector(".btn-reject-shop");
      if (rejBtn) {
        rejBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          await fetch(`/api/etsy/shops/${encodeURIComponent(shop.id)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "rejected", styleConsistency: "none" }),
          });
          state.expandedShopIds.delete(shop.id);
          showToast(`${shop.shopName} kara listeye alındı ve gizlendi.`);
          fetchState();
        });
      }

      item.querySelector(".btn-clone-style").addEventListener("click", () => {
        const prompt = `@cmo "${shop.shopName}" model mağazasının kanıtlanmış tasarım tarzını (${shop.styleType}) referans alarak telif/birebir kopya ihlali yapmadan 5 yeni düşük rekabetli T-Shirt tasarım brief'i + 140 karakter Etsy başlık + 13 etiket üret. En çok satan konsept: ${topProductTitle}. Tarz formülü: ${shop.designFormula || shop.styleType}. Mockup: ${shop.mockupStyle || "Comfort Colors 1717"}.`;
        copyText(prompt, `"${shop.shopName}" tarzı için 5 ürün üretim komutu kopyalandı!`);
      });

      container.appendChild(item);
    });
  }

  function updateShopScorePreview() {
    const draft = {
      styleConsistency: document.getElementById("shop-consistency").value,
      totalSales: document.getElementById("shop-sales").value,
      activeListings: document.getElementById("shop-listings").value,
      shopAgeMonths: document.getElementById("shop-age").value,
      replicability: document.getElementById("shop-replicability").value,
    };
    const { score, verdict } = calcShopScoreLocal(draft);
    document.getElementById("shop-preview-score").textContent = `${score} / 100`;
    const badge = document.getElementById("shop-preview-verdict");
    badge.textContent = verdict;
    badge.className = `verdict-badge ${verdictClass(verdict)}`;
  }

  function openShopDialog(shop = null) {
    const dlg = document.getElementById("shop-dialog");
    const delBtn = document.getElementById("btn-delete-shop");
    document.getElementById("shop-dialog-title").textContent = shop ? `Model Mağazayı Düzenle (${shop.id})` : "Yeni Model Rakip Mağaza Ekle";
    document.getElementById("shop-id").value = shop ? shop.id : "";
    document.getElementById("shop-name").value = shop ? shop.shopName || "" : "";
    document.getElementById("shop-url").value = shop ? shop.shopUrl || "" : "";
    document.getElementById("shop-style-type").value = shop ? shop.styleType || "Vintage / Retro Distressed" : "Vintage / Retro Distressed";
    document.getElementById("shop-consistency").value = shop ? shop.styleConsistency || "consistent" : "consistent";
    document.getElementById("shop-replicability").value = shop ? shop.replicability || "easy" : "easy";
    document.getElementById("shop-sales").value = shop && shop.totalSales ? shop.totalSales : "";
    document.getElementById("shop-listings").value = shop && shop.activeListings ? shop.activeListings : "";
    document.getElementById("shop-age").value = shop && shop.shopAgeMonths ? shop.shopAgeMonths : "";
    document.getElementById("shop-mockup").value = shop ? shop.mockupStyle || "" : "";
    document.getElementById("shop-formula").value = shop ? shop.designFormula || "" : "";
    document.getElementById("shop-top-title").value = shop ? shop.topProductTitle || "" : "";
    document.getElementById("shop-top-price").value = shop && shop.topProductPrice ? shop.topProductPrice : 28.99;
    document.getElementById("shop-top-url").value = shop ? shop.topProductUrl || "" : "";
    delBtn.classList.toggle("hidden", !shop);
    updateShopScorePreview();
    dlg.showModal();
  }

  function buildEtsyClientLinks(kw) {
    const q = encodeURIComponent(kw || "");
    return {
      etsy: `https://www.etsy.com/search?q=${q}`,
      bestseller: `https://www.etsy.com/search?q=${q}&explicit=1&is_best_seller=true`,
      newest: `https://www.etsy.com/search?q=${q}&order=date_desc`,
      trends: `https://trends.google.com/trends/explore?geo=US&q=${q}`,
      uspto: "https://tmsearch.uspto.gov/search/search-results",
      erank: `https://erank.com/keyword-tool?keywords=${q}`,
    };
  }

  function renderEtsyHunter() {
    renderEtsyShops();
    const list = state.etsyCandidates || [];
    document.getElementById("etsy-kpi-total").textContent = list.length;
    document.getElementById("etsy-kpi-winners").textContent = list.filter((c) => c.verdict === "HEMEN ÜRET").length;
    document.getElementById("etsy-kpi-verify").textContent = list.filter((c) => c.verdict === "DOĞRULA").length;
    document.getElementById("etsy-kpi-active").textContent = list.filter((c) => c.status === "designing" || c.status === "listed").length;

    const filtered = list
      .filter((c) => {
        if (state.etsyFilter === "all") return true;
        if (state.etsyFilter === "PAS GEÇ") return c.verdict === "PAS GEÇ" || String(c.verdict).startsWith("ELE");
        return c.verdict === state.etsyFilter;
      })
      .sort((a, b) => (b.score || 0) - (a.score || 0));

    const tbody = document.getElementById("etsy-candidates-body");
    if (!tbody) return;
    tbody.innerHTML = "";

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="muted" style="text-align:center;padding:24px">Bu filtrede aday yok. Yukarıdan canlı tarama yapabilir veya yeni aday ekleyebilirsin.</td></tr>`;
      return;
    }

    filtered.forEach((item) => {
      const links = buildEtsyClientLinks(item.keyword);
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>
          <div class="score-cell">
            <span class="score-num">${escapeHtml(item.score ?? 0)}<span class="muted" style="font-size:12px">/100</span></span>
            <span class="verdict-badge ${verdictClass(item.verdict)}">${escapeHtml(item.verdict || "DOĞRULA")}</span>
          </div>
        </td>
        <td>
          <div class="etsy-kw-title">
            <a class="kw-main-link" href="${links.etsy}" target="_blank" rel="noopener noreferrer" title="Etsy'de ara">${escapeHtml(item.keyword)} ↗</a>
          </div>
          <div class="muted">${escapeHtml(item.category || "T-Shirt")} · ${escapeHtml(item.blank || "Comfort Colors 1717")} · $${escapeHtml(item.priceUsd ?? 28.99)}</div>
          ${item.designAngle ? `<div class="etsy-angle-text">${escapeHtml(item.designAngle)}</div>` : ""}
          ${item.referenceUrl ? `<div style="margin-top:5px"><a class="link-pill link-pill-accent" href="${escapeHtml(item.referenceUrl)}" target="_blank" rel="noopener noreferrer">Referans Outlier Ürünü ↗</a></div>` : ""}
        </td>
        <td>
          <div class="metric-stack">
            <span>Rekabet: <strong>${item.etsyResults ? Number(item.etsyResults).toLocaleString("tr-TR") : "Girilmedi"}</strong></span>
            <span>Listing Yaşı: <strong>${item.listingAgeDays ? `${item.listingAgeDays} gün` : "Girilmedi"}</strong></span>
            <span>Sinyal: <strong>${escapeHtml(SIGNAL_LABELS[item.demandSignal] || item.demandSignal)}</strong> · ${escapeHtml(TM_LABELS[item.trademarkStatus] || "Kontrol")}</span>
          </div>
        </td>
        <td>
          <div class="discover-actions">
            <a class="link-pill" href="${links.etsy}" target="_blank" rel="noopener noreferrer">Etsy ↗</a>
            <a class="link-pill" href="${links.bestseller}" target="_blank" rel="noopener noreferrer">Bestseller ↗</a>
            <a class="link-pill" href="${links.newest}" target="_blank" rel="noopener noreferrer">Yeni ↗</a>
            <a class="link-pill" href="${links.trends}" target="_blank" rel="noopener noreferrer">Trends ↗</a>
            <a class="link-pill" href="${links.uspto}" target="_blank" rel="noopener noreferrer">USPTO ↗</a>
            <a class="link-pill" href="${links.erank}" target="_blank" rel="noopener noreferrer">eRank ↗</a>
          </div>
        </td>
        <td>
          <div class="discover-actions">
            <button type="button" class="mini-btn btn-edit-etsy">Doğrula / Puanla</button>
            <button type="button" class="mini-btn btn-copy-etsy-seo">Tasarım &amp; SEO</button>
          </div>
        </td>
      `;

      tr.querySelector(".btn-edit-etsy").addEventListener("click", () => openEtsyDialog(item));
      tr.querySelector(".btn-copy-etsy-seo").addEventListener("click", () => {
        const prompt = `@cmo "${item.keyword}" Etsy POD T-Shirt nişi (${item.blank || "Comfort Colors 1717"}) için özgün 2x tasarım brief'i, 140 karakter Etsy SEO başlığı, 13 etiket (her biri max 20 karakter) ve ürün açıklaması hazırla. Farklılaşma notu: ${item.designAngle || "Minimalist vintage stil"}`;
        copyText(prompt, `"${item.keyword}" için @cmo tasarım & SEO komutu kopyalandı!`);
      });

      tbody.appendChild(tr);
    });
  }

  const STYLE_LABELS = {
    all: "Tüm Tarzlar",
    vintage: "Vintage / Retro Distressed",
    minimalist: "Minimalist Tipografi",
    bootleg: "90s Bootleg / Graphic",
    collegiate: "Collegiate / Varsity",
    botanical: "Botanical / Line Art",
    groovy: "Groovy / Pastel",
  };

  function extractShopNameFromUrl(raw) {
    const val = (raw || "").trim();
    const m = val.match(/etsy\.com\/shop\/([A-Za-z0-9_-]+)/i);
    if (m && m[1]) return m[1];
    return val.replace(/^https?:\/\//i, "").split("/")[0] || "YeniMagaza";
  }

  function renderShopHunterBox(seed, styleKey, shopLinks, matchedShops) {
    const box = document.getElementById("etsy-shop-hunter-box");
    if (!box || !shopLinks) return;
    const styleLabel = STYLE_LABELS[styleKey] || "Vintage / Retro Distressed";
    const matchedHtml = (matchedShops || []).length
      ? `<div class="matched-shops-row">
           <span class="muted" style="align-self:center">Filtreye Yakın Hızlı Satan Mağazalar (${matchedShops.length} adet):</span>
           ${matchedShops.map((sh) => {
             const daily = sh.totalSales && sh.shopAgeMonths ? (Number(sh.totalSales) / (Number(sh.shopAgeMonths) * 30)).toFixed(1) : "?";
             return `<a class="matched-shop-chip" href="${escapeHtml(sh.shopUrl || "#")}" target="_blank" rel="noopener noreferrer">${escapeHtml(sh.shopName)} · ~${daily}/gün (${escapeHtml(sh.openedYear || "")}) ↗</a>`;
           }).join("")}
         </div>`
      : `<div class="muted">Bu tarza/nişe doğrudan eşleşen kayıtlı mağaza yok — yukarıdaki <strong>2025–2026 Genç Mağazalar (Google) ↗</strong> butonuyla yenilerini bulup hemen yapıştırabilirsin.</div>`;

    box.innerHTML = `
      <div class="shop-hunter-head">
        <strong>3 Adımlı Huni (Tur #${escapeHtml(shopLinks.round || 1)} · ${escapeHtml(seed)} · ${escapeHtml(styleLabel)})</strong>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-next-scan-round">↻ Sonraki Sayfayı Tara (Tur #${escapeHtml((shopLinks.round || 1) + 1)})</button>
      </div>
      <div class="discover-actions">
        <span class="muted" style="align-self:center"><strong>1) Kısa Sürede Satan Tasarım:</strong></span>
        <a class="link-pill" href="${escapeHtml(shopLinks.etsyBestsellerShops)}" target="_blank" rel="noopener noreferrer">Etsy Bestseller (Sayfa ${escapeHtml(shopLinks.etsyPage || 1)}) ↗</a>
        <a class="link-pill" href="${escapeHtml(shopLinks.etsyNewestShops)}" target="_blank" rel="noopener noreferrer">Etsy En Yeniler (Sayfa ${escapeHtml(shopLinks.etsyPage || 1)}) ↗</a>
        <span class="muted" style="align-self:center;margin-left:6px"><strong>2-3) Niş &amp; Hızlı Genç Mağaza:</strong></span>
        <a class="link-pill link-pill-accent" href="${escapeHtml(shopLinks.googleYoung2526)}" target="_blank" rel="noopener noreferrer">2024–2025 Hızlı Mağazalar (${escapeHtml(shopLinks.salesBandLabel || "500+")}) ↗</a>
        <a class="link-pill link-pill-accent" href="${escapeHtml(shopLinks.googleNew2026)}" target="_blank" rel="noopener noreferrer">2025–2026 Yeni Mağazalar ↗</a>
        <a class="link-pill" href="${escapeHtml(shopLinks.googleShops)}" target="_blank" rel="noopener noreferrer">Son 1 Yıl Sayfa ${escapeHtml(shopLinks.round || 1)} ↗</a>
      </div>
      ${matchedHtml}
      <form id="quick-shop-paste-form" class="quick-shop-form">
        <input type="url" id="quick-shop-url" placeholder="Kontrol ettiğin, nişi + tarzı + ≥1/gün satışı olan mağaza linkini yapıştır: https://www.etsy.com/shop/..." required />
        <button type="submit" class="btn btn-primary btn-sm">+ Model Mağaza Havuzuna Al</button>
      </form>
    `;
    box.classList.remove("hidden");

    box.querySelector("#btn-next-scan-round").addEventListener("click", () => {
      state.discoverRound += 1;
      runEtsyDiscover(seed, state.discoverRound);
    });

    box.querySelector("#quick-shop-paste-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const urlInput = box.querySelector("#quick-shop-url");
      const shopUrl = urlInput.value.trim();
      if (!shopUrl) return;
      const shopName = extractShopNameFromUrl(shopUrl);
      await fetch("/api/etsy/shops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopName,
          shopUrl,
          niche: seed,
          styleType: styleLabel,
          styleConsistency: "consistent",
          replicability: "easy",
          status: "benchmark",
        }),
      });
      urlInput.value = "";
      showToast(`"${shopName}" Model Mağaza Havuzuna eklendi!`);
      fetchState();
    });
  }

  async function runEtsyDiscover(seed, roundOverride = null) {
    const clean = (seed || "").trim();
    if (!clean) return;
    if (roundOverride !== null) {
      state.discoverRound = roundOverride;
    } else if (clean.toLowerCase() !== state.lastSeed.toLowerCase()) {
      state.discoverRound = 1;
    }
    state.lastSeed = clean;
    const round = state.discoverRound;
    const style = document.getElementById("etsy-style-select")?.value || "all";
    const ageRange = document.getElementById("shop-filter-age")?.value || "0_12";
    const statusEl = document.getElementById("etsy-discover-status");
    const box = document.getElementById("etsy-discover-results");
    const shopBox = document.getElementById("etsy-shop-hunter-box");
    statusEl.textContent = `Tur #${round}: "${clean}" (${STYLE_LABELS[style] || style}) için farklı tasarım açıları ve mağaza sayfaları taranıyor...`;
    box.classList.add("hidden");
    if (shopBox) shopBox.classList.add("hidden");

    try {
      if (state.hasEtsyApiKey) {
        const minDaily = Number(document.getElementById("shop-filter-daily")?.value ?? 1);
        statusEl.textContent = `Tur #${round}: Resmi Etsy API üzerinden "${clean}" için limitsiz derin tarama yapılıyor...`;
        const liveRes = await fetch("/api/etsy/live-scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ q: clean, style, round, ageRange, minDaily }),
        });
        const liveData = await liveRes.json();
        if (liveRes.ok && liveData.ok) {
          showToast(`Etsy API: ${liveData.inspectedShops} mağaza tarandı → +${liveData.added} yeni, ${liveData.updated} güncellendi!`);
          await fetchState();
        }
      }
      const res = await fetch(`/api/etsy/discover?q=${encodeURIComponent(clean)}&style=${encodeURIComponent(style)}&round=${round}&ageRange=${encodeURIComponent(ageRange)}`);
      if (!res.ok) throw new Error("Tarama hatası");
      const data = await res.json();
      renderShopHunterBox(clean, style, data.shopHunterLinks, data.matchedShops);
      const items = data.suggestions || [];
      if (items.length === 0) {
        statusEl.textContent = `"${clean}" için öneri dönmedi. Daha genel bir İngilizce kök kelime dene (örn. cat, nurse, sourdough, camping).`;
        return;
      }

      statusEl.textContent = `"${clean}" için ${items.length} gerçek ABD long-tail T-shirt araması bulundu. Uzun (4-5+ kelimelik) olanlar genelde daha düşük rekabetlidir:`;
      box.innerHTML = "";
      box.classList.remove("hidden");

      items.forEach((s) => {
        const row = document.createElement("div");
        row.className = "discover-row";
        row.innerHTML = `
          <div>
            <div class="discover-kw">
              <a class="kw-main-link" href="${escapeHtml(s.links.etsySearch)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.keyword)} ↗</a>
            </div>
            <div class="discover-meta">${escapeHtml(s.wordCount)} kelime · ${escapeHtml(s.specificity)}</div>
          </div>
          <div class="discover-actions">
            <a class="link-pill" href="${escapeHtml(s.links.etsySearch)}" target="_blank" rel="noopener noreferrer">Etsy ↗</a>
            <a class="link-pill" href="${escapeHtml(s.links.etsyBestseller)}" target="_blank" rel="noopener noreferrer">Bestseller ↗</a>
            <a class="link-pill" href="${escapeHtml(s.links.etsyNewest)}" target="_blank" rel="noopener noreferrer">Yeni ↗</a>
            <a class="link-pill" href="${escapeHtml(s.links.googleTrends)}" target="_blank" rel="noopener noreferrer">Trends ↗</a>
            <a class="link-pill" href="${escapeHtml(s.links.erank)}" target="_blank" rel="noopener noreferrer">eRank ↗</a>
            <a class="link-pill" href="${escapeHtml(s.links.uspto)}" target="_blank" rel="noopener noreferrer">USPTO ↗</a>
            <button type="button" class="mini-btn btn-add-discovered">+ Havuza Ekle</button>
          </div>
        `;
        row.querySelector(".btn-add-discovered").addEventListener("click", async () => {
          await fetch("/api/etsy/candidates", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              keyword: s.keyword,
              category: clean,
              demandSignal: "steady",
              trademarkStatus: "check",
              blank: "Comfort Colors 1717",
              referenceUrl: s.links.etsySearch,
              status: "candidate",
            }),
          });
          showToast(`"${s.keyword}" aday havuzuna eklendi!`);
          fetchState();
        });
        box.appendChild(row);
      });
    } catch {
      statusEl.textContent = "Canlı tarama sırasında bağlantı hatası oluştu.";
    }
  }

  function updateEtsyScorePreview() {
    const draft = {
      etsyResults: document.getElementById("etsy-results").value,
      listingAgeDays: document.getElementById("etsy-age").value,
      estMonthlySales: document.getElementById("etsy-sales").value,
      demandSignal: document.getElementById("etsy-signal").value,
      trademarkStatus: document.getElementById("etsy-tm").value,
      shopStyleConsistency: document.getElementById("etsy-shop-consistency").value,
      smallShopProof: document.getElementById("etsy-small-shop").checked,
    };
    const { score, verdict } = calcEtsyScoreLocal(draft);
    document.getElementById("etsy-preview-score").textContent = `${score} / 100`;
    const badge = document.getElementById("etsy-preview-verdict");
    badge.textContent = verdict;
    badge.className = `verdict-badge ${verdictClass(verdict)}`;
  }

  function openEtsyDialog(item = null) {
    const dlg = document.getElementById("etsy-dialog");
    const delBtn = document.getElementById("btn-delete-etsy");
    document.getElementById("etsy-dialog-title").textContent = item ? `Outlier Doğrula & Puanla (${item.id})` : "Yeni Etsy POD Adayı Ekle";
    document.getElementById("etsy-id").value = item ? item.id : "";
    document.getElementById("etsy-keyword").value = item ? item.keyword || "" : "";
    document.getElementById("etsy-category").value = item ? item.category || "" : "";
    document.getElementById("etsy-results").value = item && item.etsyResults ? item.etsyResults : "";
    document.getElementById("etsy-age").value = item && item.listingAgeDays ? item.listingAgeDays : "";
    document.getElementById("etsy-sales").value = item && item.estMonthlySales ? item.estMonthlySales : "";
    document.getElementById("etsy-signal").value = item ? item.demandSignal || "steady" : "steady";
    document.getElementById("etsy-tm").value = item ? item.trademarkStatus || "check" : "check";
    document.getElementById("etsy-status").value = item ? item.status || "candidate" : "candidate";
    document.getElementById("etsy-price").value = item ? item.priceUsd ?? 28.99 : 28.99;
    document.getElementById("etsy-blank").value = item ? item.blank || "Comfort Colors 1717" : "Comfort Colors 1717";
    document.getElementById("etsy-style-type").value = item ? item.styleType || "Vintage / Retro Distressed" : "Vintage / Retro Distressed";
    document.getElementById("etsy-shop-consistency").value = item ? item.shopStyleConsistency || "consistent" : "consistent";
    document.getElementById("etsy-small-shop").checked = Boolean(item && item.smallShopProof);
    document.getElementById("etsy-ref-url").value = item ? item.referenceUrl || "" : "";
    document.getElementById("etsy-angle").value = item ? item.designAngle || "" : "";
    delBtn.classList.toggle("hidden", !item);
    updateEtsyScorePreview();
    dlg.showModal();
  }

  function renderOverview() {
    const total = state.tasks.length;
    const inProgress = state.tasks.filter((t) => t.status === "in_progress" || t.status === "review").length;
    const done = state.tasks.filter((t) => t.status === "done").length;

    document.getElementById("kpi-total").textContent = total;
    document.getElementById("kpi-progress").textContent = inProgress;
    document.getElementById("kpi-done").textContent = done;
    document.getElementById("kpi-deliverables").textContent = state.deliverables.length;

    document.getElementById("overview-mission").textContent = state.profile.mission || "";
    const focusUl = document.getElementById("overview-focus-list");
    focusUl.innerHTML = "";
    (state.profile.activeFocus || []).forEach((item) => {
      const li = document.createElement("li");
      li.textContent = item;
      focusUl.appendChild(li);
    });

    const chipRow = document.getElementById("quick-command-chips");
    chipRow.innerHTML = "";
    state.agents.forEach((agent) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cmd-chip";
      btn.innerHTML = `<span class="agent-pill" style="background:${escapeHtml(agent.color)}">${escapeHtml(agent.badge)}</span> ${escapeHtml(agent.name)} (${escapeHtml(agent.handle)})`;
      btn.addEventListener("click", () => {
        copyText(agent.quickPrompt, `${agent.handle} komutu kopyalandı — Antigravity'ye yapıştırabilirsin!`);
      });
      chipRow.appendChild(btn);
    });

    const actList = document.getElementById("activity-list");
    document.getElementById("activity-count").textContent = `${state.activity.length} kayıt`;
    actList.innerHTML = "";
    state.activity.slice(0, 20).forEach((item) => {
      const ag = getAgent(item.agent);
      const li = document.createElement("li");
      li.className = "activity-item";
      li.innerHTML = `
        <span class="agent-pill" style="background:${escapeHtml(ag.color)}">${escapeHtml(ag.badge)}</span>
        <div class="activity-body">
          <strong>${escapeHtml(item.action)}</strong>
          <div>${escapeHtml(item.detail || "")}</div>
          <div class="activity-time">${escapeHtml(formatDate(item.timestamp))}</div>
        </div>
      `;
      actList.appendChild(li);
    });
  }

  function renderBoard() {
    const filterBar = document.getElementById("board-filters");
    filterBar.innerHTML = "";
    const scopedAgents = getVentureAgents(state.activeVenture);
    const scopedTasks = getVentureTasks(state.activeVenture);
    const filters = [{ id: "all", label: "Tümü" }, ...scopedAgents.map((a) => ({ id: a.id, label: `${a.handle} ${a.name}` }))];
    filters.forEach((f) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-pill" + (state.boardFilter === f.id ? " active" : "");
      btn.textContent = f.label;
      btn.addEventListener("click", () => {
        state.boardFilter = f.id;
        renderBoard();
      });
      filterBar.appendChild(btn);
    });

    const statuses = ["todo", "in_progress", "review", "done"];
    const filtered = state.boardFilter === "all"
      ? scopedTasks
      : scopedTasks.filter((t) => t.assignee === state.boardFilter);

    statuses.forEach((status) => {
      const col = document.getElementById(`col-${status}`);
      const list = filtered.filter((t) => t.status === status);
      document.getElementById(`count-${status}`).textContent = list.length;
      col.innerHTML = "";

      list.forEach((task) => {
        const ag = getAgent(task.assignee);
        const card = document.createElement("article");
        card.className = "task-card";
        card.draggable = true;
        card.dataset.id = task.id;
        card.innerHTML = `
          <div class="task-top">
            <span class="task-id">${escapeHtml(task.id)}</span>
            <span class="priority-dot priority-${escapeHtml(task.priority || "medium")}">${escapeHtml(PRIORITY_LABELS[task.priority] || "Orta")}</span>
          </div>
          <h4 class="task-title">${escapeHtml(task.title)}</h4>
          ${task.description ? `<p class="task-desc">${escapeHtml(task.description)}</p>` : ""}
          <div class="task-footer">
            <span class="agent-pill" style="background:${escapeHtml(ag.color)}">${escapeHtml(ag.badge)} · ${escapeHtml(ag.name)}</span>
            <div class="task-actions">
              <button type="button" class="mini-btn btn-copy-prompt" title="Antigravity komutunu kopyala">Komut</button>
              <button type="button" class="mini-btn btn-edit-task" title="Görevi düzenle">Düzenle</button>
            </div>
          </div>
        `;

        card.addEventListener("dragstart", (e) => {
          e.dataTransfer.setData("text/plain", task.id);
        });

        card.querySelector(".btn-copy-prompt").addEventListener("click", (e) => {
          e.stopPropagation();
          const prompt = `${ag.handle} ${task.id} ("${task.title}") görevi üzerinde çalış. ${task.description || ""} Tamamlandığında çıktıyı kaydet ve görev panosunu güncelle.`;
          copyText(prompt, `${task.id} için ${ag.handle} komutu kopyalandı!`);
        });

        card.querySelector(".btn-edit-task").addEventListener("click", (e) => {
          e.stopPropagation();
          openTaskDialog(task);
        });

        col.appendChild(card);
      });
    });
  }

  function setupDragAndDrop() {
    document.querySelectorAll(".kanban-col").forEach((col) => {
      col.addEventListener("dragover", (e) => {
        e.preventDefault();
        col.classList.add("drag-over");
      });
      col.addEventListener("dragleave", () => col.classList.remove("drag-over"));
      col.addEventListener("drop", async (e) => {
        e.preventDefault();
        col.classList.remove("drag-over");
        const taskId = e.dataTransfer.getData("text/plain");
        const newStatus = col.dataset.status;
        if (!taskId || !newStatus) return;
        await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: newStatus }),
        });
        showToast(`${taskId} taşındı.`);
        fetchState();
      });
    });
  }

  function renderAgents() {
    const container = document.getElementById("agents-grid");
    container.innerHTML = "";
    container.className = "agents-grouped";

    const v = state.activeVenture ? VENTURES[state.activeVenture] : null;
    const scoped = getVentureAgents(state.activeVenture);
    const groups = v
      ? [
          {
            title: `${v.name} — Genel Müdür`,
            subtitle: "Bu iş kolunun sorumlusu ve yöneticisi",
            items: scoped.filter((a) => a.id === v.gmId),
          },
          {
            title: `${v.name} — Uzman Kadrosu`,
            subtitle: "Sadece bu iş kolunda görevli uzman ajanlar",
            items: scoped.filter((a) => a.id !== v.gmId),
          },
        ]
      : [
          {
            title: "İş Kolu Genel Müdürleri (GM)",
            subtitle: "Her iş kolunun başındaki yönetici ajan",
            items: state.agents.filter((a) => ["pod-gm", "conii-gm", "bist-gm"].includes(a.id)),
          },
        ];

    groups.forEach((grp) => {
      if (!grp.items.length) return;
      const section = document.createElement("div");
      section.className = "agent-group";
      section.innerHTML = `
        <div class="agent-group-head">
          <h3>${escapeHtml(grp.title)}</h3>
          <p class="muted">${escapeHtml(grp.subtitle)}</p>
        </div>
        <div class="agents-grid"></div>
      `;
      const grid = section.querySelector(".agents-grid");
      grp.items.forEach((ag) => {
        const openTasks = state.tasks.filter((t) => t.assignee === ag.id && t.status !== "done").length;
        const card = document.createElement("article");
        card.className = "agent-card";
        card.innerHTML = `
          <div class="agent-head">
            <div class="agent-avatar" style="background:${escapeHtml(ag.color)}">${escapeHtml(ag.badge)}</div>
            <div>
              <h3>${escapeHtml(ag.name)} — ${escapeHtml(ag.role)}</h3>
              <p>${escapeHtml(ag.department)} · <strong>${escapeHtml(ag.handle)}</strong></p>
            </div>
          </div>
          <p class="muted" style="margin:0">${escapeHtml(ag.summary)}</p>
          <ul class="agent-caps">
            ${(ag.capabilities || []).map((c) => `<li>${escapeHtml(c)}</li>`).join("")}
          </ul>
          <div class="agent-card-footer">
            <span class="muted">${openTasks} açık görev</span>
            <button type="button" class="btn btn-secondary btn-sm btn-copy-agent">Komut Kopyala</button>
          </div>
        `;
        card.querySelector(".btn-copy-agent").addEventListener("click", () => {
          copyText(ag.quickPrompt, `${ag.handle} komutu kopyalandı!`);
        });
        grid.appendChild(card);
      });
      container.appendChild(section);
    });
  }

  function renderDeliverablesList() {
    const container = document.getElementById("deliverables-list");
    container.innerHTML = "";

    const allDocs = getVentureDocs(state.activeVenture);
    if (allDocs.length === 0) {
      container.innerHTML = `<div class="muted" style="padding:12px">Bu iş kolu için henüz belge yok.</div>`;
      document.getElementById("viewer-title").textContent = "Belge yok";
      document.getElementById("viewer-path").textContent = "";
      document.getElementById("viewer-content").innerHTML = `<p class="muted">Bu iş kolunda çıktı üretildiğinde burada listelenecek.</p>`;
      return;
    }

    allDocs.forEach((doc) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "doc-item" + (state.activeDocPath === doc.path ? " active" : "");
      btn.innerHTML = `
        <div class="doc-item-title">${escapeHtml(doc.name)}</div>
        <div class="doc-item-meta">${escapeHtml(doc.department.toUpperCase())} · ${escapeHtml(formatDate(doc.updatedAt))}</div>
      `;
      btn.addEventListener("click", () => loadDeliverable(doc.path));
      container.appendChild(btn);
    });

    if ((!state.activeDocPath || !allDocs.some((d) => d.path === state.activeDocPath)) && allDocs.length > 0) {
      loadDeliverable(allDocs[0].path);
    }
  }

  async function loadDeliverable(relPath) {
    state.activeDocPath = relPath;
    renderDeliverablesList();
    try {
      const res = await fetch(`/api/deliverables/content?path=${encodeURIComponent(relPath)}`);
      if (!res.ok) throw new Error("Okunamadı");
      const data = await res.json();
      document.getElementById("viewer-title").textContent = data.name;
      document.getElementById("viewer-path").textContent = data.path;
      document.getElementById("viewer-content").innerHTML = renderMarkdownSafe(data.content);
    } catch {
      document.getElementById("viewer-content").innerHTML = `<p class="muted">Belge yüklenemedi.</p>`;
    }
  }

  function populateAssigneeSelect() {
    const sel = document.getElementById("task-assignee");
    const current = sel.value;
    sel.innerHTML = "";
    const list = state.activeVenture ? getVentureAgents(state.activeVenture) : state.agents;
    list.forEach((a) => {
      const opt = document.createElement("option");
      opt.value = a.id;
      opt.textContent = `${a.badge} — ${a.name} (${a.role})`;
      sel.appendChild(opt);
    });
    if (current && [...sel.options].some((o) => o.value === current)) sel.value = current;
  }

  function openTaskDialog(task = null) {
    const dlg = document.getElementById("task-dialog");
    const delBtn = document.getElementById("btn-delete-task");
    const v = state.activeVenture ? VENTURES[state.activeVenture] : null;
    document.getElementById("task-dialog-title").textContent = task ? `Görevi Düzenle (${task.id})` : (v ? `${v.name} — Yeni Görev` : "Yeni Görev");
    document.getElementById("task-id").value = task ? task.id : "";
    document.getElementById("task-title").value = task ? task.title : "";
    document.getElementById("task-desc").value = task ? task.description || "" : "";
    document.getElementById("task-assignee").value = task ? task.assignee : (v ? v.gmId : "ceo");
    document.getElementById("task-status").value = task ? task.status : "todo";
    document.getElementById("task-priority").value = task ? task.priority || "medium" : "medium";
    document.getElementById("task-tags").value = task ? (task.tags || []).join(", ") : (v ? v.id : "");
    document.getElementById("task-deliverable").value = task ? task.deliverable || "" : "";
    delBtn.classList.toggle("hidden", !task);
    dlg.showModal();
  }

  function openProfileDialog() {
    const dlg = document.getElementById("profile-dialog");
    document.getElementById("prof-name").value = state.profile.companyName || "";
    document.getElementById("prof-founder").value = state.profile.founder || "";
    document.getElementById("prof-tagline").value = state.profile.tagline || "";
    document.getElementById("prof-mission").value = state.profile.mission || "";
    document.getElementById("prof-voice").value = state.profile.brandVoice || "";
    document.getElementById("prof-focus").value = (state.profile.activeFocus || []).join("\n");
    dlg.showModal();
  }

  function switchView(view) {
    state.activeView = view;
    renderVentureSidebar();
    renderEtsyPipelineBar();
    document.querySelectorAll(".view").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `view-${view}`);
    });
    const v = state.activeVenture ? VENTURES[state.activeVenture] : null;
    const [baseTitle, baseSub] = VIEW_META[view] || VIEW_META.hub;
    document.getElementById("view-title").textContent = v && view !== "hub" && view !== v.defaultView ? `${v.name} — ${baseTitle}` : baseTitle;
    document.getElementById("view-subtitle").textContent = baseSub;
  }

  function bindEvents() {
    // Collapsible Sidebar
    const shell = document.getElementById("app-shell");
    const savedCollapsed = localStorage.getItem("hq-sidebar-collapsed") === "true";
    if (savedCollapsed && shell) shell.classList.add("sidebar-collapsed");
    document.getElementById("btn-toggle-sidebar")?.addEventListener("click", () => {
      if (!shell) return;
      const collapsed = shell.classList.toggle("sidebar-collapsed");
      localStorage.setItem("hq-sidebar-collapsed", String(collapsed));
    });

    document.getElementById("btn-back-hub")?.addEventListener("click", exitToHub);

    // Venture Hub Cards & quick links
    document.querySelectorAll("[data-open-venture]").forEach((el) => {
      el.addEventListener("click", () => {
        const target = el.dataset.openVenture;
        if (VENTURES[target]) {
          enterVenture(target);
        } else {
          switchView(target);
        }
      });
    });

    const toggleTheme = () => {
      const root = document.documentElement;
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      localStorage.setItem("hq-theme", next);
    };
    document.getElementById("btn-hub-theme")?.addEventListener("click", toggleTheme);

    document.getElementById("btn-refresh").addEventListener("click", () => {
      fetchState();
      showToast("Veriler güncellendi.");
    });

    document.getElementById("btn-new-task").addEventListener("click", () => openTaskDialog(null));
    document.getElementById("btn-open-profile").addEventListener("click", openProfileDialog);
    document.getElementById("btn-edit-focus").addEventListener("click", openProfileDialog);

    document.getElementById("btn-toggle-theme").addEventListener("click", () => {
      const root = document.documentElement;
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      localStorage.setItem("hq-theme", next);
    });

    const savedTheme = localStorage.getItem("hq-theme");
    if (savedTheme === "light" || savedTheme === "dark") {
      document.documentElement.setAttribute("data-theme", savedTheme);
    }

    document.querySelectorAll("[data-close-dialog]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById(btn.dataset.closeDialog).close();
      });
    });

    // Light-dismiss backdrop clicks for native dialogs
    document.querySelectorAll("dialog.modal").forEach((dlg) => {
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg) dlg.close();
      });
    });

    document.getElementById("task-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("task-id").value;
      const payload = {
        title: document.getElementById("task-title").value.trim(),
        description: document.getElementById("task-desc").value.trim(),
        assignee: document.getElementById("task-assignee").value,
        status: document.getElementById("task-status").value,
        priority: document.getElementById("task-priority").value,
        tags: document.getElementById("task-tags").value,
        deliverable: document.getElementById("task-deliverable").value.trim(),
      };
      if (!payload.title) return;

      const url = id ? `/api/tasks/${encodeURIComponent(id)}` : "/api/tasks";
      const method = id ? "PATCH" : "POST";
      await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      document.getElementById("task-dialog").close();
      showToast(id ? `${id} güncellendi.` : "Yeni görev eklendi.");
      fetchState();
    });

    document.getElementById("btn-delete-task").addEventListener("click", async () => {
      const id = document.getElementById("task-id").value;
      if (!id) return;
      await fetch(`/api/tasks/${encodeURIComponent(id)}`, { method: "DELETE" });
      document.getElementById("task-dialog").close();
      showToast(`${id} silindi.`);
      fetchState();
    });

    document.getElementById("profile-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const payload = {
        companyName: document.getElementById("prof-name").value.trim(),
        founder: document.getElementById("prof-founder").value.trim(),
        tagline: document.getElementById("prof-tagline").value.trim(),
        mission: document.getElementById("prof-mission").value.trim(),
        brandVoice: document.getElementById("prof-voice").value.trim(),
        activeFocus: document.getElementById("prof-focus").value,
      };
      await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      document.getElementById("profile-dialog").close();
      showToast("Şirket profili kaydedildi.");
      fetchState();
    });

    const LINA_PROMPT_TEMPLATES = {
      vintage: (n) => `Vintage distressed graphic t-shirt design about "${n}", arched retro serif typography on top and bottom, central hand-drawn vintage ink illustration, subtle weathered crackle texture, warm cream and muted terracotta palette, flat 2D vector print-ready artwork isolated on solid dark background for Comfort Colors Pepper tee, no mockup, no shirt, crisp edges, 4500x5400px 300 DPI.`,
      minimalist: (n) => `Minimalist typography t-shirt design for "${n}", clean editorial serif font with generous negative space, tiny delicate single-line icon accent, espresso dark brown ink on clean solid light background for Comfort Colors Ivory tee, modern aesthetic boutique style, flat 2D vector, no gradients, no mockup, 4500x5400px 300 DPI.`,
      botanical: (n) => `Cottagecore botanical line-art t-shirt design about "${n}", delicate fine-line wildflower and botanical ink drawing paired with refined vintage serif text, warm cream ink isolated on solid forest green background for Comfort Colors Moss tee, flat 2D print-ready vector, no glow, no mockup, 4500x5400px 300 DPI.`,
      collegiate: (n) => `Retro collegiate varsity t-shirt design for "${n}", bold arched athletic block lettering with double outline border and small "EST." subtitle below, slightly distressed vintage screen-print texture, off-white and muted gold ink on solid dark charcoal background, flat 2D vector artwork, no mockup, 4500x5400px 300 DPI.`,
      groovy: (n) => `1970s retro groovy wavy typography t-shirt design for "${n}", playful stacked curved lettering with tiny retro stars and sparkles, muted earthy pastel palette (terracotta, sage green, mustard, dusty pink), clean flat 2D vector graphic isolated on solid cream background, no mockup, print-ready 300 DPI.`,
      bootleg: (n) => `1990s retro bootleg graphic tee design about "${n}", bold distressed vintage headline across the top, classic halftone collage composition in the center with subtle lightning/retro framing, faded screen-print ink aesthetic, high contrast vintage palette on solid black background for Comfort Colors Pepper tee, flat 2D artwork, no mockup, 4500x5400px 300 DPI.`,
    };

    document.querySelectorAll("#lina-style-prompts [data-prompt-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const styleKey = btn.dataset.promptStyle;
        const niche = document.getElementById("studio-niche").value.trim() || "your niche topic";
        const gen = LINA_PROMPT_TEMPLATES[styleKey];
        if (gen) {
          document.getElementById("studio-prompt").value = gen(niche);
          showToast(`@pod-designer Lina: "${niche}" için ${btn.textContent} baskı prompt'u üretildi!`);
        }
      });
    });

    // Gemini AI Motoru events
    document.getElementById("btn-gemini-api-cfg")?.addEventListener("click", () => {
      document.getElementById("gemini-api-key-input").value = "";
      document.getElementById("gemini-api-status").textContent = "";
      document.getElementById("gemini-api-dialog").showModal();
    });

    document.getElementById("gemini-api-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const st = document.getElementById("gemini-api-status");
      const geminiApiKey = document.getElementById("gemini-api-key-input").value.trim();
      st.textContent = "Gemini AI bağlantısı test ediliyor...";
      const resp = await fetch("/api/ai/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ geminiApiKey }),
      });
      const data = await resp.json();
      if (data.pingOk) {
        st.textContent = "✓ " + data.pingMsg;
        showToast("Gemini AI bağlantısı doğrulandı!");
        setTimeout(() => document.getElementById("gemini-api-dialog").close(), 900);
      } else {
        st.textContent = data.pingMsg || "Anahtar temizlendi.";
      }
      fetchState();
    });

    document.getElementById("btn-ai-full-pack")?.addEventListener("click", async () => {
      if (!state.hasGeminiApiKey) {
        document.getElementById("gemini-api-dialog").showModal();
        showToast("Önce Gemini API anahtarını ekle.");
        return;
      }
      const btn = document.getElementById("btn-ai-full-pack");
      const niche = document.getElementById("studio-niche").value.trim() || "Vintage Coffee";
      const blank = document.getElementById("studio-blank").value || "Comfort Colors 1717";
      btn.disabled = true;
      btn.textContent = "AI Üretiyor...";
      try {
        const resp = await fetch("/api/ai/etsy-pack", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ niche, style: "Vintage / Retro Distressed", blank }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          showToast(data.error || "AI üretim hatası.");
        } else {
          document.getElementById("studio-title").value = data.title || "";
          document.getElementById("studio-tags").value = (data.tags || []).join(", ");
          document.getElementById("studio-desc").value = data.description || "";
          document.getElementById("studio-prompt").value = data.designPrompt || "";
          updateStudioCounters();
          showToast(`Gemini AI: "${data.slogan || niche}" tam paketi üretildi!`);
        }
      } finally {
        btn.disabled = false;
        btn.textContent = "✨ AI Tam Paket";
      }
    });

    document.getElementById("btn-ai-gen-image")?.addEventListener("click", async () => {
      if (!state.hasGeminiApiKey) {
        document.getElementById("gemini-api-dialog").showModal();
        showToast("Önce Gemini API anahtarını ekle.");
        return;
      }
      const prompt = document.getElementById("studio-prompt").value.trim();
      if (!prompt) {
        showToast("Önce bir tasarım prompt'u yaz veya üstten tarz seç.");
        return;
      }
      const st = document.getElementById("ai-img-status");
      const box = document.getElementById("ai-img-preview-box");
      st.textContent = "Tasarım görseli üretiliyor (10-20 sn)...";
      const resp = await fetch("/api/ai/generate-design", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        st.textContent = data.error || "Görsel üretilemedi.";
        return;
      }
      st.textContent = `✓ Üretildi: ${data.fileName}`;
      document.getElementById("ai-img-preview").src = data.imageUrl;
      const dl = document.getElementById("ai-img-download");
      dl.href = data.imageUrl;
      dl.download = data.fileName;
      box.classList.remove("hidden");
      showToast("AI tasarım görseli hazır!");
    });

    document.getElementById("btn-ai-analyze-comp")?.addEventListener("click", async () => {
      if (!state.hasGeminiApiKey) {
        document.getElementById("gemini-api-dialog").showModal();
        showToast("Önce Gemini API anahtarını ekle.");
        return;
      }
      const fileInput = document.getElementById("ai-comp-file");
      const file = fileInput?.files?.[0];
      if (!file) {
        showToast("Önce bir rakip ekran görüntüsü seç.");
        return;
      }
      const out = document.getElementById("ai-comp-result");
      out.innerHTML = `<p class="muted">Gemini 4 Vision görseli analiz ediyor...</p>`;
      const reader = new FileReader();
      reader.onload = async () => {
        const resp = await fetch("/api/ai/analyze-competitor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: reader.result,
            mimeType: file.type || "image/png",
            note: document.getElementById("ai-comp-note").value.trim(),
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          out.innerHTML = `<p class="muted">${escapeHtml(data.error || "Analiz başarısız.")}</p>`;
          return;
        }
        out.innerHTML = renderMarkdownSafe(data.analysis || "");
        showToast("Rakip tarz analizi tamamlandı!");
      };
      reader.readAsDataURL(file);
    });

    document.getElementById("btn-mert-seo-gen")?.addEventListener("click", () => {
      const nicheRaw = document.getElementById("studio-niche").value.trim() || "Vintage Coffee";
      const blank = document.getElementById("studio-blank").value || "Comfort Colors 1717";
      const shortNiche = nicheRaw.split(/\s+/).slice(0, 2).join(" ");
      const cap = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());
      const nTitle = cap(nicheRaw);
      const nShort = cap(shortNiche);

      const title = `${nTitle} Shirt, ${blank} Vintage Graphic Tee, Retro ${nShort} Lover Gift, Oversized Aesthetic Top`.slice(0, 140);
      const rawTags = [
        `${shortNiche.toLowerCase()} shirt`,
        `${shortNiche.toLowerCase()} tee`,
        `vintage ${shortNiche.toLowerCase()}`,
        `${shortNiche.toLowerCase()} gift`,
        `${shortNiche.toLowerCase()} lover`,
        `funny ${shortNiche.toLowerCase()}`,
        blank.toLowerCase().includes("comfort") ? "comfort colors 1717" : blank.toLowerCase().includes("bella") ? "bella canvas 3001" : "cozy sweatshirt",
        "retro graphic tee",
        "oversized vintage",
        "garment dyed shirt",
        "aesthetic t shirt",
        "birthday gift idea",
        "gift for her him",
      ].map((t) => t.slice(0, 20).trim());

      const desc = `${nTitle} Shirt printed on authentic ${blank} heavyweight ring-spun cotton. Designed for ${nicheRaw.toLowerCase()} enthusiasts who love soft, vintage-washed everyday style.\n\n• Fabric: 100% ring-spun cotton (${blank})\n• Fit: Relaxed unisex fit (size up 1–2 sizes for oversized look)\n• Print: High-definition DTG ink that blends softly into the fabric\n• Care: Machine wash cold, inside-out, tumble dry low\n• Perfect gift for birthdays, holidays, and everyday wear.`;

      document.getElementById("studio-title").value = title;
      document.getElementById("studio-tags").value = rawTags.join(", ");
      document.getElementById("studio-desc").value = desc;
      updateStudioCounters();
      showToast(`@pod-seo Mert: "${nTitle}" için 140 krk başlık, 13 etiket ve açıklama üretildi!`);
    });

    document.getElementById("btn-export-listings-csv")?.addEventListener("click", () => {
      const list = state.etsyListings || [];
      if (!list.length) {
        showToast("Dışa aktarılacak kayıtlı ürün paketi yok.");
        return;
      }
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const header = ["ID", "Niche", "Blank", "Price_USD", "Title_140", "Tags_13", "Description", "Design_Prompt"].join(",");
      const rows = list.map((x) =>
        [x.id, x.niche, x.blank, x.priceUsd, x.title, (x.tags || []).join("; "), x.description, x.prompt].map(esc).join(",")
      );
      const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "etsy-pod-seo-paketleri.csv";
      a.click();
      URL.revokeObjectURL(url);
      showToast(`${list.length} ürün CSV olarak indirildi!`);
    });

    // Studio, Profit Calculator & Perf events
    ["studio-title", "studio-tags"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", updateStudioCounters);
    });

    document.getElementById("btn-studio-reset")?.addEventListener("click", () => {
      document.getElementById("studio-form")?.reset();
      document.getElementById("studio-id").value = "";
      updateStudioCounters();
    });

    document.getElementById("studio-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("studio-id").value;
      const payload = {
        niche: document.getElementById("studio-niche").value.trim(),
        blank: document.getElementById("studio-blank").value,
        priceUsd: Number(document.getElementById("studio-price").value || 29.99),
        title: document.getElementById("studio-title").value.trim(),
        tags: document.getElementById("studio-tags").value,
        prompt: document.getElementById("studio-prompt").value.trim(),
        description: document.getElementById("studio-desc").value.trim(),
      };
      if (!payload.title) return;
      const url = id ? `/api/etsy/listings/${encodeURIComponent(id)}` : "/api/etsy/listings";
      const method = id ? "PATCH" : "POST";
      await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      document.getElementById("studio-form").reset();
      document.getElementById("studio-id").value = "";
      updateStudioCounters();
      showToast(id ? `${id} güncellendi.` : "Ürün paketi kaydedildi!");
      fetchState();
    });

    ["calc-price", "calc-cust-ship", "calc-cost", "calc-ship", "calc-ads", "calc-fee-pct", "calc-discount"].forEach((id) => {
      document.getElementById(id)?.addEventListener("input", updateProfitCalculator);
    });

    const ECE_TEMPLATES = {
      partner: "Partner Name: Printify (US Print Partner)\nLocation: United States\nRole: Professional direct-to-garment (DTG) printing and US fulfillment while I create all original graphic designs.",
      policy: "Every shirt is made to order with care. Production takes 2-4 business days and US shipping takes 3-5 business days. Because each item is custom-printed to order, we cannot accept returns for sizing/color changes; however, if your item arrives damaged or misprinted, message us within 7 days with a photo for an immediate free replacement!",
      tracking: "Hi [Name]! Thanks for reaching out. Your order is on its way and here is your live tracking link: [LINK]. Estimated delivery is [DATE]. Let me know if you need anything else!",
      sizing: "Hi [Name]! Our Comfort Colors 1717 tees have a relaxed unisex fit (100% heavyweight ring-spun cotton). Order your usual size for a classic relaxed fit, or size up 1-2 sizes for an oversized look!",
    };
    document.querySelectorAll("[data-ece-tpl]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const txt = ECE_TEMPLATES[btn.dataset.eceTpl];
        if (txt) copyText(txt, `@pod-ops Ece: ${btn.textContent} panoya kopyalandı!`);
      });
    });
    document.querySelectorAll("[data-preset-cost]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById("calc-cost").value = btn.dataset.presetCost;
        document.getElementById("calc-ship").value = btn.dataset.presetShip;
        document.getElementById("calc-price").value = btn.dataset.presetPrice;
        document.getElementById("btn-kerem-weekly")?.addEventListener("click", () => {
      const list = state.etsyListings || [];
      const summary = list.length
        ? list.slice(0, 10).map((x) => `${x.id} (${x.title.slice(0, 35)}): ${x.views} izlenme, ${x.clicks} tık, ${x.sales} satış -> ${x.diagnosis}`).join(" | ")
        : "Henüz yayında ürün yok; ilk 10 ürün lansman planını hazırla.";
      copyText(
        `@pod-gm Haftalık Etsy POD yönetim toplantısını yap. Mevcut durum: ${summary}. Arda (@pod-hunter), Lina (@pod-designer), Mert (@pod-seo) ve Ece (@pod-ops) için bu haftanın net aksiyonlarını dağıt.`,
        "@pod-gm Kerem haftalık toplantı komutu kopyalandı!"
      );
    });

    updateProfitCalculator();
      });
    });
    document.getElementById("btn-kerem-weekly")?.addEventListener("click", () => {
      const list = state.etsyListings || [];
      const summary = list.length
        ? list.slice(0, 10).map((x) => `${x.id} (${x.title.slice(0, 35)}): ${x.views} izlenme, ${x.clicks} tık, ${x.sales} satış -> ${x.diagnosis}`).join(" | ")
        : "Henüz yayında ürün yok; ilk 10 ürün lansman planını hazırla.";
      copyText(
        `@pod-gm Haftalık Etsy POD yönetim toplantısını yap. Mevcut durum: ${summary}. Arda (@pod-hunter), Lina (@pod-designer), Mert (@pod-seo) ve Ece (@pod-ops) için bu haftanın net aksiyonlarını dağıt.`,
        "@pod-gm Kerem haftalık toplantı komutu kopyalandı!"
      );
    });

    updateProfitCalculator();
    updateStudioCounters();

    setupDragAndDrop();

    // Etsy POD Hunter events
    document.getElementById("etsy-discover-form").addEventListener("submit", (e) => {
      e.preventDefault();
      runEtsyDiscover(document.getElementById("etsy-seed-input").value);
    });

    document.querySelectorAll("#etsy-seed-chips [data-seed]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const seed = btn.dataset.seed;
        document.getElementById("etsy-seed-input").value = seed;
        runEtsyDiscover(seed);
      });
    });

    document.getElementById("btn-new-etsy").addEventListener("click", () => openEtsyDialog(null));
    document.getElementById("btn-new-shop").addEventListener("click", () => openShopDialog(null));

    document.getElementById("btn-open-erank").addEventListener("click", () => {
      document.getElementById("erank-import-result").textContent = "";
      document.getElementById("erank-dialog").showModal();
    });

    document.getElementById("erank-file-input").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const txt = await file.text();
      document.getElementById("erank-raw-text").value = txt;
      showToast(`"${file.name}" yüklendi — şimdi Filtrele & İçe Aktar'a bas.`);
    });

    document.getElementById("erank-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const resBox = document.getElementById("erank-import-result");
      const rawText = document.getElementById("erank-raw-text").value.trim();
      if (!rawText) return;
      resBox.textContent = "eRank verisi ayrıştırılıyor ve filtreleniyor...";
      const resp = await fetch("/api/etsy/import-erank", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText,
          styleType: document.getElementById("erank-style").value,
          niche: document.getElementById("erank-niche").value.trim(),
          ageRange: document.getElementById("erank-age-range").value,
          minDaily: Number(document.getElementById("erank-min-daily").value || 0),
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        resBox.textContent = data.error || "İçe aktarma sırasında hata oluştu.";
        return;
      }
      resBox.textContent = `Tamamlandı! ${data.totalRows} satır okundu → +${data.added} yeni mağaza eklendi, ${data.updated} güncellendi (${data.skippedSlow} yavaş, ${data.skippedAge} yaş dışı otomatik elendi).`;
      showToast(`eRank: +${data.added} yeni hızlı mağaza eklendi!`);
      await fetchState();
    });

    document.getElementById("btn-etsy-api-cfg").addEventListener("click", () => {
      document.getElementById("etsy-api-key-input").value = "";
      document.getElementById("etsy-api-secret-input").value = "";
      document.getElementById("etsy-api-status").textContent = "";
      document.getElementById("etsy-api-dialog").showModal();
    });

    document.getElementById("etsy-api-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById("etsy-api-status");
      const etsyApiKey = document.getElementById("etsy-api-key-input").value.trim();
      const etsySharedSecret = document.getElementById("etsy-api-secret-input").value.trim();
      statusEl.textContent = "Etsy API bağlantısı test ediliyor...";
      const resp = await fetch("/api/etsy/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ etsyApiKey, etsySharedSecret }),
      });
      const data = await resp.json();
      if (data.pingOk) {
        statusEl.textContent = "✓ " + data.pingMsg;
        showToast("Etsy API v3 bağlantısı doğrulandı! 50+ canlı tarama hazır.");
        setTimeout(() => document.getElementById("etsy-api-dialog").close(), 900);
      } else {
        statusEl.textContent = data.pingMsg || "Anahtar temizlendi.";
      }
      fetchState();
    });

    document.getElementById("btn-refresh-discover").addEventListener("click", async () => {
      await fetchState();
      const seed = document.getElementById("etsy-seed-input").value.trim() || state.lastSeed || "sourdough";
      document.getElementById("etsy-seed-input").value = seed;
      state.discoverRound += 1;
      await runEtsyDiscover(seed, state.discoverRound);
      showToast(`Tur #${state.discoverRound}: "${seed}" için yeni sayfalar ve farklı açılar tarandı!`);
    });

    document.getElementById("btn-refresh-shops").addEventListener("click", async () => {
      state.shopRotation += 1;
      await fetchState();
      showToast("Sıradaki farklı mağazalar en öne getirildi.");
    });

    document.getElementById("btn-refresh-candidates").addEventListener("click", async () => {
      await fetchState();
      showToast("Aday ürün havuzu yenilendi.");
    });

    document.querySelectorAll("#shop-filters [data-shop-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.shopFilter = btn.dataset.shopFilter;
        document.querySelectorAll("#shop-filters [data-shop-filter]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        renderEtsyShops();
      });
    });

    ["shop-filter-style", "shop-filter-daily", "shop-filter-age"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("change", renderEtsyShops);
    });

    ["shop-consistency", "shop-sales", "shop-listings", "shop-age", "shop-replicability"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updateShopScorePreview);
      document.getElementById(id).addEventListener("change", updateShopScorePreview);
    });

    document.getElementById("shop-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("shop-id").value;
      const payload = {
        shopName: document.getElementById("shop-name").value.trim(),
        shopUrl: document.getElementById("shop-url").value.trim(),
        styleType: document.getElementById("shop-style-type").value,
        styleConsistency: document.getElementById("shop-consistency").value,
        replicability: document.getElementById("shop-replicability").value,
        totalSales: Number(document.getElementById("shop-sales").value || 0),
        activeListings: Number(document.getElementById("shop-listings").value || 1),
        shopAgeMonths: Number(document.getElementById("shop-age").value || 0),
        mockupStyle: document.getElementById("shop-mockup").value.trim(),
        designFormula: document.getElementById("shop-formula").value.trim(),
        topProductTitle: document.getElementById("shop-top-title").value.trim(),
        topProductPrice: Number(document.getElementById("shop-top-price").value || 28.99),
        topProductUrl: document.getElementById("shop-top-url").value.trim(),
      };
      if (!payload.shopName) return;
      const url = id ? `/api/etsy/shops/${encodeURIComponent(id)}` : "/api/etsy/shops";
      const method = id ? "PATCH" : "POST";
      await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      document.getElementById("shop-dialog").close();
      showToast(id ? `${id} güncellendi.` : "Model mağaza havuza eklendi.");
      fetchState();
    });

    document.getElementById("btn-delete-shop").addEventListener("click", async () => {
      const id = document.getElementById("shop-id").value;
      if (!id) return;
      await fetch(`/api/etsy/shops/${encodeURIComponent(id)}`, { method: "DELETE" });
      document.getElementById("shop-dialog").close();
      showToast(`${id} silindi.`);
      fetchState();
    });

    document.querySelectorAll("#etsy-filters [data-etsy-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.etsyFilter = btn.dataset.etsyFilter;
        document.querySelectorAll("#etsy-filters [data-etsy-filter]").forEach((b) => {
          b.classList.toggle("active", b === btn);
        });
        renderEtsyHunter();
      });
    });

    ["etsy-results", "etsy-age", "etsy-sales", "etsy-signal", "etsy-tm", "etsy-shop-consistency", "etsy-small-shop"].forEach((id) => {
      document.getElementById(id).addEventListener("input", updateEtsyScorePreview);
      document.getElementById(id).addEventListener("change", updateEtsyScorePreview);
    });

    document.getElementById("etsy-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("etsy-id").value;
      const payload = {
        keyword: document.getElementById("etsy-keyword").value.trim(),
        category: document.getElementById("etsy-category").value.trim(),
        etsyResults: Number(document.getElementById("etsy-results").value || 0),
        listingAgeDays: Number(document.getElementById("etsy-age").value || 0),
        estMonthlySales: Number(document.getElementById("etsy-sales").value || 0),
        demandSignal: document.getElementById("etsy-signal").value,
        trademarkStatus: document.getElementById("etsy-tm").value,
        status: document.getElementById("etsy-status").value,
        priceUsd: Number(document.getElementById("etsy-price").value || 28.99),
        blank: document.getElementById("etsy-blank").value.trim(),
        styleType: document.getElementById("etsy-style-type").value,
        shopStyleConsistency: document.getElementById("etsy-shop-consistency").value,
        smallShopProof: document.getElementById("etsy-small-shop").checked,
        referenceUrl: document.getElementById("etsy-ref-url").value.trim(),
        designAngle: document.getElementById("etsy-angle").value.trim(),
      };
      if (!payload.keyword) return;

      const url = id ? `/api/etsy/candidates/${encodeURIComponent(id)}` : "/api/etsy/candidates";
      const method = id ? "PATCH" : "POST";
      await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      document.getElementById("etsy-dialog").close();
      showToast(id ? `${id} güncellendi ve yeniden skorlandı.` : "Yeni Etsy POD adayı eklendi.");
      fetchState();
    });

    document.getElementById("btn-delete-etsy").addEventListener("click", async () => {
      const id = document.getElementById("etsy-id").value;
      if (!id) return;
      await fetch(`/api/etsy/candidates/${encodeURIComponent(id)}`, { method: "DELETE" });
      document.getElementById("etsy-dialog").close();
      showToast(`${id} silindi.`);
      fetchState();
    });

    // Topbar Approval Pill & Hub Approval Tile → jump straight to Etsy Approval Queue
    const openEtsyApprovals = () => {
      if (state.activeVenture !== "etsy") {
        enterVenture("etsy");
      }
      switchView("etsy-approvals");
    };
    document.getElementById("btn-topbar-approvals")?.addEventListener("click", openEtsyApprovals);
    document.getElementById("hub-kpi-approvals-btn")?.addEventListener("click", openEtsyApprovals);
    document.getElementById("cai-btn-approvals-top")?.addEventListener("click", openEtsyApprovals);
    document.getElementById("cai-dock-ap-btn")?.addEventListener("click", openEtsyApprovals);
    document.getElementById("cai-dock-qa-btn")?.addEventListener("click", openEtsyApprovals);

    document.getElementById("cai-dock-agent-chip")?.addEventListener("click", () => {
      enterVenture("etsy");
      switchView("agents");
    });

    // Control AI Hub Mode Toggle (Graph <-> Bento)
    const setHubViewMode = (mode) => {
      state.hubMode = mode;
      const stage = document.getElementById("cai-stage");
      const bento = document.getElementById("hub-bento-wrapper");
      const shell = document.getElementById("app-shell");
      if (stage) stage.classList.toggle("hidden", mode !== "graph");
      if (bento) bento.classList.toggle("hidden", mode !== "bento");
      if (shell) shell.classList.toggle("cai-spatial-active", !state.activeVenture && mode === "graph");
      document.getElementById("cai-mode-graph")?.classList.toggle("active", mode === "graph");
      document.getElementById("cai-mode-bento")?.classList.toggle("active", mode === "bento");
    };
    document.getElementById("cai-mode-graph")?.addEventListener("click", () => setHubViewMode("graph"));
    document.getElementById("cai-mode-bento")?.addEventListener("click", () => setHubViewMode("bento"));
    document.getElementById("cai-btn-bento-quick")?.addEventListener("click", () => setHubViewMode("bento"));
    document.getElementById("hub-back-constellation-btn")?.addEventListener("click", () => setHubViewMode("graph"));

    // Control AI Zoom & Filter controls
    const applyCaiZoom = () => {
      const svg = document.getElementById("cai-constellation-svg");
      if (svg) svg.style.transform = `scale(${state.caiZoom})`;
    };
    document.getElementById("cai-zoom-in")?.addEventListener("click", () => {
      state.caiZoom = Math.min(1.45, +(state.caiZoom + 0.12).toFixed(2));
      applyCaiZoom();
    });
    document.getElementById("cai-zoom-out")?.addEventListener("click", () => {
      state.caiZoom = Math.max(0.76, +(state.caiZoom - 0.12).toFixed(2));
      applyCaiZoom();
    });
    document.getElementById("cai-zoom-reset")?.addEventListener("click", () => {
      state.caiZoom = 1;
      state.caiFilter = "all";
      applyCaiZoom();
      renderConstellation();
    });
    document.getElementById("cai-focus-etsy")?.addEventListener("click", () => {
      state.caiFilter = state.caiFilter === "etsy" ? "all" : "etsy";
      renderConstellation();
    });
    document.getElementById("cai-btn-theme")?.addEventListener("click", () => {
      document.getElementById("btn-hub-theme")?.click();
    });
    document.getElementById("cai-btn-new-chain")?.addEventListener("click", () => {
      const inp = document.getElementById("cai-ai-input");
      if (inp) {
        inp.focus();
        inp.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });

    // Left Telemetry Rail buttons
    document.querySelectorAll(".cai-rail-year").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".cai-rail-year").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        if (btn.dataset.caiOpen) {
          enterVenture("etsy");
          switchView(btn.dataset.caiOpen);
          return;
        }
        if (btn.dataset.caiFilter) {
          state.caiFilter = btn.dataset.caiFilter;
          renderConstellation();
        }
      });
    });

    // Control AI Frosted-White Command Pill → Runs 6-Agent Etsy POD Pipeline live!
    document.getElementById("cai-ai-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const inp = document.getElementById("cai-ai-input");
      const sendBtn = document.getElementById("cai-ai-send");
      const niche = inp?.value.trim() || "";
      if (!niche) return;
      if (sendBtn) sendBtn.disabled = true;
      showToast(`6 Ajanlı Zincir başlatıldı: "${niche}"...`);
      try {
        const res = await fetch("/api/etsy/pipeline/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            niche,
            style: "Vintage / Retro Distressed",
            blank: "Comfort Colors 1717",
            priceUsd: 29.99,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || "Zincir hatası");
        if (inp) inp.value = "";
        await fetchState();
        enterVenture("etsy");
        switchView("etsy-approvals");
        showToast(`${data.approval.id} üretildi (QA ${data.approval.qa.score}/100)`);
      } catch (err) {
        showToast("Hata: " + err.message);
      } finally {
        if (sendBtn) sendBtn.disabled = false;
      }
    });

    // Approval filter pills
    document.querySelectorAll("#approval-filters .filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#approval-filters .filter-pill").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.approvalFilter = btn.dataset.apFilter || "pending";
        renderEtsyApprovals();
      });
    });

    // 6-Agent Sequential Pipeline Form
    document.getElementById("etsy-pipeline-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const nicheEl = document.getElementById("pipe-niche");
      const btn = document.getElementById("btn-run-pipeline");
      const statusBar = document.getElementById("pipe-status-bar");
      const niche = nicheEl?.value.trim() || "";
      if (!niche) return;

      const payload = {
        niche,
        style: document.getElementById("pipe-style")?.value || "Vintage / Retro Distressed",
        blank: document.getElementById("pipe-blank")?.value || "Comfort Colors 1717",
        priceUsd: Number(document.getElementById("pipe-price")?.value || 29.99),
        angle: document.getElementById("pipe-angle")?.value.trim() || "",
      };

      if (btn) {
        btn.disabled = true;
        btn.textContent = "6 Ajan Çalışıyor...";
      }
      if (statusBar) {
        statusBar.classList.remove("hidden");
        statusBar.innerHTML = `<span class="pipe-step-live">01 Arda</span> → <span class="pipe-step-live">02 Lina</span> → <span class="pipe-step-live">03 Mert</span> → <span class="pipe-step-live">04 Ece</span> → <span class="pipe-step-live">05 Selim QA</span> çalışıyor...`;
      }

      try {
        const res = await fetch("/api/etsy/pipeline/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Zincir çalıştırılamadı.");
        }
        const ap = data.approval;
        if (nicheEl) nicheEl.value = "";
        const angleEl = document.getElementById("pipe-angle");
        if (angleEl) angleEl.value = "";
        if (statusBar) {
          statusBar.innerHTML = `<strong>${escapeHtml(ap.id)}</strong> üretildi · QA Puanı: <strong>${ap.qa.score}/100 (${escapeHtml(ap.qa.verdict)})</strong> · Net Kâr: <strong>$${ap.profit.netProfit}</strong> — aşağıda Kurucu onayını bekliyor.`;
        }
        state.approvalFilter = "pending";
        document.querySelectorAll("#approval-filters .filter-pill").forEach((b) => {
          b.classList.toggle("active", b.dataset.apFilter === "pending");
        });
        showToast(`${ap.id} onay kuyruğuna eklendi (QA ${ap.qa.score}/100).`);
        await fetchState();
      } catch (err) {
        if (statusBar) statusBar.textContent = "Hata: " + err.message;
        showToast("Hata: " + err.message);
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg><span>Zinciri Başlat</span>`;
        }
      }
    });
  }

  function renderEtsyApprovals() {
    const listEl = document.getElementById("etsy-approvals-list");
    if (!listEl) return;

    const all = state.etsyApprovals || [];
    const pending = all.filter((x) => x.status === "pending");
    const approved = all.filter((x) => x.status === "approved");
    const avgQa = all.length ? Math.round(all.reduce((s, x) => s + Number(x.qa?.score || 0), 0) / all.length) : 0;
    const avgProfit = all.length ? (all.reduce((s, x) => s + Number(x.profit?.netProfit || 0), 0) / all.length) : 0;

    const elPend = document.getElementById("ap-kpi-pending");
    const elApp = document.getElementById("ap-kpi-approved");
    const elQa = document.getElementById("ap-kpi-qa");
    const elProf = document.getElementById("ap-kpi-profit");
    if (elPend) elPend.textContent = String(pending.length);
    if (elApp) elApp.textContent = String(approved.length);
    if (elQa) elQa.textContent = `${avgQa} / 100`;
    if (elProf) elProf.textContent = `$${avgProfit.toFixed(2)}`;

    const filtered = state.approvalFilter === "all"
      ? all
      : all.filter((x) => x.status === state.approvalFilter);

    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="empty-state-box">
          <div class="empty-state-svg">
            <svg class="icon icon-lg" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>
          </div>
          <h4>Bu filtrede onay kaydı yok</h4>
          <p class="muted">Yukarıdaki 6 Ajanlı Zincir Üretim Hattı'ndan bir niş başlatarak ilk QA denetimli paketi oluştur.</p>
        </div>
      `;
      return;
    }

    const statusLabels = {
      pending: { text: "ONAY BEKLİYOR", cls: "badge-amber" },
      approved: { text: "ONAYLANDI · YAYINA HAZIR", cls: "badge-green" },
      revision: { text: "REVİZE İSTENDİ", cls: "badge-cyan" },
      rejected: { text: "REDDEDİLDİ", cls: "badge-red" },
    };

    listEl.innerHTML = "";
    filtered.forEach((ap) => {
      const item = ap.item || {};
      const qa = ap.qa || { score: 0, verdict: "REVİZE", gates: [] };
      const profit = ap.profit || { priceUsd: 29.99, prodCost: 13.25, shipCost: 4.75, etsyFees: 3.6, netProfit: 8.39, marginPct: 28, provider: "Printify" };
      const stInfo = statusLabels[ap.status] || statusLabels.pending;
      const verdictCls = qa.verdict === "GEÇTİ" ? "qa-pass" : (qa.verdict === "RED" ? "qa-fail" : "qa-warn");
      const tags = Array.isArray(item.tags) ? item.tags : [];

      const card = document.createElement("article");
      card.className = `approval-card status-${ap.status}`;
      card.innerHTML = `
        <div class="approval-card-head">
          <div class="approval-head-left">
            <div class="approval-meta-row">
              <span class="mono-id">${escapeHtml(ap.id)}</span>
              <span class="ap-status-badge ${stInfo.cls}">${stInfo.text}</span>
              <span class="ap-source-pill">${escapeHtml(ap.source || "6 Ajanlı Zincir")}</span>
              <span class="ap-style-pill">${escapeHtml(item.styleType || "")} · ${escapeHtml(item.blank || "")}</span>
            </div>
            <h4 class="approval-title">${escapeHtml(item.title || "Başlıksız Paket")}</h4>
          </div>
          <div class="qa-score-ring ${verdictCls}">
            <strong>${qa.score}</strong>
            <span>${escapeHtml(qa.verdict)}</span>
          </div>
        </div>

        <!-- 5-Gate QA Audit Grid -->
        <div class="qa-gates-grid">
          ${(qa.gates || []).map((g) => `
            <div class="qa-gate-item gate-${escapeHtml(g.status)}">
              <div class="qa-gate-top">
                <span>${g.status === "pass" ? "✓" : (g.status === "warn" ? "!" : "✕")} ${escapeHtml(g.name)}</span>
                <strong>${g.score}/${g.max}</strong>
              </div>
              <p>${escapeHtml(g.detail)}</p>
            </div>
          `).join("")}
        </div>

        <!-- Profit & Economics Strip -->
        <div class="profit-strip">
          <div><span>Satış Fiyatı</span><strong>$${Number(profit.priceUsd || 0).toFixed(2)}</strong></div>
          <div><span>Üretim + Kargo</span><strong>$${(Number(profit.prodCost || 0) + Number(profit.shipCost || 0)).toFixed(2)}</strong></div>
          <div><span>Etsy Kesintisi</span><strong>$${Number(profit.etsyFees || 0).toFixed(2)}</strong></div>
          <div class="profit-highlight"><span>Net Kâr / Adet</span><strong>$${Number(profit.netProfit || 0).toFixed(2)} (%${Number(profit.marginPct || 0).toFixed(1)})</strong></div>
          <div><span>Tedarikçi</span><strong>${escapeHtml(profit.provider || "Printify")}</strong></div>
        </div>

        <!-- SEO Tags & Design Prompt -->
        <div class="approval-details-grid">
          <div class="approval-detail-box">
            <div class="detail-box-head">
              <span>Mert (@pod-seo) · ${tags.length}/13 Etiket (≤20 krk)</span>
              <button type="button" class="btn btn-ghost btn-xs btn-copy-tags">Etiketleri Kopyala</button>
            </div>
            <div class="tag-cloud">
              ${tags.map((t) => `<span class="seo-tag-pill ${t.length > 20 ? "tag-over" : ""}">${escapeHtml(t)} <em>${t.length}</em></span>`).join("")}
            </div>
          </div>
          <div class="approval-detail-box">
            <div class="detail-box-head">
              <span>Lina (@pod-designer) · DTG Baskı Prompt'u</span>
              <button type="button" class="btn btn-ghost btn-xs btn-copy-prompt">Prompt Kopyala</button>
            </div>
            <p class="prompt-preview">${escapeHtml(item.prompt || "Prompt belirtilmedi.")}</p>
          </div>
        </div>

        <!-- Agent Chain Trace -->
        ${(ap.pipelineTrace && ap.pipelineTrace.length) ? `
          <details class="trace-details">
            <summary>6 Ajanlı Üretim İzi (${ap.pipelineTrace.length} adım)</summary>
            <ul class="trace-list">
              ${ap.pipelineTrace.map((tr) => `<li><strong>${escapeHtml(tr.name)} (${escapeHtml(tr.agent)}):</strong> ${escapeHtml(tr.summary)}</li>`).join("")}
            </ul>
          </details>
        ` : ""}

        <!-- Human-in-the-Loop Founder Decision Bar -->
        <div class="approval-decision-bar">
          <input type="text" class="decision-note-input" value="${escapeHtml(ap.founderNote || "")}" placeholder="Kurucu notu veya revize talimatı (opsiyonel)..." />
          <div class="decision-actions">
            <button type="button" class="btn btn-approve btn-sm" data-decision="approved">
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>
              <span>Onayla</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-decision="revision">
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
              <span>Revize</span>
            </button>
            <button type="button" class="btn btn-ghost btn-sm btn-reject-ap" data-decision="rejected">
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
              <span>Reddet</span>
            </button>
            <button type="button" class="btn btn-ghost btn-xs btn-del-ap" title="Kaydı sil" aria-label="Kaydı sil">
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
            </button>
          </div>
        </div>
      `;

      card.querySelector(".btn-copy-tags")?.addEventListener("click", () => {
        navigator.clipboard?.writeText(tags.join(", "));
        showToast("13 Etsy etiketi panoya kopyalandı.");
      });
      card.querySelector(".btn-copy-prompt")?.addEventListener("click", () => {
        navigator.clipboard?.writeText(item.prompt || "");
        showToast("DTG tasarım prompt'u panoya kopyalandı.");
      });
      card.querySelectorAll("[data-decision]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const decision = btn.dataset.decision;
          const note = card.querySelector(".decision-note-input")?.value.trim() || "";
          await fetch(`/api/etsy/approvals/${encodeURIComponent(ap.id)}/decision`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ decision, note }),
          });
          showToast(`${ap.id} → ${decision === "approved" ? "Onaylandı!" : decision === "revision" ? "Revizeye alındı." : "Reddedildi."}`);
          fetchState();
        });
      });
      card.querySelector(".btn-del-ap")?.addEventListener("click", async () => {
        await fetch(`/api/etsy/approvals/${encodeURIComponent(ap.id)}`, { method: "DELETE" });
        showToast(`${ap.id} silindi.`);
        fetchState();
      });

      listEl.appendChild(card);
    });
  }

  function renderConstellation() {
    const svg = document.getElementById("cai-constellation-svg");
    const shell = document.getElementById("app-shell");
    if (shell) {
      shell.classList.toggle("cai-spatial-active", !state.activeVenture && state.hubMode === "graph");
    }

    const totalTasks = (state.tasks || []).length;
    const doneTasks = (state.tasks || []).filter((t) => t.status === "done").length;
    const donePct = totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0;
    const allAp = state.etsyApprovals || [];
    const avgQa = allAp.length ? Math.round(allAp.reduce((s, x) => s + Number(x.qa?.score || 0), 0) / allAp.length) : 100;
    const pendCnt = state.pendingApprovalsCount || 0;

    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = String(val); };
    setTxt("cai-kpi-pending", pendCnt);
    setTxt("cai-kpi-agents", (state.agents || []).length || 14);
    setTxt("cai-kpi-done", doneTasks);
    setTxt("cai-kpi-qa", avgQa);
    setTxt("cai-leg-qa", `${avgQa}%`);
    setTxt("cai-leg-done", `${donePct}%`);
    setTxt("cai-badge-approvals", pendCnt);

    if (!svg) return;

    const filter = state.caiFilter || "all";
    const nodes = [
      // Central Core (Gold)
      { id: "core", x: 590, y: 340, r: 30, type: "gold", group: "all", label: "Conii & Venture HQ", sub: "CEO Atlas · 14 Ajan", venture: null, view: null },

      // 3 Major Venture Orbs (Rose-Mauve)
      { id: "v-etsy", x: 385, y: 245, r: 21, type: "rose", group: "etsy", label: "Etsy POD Sistemi", sub: `${pendCnt} onay · 6 ajan`, venture: "etsy", view: "etsy" },
      { id: "v-conii", x: 830, y: 215, r: 19, type: "rose", group: "coniiwear", label: "Coniiwear", sub: "Reels · DM · Shopier", venture: "coniiwear", view: "coniiwear" },
      { id: "v-bist", x: 815, y: 465, r: 19, type: "rose", group: "bist", label: "Borsa (BIST)", sub: "Araştırma & Portföy", venture: "bist", view: "bist" },

      // Holding Strategy & Tech Cluster (Bottom-Left)
      { id: "v-hold", x: 405, y: 475, r: 17, type: "rose", group: "all", label: "Holding Çekirdek", sub: "CTO · CRO · CMO · COO", venture: "etsy", view: "board" },

      // Etsy POD 6 Specialist Agents
      { id: "a-arda", x: 255, y: 155, r: 13, type: "lavender", group: "etsy", label: "Arda · Hunter", sub: "Mağaza Avı", venture: "etsy", view: "etsy" },
      { id: "a-lina", x: 225, y: 270, r: 13, type: "lavender", group: "etsy", label: "Lina · Design", sub: "DTG & Mockup", venture: "etsy", view: "etsy-studio" },
      { id: "a-mert", x: 285, y: 98, r: 12, type: "teal", group: "etsy", label: "Mert · SEO", sub: "140 krk · 13 Etiket", venture: "etsy", view: "etsy-studio" },
      { id: "a-ece", x: 480, y: 108, r: 12, type: "teal", group: "etsy", label: "Ece · Ops", sub: "Printify & Kâr", venture: "etsy", view: "etsy-ops" },
      { id: "a-selim", x: 275, y: 365, r: 14, type: "amber", group: "etsy", label: "Selim · QA", sub: `${pendCnt} Onay Bekliyor`, venture: "etsy", view: "etsy-approvals", pulse: pendCnt > 0 },
      { id: "a-kerem", x: 525, y: 175, r: 13, type: "amber", group: "etsy", label: "Kerem · POD GM", sub: "Ölçek & Yönetim", venture: "etsy", view: "etsy-perf" },

      // Coniiwear Orbs
      { id: "a-defne", x: 965, y: 155, r: 13, type: "amber", group: "coniiwear", label: "Defne · CW GM", sub: "Marka Yönetimi", venture: "coniiwear", view: "coniiwear" },
      { id: "a-reels", x: 980, y: 265, r: 11, type: "lavender", group: "coniiwear", label: "Reels & Kanca", sub: "10 Kurgu Paketi", venture: "coniiwear", view: "coniiwear" },
      { id: "a-shopier", x: 755, y: 115, r: 11, type: "teal", group: "coniiwear", label: "DM & Shopier", sub: "Dönüşüm Akışı", venture: "coniiwear", view: "coniiwear" },

      // BIST Orbs
      { id: "a-yaman", x: 955, y: 425, r: 13, type: "amber", group: "bist", label: "Yaman · BIST GM", sub: "Bilanço & Disiplin", venture: "bist", view: "bist" },
      { id: "a-bist-res", x: 935, y: 530, r: 11, type: "lavender", group: "bist", label: "Sektör Analizi", sub: "YTD Araştırma", venture: "bist", view: "bist" },
      { id: "a-bist-port", x: 725, y: 555, r: 11, type: "teal", group: "bist", label: "Portföy Takip", sub: "Ağırlık & Risk", venture: "bist", view: "bist" },

      // Holding Sub-orbs
      { id: "a-kaan", x: 280, y: 515, r: 11, type: "teal", group: "all", label: "Kaan · CTO", sub: "Otomasyon & UI", venture: "etsy", view: "agents" },
      { id: "a-mira", x: 475, y: 565, r: 11, type: "lavender", group: "all", label: "Mira · CRO", sub: "Pazar & Rakip", venture: "etsy", view: "deliverables" },
    ];

    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
    const goldBeams = [
      ["core", "v-etsy"],
      ["core", "v-conii"],
      ["core", "v-bist"],
      ["core", "v-hold"],
    ];
    const tealLinks = [
      ["v-etsy", "a-arda"], ["v-etsy", "a-lina"], ["v-etsy", "a-mert"],
      ["v-etsy", "a-ece"], ["v-etsy", "a-selim"], ["v-etsy", "a-kerem"],
      ["core", "a-kerem"], ["a-arda", "a-mert"], ["a-lina", "a-selim"],
      ["v-conii", "a-defne"], ["v-conii", "a-reels"], ["v-conii", "a-shopier"],
      ["v-bist", "a-yaman"], ["v-bist", "a-bist-res"], ["v-bist", "a-bist-port"],
      ["v-hold", "a-kaan"], ["v-hold", "a-mira"], ["v-hold", "a-selim"],
    ];

    // Decorative ambient micro-nodes for cosmic telemetry depth
    const microStars = [
      [180, 115, "a-arda"], [165, 225, "a-lina"], [210, 345, "a-lina"],
      [215, 430, "a-selim"], [375, 75, "a-mert"], [525, 85, "a-ece"],
      [660, 120, "a-shopier"], [885, 95, "a-defne"], [1055, 195, "a-defne"],
      [1055, 315, "a-reels"], [1040, 480, "a-yaman"], [850, 585, "a-bist-res"],
      [645, 585, "a-bist-port"], [555, 595, "a-mira"], [225, 560, "a-kaan"],
    ];

    const gradMap = {
      gold: "url(#orbGold)",
      rose: "url(#orbRose)",
      lavender: "url(#orbLavender)",
      teal: "url(#orbTeal)",
      amber: "url(#orbAmber)",
    };

    const isDim = (grp) => filter !== "all" && grp !== "all" && grp !== filter;

    const beamSvg = goldBeams.map(([aId, bId], idx) => {
      const a = byId[aId], b = byId[bId];
      const dim = isDim(b.group) ? "0.18" : "0.95";
      return `
        <g opacity="${dim}" class="cai-beam-group">
          <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="url(#goldBeam${idx})" stroke-width="4.2" stroke-linecap="round" filter="url(#softGlow)" />
          <line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="rgba(247,220,161,0.72)" stroke-width="1" />
        </g>
      `;
    }).join("");

    const beamDefs = goldBeams.map(([aId, bId], idx) => {
      const a = byId[aId], b = byId[bId];
      return `
        <linearGradient id="goldBeam${idx}" gradientUnits="userSpaceOnUse" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}">
          <stop offset="0%" stop-color="#F7DCA1" stop-opacity="0.95" />
          <stop offset="55%" stop-color="#C8A162" stop-opacity="0.45" />
          <stop offset="100%" stop-color="#E2C185" stop-opacity="0.18" />
        </linearGradient>
      `;
    }).join("");

    const linkSvg = tealLinks.map(([aId, bId]) => {
      const a = byId[aId], b = byId[bId];
      const dim = isDim(a.group) || isDim(b.group) ? "0.12" : "0.52";
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="rgba(90,200,184,${dim})" stroke-width="1" />`;
    }).join("");

    const microSvg = microStars.map(([mx, my, parentId]) => {
      const p = byId[parentId];
      if (!p) return "";
      const dim = isDim(p.group) ? "0.08" : "0.35";
      return `
        <line x1="${p.x}" y1="${p.y}" x2="${mx}" y2="${my}" stroke="rgba(255,255,255,${dim})" stroke-width="0.65" />
        <circle cx="${mx}" cy="${my}" r="2.6" fill="url(#orbTeal)" opacity="${isDim(p.group) ? 0.2 : 0.85}" />
      `;
    }).join("");

    const nodesSvg = nodes.map((n) => {
      const dim = isDim(n.group) ? "0.24" : "1";
      const rings = n.type === "gold"
        ? `
          <circle cx="${n.x}" cy="${n.y}" r="${n.r + 12}" fill="none" stroke="rgba(226,193,133,0.45)" stroke-width="1" stroke-dasharray="3 4" class="cai-spin-slow" />
          <circle cx="${n.x}" cy="${n.y}" r="${n.r + 24}" fill="none" stroke="rgba(90,200,184,0.22)" stroke-width="0.9" stroke-dasharray="1 6" />
        `
        : (n.type === "rose"
          ? `<circle cx="${n.x}" cy="${n.y}" r="${n.r + 6}" fill="none" stroke="rgba(226,158,183,0.34)" stroke-width="1" stroke-dasharray="2 3" />`
          : (n.pulse
            ? `<circle cx="${n.x}" cy="${n.y}" r="${n.r + 8}" fill="none" stroke="#E2C185" stroke-width="1.4" class="cai-pulse-ring" />`
            : `<circle cx="${n.x}" cy="${n.y}" r="${n.r + 4}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="0.8" />`
          )
        );
      const labelOffset = n.r + 12;
      return `
        <g class="cai-node" data-node-id="${n.id}" data-venture="${n.venture || ""}" data-view="${n.view || ""}" data-label="${escapeHtml(n.label)}" data-sub="${escapeHtml(n.sub)}" opacity="${dim}" tabindex="0" role="button" aria-label="${escapeHtml(n.label)}">
          ${rings}
          <circle cx="${n.x}" cy="${n.y}" r="${n.r}" fill="${gradMap[n.type]}" class="cai-orb" />
          <ellipse cx="${n.x - n.r * 0.28}" cy="${n.y - n.r * 0.28}" rx="${n.r * 0.28}" ry="${n.r * 0.18}" fill="rgba(255,255,255,0.42)" transform="rotate(-28 ${n.x - n.r * 0.28} ${n.y - n.r * 0.28})" pointer-events="none" />
          <text x="${n.x + labelOffset}" y="${n.y - 1}" class="cai-node-label">${escapeHtml(n.label)}</text>
          <text x="${n.x + labelOffset}" y="${n.y + 13}" class="cai-node-sub">${escapeHtml(n.sub)}</text>
        </g>
      `;
    }).join("");

    svg.innerHTML = `
      <defs>
        <filter id="softGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <radialGradient id="orbGold" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#FFF3D6" />
          <stop offset="38%" stop-color="#E2C185" />
          <stop offset="78%" stop-color="#9E763B" />
          <stop offset="100%" stop-color="#3E2A10" />
        </radialGradient>
        <radialGradient id="orbRose" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#F2C0D4" />
          <stop offset="42%" stop-color="#B76A89" />
          <stop offset="82%" stop-color="#6B3048" />
          <stop offset="100%" stop-color="#2D111D" />
        </radialGradient>
        <radialGradient id="orbLavender" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#E3D4FF" />
          <stop offset="45%" stop-color="#9A7CE0" />
          <stop offset="85%" stop-color="#4D358A" />
          <stop offset="100%" stop-color="#1E133D" />
        </radialGradient>
        <radialGradient id="orbTeal" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#B5F7EC" />
          <stop offset="45%" stop-color="#49B6A8" />
          <stop offset="85%" stop-color="#1B5B57" />
          <stop offset="100%" stop-color="#0A2726" />
        </radialGradient>
        <radialGradient id="orbAmber" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#FCE4B4" />
          <stop offset="45%" stop-color="#D4A356" />
          <stop offset="85%" stop-color="#7B5520" />
          <stop offset="100%" stop-color="#30200A" />
        </radialGradient>
        ${beamDefs}
      </defs>
      <g class="cai-layer-micro">${microSvg}</g>
      <g class="cai-layer-links">${linkSvg}</g>
      <g class="cai-layer-beams">${beamSvg}</g>
      <g class="cai-layer-nodes">${nodesSvg}</g>
    `;

    svg.querySelectorAll(".cai-node").forEach((nodeEl) => {
      const go = () => {
        const v = nodeEl.dataset.venture;
        const vw = nodeEl.dataset.view;
        if (v) {
          enterVenture(v);
          if (vw) switchView(vw);
        } else {
          state.caiFilter = "all";
          renderConstellation();
        }
      };
      nodeEl.addEventListener("click", go);
      nodeEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          go();
        }
      });
    });
  }

  // ========================================================================
  // 7-DERS DANIŞMANLIK SİSTEMİ: Konsept Öneri Motoru + Watermelon Mocks + TR Kâr
  // ========================================================================
  async function loadConceptRecommendations() {
    const grid = document.getElementById("concept-cards-grid");
    const badge = document.getElementById("concept-count-badge");
    if (!grid) return;
    const ipMode = document.getElementById("cf-ip-mode")?.value || "zero_risk";
    const maxComp = document.getElementById("cf-max-comp")?.value || "10000";
    const minDaily = document.getElementById("cf-min-daily")?.value || "1.0";
    const style = document.getElementById("cf-style")?.value || "all";

    grid.innerHTML = `<div class="muted" style="padding:12px">Filtrelenmiş konsept önerileri hazırlanıyor...</div>`;
    try {
      const url = `/api/etsy/concepts/recommend?ipMode=${encodeURIComponent(ipMode)}&maxCompetition=${encodeURIComponent(maxComp)}&minDailySales=${encodeURIComponent(minDaily)}&style=${encodeURIComponent(style)}`;
      const res = await fetch(url);
      const data = await res.json();
      const items = data.concepts || [];
      if (badge) badge.textContent = `${items.length} Konsept Eşleşti`;
      if (!items.length) {
        grid.innerHTML = `<div class="muted" style="padding:14px">Bu filtre kombinasyonunda konsept bulunamadı. Max Rekabet veya Tarz filtresini biraz esnet.</div>`;
        return;
      }
      grid.innerHTML = items.map((c) => {
        const ipCls = c.ipRisk === "zero_risk" ? "chip-safe" : "chip-warn";
        const shopsHtml = (c.modelShops || []).map((s) => `<a class="mini-btn" href="https://www.etsy.com/shop/${encodeURIComponent(s)}" target="_blank" rel="noopener">🏪 ${escapeHtml(s)} ↗</a>`).join(" ");
        const kwRows = (c.keywords || []).map((k) => `
          <div class="concept-kw-row">
            <div class="concept-kw-main">
              <strong>${escapeHtml(k.kw)}</strong>
              <span class="muted">Rekabet: ~${Number(k.comp).toLocaleString("tr-TR")} · Hız: ${k.vel}/gün</span>
            </div>
            <div class="concept-kw-actions">
              <a class="mini-btn" href="${escapeHtml(k.etsySearchUrl)}" target="_blank" rel="noopener">Etsy Bestseller ↗</a>
              <a class="mini-btn" href="${escapeHtml(k.erankUrl)}" target="_blank" rel="noopener">eRank ↗</a>
              <button type="button" class="btn btn-primary btn-xs btn-concept-run" data-kw="${escapeHtml(k.kw)}" data-style="${escapeHtml(c.style)}">⚡ 6 Ajanla Üret</button>
            </div>
          </div>
        `).join("");
        return `
          <article class="concept-card">
            <div class="concept-card-head">
              <div>
                <div class="concept-card-badges">
                  <span class="score-pill">${c.fitScore}/100 Uyum</span>
                  <span class="${ipCls}">${escapeHtml(c.ipBadge)}</span>
                  <span class="chip-neutral">${escapeHtml(c.style)}</span>
                  <span class="chip-neutral">Kapak: ${escapeHtml(c.recommendedColor)}</span>
                </div>
                <h4>${escapeHtml(c.concept)}</h4>
                <p class="muted" style="margin:2px 0 0;font-size:12px">${escapeHtml(c.trLabel)} · Ort. Rekabet ~${Number(c.competition).toLocaleString("tr-TR")} · Tahmini ~${c.estDailySales} satış/gün</p>
              </div>
            </div>
            <p class="concept-why">${escapeHtml(c.whyItWins)}</p>
            <div class="concept-shops">
              <span class="muted" style="font-size:11.5px">Model Mağaza (eRank Shop Info):</span>
              ${shopsHtml}
            </div>
            <div class="concept-kw-list">${kwRows}</div>
          </article>
        `;
      }).join("");

      grid.querySelectorAll(".btn-concept-run").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const kw = btn.dataset.kw;
          const st = btn.dataset.style || "Vintage / Retro Distressed";
          btn.disabled = true;
          btn.textContent = "Üretiliyor...";
          try {
            const resp = await fetch("/api/etsy/pipeline/run", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ niche: kw, style: st, blank: "Comfort Colors 1717", priceUsd: 27.99 }),
            });
            const out = await resp.json();
            if (resp.ok && out.ok) {
              showToast(`✓ ${out.approval.id} üretildi (QA ${out.approval.qa.score}/100) → Onay Kuyruğuna alındı!`);
              await fetchState();
              switchView("etsy-approvals");
            } else {
              showToast(out.error || "Zincir üretim hatası.");
            }
          } catch {
            showToast("Bağlantı hatası.");
          } finally {
            btn.disabled = false;
            btn.textContent = "⚡ 6 Ajanla Üret";
          }
        });
      });
    } catch {
      grid.innerHTML = `<div class="muted" style="padding:12px">Öneriler yüklenemedi.</div>`;
    }
  }

  function bindConsultingSystems() {
    document.getElementById("btn-run-concept-filter")?.addEventListener("click", loadConceptRecommendations);
    ["cf-ip-mode", "cf-max-comp", "cf-min-daily", "cf-style"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", loadConceptRecommendations);
    });

    // Watermelon Mocks Studio sliders & generator
    const opEl = document.getElementById("wm-opacity");
    const colEl = document.getElementById("wm-collar");
    const scEl = document.getElementById("wm-scale");
    opEl?.addEventListener("input", () => {
      const v = document.getElementById("wm-opacity-val");
      if (v) v.textContent = `${opEl.value}%`;
    });
    colEl?.addEventListener("input", () => {
      const v = document.getElementById("wm-collar-val");
      if (v) v.textContent = `${colEl.value}%`;
    });
    scEl?.addEventListener("input", () => {
      const v = document.getElementById("wm-scale-val");
      if (v) v.textContent = `${scEl.value}%`;
    });

    document.getElementById("btn-generate-wm-pack")?.addEventListener("click", async () => {
      const fileInput = document.getElementById("wm-design-file");
      const statusEl = document.getElementById("wm-pack-status");
      const resEl = document.getElementById("wm-pack-result");
      const btn = document.getElementById("btn-generate-wm-pack");
      const aiPreviewImg = document.getElementById("ai-img-preview");

      let designBase64 = "";
      let designFile = "";
      if (fileInput?.files?.[0]) {
        designBase64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.onerror = () => reject(new Error("Dosya okunamadı"));
          reader.readAsDataURL(fileInput.files[0]);
        });
      } else if (aiPreviewImg?.src && aiPreviewImg.src.includes("/api/etsy/designs/")) {
        designFile = aiPreviewImg.src.split("/api/etsy/designs/").pop();
      } else {
        showToast("Önce bir PNG tasarım yükle veya yukarıdan AI görsel üret.");
        return;
      }

      btn.disabled = true;
      btn.textContent = "10 Görsel İşleniyor...";
      if (statusEl) statusEl.textContent = "Watermelon Mocks (15 renk) üzerinde yaka hizası + %88 opaklık uygulanıyor...";
      try {
        const payload = {
          designBase64,
          designFile,
          coverColor: document.getElementById("wm-cover-color")?.value || "Pepper",
          opacity: (parseFloat(opEl?.value || "88") || 88) / 100.0,
          collarOffsetPct: parseFloat(colEl?.value || "21.5") || 21.5,
          scalePct: parseFloat(scEl?.value || "34") || 34,
          autoRemoveBg: Boolean(document.getElementById("wm-remove-bg")?.checked),
          packName: document.getElementById("studio-niche")?.value?.trim() || "etsy_pack",
        };
        const resp = await fetch("/api/etsy/mockups/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) {
          if (statusEl) statusEl.textContent = data.error || "Mockup üretim hatası.";
          showToast(data.error || "Mockup üretilemedi.");
          return;
        }
        if (statusEl) {
          statusEl.innerHTML = `✓ <strong>${data.count} görsel hazır</strong> (${escapeHtml(data.packId)}) · <a class="btn btn-primary btn-xs" href="${escapeHtml(data.zipUrl)}" download>⬇ Tüm 10 Görseli ZIP İndir</a>`;
        }
        if (resEl) {
          resEl.classList.remove("hidden");
          resEl.innerHTML = (data.images || []).map((im) => `
            <a class="wm-thumb-card" href="${escapeHtml(im.url)}" target="_blank" rel="noopener">
              <img src="${escapeHtml(im.url)}" alt="${escapeHtml(im.label)}" loading="lazy" />
              <span>${im.slot}. ${escapeHtml(im.label)}</span>
            </a>
          `).join("");
        }
        showToast(`✓ 10 Görsellik Watermelon Mocks paketi hazır!`);
      } catch {
        if (statusEl) statusEl.textContent = "Bağlantı hatası oluştu.";
      } finally {
        btn.disabled = false;
        btn.textContent = "⚡ 10 Görsel Paketi Üret (ZIP)";
      }
    });

    // TR Pricing Calculator (Lesson 5 & 6)
    const runTrCalc = async () => {
      const box = document.getElementById("tr-pricing-output");
      if (!box) return;
      try {
        const resp = await fetch("/api/etsy/tr-pricing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            listPriceTl: parseFloat(document.getElementById("tr-list-tl")?.value || "1100"),
            discountPct: parseFloat(document.getElementById("tr-disc-pct")?.value || "25"),
            custShipTl: parseFloat(document.getElementById("tr-ship-tl")?.value || "200"),
            usdTl: parseFloat(document.getElementById("tr-usd-rate")?.value || "40.5"),
          }),
        });
        const d = await resp.json();
        if (!d.ok) return;
        const warnHtml = (d.warnings || []).length
          ? `<div class="tr-warn-box">${d.warnings.map((w) => `<div>⚠ ${escapeHtml(w)}</div>`).join("")}</div>`
          : `<div class="tr-ok-box">✓ ABD Kargo $${d.custShipUsd} (≤$6 güvenli) · Everywhere Else: ${d.everywhereElseRule.firstItemTl} TL + ${d.everywhereElseRule.additionalItemTl} TL</div>`;
        const tiersHtml = (d.sizeTiers || []).map((t) => `
          <tr>
            <td><strong>${escapeHtml(t.size)}</strong></td>
            <td>+$${t.extraCostUsd.toFixed(2)}</td>
            <td><strong>${t.listPriceTl} TL</strong></td>
            <td>${t.salePriceTl} TL</td>
          </tr>
        `).join("");
        const couponsHtml = (d.couponLadder || []).map((c) => `
          <span class="chip-neutral">${escapeHtml(c.name)} (%${c.pct}) → <strong>${c.netProfitTl} TL kâr</strong></span>
        `).join("");
        box.innerHTML = `
          <div class="score-preview-bar" style="margin-bottom:8px">
            <div><span class="muted">İndirimli Satış</span><strong>${d.salePriceTl} TL</strong></div>
            <div><span class="muted">TR Etsy Kesinti</span><strong>${d.etsyFeesTl} TL</strong></div>
            <div><span class="muted">Printify + Kargo</span><strong>${(d.prodTl + d.shipTl).toFixed(0)} TL</strong></div>
            <div><span class="muted">Net Kâr / Tişört</span><strong class="accent-green">${d.netProfitTl} TL ($${d.netProfitUsd})</strong></div>
            <span class="verdict-badge ${d.netProfitTl >= 180 ? "verdict-win" : "verdict-warn"}">%${d.marginPct}</span>
          </div>
          ${warnHtml}
          <table class="tr-tier-table">
            <thead><tr><th>Beden</th><th>Printify Farkı</th><th>Etsy Liste (2× Kuralı)</th><th>%${d.discountPct} İndirimli</th></tr></thead>
            <tbody>${tiersHtml}</tbody>
          </table>
          <div class="seed-chips" style="margin-top:8px">${couponsHtml}</div>
        `;
      } catch {
        // silent
      }
    };
    document.getElementById("btn-calc-tr-pricing")?.addEventListener("click", runTrCalc);
    ["tr-list-tl", "tr-disc-pct", "tr-ship-tl", "tr-usd-rate"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", runTrCalc);
    });
    runTrCalc();
    loadConceptRecommendations();
  }

  bindEvents();
  bindConsultingSystems();
  fetchState();

  // Live polling every 5s when no dialog is open
  setInterval(() => {
    const anyOpen = document.querySelector("dialog[open]");
    if (!anyOpen) fetchState();
  }, 5000);
})();
