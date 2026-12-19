(() => {
    "use strict";
    const root = document.getElementById("eloura-assistant");
    if (!root) return;
    let ar = root.dataset.language === "ar";
    const t = (english, arabic) => ar ? arabic : english;
    const panel = root.querySelector(".eloura-assistant__panel");
    const toggle = root.querySelector(".eloura-assistant__toggle");
    const messages = root.querySelector(".eloura-assistant__messages");
    const form = root.querySelector("form");
    const input = form.querySelector(".eloura-assistant__text-input");
    const imageInput = form.querySelector(".eloura-assistant__image-input");
    const token = root.querySelector('[name="__RequestVerificationToken"]').value;
    let previous = [];
    let activeProduct = null;
    let pendingAction = null;
    let busy = false;

    function message(text, user = false) {
        const el = document.createElement("p");
        el.className = "eloura-assistant__message" + (user ? " is-user" : "");
        el.dir = "auto";
        el.textContent = text;
        messages.append(el);
        messages.scrollTop = messages.scrollHeight;
        return el;
    }
    function imageMessage(file) {
        const bubble = document.createElement("div");
        bubble.className = "eloura-assistant__message is-user eloura-assistant__image-message";
        bubble.dir = "auto";
        const caption = document.createElement("span");
        caption.textContent = t("Find products similar to this photo", "دوريلي على قطع تشبه هاي الصورة");
        const preview = document.createElement("img");
        const objectUrl = URL.createObjectURL(file);
        preview.src = objectUrl;
        preview.alt = t("Uploaded product photo", "صورة المنتج المرفوعة");
        preview.addEventListener("load", () => URL.revokeObjectURL(objectUrl), { once: true });
        bubble.append(caption, preview);
        messages.append(bubble);
        messages.scrollTop = messages.scrollHeight;
    }
    async function searchByImage(file) {
        if (busy) return;
        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
        if (!allowedTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
            message(t("Choose a JPG, PNG or WebP image up to 5 MB.",
                "اختاري صورة JPG أو PNG أو WebP، بحجم لا يتجاوز 5 ميغابايت."));
            imageInput.value = "";
            return;
        }

        imageMessage(file);
        busy = true;
        try {
            const data = new FormData();
            data.append("image", file);
            data.append("language", root.dataset.language || "en");
            data.append("__RequestVerificationToken", token);
            const response = await fetch(root.dataset.imageSearchUrl, {
                method: "POST", credentials: "same-origin", body: data,
                headers: { "X-Requested-With": "XMLHttpRequest" }
            });
            if (!response.ok) {
                if (response.status === 503)
                    throw new Error(t("Photo search needs ChatGPT or Gemini enabled with an API key in the store's AI settings.",
                        "البحث بالصورة يحتاج تفعيل ChatGPT أو Gemini مع مفتاح API من إعدادات الذكاء الاصطناعي بالمتجر."));
                if (response.status === 400)
                    throw new Error(t("Choose a JPG, PNG or WebP image up to 5 MB.",
                        "اختاري صورة JPG أو PNG أو WebP، بحجم لا يتجاوز 5 ميغابايت."));
                const error = await response.json().catch(() => ({}));
                const providerErrors = {
                    credentials: t("The AI provider rejected its API key. Check the saved key in AI settings.",
                        "مزوّد الذكاء الاصطناعي رفض مفتاح API. تأكدي من المفتاح المحفوظ بإعدادات الذكاء الاصطناعي."),
                    quota: t("The AI provider's quota or billing limit was reached. Check its usage and billing settings.",
                        "وصل استخدام مزوّد الذكاء الاصطناعي للحد المتاح. تحققي من الاستهلاك والفوترة لدى المزوّد."),
                    model: t("The selected AI model is unavailable. Update the model/provider settings and try again.",
                        "نموذج الذكاء الاصطناعي المختار غير متاح. حدّثي إعدادات المزوّد ثم حاولي مرة ثانية."),
                    request: t("The AI provider rejected the image request. Check the selected provider and try another JPG, PNG or WebP photo.",
                        "مزوّد الذكاء الاصطناعي رفض طلب الصورة. تحققي من المزوّد المختار وجرّبي صورة JPG أو PNG أو WebP ثانية."),
                    provider: t("The AI provider is temporarily unavailable. Please try again in a moment.",
                        "مزوّد الذكاء الاصطناعي غير متاح مؤقتًا. حاولي مرة ثانية بعد شوي."),
                    network: t("The AI provider could not be reached. Check the server's internet connection and try again.",
                        "تعذر الاتصال بمزوّد الذكاء الاصطناعي. تحققي من اتصال الإنترنت على السيرفر وحاولي مرة ثانية."),
                    timeout: t("Image analysis took too long. Please try again.",
                        "تحليل الصورة أخذ وقتًا طويلًا. حاولي مرة ثانية."),
                    invalid_response: t("The AI provider returned an unreadable answer. Please try again.",
                        "وصل رد غير مفهوم من مزوّد الذكاء الاصطناعي. حاولي مرة ثانية.")
                };
                if (providerErrors[error.code]) throw new Error(providerErrors[error.code]);
                throw new Error(t("Image matching is temporarily unavailable. Please try again.",
                    "البحث بالصورة غير متاح مؤقتًا. حاولي مرة ثانية."));
            }
            const result = await response.json();
            previous = Array.isArray(result.products) ? result.products : [];
            activeProduct = previous.length === 1 ? previous[0] : null;
            pendingAction = null;
            if (!previous.length) {
                message(t("I couldn't find a close match. Try a clearer photo or search by the stone, color or item type.",
                    "ما لقيت قطعة قريبة كفاية. جرّبي صورة أوضح أو ابحثي باسم الحجر أو اللون أو نوع القطعة."));
                return;
            }
            message(t("These store pieces look closest to your photo:", "هاي أقرب قطع من المتجر للصورة:"));
            showProducts(previous);
            messages.scrollTop = messages.scrollHeight;
        } catch (error) {
            message(error.message || t("Image search is temporarily unavailable. Please try again.",
                "البحث بالصورة غير متاح مؤقتًا. حاولي مرة ثانية."));
        } finally {
            busy = false;
            imageInput.value = "";
        }
    }
    async function search(query) {
        const response = await fetch(root.dataset.searchUrl, {
            method: "POST", credentials: "same-origin",
            body: new URLSearchParams({ query, __RequestVerificationToken: token }),
            headers: { "X-Requested-With": "XMLHttpRequest" }
        });
        if (!response.ok) throw new Error("Search failed");
        const data = await response.json();
        return Array.isArray(data.products) ? data.products : [];
    }
    function setOpen(open) {
        panel.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
        if (open) {
            if (window.matchMedia("(pointer: fine)").matches) input.focus({ preventScroll: true });
            if (!messages.children.length)
                message(t("Ask me about a product, or tell me what to add to your cart or wishlist.",
                    "اسأليني عن منتج، أو احكيلي أي قطعة بدك أضيفها للسلة أو المفضلة."));
        } else toggle.focus();
    }
    toggle.addEventListener("click", () => setOpen(panel.hidden));
    root.querySelector(".eloura-assistant__close").addEventListener("click", () => setOpen(false));
    root.querySelector(".eloura-assistant__upload").addEventListener("click", () => imageInput.click());
    imageInput.addEventListener("change", () => {
        const file = imageInput.files && imageInput.files[0];
        if (file) searchByImage(file);
    });
    root.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) setOpen(false); });

    async function add(product, type) {
        if (busy) return;
        pendingAction = null;
        activeProduct = product;
        const url = type === "cart" ? product.cartUrl : product.wishUrl;
        const enabled = type === "cart" ? product.canBuy : product.canWish;
        if (!enabled || !url) {
            message(t("This product isn't available for that action.", "هذه القطعة غير متاحة للإضافة حاليًا."));
            return;
        }
        busy = true;
        try {
            const response = await fetch(url, {
                method: "POST", credentials: "same-origin",
                body: new URLSearchParams({ __RequestVerificationToken: token }),
                headers: { "X-Requested-With": "XMLHttpRequest" }
            });
            if (!response.ok) throw new Error("Request failed");
            const result = await response.json();
            if (result.success) {
                message(type === "cart"
                    ? t(`${product.name} was added to your cart.`, `تمت إضافة «${product.name}» إلى سلة التسوق.`)
                    : t(`${product.name} was added to your wishlist.`, `تمت إضافة «${product.name}» إلى المفضلة.`));
                if (window.AjaxCart && window.jQuery) {
                    try {
                        window.AjaxCart.success_process(result, product);
                    } catch (error) {
                        console.error("Cart display update failed after the item was saved.", error);
                    }
                }
            } else if (result.redirect) {
                const destination = new URL(result.redirect, location.href);
                const target = document.querySelector(type === "cart" ? "a.ico-cart" : "a.ico-wishlist");
                if (target && destination.origin === location.origin &&
                    destination.pathname.replace(/\/$/, "") === new URL(target.href).pathname.replace(/\/$/, "")) {
                    location.assign(destination.href);
                    return;
                }
                const p = message(t("Please review this item here.", "راجعي القطعة من هنا لإكمال العملية."));
                const a = document.createElement("a");
                a.href = result.redirect;
                a.textContent = t(" Open", " افتح");
                p.append(a);
            } else {
                const warning = Array.isArray(result.message) ? result.message.join(" ") : result.message;
                const detail = warning && new DOMParser().parseFromString(warning, "text/html").body.textContent.trim();
                message(detail || t("Could not add this item. Check its availability or open its details.",
                    "تعذرت الإضافة. تحققي من توفر القطعة أو افتحي تفاصيلها."));
            }
        } catch {
            message(t("Could not complete the request. Please try again.", "تعذر إكمال الطلب. حاولي مجددًا."));
        } finally { busy = false; }
    }
    function showProduct(product, container, featured) {
        const card = document.createElement("article");
        card.dir = "auto";
        card.className = "eloura-assistant__product" + (featured ? " is-featured" : "");
        const link = document.createElement("a");
        link.href = product.url;
        const images = Array.isArray(product.images) && product.images.length
            ? product.images : product.image ? [product.image] : [];
        let mainImage;
        if (images.length) {
            const img = document.createElement("img");
            img.src = images[0]; img.alt = product.name; img.loading = "lazy";
            mainImage = img;
            link.append(img);
        }
        const name = document.createElement("strong");
        name.textContent = product.name;
        link.append(name);
        card.append(link);
        if (images.length > 1) {
            const gallery = document.createElement("div");
            gallery.className = "eloura-assistant__gallery";
            gallery.setAttribute("aria-label", t("Product photos", "صور المنتج"));
            images.forEach((url, index) => {
                const button = document.createElement("button");
                button.type = "button";
                button.setAttribute("aria-label", t("Photo ", "صورة ") + (index + 1));
                button.setAttribute("aria-pressed", String(index === 0));
                const thumbnail = document.createElement("img");
                thumbnail.src = url; thumbnail.alt = ""; thumbnail.loading = "lazy";
                button.append(thumbnail);
                button.addEventListener("click", () => {
                    mainImage.src = url;
                    gallery.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === button)));
                });
                gallery.append(button);
            });
            card.append(gallery);
        }
        if (product.price) {
            const price = document.createElement("span");
            price.textContent = product.price;
            card.append(price);
        }
        if (product.description) {
            const description = document.createElement("p");
            description.className = "eloura-assistant__description";
            description.textContent = product.description;
            card.append(description);
        }
        if (featured && product.sku) {
            const sku = document.createElement("small");
            sku.textContent = t("SKU: ", "كود المنتج: ") + product.sku;
            card.append(sku);
        }
        const actions = document.createElement("div");
        for (const [type, label, enabled] of [
            ["cart", t("Add to cart", "أضف للسلة"), product.canBuy],
            ["wish", t("Wishlist", "المفضلة"), product.canWish]
        ]) {
            if (!enabled) continue;
            const button = document.createElement("button");
            button.type = "button"; button.textContent = label;
            button.addEventListener("click", () => add(product, type));
            actions.append(button);
        }
        card.append(actions);
        container.append(card);
    }
    function showProducts(products) {
        if (!products.length) return;
        const grid = document.createElement("div");
        grid.className = "eloura-assistant__products";
        if (products.length === 1) grid.classList.add("is-single");
        products.forEach(product => showProduct(product, grid, products.length === 1));
        messages.append(grid);
    }
    const normalize = s => (s || "").toLowerCase().replace(/[\u064B-\u065F\u0670ـ]/g, "")
        .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
        .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660))
        .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x6F0))
        .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

    const cartWords = new Set(["cart", "basket", "سله", "السله", "للسله", "لسله",
        "بالسله", "بسله", "عالسله", "عسله", "سلتي", "لسلتك"]);
    const wishlistWords = new Set(["wishlist", "favorite", "favorites", "favourite", "favourites",
        "مفضله", "المفضله", "للمفضله", "بالمفضله", "عالمفضله", "مفضلات", "المفضلات",
        "للمفضلات", "الرغبات", "للرغبات"]);
    const commandWords = new Set(["to", "the", "my", "a", "an", "please", "can", "you", "could",
        "in", "into", "on", "for", "me", "it", "this", "that", "shopping", "product", "item",
        "ع", "علي", "على", "الي", "ل", "في", "من", "بدي", "اريد", "ممكن", "لو", "سمحت",
        "رجاء", "فضلا", "ها", "ه", "هذه", "هذا", "هاي", "هذي", "هالقطعه", "هالمنتج",
        "القطعه", "قطعه", "المنتج", "منتج", "التسوق", "تسوق"]);
    const catalogOverviewWords = new Set([
        "products", "product", "items", "item", "catalog", "store", "shop", "list", "all",
        "منتج", "المنتج", "منتجات", "المنتجات", "منتجاتك", "منتجاتكم", "منتجاتنا",
        "البوردكت", "بوردكت", "برودكت", "البرودكت", "برودكتس", "الستور", "بالستور", "ستور",
        "المتجر", "بالمتجر", "متجر", "المحل", "بالمحل", "شو", "شنو", "ايش", "شوفي", "في",
        "عندي", "عندك", "عندكم", "عندنا", "الموجود", "الموجوده", "موجود", "موجوده", "متوفر", "متوفره",
        "what", "s", "do", "you", "have", "in", "the", "our", "my", "are", "there", "available", "show", "tell", "me", "see", "find", "from"
    ]);
    function isCatalogOverview(text) {
        const words = normalize(text).split(" ").filter(Boolean);
        return words.some(word => catalogOverviewWords.has(word)) &&
            words.every(word => catalogOverviewWords.has(word) || commandWords.has(word));
    }
    const isAddWord = word => /^(?:add|put)$/.test(word) ||
        /^(?:اضف|اضيف|تضيف|ضيف|ضف|حط|تحط|اضافه)(?:ي|لي|ها|ه|يها|يه|يلي|لنا)?$/.test(word);
    const ordinals = ["first الاول الاولي اول اولي", "second الثاني الثانيه ثاني ثانيه التاني تاني",
        "third الثالث الثالثه ثالث ثالثه", "fourth الرابع الرابعه رابع رابعه",
        "fifth الخامس الخامسه خامس خامسه", "sixth السادس السادسه سادس سادسه"];

    function parseAction(text) {
        const normalized = normalize(text);
        const words = normalized.split(" ").filter(Boolean);
        const wantsAdd = words.some(isAddWord);
        if (!wantsAdd) return { action: null, query: text };
        const action = words.some(word => wishlistWords.has(word)) ? "wish"
            : words.some(word => cartWords.has(word)) ? "cart" : pendingAction || "cart";
        const query = words.filter(word => !isAddWord(word) && !cartWords.has(word)
            && !wishlistWords.has(word) && !commandWords.has(word)).join(" ");
        return { action, query };
    }

    function selectProduct(query) {
        const normalized = normalize(query);
        const reference = normalized.replace(/^(?:(?:رقم|الخيار|المنتج|القطعه|item|product|number|the) )+/, "");
        const index = /^\d+$/.test(reference) ? Number(reference) - 1
            : ordinals.findIndex(group => group.split(" ").includes(reference));
        if (index >= 0) return previous[index] || null;
        const exact = previous.filter(product => normalize(product.name) === normalized ||
            (product.sku && normalize(product.sku) === normalized));
        if (exact.length === 1) return exact[0];
        if (!reference) return null;
        const matches = previous.filter(product => normalize(product.name).includes(reference));
        return matches.length === 1 ? matches[0] : null;
    }

    function askForProduct(action) {
        pendingAction = action;
        const destination = action === "cart" ? t("your cart", "السلة") : t("your wishlist", "المفضلة");
        if (previous.length) {
            const options = previous.map((product, index) => `${index + 1}. ${product.name}`).join("\n");
            message(t(`Which item should I add to ${destination}? Reply with its name or number.\n${options}`,
                `أي قطعة أضيفها إلى ${destination}؟ اكتبي اسمها أو رقمها.\n${options}`));
        } else {
            message(t(`Which product should I add to ${destination}? Tell me its name.`,
                `شو اسم المنتج اللي بدك أضيفه إلى ${destination}؟`));
        }
    }

    function currentProduct() {
        const details = document.querySelector(".product-details-page article[data-productid]");
        const name = details?.querySelector(".product-name h1")?.textContent.trim();
        return name ? { id: Number(details.dataset.productid), name } : null;
    }

    form.addEventListener("submit", async e => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text || busy) return;
        ar = /[\u0600-\u06FF]/.test(text);
        input.value = "";
        message(text, true);
        const normalized = normalize(text);
        const catalogOverview = isCatalogOverview(text);
        const parsed = parseAction(text);
        if (/^(?:cancel|no|لا|الغاء|الغيه|الغي|خلص|don t|do not)(?: |$)/.test(normalized) ||
            /^(?:ما|مش) (?:تضيف|ضيف|تضيفي|اضيف|تحط|حط)(?: |$)/.test(normalized)) {
            pendingAction = null;
            message(t("Okay, the addition is cancelled.", "تمام، ألغيت طلب الإضافة."));
            return;
        }
        if (parsed.action && /^(?:كيف|شلون|طريقه|how|can i|هل اقدر)(?: |$)/.test(normalized)) {
            message(t("Tell me to add a product to your cart, along with its name.",
                "احكيلي ضيفي للسلة واكتبي اسم المنتج، أو اختاري قطعة من اللي عرضتهم."));
            return;
        }
        // A new product-information request ends any unfinished add command.
        if (!parsed.action && /^(?:show|tell|describe|what|how|اعرض|اعطيني|احكيلي|احكي|خبرني|شو|كم|سعر|تفاصيل|معلومات|بدي اعرف)(?: |$)/.test(normalized))
            pendingAction = null;

        const action = parsed.action || pendingAction;
        let query = parsed.query;
        let productOnPage = null;
        if (action) {
            const affirmative = /^(?:yes|yeah|ok|okay|نعم|اه|اي|تمام|اكيد|اوكي)$/.test(normalized);
            const choice = query ? selectProduct(query) : activeProduct || (previous.length === 1 ? previous[0] : null);
            if (choice || (affirmative && previous.length === 1)) {
                await add(choice || previous[0], action);
                return;
            }
            if (affirmative && previous.length > 1) {
                askForProduct(action);
                return;
            }
            if (previous.length && /^(?:(?:رقم|number) )?\d+$/.test(normalize(query))) {
                askForProduct(action);
                return;
            }
            if (!query) {
                if (!previous.length) productOnPage = currentProduct();
                if (productOnPage) query = productOnPage.name;
                else {
                    askForProduct(action);
                    return;
                }
            }
        }
        busy = true;
        try {
            previous = await search(!action && catalogOverview ? t("products", "المنتجات") : query);
            activeProduct = previous.length === 1 ? previous[0] : null;
        } catch {
            previous = [];
            activeProduct = null;
            pendingAction = action;
            message(t("Search is unavailable right now.", "البحث غير متاح حاليًا."));
            return;
        } finally { busy = false; }
        if (!previous.length) {
            message(t("I couldn't find a matching item. Try a stone, color or product type.",
                "ما لقيت قطعة مطابقة. جرّبي اسم الحجر أو اللون أو نوع القطعة."));
            pendingAction = action;
        } else if (action) {
            const exact = previous.filter(product => normalize(product.name) === normalize(query) ||
                (product.sku && normalize(product.sku) === normalize(query)));
            const selected = productOnPage ? previous.find(product => product.id === productOnPage.id) :
                exact.length === 1 ? exact[0] : previous.length === 1 && previous[0].exactMatch ? previous[0] : null;
            if (selected) {
                showProducts([selected]);
                await add(selected, action);
            } else {
                showProducts(previous);
                askForProduct(action);
            }
        } else {
            pendingAction = null;
            const start = message(t("Here are matching items from the store:", "هاي قطع من المتجر حسب طلبك:"));
            showProducts(previous);
            messages.scrollTop += start.getBoundingClientRect().top - messages.getBoundingClientRect().top;
        }
    });
})();
