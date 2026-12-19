(() => {
  "use strict";

  const TAG = "[IGVC]";
  const SKIP_SECONDS = 10;
  // Speed button: click cycles 0.5x–2x in 0.25 steps; hold opens a menu of 0.25x–3x.
  const SPEED_CYCLE = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
  const SPEED_MENU = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3];
  const HOLD_MS = 400;
  const NARROW_WIDTH = 300;

  // Chosen speed per video element (Instagram sometimes resets playbackRate).
  const chosenRate = new WeakMap();
  // Videos that already have controls.
  const attached = new WeakSet();

  const fmt = (t) => {
    if (!isFinite(t) || t < 0) t = 0;
    t = Math.floor(t);
    const h = Math.floor(t / 3600);
    const m = Math.floor((t % 3600) / 60);
    const s = String(t % 60).padStart(2, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
  };

  const clampSeek = (video, time) => {
    const max = isFinite(video.duration) ? video.duration : time;
    video.currentTime = Math.max(0, Math.min(max, time));
  };

  // --- Reverse playback ---
  // Chrome can't play video backwards (negative playbackRate isn't supported),
  // so rewind pauses the video and steps currentTime backwards on a timer.
  const REWIND_SPEEDS = [2, 4, 8];       // click cycle
  const REWIND_MENU = [1, 2, 4, 8, 16];  // hold menu
  const REWIND_TICK_MS = 60;
  const rewinding = new Map(); // video -> { speed, timer, last }

  // Tells the bar to refresh the rewind / fast-forward buttons.
  const notifyMode = (video) => video.dispatchEvent(new Event("igvc-mode"));
  const notifyRewind = notifyMode;

  const stopRewind = (video) => {
    const st = rewinding.get(video);
    if (!st) return;
    clearInterval(st.timer);
    rewinding.delete(video);
    notifyRewind(video);
  };

  const startRewind = (video, speed) => {
    const existing = rewinding.get(video);
    if (existing) {
      existing.speed = speed;
      notifyRewind(video);
      return;
    }
    stopFastForward(video);
    const st = { speed, last: performance.now(), timer: 0 };
    rewinding.set(video, st);
    video.pause();
    st.timer = setInterval(() => {
      const now = performance.now();
      const dt = (now - st.last) / 1000;
      if (!video.isConnected) return stopRewind(video);
      if (video.seeking) return; // let the previous seek finish; dt keeps accumulating
      st.last = now;
      const t = video.currentTime - dt * st.speed;
      if (t <= 0) {
        video.currentTime = 0;
        stopRewind(video);
      } else {
        video.currentTime = t;
      }
    }, REWIND_TICK_MS);
    notifyRewind(video);
  };

  /** Rewind button: off → 2x → 4x → 8x → off. */
  const cycleRewind = (video) => {
    const st = rewinding.get(video);
    if (!st) return startRewind(video, REWIND_SPEEDS[0]);
    const idx = REWIND_SPEEDS.indexOf(st.speed);
    if (idx === REWIND_SPEEDS.length - 1) stopRewind(video);
    else startRewind(video, REWIND_SPEEDS[idx + 1]);
  };

  // --- Fast-forward ---
  // Plays forward at a high playbackRate (Chrome allows up to 16x) on top of
  // the speed chosen with the speed button, which comes back when it stops.
  const FF_SPEEDS = [2, 4, 8];        // click cycle
  const FF_MENU = [2, 3, 4, 8, 16];   // hold menu
  const fastForwarding = new Map();   // video -> speed

  const setRate = (video, rate) => {
    try { video.playbackRate = rate; } catch (e) { console.debug(TAG, "playbackRate rejected", rate, e); }
  };

  const playVideo = (video) => {
    const p = video.play();
    if (p && p.catch) p.catch((e) => console.debug(TAG, "play() rejected", e));
  };

  function stopFastForward(video) {
    if (!fastForwarding.has(video)) return;
    fastForwarding.delete(video);
    setRate(video, chosenRate.get(video) || 1);
    notifyMode(video);
  }

  const startFastForward = (video, speed) => {
    stopRewind(video);
    fastForwarding.set(video, speed);
    setRate(video, speed);
    if (video.paused || video.ended) playVideo(video);
    notifyMode(video);
  };

  /** Fast-forward button: off → 2x → 4x → 8x → off. */
  const cycleFastForward = (video) => {
    const cur = fastForwarding.get(video);
    if (!cur) return startFastForward(video, FF_SPEEDS[0]);
    const idx = FF_SPEEDS.indexOf(cur);
    if (idx === FF_SPEEDS.length - 1) stopFastForward(video);
    else startFastForward(video, FF_SPEEDS[idx + 1]);
  };

  // Anything that starts normal playback cancels the rewind;
  // pausing cancels the fast-forward.
  document.addEventListener("play", (e) => {
    if (e.target && e.target.tagName === "VIDEO") stopRewind(e.target);
  }, true);
  document.addEventListener("pause", (e) => {
    if (e.target && e.target.tagName === "VIDEO") stopFastForward(e.target);
  }, true);

  const togglePlay = (video) => {
    if (rewinding.has(video)) {
      stopRewind(video);
      playVideo(video);
      return;
    }
    if (video.paused || video.ended) playVideo(video);
    else video.pause();
  };

  const restart = (video) => {
    video.currentTime = 0;
  };

  const skip = (video, delta) => clampSeek(video, video.currentTime + delta);

  const currentSpeed = (video) =>
    chosenRate.get(video) || (fastForwarding.has(video) ? 1 : video.playbackRate) || 1;

  const setSpeed = (video, speed) => {
    chosenRate.set(video, speed);
    if (fastForwarding.has(video)) stopFastForward(video); // restores the chosen rate
    else setRate(video, speed);
  };

  /** Speed button: next step up in SPEED_CYCLE, wrapping back to the slowest. */
  const cycleSpeed = (video) => {
    const cur = currentSpeed(video);
    const next = SPEED_CYCLE.find((s) => s > cur + 0.01) || SPEED_CYCLE[0];
    setSpeed(video, next);
  };

  const fmtRate = (r) => `${+r.toFixed(2)}x`;

  /**
   * Pick the element to host the bar: the highest ancestor that is still
   * the same size as the video. This puts the bar above Instagram's
   * transparent overlay siblings, which usually swallow clicks.
   */
  const findHost = (video) => {
    const vr = video.getBoundingClientRect();
    let host = video.parentElement;
    if (!host) return null;
    if (vr.width === 0 || vr.height === 0) return host;

    let el = host;
    while (el && el.parentElement && el.parentElement !== document.body) {
      const pr = el.parentElement.getBoundingClientRect();
      if (Math.abs(pr.width - vr.width) <= 2 && Math.abs(pr.height - vr.height) <= 2) {
        el = el.parentElement;
        host = el;
      } else {
        break;
      }
    }
    return host;
  };

  /** A button made of an icon and an optional number, e.g. "↺" + "10". */
  const makeButton = (cls, icon, title, num = "", numFirst = false) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = cls;
    b.title = title;
    b.setAttribute("aria-label", title);
    const i = document.createElement("span");
    i.className = "igvc-icon";
    i.textContent = icon;
    const n = document.createElement("span");
    n.className = "igvc-num";
    n.textContent = num;
    if (numFirst) b.append(n, i);
    else b.append(i, n);
    b.setIcon = (t) => { i.textContent = t; };
    b.setNum = (t) => { n.textContent = t; };
    return b;
  };

  const attach = (video) => {
    if (attached.has(video) || !video.isConnected) return;
    const host = findHost(video);
    if (!host) return;

    attached.add(video);
    video.dataset.igvc = "1";

    if (getComputedStyle(host).position === "static") {
      host.style.position = "relative";
    }
    host.classList.add("igvc-host");

    const bar = document.createElement("div");
    bar.className = "igvc-bar";

    const btnRewind = makeButton("igvc-rewind", "◀◀", "Play backwards: click for 2x / 4x / 8x / off, hold to pick a speed (<)");
    const btnBack = makeButton("igvc-back", "↺", `Back ${SKIP_SECONDS}s (J / ←)`, String(SKIP_SECONDS));
    const btnPlay = makeButton("igvc-play", "▶", "Play / Pause (K / Space)");
    const btnFwd = makeButton("igvc-fwd", "↻", `Forward ${SKIP_SECONDS}s (L / →)`, String(SKIP_SECONDS), true);
    const btnFF = makeButton("igvc-ff", "▶▶", "Fast-forward: click for 2x / 4x / 8x / off, hold to pick a speed (.)");
    const btnSpeed = makeButton("igvc-speed", "", "Playback speed: click to step 0.5x–2x, hold to pick 0.25x–3x (>)", "1x");

    const seek = document.createElement("input");
    seek.type = "range";
    seek.className = "igvc-seek";
    seek.min = "0";
    seek.max = "1000";
    seek.step = "1";
    seek.value = "0";
    seek.setAttribute("aria-label", "Seek");

    const time = document.createElement("span");
    time.className = "igvc-time";
    time.textContent = "0:00 / 0:00";

    const menu = document.createElement("div");
    menu.className = "igvc-menu";
    menu.setAttribute("role", "menu");
    menu.hidden = true;

    bar.append(btnRewind, btnBack, btnPlay, btnFwd, btnFF, btnSpeed, seek, time, menu);

    // Keep Instagram's handlers (mute toggle, open post, like on double-tap)
    // from seeing interactions with our bar.
    const swallow = (e) => {
      e.stopPropagation();
      if (e.type === "click" || e.type === "dblclick") {
        if (e.target.tagName === "BUTTON") e.preventDefault();
      }
    };
    for (const type of [
      "click", "dblclick", "pointerdown", "pointerup", "mousedown", "mouseup",
      "touchstart", "touchend", "keydown",
    ]) {
      bar.addEventListener(type, swallow);
    }

    // --- Hold-to-open speed menu, shared by rewind, fast-forward and speed ---
    let menuPick = null;

    const closeMenu = () => {
      if (menu.hidden) return;
      menu.hidden = true;
      menu.replaceChildren();
      menuPick = null;
      bar.classList.remove("igvc-menu-open");
    };

    const pickItem = (item) => {
      if (!menuPick || !item || !menu.contains(item)) return;
      const pick = menuPick;
      closeMenu();
      pick(item.value === "off" ? null : Number(item.value));
    };

    /** items: [{ label, value }]; value null means "Off". */
    const openMenu = (anchor, items, current, onPick, columns) => {
      menu.replaceChildren();
      menu.style.gridTemplateColumns = `repeat(${columns}, auto)`;
      for (const it of items) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "igvc-menu-item";
        b.setAttribute("role", "menuitem");
        b.textContent = it.label;
        b.value = it.value == null ? "off" : String(it.value);
        const isCurrent = it.value == null ? current == null
          : current != null && Math.abs(it.value - current) < 0.01;
        if (isCurrent) b.classList.add("igvc-current");
        b.addEventListener("pointerup", () => pickItem(b));
        b.addEventListener("click", () => pickItem(b));
        menu.append(b);
      }
      menuPick = onPick;
      menu.hidden = false;
      bar.classList.add("igvc-menu-open");
      // Sit above the button, kept inside the bar's width.
      const maxLeft = Math.max(0, bar.clientWidth - menu.offsetWidth);
      menu.style.left = `${Math.min(anchor.offsetLeft, maxLeft)}px`;
    };

    // Close when pressing anywhere outside the menu, or on Escape.
    document.addEventListener("pointerdown", (e) => {
      if (!menu.hidden && !menu.contains(e.target)) closeMenu();
    }, true);
    bar.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeMenu();
    });

    /** Click runs onClick; press and hold opens the menu via onHold. */
    const holdable = (btn, onClick, onHold) => {
      let timer = 0;
      let held = false;
      const cancel = () => clearTimeout(timer);
      btn.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        held = false;
        cancel();
        timer = setTimeout(() => { held = true; onHold(); }, HOLD_MS);
      });
      btn.addEventListener("pointerleave", cancel);
      btn.addEventListener("pointercancel", cancel);
      btn.addEventListener("pointerup", (e) => {
        cancel();
        // Touch keeps the pointer captured by the button, so check what
        // the finger was lifted over: press, slide onto a speed, release.
        if (held && !menu.hidden) {
          const el = document.elementFromPoint(e.clientX, e.clientY);
          pickItem(el && el.closest(".igvc-menu-item"));
        }
      });
      btn.addEventListener("click", () => {
        if (held) { held = false; return; } // the hold already opened the menu
        closeMenu();
        onClick();
      });
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
    };

    const modeItems = (speeds) => [{ label: "Off", value: null }]
      .concat(speeds.map((s) => ({ label: `${s}x`, value: s })));

    holdable(btnRewind, () => cycleRewind(video), () => {
      const st = rewinding.get(video);
      openMenu(btnRewind, modeItems(REWIND_MENU), st ? st.speed : null, (s) => {
        if (s == null) stopRewind(video);
        else startRewind(video, s);
      }, REWIND_MENU.length + 1);
    });

    holdable(btnFF, () => cycleFastForward(video), () => {
      openMenu(btnFF, modeItems(FF_MENU), fastForwarding.get(video) ?? null, (s) => {
        if (s == null) stopFastForward(video);
        else startFastForward(video, s);
      }, FF_MENU.length + 1);
    });

    holdable(btnSpeed, () => cycleSpeed(video), () => {
      openMenu(btnSpeed, SPEED_MENU.map((s) => ({ label: fmtRate(s), value: s })),
        currentSpeed(video), (s) => setSpeed(video, s), 4);
    });

    btnBack.addEventListener("click", () => skip(video, -SKIP_SECONDS));
    btnPlay.addEventListener("click", () => togglePlay(video));
    btnFwd.addEventListener("click", () => skip(video, SKIP_SECONDS));

    let dragging = false;
    seek.addEventListener("pointerdown", () => { dragging = true; });
    const endDrag = () => { dragging = false; };
    seek.addEventListener("pointerup", endDrag);
    seek.addEventListener("change", endDrag);
    seek.addEventListener("input", () => {
      if (isFinite(video.duration) && video.duration > 0) {
        video.currentTime = (seek.value / 1000) * video.duration;
        time.textContent = `${fmt(video.currentTime)} / ${fmt(video.duration)}`;
      }
    });

    const syncPlay = () => {
      const paused = video.paused || video.ended;
      btnPlay.setIcon(paused ? "▶" : "⏸");
      bar.classList.toggle("igvc-paused", paused);
    };
    const syncTime = () => {
      const d = video.duration;
      if (!dragging && isFinite(d) && d > 0) {
        seek.value = String(Math.round((video.currentTime / d) * 1000));
      }
      time.textContent = `${fmt(video.currentTime)} / ${fmt(d)}`;
    };
    const syncSpeed = () => {
      const want = fastForwarding.get(video) || chosenRate.get(video);
      if (want && Math.abs(video.playbackRate - want) > 0.01) {
        setRate(video, want); // re-apply if Instagram reset it
        return;
      }
      btnSpeed.setNum(fmtRate(currentSpeed(video)));
    };

    const syncMode = () => {
      const st = rewinding.get(video);
      btnRewind.setNum(st ? `${st.speed}x` : "");
      btnRewind.classList.toggle("igvc-active", !!st);
      bar.classList.toggle("igvc-rewinding", !!st);
      const ff = fastForwarding.get(video);
      btnFF.setNum(ff ? `${ff}x` : "");
      btnFF.classList.toggle("igvc-active", !!ff);
      syncSpeed();
    };

    video.addEventListener("igvc-mode", syncMode);
    video.addEventListener("play", () => { syncPlay(); syncSpeed(); });
    video.addEventListener("pause", syncPlay);
    video.addEventListener("ended", syncPlay);
    video.addEventListener("timeupdate", syncTime);
    video.addEventListener("durationchange", syncTime);
    video.addEventListener("loadedmetadata", syncTime);
    video.addEventListener("loadeddata", syncSpeed);
    video.addEventListener("ratechange", syncSpeed);

    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(() => {
        bar.classList.toggle("igvc-narrow", host.clientWidth < NARROW_WIDTH);
      }).observe(host);
    }

    host.appendChild(bar);
    syncPlay();
    syncTime();
    syncSpeed();
  };

  const scan = (root = document) => {
    if (root.tagName === "VIDEO") {
      attach(root);
      return;
    }
    if (root.querySelectorAll) {
      root.querySelectorAll("video:not([data-igvc])").forEach(attach);
    }
  };

  // --- Watch for new videos (Instagram is a SPA with infinite scroll) ---
  let scanQueued = false;
  const queueScan = () => {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(() => {
      scanQueued = false;
      try { scan(); } catch (e) { console.error(TAG, e); }
    });
  };

  new MutationObserver(queueScan).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  // Media events don't bubble, but they can be caught in the capture phase.
  // This catches videos that had no size when first seen.
  for (const type of ["loadedmetadata", "play"]) {
    document.addEventListener(type, (e) => {
      if (e.target && e.target.tagName === "VIDEO") attach(e.target);
    }, true);
  }

  scan();

  // --- Keyboard shortcuts ---
  const isTyping = (el) => {
    if (!el) return false;
    const tag = el.tagName;
    return tag === "INPUT" && el.type !== "range"
      || tag === "TEXTAREA"
      || tag === "SELECT"
      || el.isContentEditable;
  };

  /** The visible video closest to the centre of the viewport. */
  const activeVideo = () => {
    const cx = innerWidth / 2;
    const cy = innerHeight / 2;
    let best = null;
    let bestDist = Infinity;
    for (const v of document.querySelectorAll("video")) {
      const r = v.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      const dx = Math.max(r.left - cx, 0, cx - r.right);
      const dy = Math.max(r.top - cy, 0, cy - r.bottom);
      const dist = dx * dx + dy * dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = v;
      }
    }
    return best;
  };

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isTyping(e.target) || isTyping(document.activeElement)) return;

    let action = null;
    switch (e.key) {
      case "k": case "K": case " ":
        action = togglePlay; break;
      case "j": case "J": case "ArrowLeft":
        action = (v) => skip(v, -SKIP_SECONDS); break;
      case "l": case "L": case "ArrowRight":
        action = (v) => skip(v, SKIP_SECONDS); break;
      case "0": case "Home":
        action = restart; break;
      case "<": case ",":
        action = cycleRewind; break;
      case ".":
        action = cycleFastForward; break;
      case ">":
        action = cycleSpeed; break;
      default:
        return;
    }

    const video = activeVideo();
    if (!video) return;
    e.preventDefault();
    e.stopPropagation();
    action(video);
  }, true);
})();
