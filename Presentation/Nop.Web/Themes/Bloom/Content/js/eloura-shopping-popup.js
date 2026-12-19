(() => {
    "use strict";

    const icons = {
        cart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>',
        wish: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.8 8.7c0 4.3-8.8 10.5-8.8 10.5S3.2 13 3.2 8.7a4.6 4.6 0 0 1 8.8-1.9 4.6 4.6 0 0 1 8.8 1.9Z"/></svg>',
        compare: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="7" height="14" rx="1.5"/><rect x="14" y="5" width="7" height="14" rx="1.5"/><path d="M10 10h4M10 14h4"/></svg>'
    };
    let dialog;
    let previousFocus;

    function createDialog() {
        if (dialog) return dialog;
        dialog = document.createElement("dialog");
        dialog.className = "eloura-shopping-popup";
        dialog.setAttribute("aria-labelledby", "eloura-shopping-popup-title");
        dialog.setAttribute("aria-describedby", "eloura-shopping-popup-description");
        dialog.innerHTML = `
            <div class="eloura-shopping-popup__content">
                <button type="button" class="eloura-shopping-popup__close">×</button>
                <div class="eloura-shopping-popup__eyebrow">Eloura</div>
                <div class="eloura-shopping-popup__symbol"></div>
                <h2 id="eloura-shopping-popup-title"></h2>
                <p id="eloura-shopping-popup-description"></p>
                <div class="eloura-shopping-popup__product" hidden>
                    <img alt="" /> <span></span>
                </div>
                <div class="eloura-shopping-popup__actions">
                    <a class="eloura-shopping-popup__view"></a>
                    <button type="button" class="eloura-shopping-popup__continue"></button>
                </div>
                <button type="button" class="eloura-shopping-popup__move" hidden></button>
            </div>`;
        document.body.append(dialog);
        dialog.querySelector(".eloura-shopping-popup__close").addEventListener("click", () => dialog.close());
        dialog.querySelector(".eloura-shopping-popup__continue").addEventListener("click", () => dialog.close());
        dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
        dialog.addEventListener("close", () => {
            if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
        });
        return dialog;
    }

    function getProduct(context, ajaxContext) {
        if (context && typeof context === "object" && context.name)
            return { name: context.name, image: context.image };
        const url = ajaxContext && ajaxContext.url;
        const match = typeof url === "string" &&
            (url.match(/\/addproducttocart\/(?:catalog|details)\/(\d+)\//i) ||
                url.match(/\/compareproducts\/add\/(\d+)(?:[/?#]|$)/i));
        if (!match) return null;
        const article = document.querySelector(`article[data-productid="${match[1]}"]`);
        if (!article) return null;
        const title = article.querySelector(".product-title, .product-name h1");
        const image = article.querySelector(".picture img, .gallery .picture img");
        return title ? { name: title.textContent.trim(), image: image?.currentSrc || image?.src } : null;
    }

    function showPopup(type, response, product) {
        const el = createDialog();
        const ar = document.getElementById("eloura-assistant")?.dataset.language === "ar" ||
            document.documentElement.lang.toLowerCase().startsWith("ar");
        const t = (en, arabic) => ar ? arabic : en;
        el.dir = ar ? "rtl" : "ltr";
        const wish = type === "wish";
        const compare = type === "compare";
        el.querySelector(".eloura-shopping-popup__symbol").innerHTML = icons[type];
        el.querySelector("h2").textContent = wish
            ? t("Added to your wishlist", "تمت الإضافة للمفضلة")
            : compare ? t("Added to comparison", "تمت الإضافة للمقارنة")
                : t("Added to your cart", "تمت الإضافة للسلة");
        el.querySelector("p").textContent = wish
            ? t("Your piece is saved for later.", "حفظنا القطعة لتعودي إليها لاحقًا.")
            : compare ? t("Compare this piece with other products.", "قارني هذه القطعة مع المنتجات الأخرى.")
                : t("Your piece is ready in your shopping bag.", "القطعة جاهزة في سلة التسوق.");
        el.querySelector(".eloura-shopping-popup__close").setAttribute("aria-label", t("Close", "إغلاق"));

        const preview = el.querySelector(".eloura-shopping-popup__product");
        const image = preview.querySelector("img");
        preview.hidden = !product?.name;
        preview.querySelector("span").textContent = product?.name || "";
        image.hidden = !product?.image;
        if (product?.image) image.src = product.image;
        else image.removeAttribute("src");

        // Use the store's own destination and preserve the optional custom wishlist action.
        const html = new DOMParser().parseFromString(Array.isArray(response.message) ? response.message.join(" ") : response.message, "text/html");
        const sourceLink = html.querySelector("a[href]");
        const view = el.querySelector(".eloura-shopping-popup__view");
        let destination = sourceLink?.getAttribute("href") || document.querySelector(wish ? "a.ico-wishlist" : "a.ico-cart")?.getAttribute("href");
        try {
            const url = new URL(destination, location.href);
            destination = destination && url.origin === location.origin ? url.href : null;
        } catch { destination = null; }
        view.hidden = !destination;
        if (destination) view.href = destination;
        view.textContent = wish ? t("View wishlist", "عرض المفضلة")
            : compare ? t("View comparison", "عرض المقارنة") : t("View cart", "عرض السلة");
        el.querySelector(".eloura-shopping-popup__continue").textContent = t("Continue shopping", "متابعة التسوق");
        const move = el.querySelector(".eloura-shopping-popup__move");
        const moveMatch = html.querySelector("[onclick]")?.getAttribute("onclick")?.match(/showMoveToWishlistModal\((\d+)\)/);
        move.hidden = !(wish && moveMatch && typeof window.showMoveToWishlistModal === "function");
        move.textContent = t("Move to a list", "نقل إلى قائمة");
        move.onclick = move.hidden ? null : () => { el.close(); window.showMoveToWishlistModal(Number(moveMatch[1])); };
        if (!el.open) {
            previousFocus = document.activeElement;
            el.showModal();
        }
    }

    function install() {
        if (!window.AjaxCart || !window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;
        const original = window.AjaxCart.success_process;
        window.AjaxCart.success_process = function (response, context) {
            const type = response?.updatetopwishlistsectionhtml !== undefined ? "wish" :
                response?.updatetopcartsectionhtml !== undefined ? "cart" :
                    /\/compareproducts\/add\/\d+/i.test(this?.url || context?.url || "") ? "compare" : null;
            const isAddition = type === "compare" || context?.name || /\/addproducttocart\/(?:catalog|details)\//i.test(this?.url || "");
            if (!type || !isAddition || response.success !== true || !response.message)
                return original.call(this, response);
            const product = getProduct(context, this);
            const result = original.call(this, { ...response, message: null });
            if (type === "wish") {
                const id = context?.id || this?.url?.match(/\/addproducttocart\/(?:catalog|details)\/(\d+)\//i)?.[1];
                if (id) window.ElouraWishlist?.mark(id, true);
            }
            showPopup(type, response, product);
            return result;
        };
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install, { once: true });
    else install();
})();
