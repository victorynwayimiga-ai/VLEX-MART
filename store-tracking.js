const accessForm = document.querySelector("#store-access-form");
const tokenInput = accessForm.elements.token;
const storeMessage = document.querySelector(".store-tracking-message");
const storeError = document.querySelector(".store-tracking-error");
const ordersSection = document.querySelector(".store-orders");
const orderList = document.querySelector(".store-order-list");
const emptyOrders = document.querySelector(".store-orders-empty");
const refreshButton = document.querySelector(".store-refresh-button");
const lockButton = document.querySelector(".store-lock-button");
let activeToken = "";

const shipmentStatuses = [
    ["processing", "Preparing order"],
    ["dispatched", "Dispatched"],
    ["in_transit", "In transit"],
    ["out_for_delivery", "Out for delivery"],
    ["delivered", "Delivered"],
    ["delivery_issue", "Delivery issue"]
];

const statusLabels = {
    awaiting_payment: "Awaiting payment",
    awaiting_confirmation: "Awaiting store confirmation",
    awaiting_transfer: "Awaiting bank transfer",
    order_received: "Payment confirmed · awaiting shipment updates",
    processing: "Preparing order",
    dispatched: "Dispatched",
    in_transit: "In transit",
    out_for_delivery: "Out for delivery",
    delivered: "Delivered",
    delivery_issue: "Delivery update needed"
};

function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function formatPrice(price) {
    return `₦${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 }).format(price)}`;
}

function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "Date unavailable"
        : new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function showError(message) {
    storeError.textContent = message;
    storeError.hidden = false;
}

async function requestJson(path, options = {}) {
    const response = await fetch(path, {
        cache: "no-store",
        ...options,
        headers: {
            Authorization: `Bearer ${activeToken}`,
            ...(options.headers || {})
        }
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
        const error = new Error(result?.error || "The store request could not be completed.");
        error.status = response.status;
        throw error;
    }
    return result;
}

function buildUpdateForm(order) {
    const form = createElement("form", "store-update-form");
    const title = createElement("h4", "", "Add shipment update");
    const grid = createElement("div", "store-update-grid");

    const statusLabel = createElement("label", "", "Shipment status");
    const statusSelect = document.createElement("select");
    statusSelect.name = "status";
    statusSelect.required = true;
    shipmentStatuses.forEach(([value, label]) => {
        const option = createElement("option", "", label);
        option.value = value;
        statusSelect.append(option);
    });
    if (shipmentStatuses.some(([value]) => value === order.currentStatus)) {
        statusSelect.value = order.currentStatus;
    }
    statusLabel.append(statusSelect);

    const noteLabel = createElement("label", "full-width", "Customer update");
    const note = document.createElement("textarea");
    note.name = "note";
    note.maxLength = 500;
    note.required = true;
    note.placeholder = "Example: Your parcel has left the Asaba dispatch centre.";
    noteLabel.append(note);

    const locationLabel = createElement("label", "", "Location (optional)");
    const location = document.createElement("input");
    location.name = "location";
    location.maxLength = 120;
    location.placeholder = "City, depot, or area";
    locationLabel.append(location);

    const carrierLabel = createElement("label", "", "Courier (optional)");
    const carrier = document.createElement("input");
    carrier.name = "carrier";
    carrier.maxLength = 100;
    carrier.placeholder = "Schoolville Limited Asaba";
    carrierLabel.append(carrier);

    const trackingNumberLabel = createElement("label", "", "Tracking number (optional)");
    const trackingNumber = document.createElement("input");
    trackingNumber.name = "trackingNumber";
    trackingNumber.maxLength = 100;
    trackingNumberLabel.append(trackingNumber);

    const trackingUrlLabel = createElement("label", "", "Courier tracking link (HTTPS only)");
    const trackingUrl = document.createElement("input");
    trackingUrl.name = "trackingUrl";
    trackingUrl.type = "url";
    trackingUrl.maxLength = 500;
    trackingUrl.placeholder = "https://...";
    trackingUrlLabel.append(trackingUrl);

    grid.append(statusLabel, locationLabel, carrierLabel, trackingNumberLabel, trackingUrlLabel, noteLabel);
    form.append(title, grid);

    const alreadyDelivered = order.currentStatus === "delivered";
    const canShip = !alreadyDelivered &&
        (order.paymentStatus === "paid" || order.paymentMethod === "cash_on_delivery");
    let helpMessage;
    if (alreadyDelivered) {
        helpMessage = "This order is already marked delivered. Shipment updates are locked.";
    } else if (!canShip) {
        helpMessage = order.paymentMethod === "bank_transfer"
            ? "Verify the deposit, then confirm receipt above before recording shipment updates."
            : "Shipment updates stay locked until the online payment is verified.";
    } else if (order.paymentMethod === "cash_on_delivery") {
        helpMessage = "Adding the first processing update confirms that the store accepts this cash-on-delivery order. Cash remains due on delivery.";
    } else {
        helpMessage = "Only record a milestone after it has actually happened. These updates are manual; no GPS data is generated.";
    }
    const helpText = createElement(
        "p",
        "store-update-help",
        helpMessage
    );
    form.append(helpText);

    const submit = createElement("button", "", "Save shipment update");
    submit.type = "submit";
    submit.disabled = !canShip;
    form.append(submit);
    const message = createElement("p", "store-update-status");
    message.setAttribute("role", "status");
    form.append(message);

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!canShip) return;
        submit.disabled = true;
        message.classList.remove("is-error");
        message.textContent = "Saving update…";
        const formData = new FormData(form);
        const payload = Object.fromEntries(formData.entries());
        try {
            await requestJson(`/api/admin/orders/${encodeURIComponent(order.reference)}/tracking`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            await loadOrders();
            storeMessage.textContent = "Shipment update saved.";
        } catch (error) {
            message.classList.add("is-error");
            message.textContent = error instanceof Error ? error.message : "Could not save this update.";
            submit.disabled = false;
        }
    });
    return form;
}

