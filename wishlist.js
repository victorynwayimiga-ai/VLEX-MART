const WISHLIST_STORAGE_KEY = "vlexmart-demo-wishlist";
const profileWishlistList = document.querySelector(".profile-wishlist-list");
const profileWishlistEmpty = document.querySelector(".profile-wishlist-empty");
const profileWishlistError = document.querySelector(".profile-wishlist-error");
let savedProducts = [];
let wishlistAvailable = true;

try {
    const storedWishlist = JSON.parse(sessionStorage.getItem(WISHLIST_STORAGE_KEY) || "[]");
    if (!Array.isArray(storedWishlist) || storedWishlist.some((product) => typeof product !== "string")) {
        throw new TypeError("Saved wishlist data is invalid.");
    }
    savedProducts = [...new Set(storedWishlist)];
} catch (error) {
    console.error("Could not read the demo wishlist.", error);
    wishlistAvailable = false;
    if (profileWishlistError) profileWishlistError.hidden = false;
}

function updateWishlistButtons() {
    document.querySelectorAll(".wishlist-toggle").forEach((button) => {
        const productName = button.dataset.productName;
        const isSaved = savedProducts.includes(productName);
        button.textContent = isSaved ? "♥" : "♡";
        button.setAttribute("aria-pressed", String(isSaved));
        button.setAttribute(
            "aria-label",
            wishlistAvailable
                ? `${isSaved ? "Remove" : "Save"} ${productName} ${isSaved ? "from" : "to"} your wishlist`
                : "Wishlist unavailable in this tab"
        );
        button.title = isSaved ? "Remove from wishlist" : "Save to wishlist";
        button.disabled = !wishlistAvailable;
    });
}

function renderProfileWishlist() {
    if (!profileWishlistList || !profileWishlistEmpty) return;

    profileWishlistList.replaceChildren();
    profileWishlistEmpty.hidden = savedProducts.length > 0 || !wishlistAvailable;

    savedProducts.forEach((productName) => {
        const row = document.createElement("article");
        row.className = "profile-wishlist-item";

        const name = document.createElement("strong");
        name.textContent = productName;

        const removeButton = document.createElement("button");
        removeButton.className = "profile-wishlist-remove";
        removeButton.type = "button";
        removeButton.textContent = "Remove";
        removeButton.setAttribute("aria-label", `Remove ${productName} from your wishlist`);
        removeButton.addEventListener("click", () => updateSavedProducts(
            savedProducts.filter((savedProduct) => savedProduct !== productName)
        ));

        row.append(name, removeButton);
        profileWishlistList.append(row);
    });
}

function updateSavedProducts(nextProducts) {
    try {
        sessionStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(nextProducts));
    } catch (error) {
        console.error("Could not update the demo wishlist.", error);
        wishlistAvailable = false;
        if (profileWishlistError) profileWishlistError.hidden = false;
        updateWishlistButtons();
        renderProfileWishlist();
        return;
    }

    savedProducts = nextProducts;
    updateWishlistButtons();
    renderProfileWishlist();
}

document.querySelectorAll(".product-card").forEach((card) => {
    const productName = card.querySelector(".add-to-cart")?.dataset.product;
    const productImage = card.querySelector(".product-image");
    if (!productName || !productImage) return;

    const button = document.createElement("button");
    button.className = "wishlist-toggle";
    button.type = "button";
    button.dataset.productName = productName;
    button.addEventListener("click", () => {
        const nextProducts = savedProducts.includes(productName)
            ? savedProducts.filter((savedProduct) => savedProduct !== productName)
            : [...savedProducts, productName];
        updateSavedProducts(nextProducts);
    });

    productImage.append(button);
});

updateWishlistButtons();
renderProfileWishlist();
