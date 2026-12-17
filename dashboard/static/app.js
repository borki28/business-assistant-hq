(() => {
  const state = {
    profile: {},
    agents: [],
    tasks: [],
    activity: [],
    deliverables: [],
    activeView: "overview",
    boardFilter: "all",
    activeDocPath: null,
  };

  const VIEW_META = {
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
      renderAll();
    } catch (err) {
      console.error(err);
    }
  }

  function renderAll() {
    renderHeaderAndBadges();
    renderOverview();
    renderBoard();
    renderAgents();
    renderDeliverablesList();
    populateAssigneeSelect();
  }

  function renderHeaderAndBadges() {
    document.getElementById("company-name").textContent = state.profile.companyName || "BusinessASSITANT HQ";
    document.getElementById("company-tagline").textContent = state.profile.tagline || "Dijital Şirket OS";
    document.getElementById("badge-tasks").textContent = state.tasks.length;
    document.getElementById("badge-agents").textContent = state.agents.length;
    document.getElementById("badge-deliverables").textContent = state.deliverables.length + 1; // + decisions.md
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
    const filters = [{ id: "all", label: "Tümü" }, ...state.agents.map((a) => ({ id: a.id, label: `${a.handle} ${a.name}` }))];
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
      ? state.tasks
      : state.tasks.filter((t) => t.assignee === state.boardFilter);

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
    const grid = document.getElementById("agents-grid");
    grid.innerHTML = "";
    state.agents.forEach((ag) => {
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
  }

  function renderDeliverablesList() {
    const container = document.getElementById("deliverables-list");
    container.innerHTML = "";

    const allDocs = [
      {
        name: "Stratejik Kararlar Günlüğü (decisions.md)",
        path: "company/memory/decisions.md",
        department: "hafıza",
        updatedAt: state.profile.updatedAt || "",
      },
      ...state.deliverables,
    ];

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

    if (!state.activeDocPath && allDocs.length > 0) {
      loadDeliverable(allDocs[allDocs.length > 1 ? 1 : 0].path);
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
    state.agents.forEach((a) => {
      const opt = document.createElement("option");
      opt.value = a.id;
      opt.textContent = `${a.badge} — ${a.name} (${a.department})`;
      sel.appendChild(opt);
    });
    if (current) sel.value = current;
  }

  function openTaskDialog(task = null) {
    const dlg = document.getElementById("task-dialog");
    const delBtn = document.getElementById("btn-delete-task");
    document.getElementById("task-dialog-title").textContent = task ? `Görevi Düzenle (${task.id})` : "Yeni Görev";
    document.getElementById("task-id").value = task ? task.id : "";
    document.getElementById("task-title").value = task ? task.title : "";
    document.getElementById("task-desc").value = task ? task.description || "" : "";
    document.getElementById("task-assignee").value = task ? task.assignee : "ceo";
    document.getElementById("task-status").value = task ? task.status : "todo";
    document.getElementById("task-priority").value = task ? task.priority || "medium" : "medium";
    document.getElementById("task-tags").value = task ? (task.tags || []).join(", ") : "";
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
    document.querySelectorAll(".nav-item").forEach((btn) => {
      const active = btn.dataset.view === view;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".view").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `view-${view}`);
    });
    const [title, subtitle] = VIEW_META[view] || VIEW_META.overview;
    document.getElementById("view-title").textContent = title;
    document.getElementById("view-subtitle").textContent = subtitle;
  }

  function bindEvents() {
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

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

    setupDragAndDrop();
  }

  bindEvents();
  fetchState();

  // Live polling every 5s when no dialog is open
  setInterval(() => {
    const anyOpen = document.querySelector("dialog[open]");
    if (!anyOpen) fetchState();
  }, 5000);
})();
