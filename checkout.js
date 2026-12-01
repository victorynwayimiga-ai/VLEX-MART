import { formatNaira, getNgnPrice, PRODUCT_BY_NAME } from "./catalog.js";
import { saveOrderToSession } from "./order-history.js";

const CART_STORAGE_KEY = "vlexmart-cart";
const deliveryForm = document.querySelector("#delivery-form");
const summaryItems = document.querySelector(".summary-items");
const checkoutLayout = document.querySelector(".checkout-layout");
const checkoutIntro = document.querySelector(".checkout-intro");
const checkoutError = document.querySelector(".checkout-error");
const placeOrderButton = document.querySelector(".place-order-button");
const paymentInfoNote = document.querySelector(".payment-info-note");
const bankTransferPreview = document.querySelector(".bank-transfer-preview");
const confirmation = document.querySelector(".order-confirmation");
const orderCart = readCart();

function getCartTotal() {
    return orderCart.reduce(
        (sum, { name }) => sum + getNgnPrice(PRODUCT_BY_NAME.get(name)),
        0
    );
}

function readCart() {
    try {
        const storedCart = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
        return Array.isArray(storedCart)
            ? storedCart
                .filter((item) => item && typeof item.name === "string" && PRODUCT_BY_NAME.has(item.name))
                .map(({ name }) => ({ name }))
            : [];
    } catch (error) {
        console.error("Could not read the saved cart.", error);
        return [];
    }
}

function renderSummary() {
    if (!orderCart.length) {
        summaryItems.innerHTML = '<p class="checkout-empty">Your cart is empty. <a href="index.html#products">Browse products</a></p>';
        document.querySelector(".summary-subtotal").textContent = formatNaira(0);
        document.querySelector(".summary-total").textContent = formatNaira(0);
        placeOrderButton.disabled = true;
        checkoutError.textContent = "Add at least one product before continuing to payment.";
        return;
    }

    orderCart.forEach(({ name }) => {
        const product = PRODUCT_BY_NAME.get(name);
        const row = document.createElement("article");
        row.className = "summary-product";

        const image = document.createElement("img");
        image.src = product.image;
        image.alt = "";

        const productName = document.createElement("h3");
        productName.textContent = product.name;

        const price = document.createElement("strong");
        price.textContent = formatNaira(getNgnPrice(product));

        row.append(image, productName, price);
        summaryItems.append(row);
    });

    const total = getCartTotal();
    document.querySelector(".summary-subtotal").textContent = formatNaira(total);
    document.querySelector(".summary-total").textContent = formatNaira(total);
}

async function updatePaymentNote() {
    const selectedPayment = deliveryForm.querySelector('input[name="payment"]:checked')?.value;
    bankTransferPreview.hidden = true;
    if (selectedPayment === "cash-on-delivery") {
        paymentInfoNote.textContent = "No payment is taken now. This request is saved as awaiting confirmation; delivery coverage must be confirmed by the store.";
        placeOrderButton.firstChild.textContent = "Place cash-on-delivery request ";
    } else if (selectedPayment === "bank-transfer") {
        paymentInfoNote.textContent = "Loading the store’s bank transfer details…";
        placeOrderButton.firstChild.textContent = "Get bank transfer details ";
        try {
            const response = await fetch("/api/orders/bank-transfer-details");
            const result = await response.json().catch(() => null);
            if (!response.ok) {
                throw new Error(result?.error || "Bank transfer details are unavailable.");
            }
            if (deliveryForm.querySelector('input[name="payment"]:checked')?.value !== "bank-transfer") return;
            const bankAccount = result?.bankAccount;
            if (
                !bankAccount ||
                typeof bankAccount.bankName !== "string" ||
                typeof bankAccount.accountName !== "string" ||
                typeof bankAccount.accountNumber !== "string"
            ) {
                throw new Error("The store did not return valid bank transfer details.");
            }
            bankTransferPreview.querySelector("[data-preview-total]").textContent = formatNaira(getCartTotal());
            bankTransferPreview.querySelector("[data-preview-bank-name]").textContent = bankAccount.bankName;
            bankTransferPreview.querySelector("[data-preview-account-name]").textContent = bankAccount.accountName;
            bankTransferPreview.querySelector("[data-preview-account-number]").textContent = bankAccount.accountNumber;
            bankTransferPreview.hidden = false;
            paymentInfoNote.textContent = "Submit your order request to receive a reference for the transfer. Payment is not confirmed until the store verifies the deposit.";
        } catch (error) {
            if (deliveryForm.querySelector('input[name="payment"]:checked')?.value === "bank-transfer") {
                paymentInfoNote.textContent = error instanceof Error
                    ? error.message
                    : "Bank transfer details are unavailable.";
            }
        }
    } else {
        paymentInfoNote.textContent = "Paystack processes card details directly; VlexMart does not collect them.";
        placeOrderButton.firstChild.textContent = "Continue to payment ";
    }
}

