import { createHmac, timingSafeEqual } from "node:crypto";
import { getNgnPrice, PRODUCT_BY_NAME, toKobo } from "./catalog.js";

export class HttpError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}

function requiredText(value, label, maximumLength) {
    if (typeof value !== "string") {
        throw new HttpError(400, `Enter a valid ${label}.`);
    }

    const text = value.trim();
    if (!text || text.length > maximumLength || /[\u0000-\u001f\u007f]/.test(text)) {
        throw new HttpError(400, `Enter a valid ${label}.`);
    }
    return text;
}

export function buildCheckoutOrder(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new HttpError(400, "Checkout details are missing or invalid.");
    }

    const customer = payload.customer;
    if (!customer || typeof customer !== "object" || Array.isArray(customer)) {
        throw new HttpError(400, "Enter your contact and delivery details.");
    }

    const email = requiredText(customer.email, "email address", 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new HttpError(400, "Enter a valid email address.");
    }

    const phone = requiredText(customer.phone, "phone number", 32);
    const delivery = {
        firstName: requiredText(customer.firstName, "first name", 80),
        lastName: requiredText(customer.lastName, "last name", 80),
        address: requiredText(customer.address, "street address", 200),
        city: requiredText(customer.city, "city", 100),
        region: requiredText(customer.region, "state or region", 100),
        postalCode: requiredText(customer.postalCode, "postal code", 30),
        country: requiredText(customer.country, "country", 80)
    };

    if (!Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 50) {
        throw new HttpError(400, "Your cart must contain between 1 and 50 items.");
    }

    const items = payload.items.map((item) => {
        const name = typeof item === "string" ? item : item?.name;
        if (typeof name !== "string" || !PRODUCT_BY_NAME.has(name)) {
            throw new HttpError(400, "Your cart contains an item that is no longer available.");
        }

        const product = PRODUCT_BY_NAME.get(name);
        return {
            name: product.name,
            image: product.image,
            priceNgn: getNgnPrice(product)
        };
    });

    const amountKobo = items.reduce((total, item) => total + toKobo(item.priceNgn), 0);
    if (!Number.isSafeInteger(amountKobo) || amountKobo < 1) {
        throw new HttpError(400, "The order total is invalid.");
    }

    return { email, phone, delivery, items, amountKobo };
}

export function verifyPaystackSignature(rawBody, signature, secretKey) {
    if (typeof signature !== "string" || !/^[a-f0-9]{128}$/i.test(signature)) return false;
    const expected = createHmac("sha512", secretKey).update(rawBody).digest();
    const received = Buffer.from(signature, "hex");
    return received.length === expected.length && timingSafeEqual(received, expected);
}

export function isVerifiedPaystackPayment(transaction, order) {
    return Boolean(
        transaction &&
        transaction.status === "success" &&
        transaction.reference === order.reference &&
        transaction.currency === "NGN" &&
        transaction.amount === order.amountKobo &&
        typeof transaction.customer?.email === "string" &&
        transaction.customer.email.toLowerCase() === order.email
    );
}

export function toPublicOrder(order) {
    return {
        reference: order.reference,
        placedAt: order.placedAt,
        paidAt: order.paidAt,
        paymentMethod: order.paymentMethod,
        status: order.paymentStatus,
        items: order.items.map(({ name, priceNgn }) => ({ name, price: priceNgn })),
        total: order.amountKobo / 100
    };
}
