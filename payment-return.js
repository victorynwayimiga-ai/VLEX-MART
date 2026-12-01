import { saveOrderToSession } from "./order-history.js";

const paymentMark = document.querySelector("#payment-mark");
const paymentEyebrow = document.querySelector("#payment-eyebrow");
const paymentTitle = document.querySelector("#payment-title");
const paymentCopy = document.querySelector("#payment-copy");
const paymentReference = document.querySelector("#payment-reference");
const paymentTrackLink = document.querySelector(".payment-track-link");

function showFailure(message, reference = "") {
    paymentMark.textContent = "!";
    paymentMark.classList.add("is-failure");
    paymentEyebrow.textContent = "Payment not confirmed";
    paymentTitle.textContent = "We couldn’t verify this payment.";
    paymentCopy.textContent = message;
    paymentReference.textContent = reference ? `Keep this reference: ${reference}` : "";
}

async function verifyPayment() {
    const parameters = new URLSearchParams(window.location.search);
    const reference = parameters.get("reference") || parameters.get("trxref") || "";
    if (!reference) {
        showFailure("No payment reference was returned. If you completed payment, contact the store with your Paystack receipt.");
        return;
    }

    paymentReference.textContent = `Reference: ${reference}`;
    try {
        const response = await fetch(`/api/payments/verify?reference=${encodeURIComponent(reference)}`, {
            cache: "no-store"
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.order || result.order.status !== "paid") {
            showFailure(
                result?.error || "Payment has not been confirmed. If you were charged, keep your reference and contact the store.",
                reference
            );
            return;
        }

        let historySaved = true;
        try {
            saveOrderToSession(result.order);
        } catch (error) {
            historySaved = false;
            console.error("Payment was verified, but browser order history could not be saved.", error);
        }
        try {
            localStorage.removeItem("vlexmart-cart");
        } catch (error) {
            console.error("Payment was verified, but the browser cart could not be cleared.", error);
        }

        paymentMark.textContent = "✓";
        paymentEyebrow.textContent = "Payment confirmed";
        paymentTitle.textContent = "Your order is paid.";
        paymentCopy.textContent = historySaved
            ? "Paystack confirmed your NGN payment. This verified order is saved in this browser session."
            : "Paystack confirmed your NGN payment. Keep your reference; browser order history could not be saved.";
        paymentReference.textContent = `Reference: ${result.order.reference}`;
        paymentTrackLink.href = `track-order.html?reference=${encodeURIComponent(result.order.reference)}`;
    } catch (error) {
        console.error("Could not verify the returned Paystack payment.", error);
        showFailure(
            "We could not reach the payment verification service. Do not pay again yet; keep your reference and contact the store.",
            reference
        );
    }
}

verifyPayment();
