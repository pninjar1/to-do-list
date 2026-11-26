"use strict";
(() => {
  const KEY = "taskflow.tasks.v1";
  const $ = (id) => document.getElementById(id);
  const el = {
    clock: $("clock"), today: $("today"), greeting: $("greeting"), welcome: $("welcome"), summary: $("summary"),
    list: $("taskList"), empty: $("empty"), emptyMsg: $("emptyMsg"), count: $("count"),
    sTotal: $("sTotal"), sToday: $("sToday"), sDone: $("sDone"), sOver: $("sOver"),
    ring: $("ringFill"), pct: $("pct"), pMsg: $("pMsg"), week: $("week"),
    panel: $("panel"), form: $("form"), panelTitle: $("panelTitle"),
    id: $("taskId"), title: $("title"), date: $("date"), time: $("time"), desc: $("desc"),
    titleErr: $("titleErr"), dtErr: $("dtErr"),
    confirm: $("confirm"), cText: $("cText"), toast: $("toast")
  };
  const CIRC = 2 * Math.PI * 52;
  const ICON = {
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    clock: '<svg viewBox="0 0 24 24" style="width:1em;height:1em"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  };

  let tasks = load();
  let filter = "all";
  let pendingDelete = null;
  let justAdded = null;
  let toastTimer;

  /* ---------- Storage ---------- */
  function load() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(data) ? data : [];
    } catch { return []; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(tasks)); }
    catch { toast("Storage is full or blocked. Changes won't be kept."); }
  }

  /* ---------- Date helpers (all local time) ---------- */
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const stamp = (t) => { // real timestamp for sorting, never string order
    const [y, m, d] = t.date.split("-").map(Number);
    const [h, mi] = t.time.split(":").map(Number);
    return new Date(y, m - 1, d, h, mi).getTime();
  };
  const dayOffset = (dateStr) => {
    const [y, m, d] = dateStr.split("-").map(Number);
    const a = new Date(y, m - 1, d), n = new Date();
    return Math.round((a - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5);
  };
  const fmtTime = (t) => new Date(2000, 0, 1, ...t.time.split(":").map(Number))
    .toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const fmtDate = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  };
  const sorted = () => [...tasks].sort((a, b) => stamp(a) - stamp(b) || a.created - b.created);
  const isOverdue = (t) => !t.done && stamp(t) < Date.now();
  const when = (t) => {
    const o = dayOffset(t.date);
    return o === 0 ? "today" : o === 1 ? "tomorrow" : o === -1 ? "yesterday" : o > 1 ? "future" : "past";
  };

  /* ---------- Clock & greeting ---------- */
  function tick() {
    const n = new Date();
    el.clock.textContent = n.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    el.clock.dateTime = `${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`;
    el.today.textContent = n.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const h = n.getHours();
    el.greeting.textContent = h < 12 ? "Good morning," : h < 18 ? "Good afternoon," : "Good evening,";
    if (n.getSeconds() === 0) render(); // keeps overdue state fresh
  }

  /* ---------- Render ---------- */
  function visible() {
    return sorted().filter((t) => {
      switch (filter) {
        case "today": return dayOffset(t.date) === 0;
        case "upcoming": return !t.done && !isOverdue(t);
        case "overdue": return isOverdue(t);
        case "done": return t.done;
        default: return true;
      }
    });
  }
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function card(t) {
    const over = isOverdue(t), w = when(t);
    const label = over ? "Overdue" : w === "today" ? "Today" : w === "tomorrow" ? "Tomorrow" : w === "future" ? "Upcoming" : "";
    const cls = over ? "late" : w === "today" ? "today" : w === "tomorrow" ? "tomorrow" : "";
    return `<li class="glass task ${t.prio}${over ? " overdue" : ""}${t.done ? " done" : ""}${t.id === justAdded ? " enter" : ""}" data-id="${t.id}">
      <input class="check" type="checkbox" ${t.done ? "checked" : ""} aria-label="Mark ${esc(t.title)} as completed">
      <div class="body">
        <h3>${esc(t.title)}</h3>
        ${t.desc ? `<p>${esc(t.desc)}</p>` : ""}
        <div class="meta">
          <span class="tag">${ICON.clock} ${fmtTime(t)}</span>
          <span class="tag">${fmtDate(t.date)}</span>
          ${label && !t.done ? `<span class="tag ${cls}">${label}</span>` : ""}
          ${t.done ? `<span class="tag today">Completed</span>` : ""}
          <span class="tag pr">${t.prio[0].toUpperCase() + t.prio.slice(1)}</span>
        </div>
      </div>
      <div class="tools">
        <button class="icon" data-act="edit" aria-label="Edit ${esc(t.title)}">${ICON.edit}</button>
        <button class="icon del" data-act="del" aria-label="Delete ${esc(t.title)}">${ICON.del}</button>
      </div>
    </li>`;
  }

  function render() {
    const list = visible();
    let html = "", last = "";
    list.forEach((t) => {
      const g = fmtDate(t.date);
      if (g !== last) {
        const o = dayOffset(t.date);
        html += `<li class="group">${o === 0 ? "Today · " : o === 1 ? "Tomorrow · " : ""}${g}</li>`;
        last = g;
      }
      html += card(t);
    });
    el.list.innerHTML = html;
    el.empty.hidden = list.length > 0;
    el.emptyMsg.textContent = tasks.length === 0
      ? "Nothing scheduled yet. Tap + to add an activity."
      : "No activities match this filter.";
    el.count.textContent = `${list.length} ${list.length === 1 ? "item" : "items"}`;
    justAdded = null;
    stats();
  }

  function stats() {
    const total = tasks.length, done = tasks.filter((t) => t.done).length;
    const todayList = tasks.filter((t) => dayOffset(t.date) === 0);
    const todayDone = todayList.filter((t) => t.done).length;
    const over = tasks.filter(isOverdue).length;
    el.sTotal.textContent = total; el.sToday.textContent = todayList.length;
    el.sDone.textContent = done; el.sOver.textContent = over;

    const p = todayList.length ? Math.round((todayDone / todayList.length) * 100) : total ? Math.round((done / total) * 100) : 0;
    el.pct.textContent = p + "%";
    el.ring.style.strokeDashoffset = CIRC * (1 - p / 100);

    const left = todayList.length - todayDone;
    el.pMsg.textContent = !total ? "Add your first activity to get started."
      : todayList.length === 0 ? "Nothing planned for today. Add something to stay on track."
      : left === 0 ? "Everything for today is done. Well played."
      : `${todayDone} of ${todayList.length} done today. ${left} to go${over ? `, and ${over} overdue` : ""}.`;
    el.summary.textContent = over ? `${over} overdue ${over === 1 ? "activity needs" : "activities need"} attention`
      : left > 0 ? `${left} ${left === 1 ? "activity" : "activities"} left today`
      : "You're all clear for today";

    // Next 7 days strip
    let w = "";
    for (let i = 0; i < 7; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      const day = tasks.filter((t) => t.date === ymd(d));
      const dn = day.filter((t) => t.done).length;
      const h = day.length ? Math.max(12, (dn / day.length) * 100) : 0;
      w += `<div class="day${i === 0 ? " now" : ""}" title="${day.length} planned, ${dn} done">
        <span>${i === 0 ? "Today" : d.toLocaleDateString("en-GB", { weekday: "short" })}</span>
        <span class="bar"><i style="height:${h}%"></i></span><b>${day.length}</b></div>`;
    }
    el.week.innerHTML = w;
  }

  /* ---------- Panel ---------- */
  function openPanel(task) {
    el.form.reset();
    el.titleErr.hidden = el.dtErr.hidden = true;
    if (task) {
      el.panelTitle.textContent = "Edit activity";
      el.id.value = task.id; el.title.value = task.title; el.date.value = task.date;
      el.time.value = task.time; el.desc.value = task.desc || "";
      el.form.prio.value = task.prio;
    } else {
      el.panelTitle.textContent = "New activity";
      el.id.value = "";
      const n = new Date(); n.setHours(n.getHours() + 1, 0, 0, 0);
      el.date.value = ymd(n); el.time.value = `${pad(n.getHours())}:00`;
      el.form.prio.value = "medium";
    }
    el.panel.showModal();
    el.title.focus();
  }
  const closePanel = () => el.panel.close();

  el.form.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = el.title.value.trim();
    el.titleErr.hidden = !!title;
    el.dtErr.hidden = !!(el.date.value && el.time.value);
    if (!title || !el.date.value || !el.time.value) return;
    const data = { title, date: el.date.value, time: el.time.value, desc: el.desc.value.trim(), prio: el.form.prio.value };
    if (el.id.value) {
      Object.assign(tasks.find((t) => t.id === el.id.value), data);
      toast("Activity updated");
    } else {
      const t = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()), done: false, created: Date.now(), ...data };
      tasks.push(t); justAdded = t.id;
      toast("Activity added");
    }
    save(); closePanel(); render();
  });

  /* ---------- Events ---------- */
  $("fab").addEventListener("click", () => openPanel());
  $("cancel").addEventListener("click", closePanel);
  el.panel.addEventListener("click", (e) => { if (e.target === el.panel) closePanel(); });
  el.confirm.addEventListener("click", (e) => { if (e.target === el.confirm) el.confirm.close(); });

  el.list.addEventListener("click", (e) => {
    const li = e.target.closest(".task"); if (!li) return;
    const t = tasks.find((x) => x.id === li.dataset.id); if (!t) return;
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "edit") openPanel(t);
    if (act === "del") {
      pendingDelete = t.id;
      el.cText.textContent = `“${t.title}” will be removed permanently.`;
      el.confirm.showModal();
    }
  });
  el.list.addEventListener("change", (e) => {
    if (!e.target.classList.contains("check")) return;
    const t = tasks.find((x) => x.id === e.target.closest(".task").dataset.id);
    t.done = e.target.checked; save(); render();
    if (t.done) toast("Nice work. Marked as completed");
  });

  $("cNo").addEventListener("click", () => el.confirm.close());
  $("cYes").addEventListener("click", () => {
    tasks = tasks.filter((t) => t.id !== pendingDelete);
    pendingDelete = null; save(); el.confirm.close(); render(); toast("Activity deleted");
  });

  document.querySelector(".dock").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    filter = b.dataset.f;
    document.querySelectorAll(".dock button").forEach((x) => x.classList.toggle("on", x === b));
    render();
  });

  function toast(msg) {
    el.toast.textContent = msg; el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove("show"), 2200);
  }

  /* ---------- Init ---------- */
  tick(); render();
  setInterval(tick, 1000);
})();