async function confirmBankTransfer(order, button) {
    const confirmed = window.confirm(
        "Only confirm this transfer after you have checked your bank account and verified the full amount."
    );
    if (!confirmed) return;

    button.disabled = true;
    storeMessage.textContent = "Confirming bank transfer…";
    storeError.hidden = true;
    try {
        await requestJson(
            `/api/admin/orders/${encodeURIComponent(order.reference)}/confirm-bank-transfer`,
            { method: "POST" }
        );
        await loadOrders();
        storeMessage.textContent = `Transfer for ${order.reference} confirmed.`;
    } catch (error) {
        showError(error instanceof Error ? error.message : "Could not confirm this transfer.");
        button.disabled = false;
    }
}

function renderOrder(order) {
    const card = createElement("article", "store-order-card");
    const heading = createElement("div", "store-order-heading");
    const title = createElement("h3", "", `${order.customerName} · ${order.reference}`);
    const date = createElement("time", "", formatDate(order.placedAt));
    date.dateTime = order.placedAt;
    heading.append(title, date);

    const paymentLabel = order.paymentMethod === "cash_on_delivery"
        ? "Cash due on delivery"
        : order.paymentMethod === "bank_transfer"
            ? order.paymentStatus === "paid" ? "Bank transfer received" : "Bank transfer awaiting confirmation"
            : "Paystack";
    const shipmentLabel = statusLabels[order.currentStatus] || order.currentStatus;
    const meta = createElement(
        "p",
        "store-order-meta",
        `${order.email} · ${order.phone} · ${paymentLabel} · Shipment: ${shipmentLabel} · ${formatPrice(order.total)}`
    );

    const details = createElement("div", "store-order-details");
    details.append(
        createElement("strong", "", "Ship to"),
        createElement("span", "", order.delivery.address),
        createElement("span", "", `${order.delivery.city}, ${order.delivery.region} ${order.delivery.postalCode}`),
        createElement("span", "", order.delivery.country),
        createElement("strong", "", "Items"),
        createElement("span", "", order.items.join(", "))
    );
    card.append(heading, meta, details);

    if (order.latestEvent) {
        const latest = order.latestEvent;
        const latestText = [
            `Latest: ${statusLabels[latest.status] || latest.status}`,
            latest.location,
            latest.note
        ].filter(Boolean).join(" · ");
        card.append(createElement("p", "store-order-latest", latestText));
    }

    if (order.paymentMethod === "bank_transfer" && order.paymentStatus === "awaiting_transfer") {
        const confirmButton = createElement("button", "store-confirm-transfer", "Confirm transfer received");
        confirmButton.type = "button";
        confirmButton.addEventListener("click", () => confirmBankTransfer(order, confirmButton));
        card.append(confirmButton);
    }
    card.append(buildUpdateForm(order));
    return card;
}

async function loadOrders() {
    storeError.hidden = true;
    storeMessage.textContent = "Loading orders…";
    refreshButton.disabled = true;
    try {
        const result = await requestJson("/api/admin/orders");
        if (!Array.isArray(result?.orders)) throw new TypeError("The server returned an invalid order list.");
        orderList.replaceChildren(...result.orders.map(renderOrder));
        emptyOrders.hidden = result.orders.length > 0;
        ordersSection.hidden = false;
        storeMessage.textContent = `${result.orders.length} recent order${result.orders.length === 1 ? "" : "s"} loaded.`;
    } catch (error) {
        if (error?.status === 401) activeToken = "";
        showError(error instanceof Error ? error.message : "Could not load store orders.");
        storeMessage.textContent = "";
        if (error?.status === 401) ordersSection.hidden = true;
    } finally {
        refreshButton.disabled = false;
    }
}

accessForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    activeToken = String(new FormData(accessForm).get("token") || "");
    tokenInput.value = "";
    if (!activeToken) return;
    await loadOrders();
});

refreshButton.addEventListener("click", loadOrders);

function lockDashboard() {
    activeToken = "";
    orderList.replaceChildren();
    ordersSection.hidden = true;
}

lockButton.addEventListener("click", () => {
    lockDashboard();
    storeError.hidden = true;
    storeMessage.textContent = "Store dashboard locked.";
});

window.addEventListener("pagehide", lockDashboard);
