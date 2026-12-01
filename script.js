import { formatNaira, getNgnPrice, PRODUCT_BY_NAME, USD_TO_NGN_RATE } from "./catalog.js";

const signupForm = document.querySelector(".signup-form");
const formStatus = document.querySelector(".form-status");

signupForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = new FormData(signupForm).get("email");
    formStatus.textContent = `Thanks! We’ll send next steps to ${email}.`;
    signupForm.reset();
});

const productSearchDialog = document.querySelector("#product-search-dialog");
const productSearchToggle = document.querySelector(".search-toggle");
const productSearchClose = document.querySelector(".product-search-close");
const productSearchForm = document.querySelector(".product-search-form");
const productSearchInput = document.querySelector("#product-search-input");
const productSearchStatus = document.querySelector(".catalog-search-status");
const productSearchMessage = document.querySelector(".catalog-search-message");
const productSearchClear = document.querySelector(".catalog-search-clear");
const productCards = [...document.querySelectorAll(".product-card")];

productCards.forEach((card) => {
    const name = card.querySelector(".add-to-cart")?.dataset.product;
    const product = PRODUCT_BY_NAME.get(name);
    if (!product) {
        const addButton = card.querySelector(".add-to-cart");
        if (addButton) addButton.disabled = true;
        console.error(`No trusted catalog price was found for "${name || "unnamed product"}".`);
        return;
    }

    const currentPrice = card.querySelector(".deal-pricing strong") || card.querySelector(".product-info strong");
    if (currentPrice) currentPrice.textContent = formatNaira(getNgnPrice(product));

    const compareAtPrice = card.querySelector(".deal-pricing del");
    if (compareAtPrice && Number.isFinite(product.compareAtUsd)) {
        compareAtPrice.textContent = formatNaira(product.compareAtUsd * USD_TO_NGN_RATE);
    }
});

if (productSearchDialog && productSearchToggle && productSearchForm && productSearchInput) {
    const normalizeSearchText = (value) => value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase();

    productSearchToggle.addEventListener("click", () => {
        productSearchInput.value = "";
        productSearchDialog.showModal();
        productSearchInput.focus();
    });

    productSearchClose?.addEventListener("click", () => productSearchDialog.close());
    productSearchDialog.addEventListener("click", (event) => {
        if (event.target === productSearchDialog) productSearchDialog.close();
    });
    productSearchDialog.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            event.preventDefault();
            productSearchDialog.close();
        }
    });

    const resetProductSearch = () => {
        productCards.forEach((card) => { card.hidden = false; });
        document.querySelectorAll(".product-grid").forEach((grid) => { grid.hidden = false; });
        document.querySelectorAll(".more-products-heading").forEach((heading) => { heading.hidden = false; });
        if (productSearchStatus) productSearchStatus.hidden = true;
        productSearchInput.value = "";
    };

    productSearchForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const query = productSearchInput.value.trim();
        const searchTerms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
        if (!searchTerms.length) return;

        productSearchDialog.close();
        if (window.vlexShowLoading) await window.vlexShowLoading("Finding your products");

        const matches = [];
        productCards.forEach((card) => {
            const productName = card.querySelector("[data-product]")?.dataset.product || "";
            const productDetails = card.querySelector(".product-info")?.textContent || "";
            const productImage = card.querySelector(".product-image img");
            const imageDetails = productImage
                ? `${productImage.alt} ${productImage.getAttribute("src") || ""}`
                : "";
            const searchKeywords = card.dataset.searchKeywords || "";
            const searchableText = normalizeSearchText(
                `${productName} ${productDetails} ${imageDetails} ${searchKeywords}`
            );
            const isMatch = searchTerms.every((term) => searchableText.includes(term));
            card.hidden = !isMatch;
            if (isMatch) matches.push(card);
        });

        document.querySelectorAll(".product-grid").forEach((grid) => {
            grid.hidden = !grid.querySelector(".product-card:not([hidden])");
        });
        document.querySelectorAll(".more-products-heading").forEach((heading) => {
            heading.hidden = Boolean(heading.nextElementSibling?.hidden);
        });

        if (productSearchStatus && productSearchMessage) {
            productSearchStatus.hidden = false;
            productSearchMessage.textContent = matches.length
                ? `${matches.length} ${matches.length === 1 ? "product" : "products"} found for “${query}”.`
                : `No products found for “${query}”. Try another keyword.`;
        }

        document.querySelector(".products, .offers-catalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    productSearchClear?.addEventListener("click", resetProductSearch);

    document.querySelectorAll("[data-search-term]").forEach((button) => {
        button.addEventListener("click", () => {
            productSearchInput.value = button.dataset.searchTerm;
            productSearchForm.requestSubmit();
        });
    });
}

