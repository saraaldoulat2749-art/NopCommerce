(() => {
    "use strict";

    const form = document.querySelector(".eloura-catalog-filters");
    const section = form?.closest(".eloura-products");
    if (!form || !section) return;

    let debounceTimer;
    let activeRequest;
    let requestNumber = 0;

    function getUrl() {
        const params = new URLSearchParams();
        new FormData(form).forEach((value, key) => {
            if (typeof value === "string" && value.trim())
                params.set(key, value.trim());
        });

        const available = form.querySelector('[name="availableOnly"]');
        params.set("availableOnly", available?.checked ? "true" : "false");
        params.delete("page");

        const url = new URL(form.action, window.location.href);
        url.search = params.toString();
        return url;
    }

    async function refreshProducts() {
        clearTimeout(debounceTimer);
        activeRequest?.abort();

        const currentRequest = ++requestNumber;
        const controller = new AbortController();
        activeRequest = controller;
        const url = getUrl();
        form.setAttribute("aria-busy", "true");
        section.classList.add("is-filtering");

        try {
            const response = await fetch(url, {
                credentials: "same-origin",
                headers: { "X-Requested-With": "XMLHttpRequest", "Accept": "text/html" },
                signal: controller.signal
            });
            if (!response.ok)
                throw new Error("Catalog filter request failed");

            const documentText = await response.text();
            const nextDocument = new DOMParser().parseFromString(documentText, "text/html");
            const nextSection = nextDocument.querySelector(".eloura-products");
            const nextGrid = nextSection?.querySelector(".eloura-product-grid");
            const nextEmpty = nextSection?.querySelector(".eloura-catalog-empty");
            const currentGrid = section.querySelector(".eloura-product-grid");
            const currentEmpty = section.querySelector(".eloura-catalog-empty");
            if (!nextGrid || !nextEmpty || !currentGrid || !currentEmpty)
                throw new Error("Catalog results were not found in the response");
            if (currentRequest !== requestNumber) return;

            currentGrid.innerHTML = nextGrid.innerHTML;
            currentEmpty.textContent = nextEmpty.textContent;
            currentEmpty.hidden = nextEmpty.hidden;

            const currentPagination = section.querySelector(".eloura-pagination");
            const nextPagination = nextSection.querySelector(".eloura-pagination");
            if (currentPagination && nextPagination)
                currentPagination.replaceWith(nextPagination.cloneNode(true));

            window.history.replaceState({}, "", url.href);
        } catch (error) {
            if (error.name !== "AbortError")
                window.location.assign(url.href);
        } finally {
            if (currentRequest === requestNumber) {
                form.removeAttribute("aria-busy");
                section.classList.remove("is-filtering");
                activeRequest = null;
            }
        }
    }

    form.addEventListener("input", event => {
        if (event.target.matches('input[type="search"], input[type="number"]'))
            debounceTimer = window.setTimeout(refreshProducts, 300);
    });

    form.addEventListener("change", event => {
        if (event.target.matches("select, input[type=checkbox]"))
            refreshProducts();
    });

    form.addEventListener("submit", event => {
        event.preventDefault();
        refreshProducts();
    });
})();
