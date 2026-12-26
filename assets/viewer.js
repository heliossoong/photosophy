(() => {
  const links = [...document.querySelectorAll(".print")].filter(link => !link.closest('[aria-hidden="true"]'));
  const dialog = document.querySelector(".viewer");
  if (!links.length || typeof dialog?.showModal !== "function") return;

  const caption = dialog.querySelector(".viewer-caption");
  const position = dialog.querySelector(".viewer-position");
  const imageRegion = dialog.querySelector(".viewer-image");
  const controls = [...dialog.querySelectorAll("[data-step]")];
  const close = dialog.querySelector("[data-close]");
  let index = 0;
  let opener = null;
  let touchOrigin = null;

  function showPhoto() {
    const link = links[index];
    const preview = link.querySelector("img");
    const image = new Image();
    image.alt = preview.alt;
    image.src = link.href;
    image.draggable = false;
    imageRegion.replaceChildren(image);
    position.textContent = `${String(index + 1).padStart(2, "0")} / ${String(links.length).padStart(2, "0")}`;
    const figureCaption = link.closest("figure").querySelector("figcaption");
    const captionNodes = figureCaption ? [...figureCaption.childNodes] : [];
    caption.replaceChildren(...captionNodes.map(node => node.cloneNode(true)));
  }

  function step(amount) {
    if (links.length <= 1) return;
    index = (index + amount + links.length) % links.length;
    showPhoto();
  }

  links.forEach((link, photoIndex) => {
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      index = photoIndex;
      controls.forEach(button => { button.disabled = links.length <= 1; });
      showPhoto();
      dialog.showModal();
      close.focus({ preventScroll: true });
    });
  });

  controls.forEach(button => button.addEventListener("click", () => step(Number(button.dataset.step))));
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    imageRegion.replaceChildren();
    touchOrigin = null;
    opener?.focus({ preventScroll: true });
    opener = null;
  });
  dialog.addEventListener("click", event => {
    if (event.target === dialog || event.target === imageRegion) dialog.close();
  });
  dialog.addEventListener("keydown", event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    }
  });
  imageRegion.addEventListener("touchstart", event => {
    touchOrigin = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  imageRegion.addEventListener("touchcancel", () => { touchOrigin = null; });
  imageRegion.addEventListener("touchend", event => {
    if (!touchOrigin) return;
    const dx = event.changedTouches[0].clientX - touchOrigin.clientX;
    const dy = event.changedTouches[0].clientY - touchOrigin.clientY;
    touchOrigin = null;
    if (Math.abs(dx) > 42 && Math.abs(dx) > 1.5 * Math.abs(dy)) step(dx > 0 ? -1 : 1);
  }, { passive: true });
})();
