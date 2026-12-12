(function(){
  var KEY = "kaj-v6";
  var MOT_KEY = "kaj-mot-seen";
  var THEME_KEY = "kaj-theme";

  var st = { daily: [], tasks: [], important: [], notes: [], habitLog: {} };
  var view = "five";
  var quickTag = "";
  var filterText = "";
  var openDoneDates = {}; // Tracks expanded dates in Done History
  var openDoneMonths = {}; // Tracks expanded months in Done History
  var confirmClear = false;
  var activeSubTaskId = null;

  var DN = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  var MN = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

  function $(id){ return document.getElementById(id); }
  function pad(n){ return String(n).padStart(2, "0"); }
  function iso(d){ return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function today(){ return iso(new Date()); }
  function pd(s){ var a = s.split("-"); return new Date(+a[0], +a[1] - 1, +a[2]); }
  function addD(s, n){ var d = pd(s); d.setDate(d.getDate() + n); return iso(d); }
  function lab(s){
    var t = today();
    if(s === t) return "Today";
    if(s === addD(t, 1)) return "Tomorrow";
    if(s === addD(t, -1)) return "Yesterday";
    var d = pd(s);
    return DN[d.getDay()] + ", " + d.getDate() + " " + MN[d.getMonth()] + " " + d.getFullYear();
  }
  function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function el(t, c, x){
    var e = document.createElement(t);
    if(c) e.className = c;
    if(x != null) e.textContent = x;
    return e;
  }
  function btn(c, x, l, fn){
    var b = el("button", c, x);
    b.type = "button";
    b.title = l;
    b.setAttribute("aria-label", l);
    b.onclick = fn;
    return b;
  }
  function save(){
    try {
      var payload = JSON.stringify(st);
      localStorage.setItem(KEY, payload);
      // A second local snapshot provides a recovery path if the main key is damaged.
      localStorage.setItem("kaj-auto-backup-v1", payload);
    } catch(e){ say("Storage is full or unavailable. Export a backup.", true); }
  }
  function say(t, err){
    var m = $("msg");
    m.textContent = t || "";
    m.className = err ? "err" : "";
    if(t){
      clearTimeout(say._t);
      say._t = setTimeout(function(){ m.textContent = ""; }, 3200);
    }
  }

  var selDate = today();
  var winStart = today();
  var monthRef = today().slice(0, 8) + "01";

  /* Load & Migrate */
  try {
    var s = localStorage.getItem(KEY) || localStorage.getItem("kaj-v5") || localStorage.getItem("kaj-v4");
    if(s){
      st = JSON.parse(s) || st;
    } else {
      var o = localStorage.getItem("kaj-v3");
      if(o){
        var p0 = JSON.parse(o) || {};
        st.daily = p0.daily || [];
        st.tasks = (p0.imp || []).map(function(t){
          t.date = t.due || today();
          t.doneAt = t.done ? today() : "";
          return t;
        });
      }
    }
  } catch(e){}
  st.daily = Array.isArray(st.daily) ? st.daily : [];
  st.tasks = Array.isArray(st.tasks) ? st.tasks : [];
  st.important = Array.isArray(st.important) ? st.important : [];
  st.notes = Array.isArray(st.notes) ? st.notes : [];
  st.habitLog = st.habitLog && typeof st.habitLog === "object" ? st.habitLog : {};
  // Recover from the last saved snapshot only when the primary record is absent or invalid.
  if(!st.tasks.length && !st.daily.length && !st.notes.length){
    try {
      var recovery = JSON.parse(localStorage.getItem("kaj-auto-backup-v1") || "null");
      if(recovery && (Array.isArray(recovery.tasks) || Array.isArray(recovery.daily))){
        st.tasks = recovery.tasks || []; st.daily = recovery.daily || [];
        st.notes = recovery.notes || []; st.important = recovery.important || []; st.habitLog = recovery.habitLog || {};
      }
    } catch(e){}
  }

  /* Date-based archive: keep overdue work in history without falsely marking it complete. */
  function archiveOverdueTasks(){
    var changed = false;
    st.tasks.forEach(function(t){
      if(!t.done && !t.archived && /^\d{4}-\d{2}-\d{2}$/.test(t.date || "") && t.date < today()){
        t.archived = true;
        t.archivedAt = today();
        changed = true;
      }
    });
    if(changed) save();
  }
  archiveOverdueTasks();
  /* If Kaj stays open overnight, archive yesterday's unfinished tasks at midnight too. */
  function scheduleDayRollover(){
    var now = new Date();
    var nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    setTimeout(function(){
      archiveOverdueTasks();
      render();
      scheduleDayRollover();
    }, Math.max(1000, nextDay.getTime() - now.getTime()));
  }

  /* Theme */
  function applyTheme(th){
    if(th === "dark" || th === "light") document.documentElement.setAttribute("data-theme", th);
    $("themebtn").textContent = (th === "dark") ? "☀️" : "🌙";
  }
  try {
    var savedTh = localStorage.getItem(THEME_KEY);
    if(savedTh) applyTheme(savedTh);
  } catch(e){}
  $("themebtn").onclick = function(){
    var cur = document.documentElement.getAttribute("data-theme");
    var next = (cur === "dark") ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch(e){}
  };

  /* Cute First-Time Daily Motivation Modal */
  var QUOTES = [
    { e:"🌱", q:"Small steps every day build big success.", s:"Start with just one tiny task right now." },
    { e:"☀️", q:"A fresh day means a fresh chance to win.", s:"Finish one task and keep the clean momentum." },
    { e:"🚀", q:"You don't need perfection—just begin!", s:"Action creates clarity and energy." },
    { e:"☕", q:"Clear view, zero clutter—today is yours!", s:"Pick your top priority and knock it out." },
    { e:"🌟", q:"You are far more capable than you think.", s:"Stay focused on what matters today." },
    { e:"🐢", q:"Slow progress is still real progress.", s:"1% better every day compounds fast." },
    { e:"🎯", q:"Focus on progress, not perfection.", s:"Completed tasks move straight to the Done page." },
    { e:"🌈", q:"Handle the hard one first, enjoy the rest!", s:"Keep your daily board clean and light." }
  ];
  var qOffset = 0;

  function showMotivation(force){
    var td = today();
    try {
      if(!force && localStorage.getItem(MOT_KEY) === td) return;
      localStorage.setItem(MOT_KEY, td);
    } catch(e){}

    var hr = new Date().getHours();
    var greet = hr < 12 ? "Good Morning 🌤️" : hr < 17 ? "Good Afternoon ☀️" : hr < 21 ? "Good Evening 🌆" : "Good Night 🌙";
    var idx = (pd(td).getDate() + pd(td).getMonth() * 3 + qOffset) % QUOTES.length;
    var item = QUOTES[idx];
    var pendT = st.tasks.filter(function(t){ return !t.done && !t.archived && t.date <= td; }).length;
    var pendD = st.daily.filter(function(t){ return t.last !== td; }).length;

    $("mEmoji").textContent = item.e;
    $("mGreet").textContent = greet;
    $("mQuote").textContent = "“" + item.q + "”";
    $("mSub").textContent = item.s;
    $("mPill").textContent = (pendT + pendD) > 0
      ? "Active now: " + pendT + " tasks · " + pendD + " routines"
      : "Board is spotless! Ready for a new goal 🎉";
    $("motModal").hidden = false;
  }

  $("mClose").onclick = function(){ $("motModal").hidden = true; };
  $("mNewQuote").onclick = function(){ qOffset++; showMotivation(true); };
  $("motModal").onclick = function(e){ if(e.target === $("motModal")) $("motModal").hidden = true; };
  $("sparkbtn").onclick = function(){ qOffset++; showMotivation(true); };

  /* Focus Timer */
  var timerSecs = 25 * 60, timerInt = null;
  function updateTimerDisp(){
    $("timerDisp").textContent = pad(Math.floor(timerSecs / 60)) + ":" + pad(timerSecs % 60);
  }
  function openFocusFor(title){
    $("timerTaskLabel").textContent = title ? "Focusing: " + title : "Pick a task or start a sprint!";
    $("focusModal").hidden = false;
  }
  $("focusbtn").onclick = function(){ openFocusFor(""); };
  $("tClose").onclick = function(){ $("focusModal").hidden = true; };
  $("focusModal").onclick = function(e){ if(e.target === $("focusModal")) $("focusModal").hidden = true; };
  document.querySelectorAll("#timerPresets .cbtn").forEach(function(b){
    b.onclick = function(){
      clearInterval(timerInt); timerInt = null; $("tStart").textContent = "▶ Start";
      document.querySelectorAll("#timerPresets .cbtn").forEach(function(x){ x.classList.remove("on"); });
      b.classList.add("on");
      timerSecs = parseInt(b.dataset.m, 10) * 60;
      updateTimerDisp();
    };
  });
  $("tStart").onclick = function(){
    if(timerInt){
      clearInterval(timerInt); timerInt = null; $("tStart").textContent = "▶ Resume";
    } else {
      $("tStart").textContent = "⏸ Pause";
      timerInt = setInterval(function(){
        if(timerSecs > 0){ timerSecs--; updateTimerDisp(); }
        else {
          clearInterval(timerInt); timerInt = null; $("tStart").textContent = "▶ Start";
          say("🎉 Sprint finished!"); $("focusModal").hidden = true;
        }
      }, 1000);
    }
  };
  $("tReset").onclick = function(){
    clearInterval(timerInt); timerInt = null; $("tStart").textContent = "▶ Start";
    var m = document.querySelector("#timerPresets .cbtn.on");
    timerSecs = (m ? parseInt(m.dataset.m, 10) : 25) * 60;
    updateTimerDisp();
  };

  /* Stats */
  $("statsbtn").onclick = function(){
    var doneCnt = st.tasks.filter(function(t){ return t.done; }).length;
    var activeCnt = st.tasks.filter(function(t){ return !t.done && !t.archived; }).length;
    var streak = st.daily.reduce(function(mx, d){ return Math.max(mx, d.streak || 0); }, 0);
    var mins = st.tasks.filter(function(t){ return t.done && t.mins; }).reduce(function(s, t){ return s + t.mins; }, 0);
    var grid = $("statGrid"); grid.innerHTML = "";
    [
      { n: doneCnt, l: "Completed" },
      { n: activeCnt, l: "Active Left" },
      { n: streak + "d", l: "Top Streak" },
      { n: (Math.round(mins / 60 * 10) / 10) + "h", l: "Logged Time" }
    ].forEach(function(item){
      var box = el("div", "stat-box");
      box.append(el("div", "stat-num", String(item.n)), el("div", "stat-lbl", item.l));
      grid.appendChild(box);
    });
    $("statsModal").hidden = false;
  };
  $("sClose").onclick = function(){ $("statsModal").hidden = true; };
  $("statsModal").onclick = function(e){ if(e.target === $("statsModal")) $("statsModal").hidden = true; };

  /* Backup */
  $("backupbtn").onclick = function(){ $("backupModal").hidden = false; };
  $("bClose").onclick = function(){ $("backupModal").hidden = true; };
  $("backupModal").onclick = function(e){ if(e.target === $("backupModal")) $("backupModal").hidden = true; };
  $("exportBtn").onclick = function(){
    var blob = new Blob([JSON.stringify(st, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "kaj-backup-" + today() + ".json";
    a.click();
    say("✅ Exported JSON backup");
  };
  $("importInp").onchange = function(e){
    var f = e.target.files[0]; if(!f) return;
    var r = new FileReader();
    r.onload = function(ev){
      try {
        var p = JSON.parse(ev.target.result);
        if(p && Array.isArray(p.tasks) && (!p.daily || Array.isArray(p.daily)) && (!p.notes || Array.isArray(p.notes))){
          st = { daily: p.daily || [], tasks: p.tasks || [], important: p.important || [], notes: p.notes || [], habitLog: p.habitLog && typeof p.habitLog === "object" ? p.habitLog : {} };
          save(); render(); $("backupModal").hidden = true;
          say("✅ Imported backup");
        } else say("Invalid file", true);
      } catch(err){ say("Read error", true); }
    };
    r.readAsText(f);
  };

  /* Quick Bar */
  $("qToday").onclick = function(){
    winStart = today(); selDate = today(); monthRef = today().slice(0, 8) + "01";
    if(view === "done" || view === "important") view = "five";
    render(); say("📍 Today");
  };
  $("qSearch").onclick = function(){
    var fb = $("filterBar"); fb.hidden = !fb.hidden;
    if(!fb.hidden) $("searchInp").focus();
    else { filterText = ""; $("searchInp").value = ""; render(); }
  };
  $("qLate").onclick = function(){ view = "done"; render(); };
  $("qAdd").onclick = function(){
    if(view !== "five" && view !== "month") view = "five";
    render();
    $("addbox").hidden = false;
    $("addbox").scrollIntoView({ behavior: "smooth", block: "center" });
    $("tin").focus();
  };

  $("searchInp").oninput = function(e){ filterText = e.target.value.trim().toLowerCase(); render(); };
  $("clearFilter").onclick = function(){
    filterText = ""; $("searchInp").value = "";
    $("filterBar").hidden = true; render();
  };

  /* Task Helpers */
  var RANK = { high: 0, mid: 1, low: 2 };
  function orderActive(a, b){ return (a.createdAt || a.id || "").localeCompare(b.createdAt || b.id || ""); }
  function clean(o, defDate){
    o = o || {};
    var title = String(o.title || "").trim().slice(0, 200);
    if(!title) return null;
    var mins = parseInt(o.mins, 10);
    if(!(mins > 0 && mins < 1440)) mins = 0;
    return {
      id: uid(),
      title: title,
      prio: "mid",
      createdAt: new Date().toISOString(),
      date: /^\d{4}-\d{2}-\d{2}$/.test(o.date || "") ? o.date : defDate,
      mins: mins,
      tag: String(o.tag || quickTag || "").trim().replace(/^#/, "").slice(0, 20),
      done: false,
      doneAt: "",
      subs: []
    };
  }
  function move(t, n){ t.date = addD(t.date, n); save(); render(); }
  function passesFilter(t){
    if(filterText){
      var hay = (t.title + " " + (t.tag ? "#" + t.tag : "")).toLowerCase();
      if(hay.indexOf(filterText) === -1) return false;
    }
    return true;
  }

  /* Active Task Card */
  function activeTaskLi(t, showDate){
    var li = el("li", "it");
    var top = el("div", "top");
    var cb = el("input");
    cb.type = "checkbox"; cb.checked = false;
    cb.setAttribute("aria-label", "Complete and move to Done");
    cb.onchange = function(){
      t.done = true;
      t.doneAt = today();
      openDoneDates[t.doneAt] = true;
      save(); render();
      say("✓ Moved to Done History");
    };

    var box = el("div", "t");
    box.appendChild(el("span", "", t.title));
    var bits = [];
    if(showDate) bits.push(lab(t.date));
    if(t.mins) bits.push("~" + t.mins + "m");
    if(t.tag) bits.push("#" + t.tag);
    if(bits.length) box.appendChild(el("span", "meta", bits.join(" · ")));
    top.append(cb, box); li.appendChild(top);

    var a = el("div", "acts");
    a.appendChild(btn("ib", "⏮", "Prev day", function(){ move(t, -1); }));
    a.appendChild(btn("ib", "⏭", "Next day", function(){ move(t, 1); }));
    if(t.date !== today()) a.appendChild(btn("ib", "📍", "Today", function(){ t.date = today(); save(); render(); }));
    a.appendChild(btn("ib", "🍅", "Focus", function(){ openFocusFor(t.title); }));
    a.appendChild(btn("ib", "➕Step", "Step", function(){
      activeSubTaskId = (activeSubTaskId === t.id) ? null : t.id;
      render();
    }));
    a.appendChild(btn("ib del", "✕", "Delete", function(){
      st.tasks = st.tasks.filter(function(x){ return x !== t; });
      save(); render();
    }));
    li.appendChild(a);

    if(activeSubTaskId === t.id){
      var sf = el("form", "sub-add");
      var sinp = el("input"); sinp.type = "text"; sinp.placeholder = "Add sub-step..."; sinp.maxLength = 120;
      var sbtn = btn("btn sm p", "Add", "Save", null); sbtn.type = "submit";
      sf.append(sinp, sbtn);
      sf.onsubmit = function(e){
        e.preventDefault();
        var val = sinp.value.trim(); if(!val) return;
        t.subs = t.subs || []; t.subs.push({ t: val, done: false });
        save(); render();
      };
      li.appendChild(sf);
      setTimeout(function(){ sinp.focus(); }, 20);
    }

    if(t.subs && t.subs.length){
      var sl = el("ul", "subs");
      t.subs.forEach(function(sb){
        var l = el("li"), lab2 = el("label"), c = el("input"), sp = el("span", sb.done ? "d" : "", sb.t);
        c.type = "checkbox"; c.checked = sb.done;
        c.onchange = function(){
          sb.done = c.checked;
          if(t.subs.every(function(x){ return x.done; })){
            t.done = true; t.doneAt = today();
            openDoneDates[t.doneAt] = true;
            say("✓ All steps done — moved to Done History!");
          }
          save(); render();
        };
        lab2.append(c, sp); l.appendChild(lab2); sl.appendChild(l);
      });
      li.appendChild(sl);
    }
    return li;
  }

  function activeListOf(items, showDate, emptyMsg){
    var filtered = items.filter(function(t){ return !t.important && !t.done && !t.archived && passesFilter(t); });
    if(!filtered.length) return el("div", "empty", emptyMsg || "No active tasks.");
    var ul = el("ul");
    filtered.forEach(function(t){ ul.appendChild(activeTaskLi(t, showDate)); });
    return ul;
  }

  function dayCard(d){
    var activeItems = st.tasks.filter(function(t){ return t.date === d && !t.important && !t.done && !t.archived; }).sort(orderActive);
    var c = el("section", d === today() ? "today" : "");
    var h = el("div", "sh"), l = el("div");
    l.append(el("h2", "", lab(d)), el("span", "cnt", d === today() || lab(d).indexOf(" ") < 0 ? d : ""));
    var r = el("div");
    r.append(
      el("span", "cnt", activeItems.length + " active"),
      btn("btn sm p", "＋ Add", "Add task", function(){
        selDate = d; render();
        $("addbox").hidden = false;
        $("addbox").scrollIntoView({ behavior: "smooth", block: "center" });
        $("tin").focus();
      })
    );
    h.append(l, r);
    c.append(h, activeListOf(activeItems, false, "Clean day — no active tasks."));
    return c;
  }

  /* Daily Routines */
  function rDaily(v){
    var td = today(), yd = addD(td, -1);
    var c = el("section"), h = el("div", "sh");
    var n = st.daily.filter(function(t){ return t.last === td; }).length;
    h.append(el("h2", "", "🔁 Daily Routines"), el("span", "cnt", st.daily.length ? n + "/" + st.daily.length + " done today" : ""));
    var bar = el("div", "bar"), fill = el("i");
    fill.style.width = (st.daily.length ? Math.round(n / st.daily.length * 100) : 0) + "%";
    bar.appendChild(fill);

    var ul = el("ul");
    if(!st.daily.length){
      ul.appendChild(el("li", "empty", "Add habits like Exercise, Prayer, Reading. Resets automatically each new day."));
    }
    st.daily.forEach(function(t, i){
      var done = t.last === td;
      var li = el("li", "it dl");
      var top = el("div", "top"), cb = el("input");
      cb.type = "checkbox"; cb.checked = done;
      cb.onchange = function(){
        st.habitLog = st.habitLog || {};
        st.habitLog[td] = st.habitLog[td] || [];
        if(cb.checked){
          if(st.habitLog[td].indexOf(t.id) === -1) st.habitLog[td].push(t.id);
          t.prev = { streak: t.streak || 0, last: t.last || "" };
          t.streak = (t.last === yd) ? (t.streak || 0) + 1 : 1;
          t.last = td;
        } else if(t.prev){
          st.habitLog[td] = st.habitLog[td].filter(function(id){ return id !== t.id; });
          t.streak = t.prev.streak; t.last = t.prev.last; t.prev = null;
        } else {
          st.habitLog[td] = st.habitLog[td].filter(function(id){ return id !== t.id; });
          t.last = ""; t.streak = 0;
        }
        save(); render();
      };
      var box = el("div", "t");
      box.appendChild(el("span", "", t.title));
      var live = (t.last === td || t.last === yd) ? (t.streak || 0) : 0;
      var statusTxt = done ? "Done today" : "Pending today";
      if(live > 1) statusTxt += " · 🔥 " + live + "d streak";
      box.appendChild(el("span", "meta", statusTxt));
      top.append(cb, box);
      if(i > 0) top.appendChild(btn("ib", "⬆", "Up", function(){
        var x = st.daily[i]; st.daily[i] = st.daily[i - 1]; st.daily[i - 1] = x;
        save(); render();
      }));
      top.appendChild(btn("ib del", "✕", "Delete", function(){
        st.daily.splice(i, 1); save(); render();
      }));
      li.appendChild(top); ul.appendChild(li);
    });

    var f = el("form", "add"), inp = el("input");
    inp.type = "text"; inp.placeholder = "New daily habit..."; inp.maxLength = 120;
    var ab = el("button", "btn p", "＋ Add"); ab.type = "submit";
    f.append(inp, ab);
    f.onsubmit = function(e){
      e.preventDefault(); var x = inp.value.trim(); if(!x) return;
      st.daily.push({ id: uid(), title: x.slice(0, 120), last: "", streak: 0 });
      save(); render();
    };
    c.append(h, bar, ul, f);
    var hist = el("section");
    hist.append(el("h2", "", "Last 7 Days"), el("p", "section-intro", "A simple record of which habits you completed each day."));
    var days = [];
    for(var k=6;k>=0;k--) days.push(addD(td, -k));
    var head = el("div", "week-habit");
    head.appendChild(el("strong", "", "Habit"));
    days.forEach(function(ds){ head.appendChild(el("span", "small-muted", pd(ds).toLocaleDateString("en-US",{weekday:"narrow"}))); });
    hist.appendChild(head);
    st.daily.forEach(function(habit){
      var row = el("div", "week-habit");
      row.appendChild(el("span", "", habit.title));
      days.forEach(function(ds){
        var doneIds = st.habitLog[ds] || [];
        var hit = doneIds.indexOf(habit.id) !== -1 || (ds === habit.last);
        row.appendChild(el("span", "day-dot" + (hit ? " hit" : ""), hit ? "✓" : "·"));
      });
      hist.appendChild(row);
    });
    if(!st.daily.length) hist.appendChild(el("div","empty","Add a habit to start building your history."));
    v.appendChild(c); v.appendChild(hist);
  }

  /* Daily board: always starts fresh on the current date. Past dates live in Done Archive. */
  function rFive(v){
    selDate = today();
    var intro = el("section");
    intro.append(el("h2", "", "☀️ Today's Daily Tasks"),
      el("p", "section-intro", "A fresh list every day. Yesterday's completed and unfinished tasks are kept in Done, grouped by date."));
    var items = st.tasks.filter(function(t){ return !t.important && t.date === today() && !t.done && !t.archived; }).sort(orderActive);
    intro.appendChild(activeListOf(items, false, "Fresh day. No daily tasks yet — add what matters today."));
    v.appendChild(intro);
  }

  /* Important tasks: persistent until the user explicitly deletes them. */
  function rImportant(v){
    var sec = el("section");
    sec.append(el("h2", "", "⭐ Important Tasks"),
      el("p", "section-intro", "Long-term tasks stay here until you delete them. 5-day and 30-day are planning horizons, not auto-delete dates."));
    var form = el("form", "add");
    var title = el("input"); title.type = "text"; title.placeholder = "Add an important task..."; title.maxLength = 200; title.required = true;
    var horizon = el("select");
    [["5","5 days"],["30","30 days"],["0","No deadline"]].forEach(function(x){
      var op = el("option","",x[1]); op.value=x[0]; horizon.appendChild(op);
    });
    var custom = el("input"); custom.type="date"; custom.setAttribute("aria-label","Optional target date"); custom.style.display="none";
    horizon.onchange=function(){ custom.style.display = horizon.value==="0" ? "none" : "block"; };
    var add = el("button","btn p","＋ Add Important"); add.type="submit";
    form.append(title,horizon,custom,add);
    form.onsubmit=function(e){
      e.preventDefault(); var val=title.value.trim(); if(!val)return;
      var days=parseInt(horizon.value,10)||0;
      st.important.unshift({id:uid(),title:val,createdAt:new Date().toISOString(),
        horizonDays:days,targetDate:custom.value || (days ? addD(today(),days) : ""),
        done:false,doneAt:""});
      save(); render(); say("⭐ Important task saved");
    };
    sec.appendChild(form);

    var active=st.important.filter(function(t){return !t.done;});
    var completed=st.important.filter(function(t){return t.done;});
    sec.append(el("h3","","Active · "+active.length));
    if(!active.length) sec.appendChild(el("div","empty","No important tasks yet."));
    active.forEach(function(t){
      var li=el("article","it"), top=el("div","top"), cb=el("input"); cb.type="checkbox"; cb.checked=false;
      cb.setAttribute("aria-label","Mark important task completed");
      cb.onchange=function(){t.done=true;t.doneAt=today();save();render();};
      var box=el("div","t"); box.append(el("span","",t.title));
      var meta=t.horizonDays ? (t.horizonDays+"-day plan") : "No deadline";
      if(t.targetDate) meta+=" · target "+lab(t.targetDate);
      box.append(el("span","meta",meta));
      top.append(cb,box,btn("ib del","✕","Delete important task",function(){
        if(!confirm("Delete this important task permanently?"))return;
        st.important=st.important.filter(function(x){return x.id!==t.id;});save();render();
      }));
      li.appendChild(top);sec.appendChild(li);
    });
    if(completed.length){
      sec.append(el("h3","","Completed · "+completed.length));
      completed.forEach(function(t){
        var li=el("article","it"), box=el("div","t");
        box.append(el("span","",t.title),el("span","meta","Completed "+lab(t.doneAt||today())));
        li.append(box,btn("ib","↶","Reopen",function(){t.done=false;t.doneAt="";save();render();}),
          btn("ib del","✕","Delete important task",function(){
            if(!confirm("Delete this important task permanently?"))return;
            st.important=st.important.filter(function(x){return x.id!==t.id;});save();render();
          }));
        sec.appendChild(li);
      });
    }
    v.appendChild(sec);
  }

  /* Monthly View */
  function rMonth(v){
    var m = pd(monthRef), y = m.getFullYear(), mo = m.getMonth();
    var first = new Date(y, mo, 1).getDay(), n = new Date(y, mo + 1, 0).getDate();
    var nav = el("div", "nav");
    nav.append(
      btn("btn sm", "◀ Prev", "Prev month", function(){ monthRef = iso(new Date(y, mo - 1, 1)); render(); }),
      el("span", "navl", m.toLocaleDateString("en-US", { month: "long", year: "numeric" })),
      btn("btn sm", "Now", "Now", function(){ monthRef = today().slice(0, 8) + "01"; selDate = today(); render(); }),
      btn("btn sm", "Next ▶", "Next month", function(){ monthRef = iso(new Date(y, mo + 1, 1)); render(); })
    );
    v.appendChild(nav);

    var g = el("div", "cal");
    DN.forEach(function(d){ g.appendChild(el("div", "dow", d)); });
    for(var i = 0; i < first; i++) g.appendChild(el("div", "cell blank"));
    for(var d = 1; d <= n; d++){
      (function(ds, d){
        var activeCnt = st.tasks.filter(function(t){ return t.date === ds && !t.important && !t.done && !t.archived; }).length;
        var b = el("button", "cell" + (ds === today() ? " td" : "") + (ds === selDate ? " sel" : ""));
        b.type = "button";
        b.appendChild(el("b", "", d));
        if(activeCnt) b.appendChild(el("i", "p", "●" + activeCnt));
        b.onclick = function(){ selDate = ds; render(); };
        g.appendChild(b);
      })(iso(new Date(y, mo, d)), d);
    }
    var mActive = st.tasks.filter(function(t){ return t.date.slice(0, 7) === monthRef.slice(0, 7) && !t.done && !t.archived; }).length;
    var mDone = st.tasks.filter(function(t){ return (t.doneAt || t.date).slice(0, 7) === monthRef.slice(0, 7) && t.done; }).length;
    var s = el("section");
    s.append(el("h2", "", "Monthly Overview"), el("div", "cnt", mActive + " active · " + mDone + " completed"), g);
    v.appendChild(s);
    v.appendChild(dayCard(selDate));
  }

  /* Archive page: month groups first, then date-wise task groups. */
  function rDone(v){
    var allDone = st.tasks.filter(function(t){ return !t.important && (t.done || t.archived) && passesFilter(t); });
    var monthNames = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    var c0 = el("section"), h0 = el("div", "sh");
    h0.append(
      el("h2", "", "📚 Done History"),
      el("span", "cnt", allDone.length + " tasks · month-wise")
    );
    c0.appendChild(h0);

    if(!allDone.length){
      c0.appendChild(el("div", "empty", "No archived tasks yet. Completed tasks appear immediately; unfinished tasks move here automatically after their date passes."));
      v.appendChild(c0); return;
    }

    var months = {};
    allDone.forEach(function(t){
      var dateKey = t.date || t.doneAt || today();
      var monthKey = dateKey.slice(0, 7);
      if(!/^\d{4}-\d{2}$/.test(monthKey)) monthKey = today().slice(0, 7);
      if(!months[monthKey]) months[monthKey] = {};
      (months[monthKey][dateKey] = months[monthKey][dateKey] || []).push(t);
    });
    var sortedMonths = Object.keys(months).sort().reverse();
    var currentMonth = today().slice(0, 7);

    /* Expand/collapse all controls apply to every month and date. */
    var ctrlRow = el("div", "row");
    ctrlRow.style.justifyContent = "space-between";
    var leftBtns = el("div");
    leftBtns.style.display = "flex"; leftBtns.style.gap = "5px";
    leftBtns.append(
      btn("btn sm", "📂 Expand All", "Expand all months and dates", function(){
        sortedMonths.forEach(function(m){
          openDoneMonths[m] = true;
          Object.keys(months[m]).forEach(function(d){ openDoneDates[d] = true; });
        });
        render();
      }),
      btn("btn sm", "📁 Collapse All", "Collapse all months and dates", function(){
        openDoneMonths = {};
        openDoneDates = {};
        render();
      })
    );
    var clearBtn = btn("btn sm danger", confirmClear ? "Tap again to confirm" : "🗑 Clear All", "Clear all history", function(){
      if(!confirmClear){ confirmClear = true; render(); return; }
      st.tasks = st.tasks.filter(function(x){ return !x.done && !x.archived; });
      confirmClear = false; save(); render();
    });
    ctrlRow.append(leftBtns, clearBtn);
    c0.appendChild(ctrlRow);
    v.appendChild(c0);

    var listSec = el("section");
    var stack = el("div");
    stack.style.display = "grid";
    stack.style.gap = "9px";

    sortedMonths.forEach(function(monthKey){
      var dateGroups = months[monthKey];
      var sortedDates = Object.keys(dateGroups).sort().reverse();
      var monthOpen = Object.prototype.hasOwnProperty.call(openDoneMonths, monthKey)
        ? !!openDoneMonths[monthKey] : monthKey === currentMonth;
      var monthTotal = sortedDates.reduce(function(n, d){ return n + dateGroups[d].length; }, 0);
      var monthDate = pd(monthKey + "-01");
      var monthLabel = monthNames[monthDate.getMonth()] + " " + monthDate.getFullYear();
      var monthWrap = el("div", "month-group");
      var monthBtn = el("button", "month-row" + (monthOpen ? " open" : ""));
      monthBtn.type = "button";
      monthBtn.setAttribute("aria-expanded", monthOpen ? "true" : "false");
      var monthLeft = el("span", "month-left");
      monthLeft.append(el("span", "month-chevron", monthOpen ? "▾" : "▸"), el("strong", "", "🗓 " + monthLabel));
      var monthRight = el("span", "month-right");
      monthRight.append(el("span", "small-muted", sortedDates.length + " dates"), el("span", "badge", monthTotal + " tasks"));
      monthBtn.append(monthLeft, monthRight);
      monthBtn.onclick = function(){ openDoneMonths[monthKey] = !monthOpen; render(); };
      monthWrap.appendChild(monthBtn);

      if(monthOpen){
        var dateStack = el("div", "month-dates");
        sortedDates.forEach(function(dateKey){
          var isOpen = !!openDoneDates[dateKey];
          var items = dateGroups[dateKey];
          var wrap = el("div");
          var rowBtn = el("button", "date-row" + (isOpen ? " open" : ""));
          rowBtn.type = "button";
          rowBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
          var left = el("div", "dr-left");
          left.append(el("span", "", isOpen ? "▾" : "▸"), el("span", "", "📅 " + lab(dateKey)));
          var right = el("div", "dr-right");
          right.appendChild(el("span", "badge", items.length + " items"));
          rowBtn.append(left, right);
          rowBtn.onclick = function(){ openDoneDates[dateKey] = !isOpen; render(); };
          wrap.appendChild(rowBtn);

          if(isOpen){
            var panel = el("div", "date-panel");
            var ul = el("ul");
            items.forEach(function(t){
              var li = el("li", "it");
              var top = el("div", "top"), box = el("div", "t");
              box.appendChild(el("span", "", t.title));
              var metaBits = [t.done ? ("Completed" + (t.doneAt && t.doneAt !== t.date ? " · " + lab(t.doneAt) : "")) : "Pending · carried forward"];
              if(t.mins) metaBits.push("~" + t.mins + "m");
              if(t.tag) metaBits.push("#" + t.tag);
              box.appendChild(el("span", "meta", metaBits.join(" · ")));
              top.append(
                box,
                !t.done ? btn("ib", "✓", "Mark completed", function(){ t.done = true; t.doneAt = today(); t.archived = false; t.archivedAt = ""; save(); render(); say("✓ Marked completed"); }) : el("span", "small-muted", "DONE"),
                btn("ib", "↩", t.done ? "Restore to active" : "Move pending task to Today", function(){
                  t.done = false; t.doneAt = ""; t.archived = false; t.archivedAt = ""; t.date = today();
                  save(); render(); say("↩ Restored to today's tasks");
                }),
                btn("ib del", "✕", "Delete permanently", function(){
                  st.tasks = st.tasks.filter(function(x){ return x !== t; });
                  save(); render();
                })
              );
              li.appendChild(top); ul.appendChild(li);
            });
            panel.appendChild(ul); wrap.appendChild(panel);
          }
          dateStack.appendChild(wrap);
        });
        monthWrap.appendChild(dateStack);
      }
      stack.appendChild(monthWrap);
    });
    listSec.appendChild(stack);
    v.appendChild(listSec);
  }

  function chips(){
    var dc = $("dchips"); dc.innerHTML = "";
    selDate = today();
    dc.appendChild(btn("chip on", "Today", "Daily task date", function(){ selDate = today(); render(); }));
    $("seldate").textContent = lab(today());
  }

  /* Dashboard */
  function rDashboard(v){
    var td = today();
    var active = st.tasks.filter(function(t){ return !t.done && !t.archived && t.date === td; });
    var overdue = st.tasks.filter(function(t){ return !t.done && t.archived; });
    var done = st.tasks.filter(function(t){ return t.done && (t.date || t.doneAt) === td; });
    var habitsDone = st.daily.filter(function(h){ return h.last === td; }).length;
    var total = active.length + done.length;
    var pct = total ? Math.round(done.length / total * 100) : 0;
    var intro = el("section");
    intro.append(el("h2","","Your day, at a glance"),el("p","section-intro",new Date().toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"})+" · Keep the next step small and clear."));
    var metrics = el("div","dash-grid");
    [[active.length,"Tasks left"],[done.length,"Done today"],[habitsDone+"/"+st.daily.length,"Habits done"],[overdue.length,"Archived pending"]].forEach(function(x){
      var card=el("div","metric-card"); card.append(el("div","metric-value",String(x[0])),el("div","metric-label",x[1])); metrics.appendChild(card);
    });
    intro.appendChild(metrics);
    var progress=el("div","metric-card");
    progress.append(el("strong","","Today's task progress"),el("div","progress-track"));
    progress.querySelector(".progress-track").appendChild(el("i"));
    progress.querySelector("i").style.width=pct+"%";
    progress.append(el("div","metric-label",pct+"% completed · "+done.length+" of "+total+" scheduled tasks"));
    intro.appendChild(progress);
    var actions=el("div","quick-actions");
    [["＋ Task",function(){view="five";render();$("addbox").hidden=false;$("addbox").scrollIntoView({behavior:"smooth",block:"center"});$("tin").focus();}],
     ["⭐ Important",function(){view="important";render();}],
     ["📝 Note",function(){view="notes";render();}],
     ["⏱ Focus",function(){openFocusFor("");}]].forEach(function(x){var b=el("button","",x[0]);b.type="button";b.onclick=x[1];actions.appendChild(b);});
    intro.append(el("h2","","Quick actions"),actions);
    var taskSec=el("section"), sh=el("div","sh");
    sh.append(el("h2","","Today's tasks"),btn("btn sm","View planner","Open Daily tasks",function(){view="five";render();}));
    taskSec.appendChild(sh);
    var todayItems=active.slice().sort(orderActive);
    if(todayItems.length){taskSec.appendChild(activeListOf(todayItems,false,"No tasks due today."));}
    else taskSec.appendChild(el("div","empty","No tasks due today. Add one small win."));
    
    v.append(intro,taskSec);
  }

  /* Notes */
  function rNotes(v){
    var sec=el("section");
    sec.append(el("h2","","Notes & Journal"),el("p","section-intro","Capture thoughts, decisions and small lessons. Notes stay on this device."));
    var form=el("form","note-form"), title=el("input"), body=el("textarea"), saveBtn=el("button","btn p","＋ Save note");
    title.placeholder="Note title (optional)"; title.maxLength=120;
    body.placeholder="Write a thought, reminder or daily reflection..."; body.maxLength=5000;
    saveBtn.type="submit"; form.append(title,body,saveBtn);
    form.onsubmit=function(e){
      e.preventDefault(); var text=body.value.trim(); if(!text){say("Write something first.",true);return;}
      st.notes.unshift({id:uid(),title:title.value.trim().slice(0,120),body:text,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
      save(); render(); say("📝 Note saved");
    };
    sec.appendChild(form);
    var search=el("input"); search.type="search"; search.placeholder="Search notes..."; search.setAttribute("aria-label","Search notes");
    sec.appendChild(search);
    var list=el("div"); sec.appendChild(list);
    function drawNotes(){
      list.innerHTML="";
      var q=search.value.trim().toLowerCase();
      var notes=st.notes.filter(function(n){return ((n.title||"")+" "+(n.body||"")).toLowerCase().indexOf(q)!==-1;});
      if(!notes.length){list.appendChild(el("div","empty",st.notes.length?"No matching notes.":"No notes yet — save your first thought above."));return;}
      notes.forEach(function(n){
        var card=el("article","note-card");
        card.append(el("h3","",n.title||"Untitled note"),el("div","small-muted",new Date(n.updatedAt||n.createdAt||Date.now()).toLocaleString()),el("p","note-body",n.body||""));
        var acts=el("div","note-actions");
        acts.appendChild(btn("btn sm","Edit","Edit note",function(){
          var nt=prompt("Edit note title:",n.title||""); if(nt===null)return;
          var nb=prompt("Edit note text:",n.body||""); if(nb===null)return;
          if(!nb.trim()){say("Note text cannot be empty.",true);return;}
          n.title=nt.trim().slice(0,120);n.body=nb.trim();n.updatedAt=new Date().toISOString();save();render();
        }));
        acts.appendChild(btn("btn sm danger","Delete","Delete note",function(){
          if(!confirm("Delete this note permanently?"))return;
          st.notes=st.notes.filter(function(x){return x.id!==n.id;});save();render();say("Note deleted");
        }));
        card.appendChild(acts);list.appendChild(card);
      });
    }
    search.oninput=drawNotes; drawNotes(); v.appendChild(sec);
  }

  /* Analytics */
  function rAnalytics(v){
    var sec=el("section"), td=today();
    var allDone=st.tasks.filter(function(t){return t.done;});
    var allActive=st.tasks.filter(function(t){return !t.done && !t.archived;});
    var done7=0, planned7=0;
    for(var i=0;i<7;i++){
      var ds=addD(td,-i);
      done7+=st.tasks.filter(function(t){return t.done&&(t.doneAt||t.date)===ds;}).length;
      planned7+=st.tasks.filter(function(t){return t.date===ds;}).length;
    }
    var mins=allDone.reduce(function(sum,t){return sum+(Number(t.mins)||0);},0);
    sec.append(el("h2","","Your insights"),el("p","section-intro","A clear snapshot of your task progress."));
    var grid=el("div","dash-grid");
    [[allDone.length,"Tasks completed"],[allActive.length,"Tasks remaining"],[Math.round(mins/60*10)/10+"h","Estimated task time"],[done7,"Completed in 7 days"]].forEach(function(x){
      var card=el("div","metric-card");card.append(el("div","metric-value",String(x[0])),el("div","metric-label",x[1]));grid.appendChild(card);
    });
    sec.appendChild(grid);
    sec.append(el("h2","","Last 7 days · completed tasks"));
    for(var j=6;j>=0;j--){
      var date=addD(td,-j), count=st.tasks.filter(function(t){return t.done&&(t.doneAt||t.date)===date;}).length;
      var row=el("div","bar-row");row.append(el("span","",pd(date).toLocaleDateString("en-US",{weekday:"short"})));
      var track=el("div","progress-track");track.appendChild(el("i"));track.querySelector("i").style.width=(Math.max(0,Math.min(100,count/Math.max(1,done7)*100)))+"%";
      row.append(track,el("strong","",String(count)));sec.appendChild(row);
    }
    sec.append(el("p","small-muted","Time is based on task duration estimates, not a stopwatch."));
    v.appendChild(sec);
  }

  function render(){
    archiveOverdueTasks();
    document.querySelectorAll(".tab").forEach(function(b){
      b.setAttribute("aria-pressed", b.dataset.v === view ? "true" : "false");
    });
    $("addbox").hidden = !(view === "five" || view === "month");
    if(view !== "done") confirmClear = false;
    var v = $("view"); v.innerHTML = "";
    var renderer = ({ five: rFive, important: rImportant, month: rMonth, notes: rNotes, analytics: rAnalytics, done: rDone })[view] || rFive;
    renderer(v);
    chips();

    var td = today();
    var activeToday = st.tasks.filter(function(t){ return t.date === td && !t.important && !t.done && !t.archived; }).length;
    var doneToday = st.tasks.filter(function(t){ return t.done && (t.doneAt || t.date) === td; }).length;

  }

  /* Smart Natural-Language Parser */
  function smartParse(raw){
    var parts = raw.split(/[\n,]+/).map(function(s){ return s.trim(); }).filter(Boolean);
    var td = today(), dow = new Date().getDay();
    var daysMap = {
      sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2,
      wednesday: 3, wed: 3, thursday: 4, thu: 4, friday: 5, fri: 5, saturday: 6, sat: 6
    };
    return parts.map(function(chunk){
      var d = selDate, mins = 0, tag = quickTag, txt = chunk;
      if(/\btoday\b/i.test(txt)){ d = td; txt = txt.replace(/\btoday\b/ig, ""); }
      else if(/\btomorrow\b/i.test(txt)){ d = addD(td, 1); txt = txt.replace(/\btomorrow\b/ig, ""); }
      else if(/\bnext week\b/i.test(txt)){ d = addD(td, 7); txt = txt.replace(/\bnext week\b/ig, ""); }
      else {
        Object.keys(daysMap).forEach(function(k){
          var re = new RegExp("\\b" + k + "\\b", "i");
          if(re.test(txt)){
            var diff = (daysMap[k] - dow + 7) % 7; if(diff === 0) diff = 7;
            d = addD(td, diff); txt = txt.replace(re, "");
          }
        });
      }

      var tm = txt.match(/#([a-zA-Z0-9_-]+)/);
      if(tm){ tag = tm[1]; txt = txt.replace(tm[0], ""); }

      var mm = txt.match(/(\d+)\s*(m|min|mins|minute|minutes)\b/i);
      if(mm){ mins = parseInt(mm[1], 10); txt = txt.replace(mm[0], ""); }

      txt = txt.replace(/\s{2,}/g, " ").trim() || chunk;
      return clean({ title: txt, date: d, mins: mins, tag: tag }, selDate);
    }).filter(Boolean);
  }

  function handleSmartAdd(){
    var text = $("tin").value.trim(); if(!text) return;
    var added = smartParse(text); if(!added.length) return;
    st.tasks = added.concat(st.tasks);
    save(); $("tin").value = "";
    winStart = added.map(function(t){ return t.date; }).sort()[0] < today() ? winStart : today();
    render();
    say("✨ Added " + added.length + " task(s)");
  }

  $("plain").onclick = function(){
    var v = $("tin").value.trim(); if(!v) return;
    var t = clean({ title: v, date: selDate, tag: quickTag }, selDate);
    if(!t) return;
    st.tasks.unshift(t); $("tin").value = ""; save(); render(); say("Added");
  };
  $("smart").onclick = handleSmartAdd;
  $("tin").addEventListener("keydown", function(e){
    if(e.key === "Enter" && (e.ctrlKey || e.metaKey)){ e.preventDefault(); handleSmartAdd(); }
  });
  document.querySelectorAll(".tab").forEach(function(b){
    b.onclick = function(){ view = b.dataset.v; render(); };
  });

  $("date").textContent = new Date().toLocaleDateString("en-US", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  });

  render();
  scheduleDayRollover();
  showMotivation(false);

  // GitHub Pages is HTTPS, so install a small cache for offline app-shell use.
  if("serviceWorker" in navigator && location.protocol.indexOf("http") === 0){
    window.addEventListener("load", function(){
      navigator.serviceWorker.register("./sw.js").catch(function(){});
    });
  }
})();