const sourcingDialog = document.querySelector("#sourcing-dialog");
const featureDetails = {
    sourcing: {
        eyebrow: "01 / Product sourcing",
        titleLead: "Find your next",
        titleHighlight: "best seller.",
        description: "Explore a thoughtfully arranged range of products, compare prices, and choose what fits your store.",
        steps: [
            ["Browse by category", "Explore tech, home, fashion, and more."],
            ["Review each product", "Check the listing and price before you choose."],
            ["Build your collection", "Add the products you want to feature."]
        ],
        note: "Supplier integrations are not connected in this preview.",
        action: "Explore products",
        target: "#products",
        visualTitle: "THE SOURCING DESK",
        visualSubtitle: "Curate your next collection",
        previewLabel: "TECH PICK",
        previewCaption: "Everyday essentials",
        image: "img/Sleek Black Wireless Headphones.png",
        imageAlt: "Wireless headphones",
        secondaryLabel: "HOME PICK",
        secondaryCaption: "Made for living",
        secondaryImage: "img/coffe table.avif",
        secondaryAlt: "Modern wooden coffee table",
        orbitOne: "Curated",
        orbitTwo: "Ready to explore",
        visualFooter: "PICKS FOR YOUR STORE"
    },
    shipping: {
        eyebrow: "02 / Automated shipping",
        titleLead: "Orders on the move.",
        titleHighlight: "Made simpler.",
        description: "Follow a clear fulfillment journey from a new order through parcel preparation and delivery.",
        steps: [
            ["Receive new orders", "Keep incoming purchases together."],
            ["Prepare each parcel", "Use a simple, repeatable dispatch flow."],
            ["Follow delivery progress", "Know which step comes next."]
        ],
        note: "Live carrier connections are not enabled in this preview.",
        action: "See how it works",
        target: "#how-it-works",
        visualTitle: "FULFILLMENT FLOW",
        visualSubtitle: "From order to doorstep",
        previewLabel: "ORDER JOURNEY",
        previewCaption: "A clearer delivery flow",
        image: "img/Fully Stocked Samsung Fridge Advertisement.png",
        imageAlt: "Modern refrigerator product",
        secondaryLabel: "HOME PICK",
        secondaryCaption: "Ready for dispatch",
        secondaryImage: "img/digital-air fryer.avif",
        secondaryAlt: "Digital air fryer product",
        orbitOne: "Packed",
        orbitTwo: "On the way",
        visualFooter: "DELIVERY FLOW PREVIEW"
    },
    payments: {
        eyebrow: "03 / Secure payments",
        titleLead: "A smoother",
        titleHighlight: "way to pay.",
        description: "Make checkout easier to follow by showing shoppers clear order details and payment choices.",
        steps: [
            ["Choose a payment method", "Present available options clearly."],
            ["Review the order", "Keep totals and item details easy to check."],
            ["Confirm with confidence", "Show customers what happens next."]
        ],
        note: "Card processing is not connected; checkout currently demonstrates cash on delivery.",
        action: "See how it works",
        target: "#how-it-works",
        visualTitle: "CHECKOUT PREVIEW",
        visualSubtitle: "Clear details, calm checkout",
        previewLabel: "PAYMENT FLOW",
        previewCaption: "A reassuring checkout",
        image: "img/Samsung Galaxy S25 Ultra Showcase.png",
        imageAlt: "Smartphone product",
        secondaryLabel: "POWER PICK",
        secondaryCaption: "A useful add-on",
        secondaryImage: "img/Sleek Black 20,000mAh Power Bank.png",
        secondaryAlt: "Portable power bank product",
        orbitOne: "Clear totals",
        orbitTwo: "Protected flow",
        visualFooter: "PAYMENT EXPERIENCE"
    },
    analytics: {
        eyebrow: "04 / Sales analytics",
        titleLead: "See what drives",
        titleHighlight: "your next sale.",
        description: "Turn store activity into a simple snapshot to help spot popular products and emerging trends.",
        steps: [
            ["Watch visitor trends", "See which products are getting attention."],
            ["Compare product interest", "Look for patterns across your collection."],
            ["Plan your next move", "Use what you learn to guide promotions."]
        ],
        note: "Analytics shown here are a preview; no live store data is connected.",
        action: "See how it works",
        target: "#how-it-works",
        visualTitle: "STORE SNAPSHOT",
        visualSubtitle: "Small signals, smarter choices",
        previewLabel: "SALES INSIGHTS",
        previewCaption: "Spot your next opportunity",
        image: "img/HP Laptop with Windows 11 Start Menu.png",
        imageAlt: "Laptop product",
        secondaryLabel: "HOME TECH",
        secondaryCaption: "More to explore",
        secondaryImage: "img/Vivid 4K Smart TV Home Screen.png",
        secondaryAlt: "Smart television product",
        orbitOne: "Product trends",
        orbitTwo: "Store activity",
        visualFooter: "ANALYTICS PREVIEW"
    },
    branding: {
        eyebrow: "05 / Branding tools",
        titleLead: "Make your storefront",
        titleHighlight: "feel like yours.",
        description: "Shape a recognizable shop with a considered look, a consistent product mix, and a clear brand story.",
        steps: [
            ["Choose a visual direction", "Pick colors and a style that fit your shop."],
            ["Keep your look consistent", "Carry your identity across product pages."],
            ["Feature products with care", "Create a collection that feels intentional."]
        ],
        note: "Branding controls are a concept preview and do not publish changes.",
        action: "Start building",
        target: "#signup",
        visualTitle: "YOUR BRAND STUDIO",
        visualSubtitle: "A little detail makes it yours",
        previewLabel: "BRAND MOMENT",
        previewCaption: "Make every detail count",
        image: "img/Sleek Black Nike Laptop Backpack.png",
        imageAlt: "Laptop backpack product",
        secondaryLabel: "HOME PICK",
        secondaryCaption: "Style your collection",
        secondaryImage: "img/coffe table.avif",
        secondaryAlt: "Modern coffee table product",
        orbitOne: "Your style",
        orbitTwo: "One clear story",
        visualFooter: "STORE IDENTITY PREVIEW"
    },
    support: {
        eyebrow: "06 / Priority support",
        titleLead: "A little help,",
        titleHighlight: "right on time.",
        description: "Get clear guidance while setting up products, preparing orders, and finding your next step.",
        steps: [
            ["Find setup guidance", "Get oriented with straightforward next steps."],
            ["Get clear answers", "Make common store tasks easier to understand."],
            ["Keep your momentum", "Spend less time stuck and more time building."]
        ],
        note: "Live agent support is not connected in this preview.",
        action: "See how it works",
        target: "#how-it-works",
        visualTitle: "SELLER HELP DESK",
        visualSubtitle: "Guidance for your next step",
        previewLabel: "HERE TO HELP",
        previewCaption: "Support for your store journey",
        image: "img/Sleek Black Wireless Headphones.png",
        imageAlt: "Wireless headphones product",
        secondaryLabel: "DAILY ESSENTIAL",
        secondaryCaption: "Another customer favorite",
        secondaryImage: "img/Rechargeable Triple-Fan Gadget Display.png",
        secondaryAlt: "Rechargeable fan product",
        orbitOne: "Friendly guidance",
        orbitTwo: "Keep moving",
        visualFooter: "SUPPORT EXPERIENCE"
    }
};