function showOrderRequestConfirmation(order, customerName, bankAccount = null) {
    try {
        saveOrderToSession(order);
    } catch (error) {
        console.error("Order request was saved on the server, but browser history could not be updated.", error);
    }

    try {
        localStorage.removeItem(CART_STORAGE_KEY);
    } catch (error) {
        console.error("Order request was saved, but the browser cart could not be cleared.", error);
    }

    placeOrderButton.disabled = true;
    checkoutLayout.hidden = true;
    checkoutIntro.hidden = true;
    confirmation.hidden = false;
    const bankTransferDetails = confirmation.querySelector(".bank-transfer-details");
    if (bankAccount) {
        confirmation.querySelector(".eyebrow").textContent = "Transfer pending";
        confirmation.querySelector("h2").textContent = "Complete your bank transfer.";
        confirmation.querySelector(".confirmation-mark").classList.add("is-pending");
        confirmation.querySelector(".confirmation-mark").textContent = "!";
        confirmation.querySelector(".confirmation-copy").textContent =
            `Thanks, ${customerName}. Transfer exactly ${formatNaira(order.total)} using the details below. Your order remains pending until the store verifies the deposit; this page does not confirm payment.`;
        bankTransferDetails.querySelector("[data-bank-name]").textContent = bankAccount.bankName;
        bankTransferDetails.querySelector("[data-account-name]").textContent = bankAccount.accountName;
        bankTransferDetails.querySelector("[data-account-number]").textContent = bankAccount.accountNumber;
        bankTransferDetails.querySelector("[data-transfer-amount]").textContent = formatNaira(order.total);
        bankTransferDetails.querySelector("[data-transfer-reference]").textContent = order.reference;
        bankTransferDetails.hidden = false;
    } else {
        confirmation.querySelector(".confirmation-copy").textContent =
            `Thanks, ${customerName}. Your ${formatNaira(order.total)} cash-on-delivery request is recorded. The store must confirm delivery coverage before it is fulfilled; no payment has been taken yet.`;
        bankTransferDetails.hidden = true;
    }
    confirmation.querySelector(".confirmation-number").textContent = `Order reference: ${order.reference}`;
    confirmation.querySelector(".confirmation-track-link").href =
        `track-order.html?reference=${encodeURIComponent(order.reference)}`;
    window.scrollTo({ top: 0, behavior: "smooth" });
}

deliveryForm.querySelectorAll('input[name="payment"]').forEach((option) => {
    option.addEventListener("change", updatePaymentNote);
});

deliveryForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    checkoutError.textContent = "";

    if (!orderCart.length) {
        checkoutError.textContent = "Your cart is empty. Add a product before continuing to payment.";
        return;
    }
    if (!deliveryForm.reportValidity() || placeOrderButton.disabled) return;

    const formData = new FormData(deliveryForm);
    const selectedPayment = formData.get("payment");
    if (!["paystack", "cash-on-delivery", "bank-transfer"].includes(selectedPayment)) {
        checkoutError.textContent = "Choose a payment method before continuing.";
        return;
    }

    const customer = {
        email: formData.get("email"),
        phone: formData.get("phone"),
        firstName: formData.get("firstName"),
        lastName: formData.get("lastName"),
        address: formData.get("address"),
        city: formData.get("city"),
        region: formData.get("region"),
        postalCode: formData.get("postalCode"),
        country: formData.get("country")
    };
    const payload = {
        items: orderCart.map(({ name }) => name),
        customer
    };

    placeOrderButton.disabled = true;
    placeOrderButton.firstChild.textContent = selectedPayment === "paystack"
        ? "Connecting to Paystack… "
        : "Saving order request… ";

    try {
        const endpoint = selectedPayment === "cash-on-delivery"
            ? "/api/orders/cash-on-delivery"
            : selectedPayment === "bank-transfer"
                ? "/api/orders/bank-transfer"
                : "/api/payments/initialize";
        const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const result = await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(result?.error || "Secure payment could not be started. Please try again.");
        }

        if (selectedPayment === "cash-on-delivery" || selectedPayment === "bank-transfer") {
            const isBankTransfer = selectedPayment === "bank-transfer";
            if (
                !result?.order ||
                result.order.paymentMethod !== (isBankTransfer ? "bank_transfer" : "cash_on_delivery") ||
                result.order.status !== (isBankTransfer ? "awaiting_transfer" : "awaiting_confirmation")
            ) {
                throw new Error("The store did not confirm the order request. Please try again.");
            }
            const bankAccount = result.bankAccount;
            if (
                isBankTransfer &&
                (!bankAccount ||
                    typeof bankAccount.bankName !== "string" ||
                    typeof bankAccount.accountName !== "string" ||
                    typeof bankAccount.accountNumber !== "string")
            ) {
                throw new Error("The store did not return valid bank transfer details. Please contact the store.");
            }
            showOrderRequestConfirmation(
                result.order,
                `${customer.firstName} ${customer.lastName}`.trim(),
                isBankTransfer ? bankAccount : null
            );
            return;
        }

        const authorizationUrl = new URL(result?.authorizationUrl);
        if (authorizationUrl.protocol !== "https:" || authorizationUrl.hostname !== "checkout.paystack.com") {
            throw new Error("Paystack did not return a trusted checkout link. Please try again.");
        }
        window.location.assign(authorizationUrl.href);
    } catch (error) {
        console.error("Could not complete the selected checkout method.", error);
        checkoutError.textContent = error instanceof Error
            ? error.message
            : "Secure payment could not be started. Please try again.";
        placeOrderButton.disabled = false;
        updatePaymentNote();
    }
});

updatePaymentNote();
renderSummary();
