(() => {
    "use strict";
    const state = document.getElementById("eloura-wishlist-state");
    if (!state) return;

    const saved = new Set(state.dataset.productIds.split(",").filter(Boolean));
    const pending = new Set();

    function update(button, active) {
        button.classList.toggle("is-in-wishlist", active);
        button.setAttribute("aria-pressed", String(active));
        const label = active ? state.dataset.removeLabel : state.dataset.addLabel;
        button.setAttribute("aria-label", label);
        button.title = label;
    }

    function mark(productId, active) {
        const id = String(productId);
        if (!/^\d+$/.test(id)) return;
        if (active) saved.add(id);
        else saved.delete(id);
        document.querySelectorAll(`.product-item[data-productid="${id}"] .add-to-wishlist-button`)
            .forEach(button => update(button, active));
    }
    window.ElouraWishlist = { mark };

    document.querySelectorAll(".product-item[data-productid]").forEach(item => {
        const button = item.querySelector(".add-to-wishlist-button");
        if (button) update(button, saved.has(item.dataset.productid));
    });

    document.addEventListener("click", async event => {
        const button = event.target.closest(".product-item .add-to-wishlist-button[aria-pressed='true']");
        if (!button) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const id = button.closest("[data-productid]")?.dataset.productid;
        if (!id || pending.has(id)) return;
        pending.add(id);
        button.setAttribute("aria-busy", "true");
        try {
            const token = document.querySelector('input[name="__RequestVerificationToken"]')?.value;
            const response = await fetch(state.dataset.removeUrl, {
                method: "POST", credentials: "same-origin",
                headers: { "X-Requested-With": "XMLHttpRequest" },
                body: new URLSearchParams({ productId: id, __RequestVerificationToken: token || "" })
            });
            if (!response.ok) throw new Error("Remove failed");
            const result = await response.json();
            if (result.requiresSelection && state.dataset.wishlistUrl) {
                location.assign(state.dataset.wishlistUrl);
                return;
            }
            if (!result.success) throw new Error("Remove failed");
            mark(id, false);
            if (window.AjaxCart) window.AjaxCart.success_process(result);
        } catch {
            if (window.displayBarNotification)
                window.displayBarNotification(state.dataset.errorLabel, "error", 0);
        } finally {
            pending.delete(id);
            button.removeAttribute("aria-busy");
        }
    }, true);
})();