let featureActionTarget = "#products";

function openFeatureDialog(feature) {
    const details = featureDetails[feature];
    if (!details || !sourcingDialog) return;

    const find = (selector) => sourcingDialog.querySelector(selector);
    find("#feature-eyebrow").textContent = details.eyebrow;
    find(".feature-title-lead").textContent = details.titleLead;
    find(".feature-title-highlight").textContent = details.titleHighlight;
    find("#feature-description").textContent = details.description;
    find("#feature-note").textContent = details.note;
    find(".sourcing-action-label").textContent = details.action;
    find("#feature-visual-title").textContent = details.visualTitle;
    find("#feature-visual-subtitle").textContent = details.visualSubtitle;
    find(".sourcing-close").setAttribute("aria-label", `Close ${details.eyebrow.split("/")[1].trim()}`);
    find("#feature-preview-label").textContent = details.previewLabel;
    find("#feature-preview-caption").textContent = details.previewCaption;
    find("#feature-preview-image").src = details.image;
    find("#feature-preview-image").alt = details.imageAlt;
    find("#feature-orbit-one").textContent = details.orbitOne;
    find("#feature-orbit-two").textContent = details.orbitTwo;
    find("#feature-visual-footer").textContent = details.visualFooter;

    const secondaryImage = find("#feature-secondary-image");
    const secondaryCard = secondaryImage.closest(".sourcing-product-card");
    if (details.secondaryImage) {
        secondaryImage.src = details.secondaryImage;
        secondaryImage.alt = details.secondaryAlt;
        find("#feature-secondary-label").textContent = details.secondaryLabel;
        find("#feature-secondary-caption").textContent = details.secondaryCaption;
        secondaryCard.hidden = false;
    } else {
        secondaryCard.hidden = true;
    }

    sourcingDialog.querySelectorAll("[data-feature-step-title]").forEach((element, index) => {
        element.textContent = details.steps[index][0];
    });
    sourcingDialog.querySelectorAll("[data-feature-step-copy]").forEach((element, index) => {
        element.textContent = details.steps[index][1];
    });

    const visual = find("#feature-visual");
    visual.dataset.feature = feature;
    featureActionTarget = details.target;
    sourcingDialog.showModal();
}

