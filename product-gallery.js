const productGalleryDialog = document.createElement("dialog");
productGalleryDialog.className = "product-gallery";
productGalleryDialog.setAttribute("aria-label", "Product image gallery");
productGalleryDialog.innerHTML = `
    <div class="product-gallery-panel">
        <div class="product-gallery-toolbar">
            <span class="product-gallery-brand"><span aria-hidden="true">✦</span> VLEXMART / PRODUCT GALLERY</span>
            <button class="product-gallery-close" type="button" aria-label="Close image gallery">×</button>
        </div>
        <div class="product-gallery-stage">
            <img class="product-gallery-main-image" alt="">
            <div class="product-gallery-caption">
                <div>
                    <h2 class="product-gallery-name"></h2>
                    <p class="product-gallery-description"></p>
                </div>
                <strong class="product-gallery-price"></strong>
            </div>
        </div>
        <section class="product-gallery-related" aria-label="Related product images">
            <div class="product-gallery-related-heading">
                <h3>More to explore</h3>
                <span>Choose an image to view it</span>
            </div>
            <div class="product-gallery-thumbnails"></div>
        </section>
    </div>`;
document.body.append(productGalleryDialog);

const galleryMainImage = productGalleryDialog.querySelector(".product-gallery-main-image");
const galleryProductName = productGalleryDialog.querySelector(".product-gallery-name");
const galleryDescription = productGalleryDialog.querySelector(".product-gallery-description");
const galleryPrice = productGalleryDialog.querySelector(".product-gallery-price");
const galleryThumbnails = productGalleryDialog.querySelector(".product-gallery-thumbnails");
let galleryTrigger = null;
let galleryProducts = [];

function getGalleryProduct(card) {
    const image = card.querySelector(".product-image img");
    const productName = card.querySelector("[data-product]")?.dataset.product
        || card.querySelector(".product-info h3")?.textContent.trim()
        || image?.alt
        || "VlexMart product";

    return {
        card,
        image: image?.currentSrc || image?.src || "",
        alt: image?.alt || productName,
        name: productName,
        description: card.querySelector(".product-info p")?.textContent.trim() || "",
        price: card.querySelector(".product-info strong")?.textContent.trim() || ""
    };
}

function showGalleryProduct(product) {
    galleryMainImage.src = product.image;
    galleryMainImage.alt = product.alt;
    galleryProductName.textContent = product.name;
    galleryDescription.textContent = product.description;
    galleryPrice.textContent = product.price;

    galleryThumbnails.querySelectorAll(".product-gallery-thumbnail").forEach((thumbnail) => {
        thumbnail.setAttribute("aria-pressed", String(thumbnail.dataset.productName === product.name));
    });
}

function openProductGallery(image) {
    const card = image.closest(".product-card");
    if (!card) return;

    const selectedProduct = getGalleryProduct(card);
    const relatedCards = [...document.querySelectorAll(".product-card")]
        .filter((productCard) => productCard !== card && !productCard.hidden);
    const sameCollection = relatedCards.filter((productCard) => productCard.closest(".product-grid") === card.closest(".product-grid"));
    const otherProducts = relatedCards.filter((productCard) => productCard.closest(".product-grid") !== card.closest(".product-grid"));
    galleryProducts = [selectedProduct, ...sameCollection, ...otherProducts]
        .map((product) => product instanceof Element ? getGalleryProduct(product) : product)
        .filter((product) => product.image);
    galleryTrigger = image;

    galleryThumbnails.replaceChildren();
    galleryProducts.slice(1).forEach((product) => {
        const thumbnail = document.createElement("button");
        thumbnail.className = "product-gallery-thumbnail";
        thumbnail.type = "button";
        thumbnail.dataset.productName = product.name;
        thumbnail.setAttribute("aria-label", `View ${product.name}`);
        thumbnail.setAttribute("aria-pressed", "false");

        const thumbnailImage = document.createElement("img");
        thumbnailImage.src = product.image;
        thumbnailImage.alt = "";

        const thumbnailName = document.createElement("span");
        thumbnailName.textContent = product.name;

        thumbnail.append(thumbnailImage, thumbnailName);
        thumbnail.addEventListener("click", () => showGalleryProduct(product));
        galleryThumbnails.append(thumbnail);
    });

    showGalleryProduct(selectedProduct);
    productGalleryDialog.showModal();
}

document.querySelectorAll(".product-card .product-image img").forEach((image) => {
    image.tabIndex = 0;
    image.setAttribute("role", "button");
    image.setAttribute("aria-haspopup", "dialog");
    image.setAttribute("aria-label", `View larger image of ${getGalleryProduct(image.closest(".product-card")).name}`);

    image.addEventListener("click", () => openProductGallery(image));
    image.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openProductGallery(image);
        }
    });
});

productGalleryDialog.querySelector(".product-gallery-close").addEventListener("click", () => {
    productGalleryDialog.close();
});
productGalleryDialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        event.preventDefault();
        productGalleryDialog.close();
    }
});
productGalleryDialog.addEventListener("click", (event) => {
    if (event.target === productGalleryDialog) productGalleryDialog.close();
});
productGalleryDialog.addEventListener("close", () => {
    if (galleryTrigger?.isConnected) galleryTrigger.focus();
});
