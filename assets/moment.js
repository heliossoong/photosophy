(() => {
  const gallery = document.querySelector("#moment-gallery");
  if (!gallery) return;

  const header = document.querySelector(".site-header");
  if (header) {
    const measureHeader = () => {
      const gap = parseFloat(getComputedStyle(header).marginBottom);
      gallery.parentElement.style.setProperty("--moment-header-height", `${header.getBoundingClientRect().height + gap}px`);
    };
    measureHeader();
    window.addEventListener("resize", measureHeader);
    if ("ResizeObserver" in window) new ResizeObserver(measureHeader).observe(header);
  }

  const speed = [29, -24, 32];
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const updates = document.querySelector(".moment-updates");
  const updatesButton = updates?.querySelector("summary");
  const grid = updates?.querySelector(".recent-grid");
  if (grid) {
    // Age out photos between static builds, before the viewer collects its links.
    const now = new Date();
    const year = now.getFullYear() - 1;
    const month = now.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    const cutoff = new Date(Date.UTC(year, month, Math.min(now.getDate(), lastDay))).toISOString().slice(0, 10);
    for (const time of grid.querySelectorAll("time")) {
      if (time.dateTime < cutoff) time.closest("figure").remove();
    }
    if (!grid.childElementCount) updates.hidden = true;
  }
  let scrollFrame = 0;
  function scrollUpdates(top, onFinish) {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    const start = window.scrollY;
    if (motionPreference.matches || Math.abs(top - start) < 1) {
      window.scrollTo({ top, behavior: "instant" });
      onFinish?.();
      return;
    }

    const startedAt = performance.now();
    const duration = 700;
    function step(now) {
      const progress = Math.max(0, Math.min((now - startedAt) / duration, 1));
      const eased = (1 - Math.cos(Math.PI * progress)) / 2;
      window.scrollTo({ top: start + (top - start) * eased, behavior: "instant" });
      if (progress < 1) {
        scrollFrame = requestAnimationFrame(step);
      } else {
        scrollFrame = 0;
        onFinish?.();
      }
    }
    scrollFrame = requestAnimationFrame(step);
  }

  function showFirstUpdate() {
    if (!grid || !updates.open) return;
    const headerHeight = header?.getBoundingClientRect().height ?? 0;
    const distance = grid.getBoundingClientRect().top - headerHeight;
    scrollUpdates(window.scrollY + distance);
  }
  // Some accessibility actions open the native disclosure without a click.
  updates?.addEventListener("toggle", () => {
    if (!scrollFrame) showFirstUpdate();
  });
  updatesButton?.addEventListener("click", event => {
    event.preventDefault();
    if (updates.open) {
      // Keep the photos in the layout until the return animation reaches the top.
      scrollUpdates(0, () => { updates.open = false; });
    } else {
      updates.open = true;
      showFirstUpdate();
    }
  });
  const viewer = document.querySelector(".viewer");
  const strips = [...gallery.querySelectorAll(".moment-strip")].map((element, index) => ({
    element,
    track: element.querySelector(".moment-track"),
    original: element.querySelector(".moment-sequence"),
    speed: speed[index],
    length: 0,
    position: 0,
    written: null,
    holdUntil: 0,
  }));

  let running = !motionPreference.matches;
  let frame = 0;
  let previousTime = null;

  function shufflePhotos() {
    const counts = strips.map(strip => strip.original.childElementCount);
    const photos = strips.flatMap(strip => [...strip.original.children]);
    for (let i = photos.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [photos[i], photos[j]] = [photos[j], photos[i]];
    }
    let offset = 0;
    strips.forEach((strip, index) => {
      const nextOffset = offset + counts[index];
      strip.original.replaceChildren(...photos.slice(offset, nextOffset));
      offset = nextOffset;
    });
    for (const image of gallery.querySelectorAll("img[fetchpriority]")) {
      image.removeAttribute("fetchpriority");
      image.loading = "lazy";
    }
    const first = strips[0]?.original.querySelector("img");
    if (first) {
      first.loading = "eager";
      first.fetchPriority = "high";
    }
  }

  function appendRepeat(strip) {
    const repeat = strip.original.cloneNode(true);
    repeat.setAttribute("aria-hidden", "true");
    const links = strip.original.querySelectorAll(".print");
    repeat.querySelectorAll(".print").forEach((link, index) => {
      link.tabIndex = -1;
      const image = link.querySelector("img");
      image.loading = "lazy";
      image.removeAttribute("fetchpriority");
      link.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        links[index].click();
      });
    });
    strip.track.append(repeat);
  }

  function measure() {
    for (const strip of strips) {
      const width = strip.original.getBoundingClientRect().width;
      if (!width) continue;
      const gap = parseFloat(getComputedStyle(strip.track).columnGap);
      strip.length = width + gap;
      const needed = 1 + Math.ceil((strip.element.clientWidth + gap) / strip.length);
      while (strip.track.childElementCount < needed) appendRepeat(strip);
      while (strip.track.childElementCount > needed) strip.track.lastElementChild.remove();
      strip.written = null;
    }
  }

  function animate(time) {
    const elapsed = previousTime === null ? 0 : Math.min(40, time - previousTime);
    previousTime = time;
    const inspectPhoto = viewer?.open || gallery.querySelector(".print:focus-visible");
    for (const strip of strips) {
      const actual = strip.element.scrollLeft;
      if (strip.written !== null && Math.abs(actual - strip.written) > 1) {
        strip.holdUntil = Math.max(strip.holdUntil, time + 1000);
        strip.written = null;
      }
      if (strip.written === null) strip.position = actual;
      if (inspectPhoto || time < strip.holdUntil || !strip.length) continue;
      strip.position = (strip.position + strip.speed * elapsed / 1000 + strip.length) % strip.length;
      strip.element.scrollLeft = strip.position;
      strip.written = strip.element.scrollLeft;
    }
    frame = requestAnimationFrame(animate);
  }

  function setRunning(value) {
    running = value;
    if (frame) cancelAnimationFrame(frame);
    previousTime = null;
    for (const strip of strips) strip.written = null;
    frame = value ? requestAnimationFrame(animate) : 0;
  }

  for (const strip of strips) {
    strip.element.addEventListener("pointerdown", () => {
      strip.holdUntil = Infinity;
    });
    strip.element.addEventListener("keydown", event => {
      if (event.key !== " " || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      if (event.target !== strip.element) strip.element.focus({ preventScroll: true });
      setRunning(!running);
    });
  }
  for (const event of ["pointerup", "pointercancel", "blur"]) {
    window.addEventListener(event, () => {
      for (const strip of strips) {
        if (strip.holdUntil === Infinity) strip.holdUntil = performance.now() + 1000;
      }
    });
  }
  motionPreference.addEventListener("change", event => setRunning(!event.matches));

  shufflePhotos();
  measure();
  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(measure);
    for (const strip of strips) observer.observe(strip.element);
  } else {
    window.addEventListener("resize", measure);
  }
  setRunning(running);
})();