document.querySelectorAll(".feature-btn").forEach((button) => {
    button.addEventListener("click", () => {
        if (button.dataset.feature) {
            openFeatureDialog(button.dataset.feature);
            return;
        }
        document.querySelector("#products")?.scrollIntoView({ behavior: "smooth" });
    });
});

sourcingDialog?.querySelector(".sourcing-close")?.addEventListener("click", () => sourcingDialog.close());
sourcingDialog?.querySelector(".sourcing-browse")?.addEventListener("click", () => {
    sourcingDialog.close();
    document.querySelector(featureActionTarget)?.scrollIntoView({ behavior: "smooth" });
});
sourcingDialog?.addEventListener("click", (event) => {
    if (event.target === sourcingDialog) sourcingDialog.close();
});

const cartDrawer = document.querySelector(".cart-drawer");
const cartOverlay = document.querySelector(".cart-overlay");
const cartItemsContainer = document.querySelector(".cart-items");
const cartCount = document.querySelector(".cart-count");
const cartTotal = document.querySelector(".cart-total strong");
const checkoutButton = document.querySelector(".checkout-button");
const cartToggles = document.querySelectorAll(".cart-toggle, .view-cart");

let cart = [];

try {
    const storedCart = JSON.parse(localStorage.getItem("vlexmart-cart") || "[]");
    cart = Array.isArray(storedCart)
        ? storedCart
            .filter((item) => item && typeof item.name === "string" && PRODUCT_BY_NAME.has(item.name))
            .map(({ name }) => ({ name }))
        : [];
} catch (error) {
    console.error("Could not read the saved cart.", error);
    cart = [];
}

function saveCart() {
    localStorage.setItem("vlexmart-cart", JSON.stringify(cart));
}

