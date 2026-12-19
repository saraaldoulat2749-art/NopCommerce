(() => {
    "use strict";

    const mediaPath = document.querySelector('meta[name="eloura-media-path"]')?.content;
    if (!mediaPath) return;

    const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
    const selector = 'img[src*="/images/thumbs/"], a[href*="/images/thumbs/"]';

    function repair(element) {
        if (!element.matches(selector)) return;
        const attribute = element.tagName === "IMG" ? "src" : "href";
        const value = element.getAttribute(attribute);
        try {
            const url = new URL(value, location.href);
            if (url.origin !== location.origin && loopbackHosts.has(url.hostname) &&
                ["http:", "https:"].includes(url.protocol) && url.pathname.startsWith(mediaPath)) {
                // Use the current storefront for previously cached local thumbnail URLs.
                element.setAttribute(attribute, url.pathname + url.search + url.hash);
            }
        } catch {
            // Leave other image sources and CDN URLs as supplied by the storefront.
        }
    }

    function inspect(element) {
        if (element.nodeType !== Node.ELEMENT_NODE) return;
        repair(element);
        element.querySelectorAll(selector).forEach(repair);
    }

    const observer = new MutationObserver(records => {
        for (const record of records) {
            if (record.type === "attributes") repair(record.target);
            else record.addedNodes.forEach(inspect);
        }
    });
    observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["src", "href"]
    });
    inspect(document.documentElement);
})();
