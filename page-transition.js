const transitionLayer = document.createElement("div");
transitionLayer.className = "vlex-transition";
transitionLayer.id = "vlex-transition";
transitionLayer.setAttribute("aria-hidden", "true");
transitionLayer.innerHTML = `
    <div class="vlex-transition-card" role="status" aria-live="polite">
        <img src="img/Logo.jpg" alt="VlexMart logo">
        <p class="vlex-transition-brand">VlexMart</p>
        <div class="vlex-transition-loader" aria-hidden="true"><span></span><span></span><span></span></div>
        <p class="vlex-transition-message">Getting your next page ready</p>
        <small>SHOP MORE. SPEND LESS.</small>
    </div>`;
document.body.append(transitionLayer);

let navigationStarted = false;

function showVlexTransition(destination) {
    if (navigationStarted) return;
    navigationStarted = true;
    transitionLayer.classList.add("is-visible");
    transitionLayer.setAttribute("aria-hidden", "false");
    window.setTimeout(() => window.location.assign(destination), 1000);
}

window.vlexNavigate = (destination) => {
    const target = new URL(destination, window.location.href);
    if (target.protocol !== window.location.protocol || target.origin !== window.location.origin) {
        window.location.assign(target.href);
        return;
    }
    showVlexTransition(target.href);
};

window.vlexShowLoading = (message = "Finding your products") => {
    if (navigationStarted) return Promise.resolve();

    const transitionMessage = transitionLayer.querySelector(".vlex-transition-message");
    transitionMessage.textContent = message;
    transitionLayer.classList.add("is-visible");
    transitionLayer.setAttribute("aria-hidden", "false");

    return new Promise((resolve) => {
        window.setTimeout(() => {
            transitionLayer.classList.remove("is-visible");
            transitionLayer.setAttribute("aria-hidden", "true");
            transitionMessage.textContent = "Getting your next page ready";
            resolve();
        }, 1000);
    });
};

document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const link = event.target.closest("a[href]");
    if (!link || link.target && link.target !== "_self" || link.hasAttribute("download")) return;

    const destination = new URL(link.href, window.location.href);
    if (destination.protocol !== window.location.protocol || destination.origin !== window.location.origin) return;

    const current = new URL(window.location.href);
    if (destination.pathname === current.pathname && destination.search === current.search) return;

    event.preventDefault();
    showVlexTransition(destination.href);
}, true);