function openCart() {
    cartDrawer.classList.add("is-open");
    cartDrawer.setAttribute("aria-hidden", "false");
    cartOverlay.hidden = false;
    cartToggles.forEach((toggle) => toggle.setAttribute("aria-expanded", "true"));
    document.body.style.overflow = "hidden";
    document.querySelector(".cart-close")?.focus();
}

function closeCart() {
    cartDrawer.classList.remove("is-open");
    cartDrawer.setAttribute("aria-hidden", "true");
    cartOverlay.hidden = true;
    cartToggles.forEach((toggle) => toggle.setAttribute("aria-expanded", "false"));
    document.body.style.overflow = "";
}

function renderCart() {
    cartCount.textContent = cart.length;
    checkoutButton.disabled = cart.length === 0;

    if (!cart.length) {
        cartItemsContainer.innerHTML = `
            <div class="empty-cart">
                <div><strong>Your cart is empty</strong>Add a product to get started.</div>
            </div>`;
        cartTotal.textContent = formatNaira(0);
        return;
    }

    cartItemsContainer.innerHTML = cart.map((item, index) => `
        <article class="cart-item">
            <img src="${PRODUCT_BY_NAME.get(item.name).image}" alt="">
            <div>
                <h3>${item.name}</h3>
                <p>${formatNaira(getNgnPrice(PRODUCT_BY_NAME.get(item.name)))}</p>
            </div>
            <button class="remove-item" type="button" data-index="${index}" aria-label="Remove ${item.name}">×</button>
        </article>
    `).join("");

    const total = cart.reduce((sum, item) => sum + getNgnPrice(PRODUCT_BY_NAME.get(item.name)), 0);
    cartTotal.textContent = formatNaira(total);

    document.querySelectorAll(".remove-item").forEach((button) => {
        button.addEventListener("click", () => {
            cart.splice(Number(button.dataset.index), 1);
            saveCart();
            renderCart();
        });
    });
}

document.querySelectorAll(".add-to-cart").forEach((button) => {
    button.addEventListener("click", () => {
        const name = button.dataset.product;
        if (!PRODUCT_BY_NAME.has(name)) {
            button.disabled = true;
            console.error(`Cannot add "${name}" because it is not in the trusted product catalog.`);
            return;
        }

        cart.push({ name });
        saveCart();
        renderCart();

        button.classList.add("is-added");
        button.textContent = "Added!";
        window.setTimeout(() => {
            button.classList.remove("is-added");
            button.textContent = "Add to cart";
        }, 1400);
        button.setAttribute("aria-label", `${name} added to cart`);
    });
});

cartToggles.forEach((toggle) => toggle.addEventListener("click", openCart));
checkoutButton.addEventListener("click", () => {
    if (cart.length) {
        if (window.vlexNavigate) window.vlexNavigate("checkout.html");
        else window.location.href = "checkout.html";
    }
});
document.querySelector(".cart-close")?.addEventListener("click", closeCart);
cartOverlay?.addEventListener("click", closeCart);
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && cartDrawer.classList.contains("is-open")) closeCart();
});

renderCart();

document.querySelectorAll(".chat-now").forEach((button) => {
    button.addEventListener("click", () => {
        const card = button.closest(".product-card");
        const product = button.dataset.product;
        const details = card.querySelector(".product-info p")?.textContent || "";
        const price = card.querySelector(".product-info strong")?.textContent || "";
        const productImage = card.querySelector(".product-image img");
        const image = productImage?.getAttribute("src") || "";
        const imageDescription = productImage?.alt || "";
        const delivery = Boolean(card.querySelector(".deal-delivery"));
        const chatUrl = new URL("chat.html", window.location.href);

        chatUrl.searchParams.set("product", product);
        chatUrl.searchParams.set("details", details);
        chatUrl.searchParams.set("price", price);
        chatUrl.searchParams.set("image", image);
        chatUrl.searchParams.set("imageDescription", imageDescription);
        chatUrl.searchParams.set("delivery", String(delivery));

        if (window.vlexNavigate) window.vlexNavigate(chatUrl.href);
        else window.location.href = chatUrl.href;
    });
});