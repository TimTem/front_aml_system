(() => {
function ensureNavigation() {
    document.querySelectorAll(".menu-nav").forEach((nav) => {
        const algorithmLink = nav.querySelector('a[href="algorithms.html"] span');
        if (algorithmLink) {
            algorithmLink.textContent = "Алгоритмы и их редактирование";
        }

        if (nav.querySelector('a[href="detected.html"]')) {
            return;
        }

        const detectedLink = document.createElement("a");
        detectedLink.className = "menu-link";
        detectedLink.href = "detected.html";
        detectedLink.dataset.nav = "/detected.html";
        detectedLink.innerHTML = '<svg><use href="icons.svg#icon-shield"></use></svg><span>Выявленные операции</span>';
        const algorithms = nav.querySelector('a[href="algorithms.html"]');
        if (algorithms) {
            algorithms.insertAdjacentElement("afterend", detectedLink);
        } else {
            nav.appendChild(detectedLink);
        }
    });
}

ensureNavigation();

const currentPath = window.location.pathname.endsWith("/index.html")
    ? "/"
    : window.location.pathname;

document.querySelectorAll("[data-nav]").forEach((link) => {
    const isOperationDetail = currentPath === "/operation-detail.html" && link.dataset.nav === "/operations.html";
    const isClientDetail = currentPath === "/client-detail.html" && link.dataset.nav === "/clients.html";
    const isDetectedDetail = currentPath === "/detected.html" && link.dataset.nav === "/detected.html";
    if (link.dataset.nav === currentPath || isOperationDetail || isClientDetail || isDetectedDetail) {
        link.classList.add("is-active");
    }
});

document.querySelectorAll("[data-table-search]").forEach((input) => {
    const table = input.closest(".module-panel")?.querySelector("[data-searchable-table]");
    if (!table) {
        return;
    }

    input.addEventListener("input", () => {
        const query = input.value.trim().toLowerCase();
        table.querySelectorAll("tbody tr").forEach((row) => {
            const rowText = row.textContent.toLowerCase();
            row.classList.toggle("is-hidden", query.length > 0 && !rowText.includes(query));
        });
    });
});
})();
