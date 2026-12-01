const lookupForm = document.querySelector("#tracking-lookup");
const lookupButton = lookupForm.querySelector("button");
const trackingError = document.querySelector(".tracking-error");
const trackingResult = document.querySelector(".tracking-result");
const trackingSteps = document.querySelector(".tracking-steps");
const trackingEvents = document.querySelector(".tracking-events");
const noTrackingEvents = document.querySelector(".tracking-no-events");

const steps = [
    { status: "order_received", title: "Order received" },
    { status: "confirmation", title: "Payment or store confirmation" },
    { status: "processing", title: "Preparing order" },
    { status: "dispatched", title: "Dispatched" },
    { status: "in_transit", title: "In transit" },
    { status: "out_for_delivery", title: "Out for delivery" },
    { status: "delivered", title: "Delivered" }
];

const statusLabels = {
    awaiting_payment: "Awaiting payment",
    awaiting_confirmation: "Awaiting store confirmation",
    awaiting_transfer: "Awaiting bank transfer",
    order_received: "Payment confirmed · awaiting shipment updates",
    processing: "Preparing your order",
    dispatched: "Dispatched",
    in_transit: "In transit",
    out_for_delivery: "Out for delivery",
    delivered: "Delivered",
    delivery_issue: "Delivery update needed"
};

const stepIndexByStatus = new Map([
    ["order_received", 1],
    ["awaiting_payment", 1],
    ["awaiting_confirmation", 1],
    ["awaiting_transfer", 1],
    ["processing", 2],
    ["dispatched", 3],
    ["in_transit", 4],
    ["out_for_delivery", 5],
    ["delivered", 6]
]);

function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "Date unavailable"
        : new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function getStepIndex(tracking) {
    if (tracking.currentStatus !== "delivery_issue") {
        return stepIndexByStatus.get(tracking.currentStatus) ?? 1;
    }

    for (let index = tracking.events.length - 1; index >= 0; index -= 1) {
        const eventStep = stepIndexByStatus.get(tracking.events[index].status);
        if (eventStep !== undefined) return eventStep;
    }
    return 2;
}

function renderSteps(tracking) {
    const currentIndex = getStepIndex(tracking);
    trackingSteps.replaceChildren();
    steps.forEach((step, index) => {
        const item = createElement("li", "tracking-step");
        if (index < currentIndex) item.classList.add("is-complete");
        if (index === currentIndex) item.classList.add("is-current");

        const marker = createElement("span", "tracking-step-marker", index < currentIndex ? "✓" : "");
        const label = createElement("span", "tracking-step-label", step.title);
        item.append(marker, label);
        trackingSteps.append(item);
    });
}

function renderEvents(events) {
    trackingEvents.replaceChildren();
    noTrackingEvents.hidden = events.length > 0;

    events.slice().reverse().forEach((event) => {
        const item = createElement("li", "tracking-event");
        const heading = createElement("div", "tracking-event-heading");
        const label = statusLabels[event.status] || "Shipment update";
        heading.append(
            createElement("strong", "", label),
            createElement("time", "", formatDate(event.updatedAt))
        );
        item.append(heading, createElement("p", "", event.note));

        const details = [event.carrier, event.trackingNumber, event.location].filter(Boolean);
        if (details.length) item.append(createElement("small", "", details.join(" · ")));

        if (typeof event.trackingUrl === "string" && event.trackingUrl) {
            try {
                const url = new URL(event.trackingUrl);
                if (url.protocol === "https:") {
                    const link = createElement("a", "", "Open courier tracking");
                    link.href = url.href;
                    link.target = "_blank";
                    link.rel = "noopener noreferrer";
                    item.append(link);
                }
            } catch (error) {
                console.error("Ignoring an invalid courier tracking URL.", error);
            }
        }
        trackingEvents.append(item);
    });
}

function showTracking(tracking) {
    if (
        !tracking ||
        typeof tracking.reference !== "string" ||
        typeof tracking.currentStatus !== "string" ||
        !Array.isArray(tracking.events)
    ) {
        throw new TypeError("The tracking service returned invalid order details.");
    }

    document.querySelector(".tracking-reference").textContent = tracking.reference;
    document.querySelector(".tracking-current-status").textContent =
        statusLabels[tracking.currentStatus] || "Status unavailable";
    renderSteps(tracking);
    renderEvents(tracking.events);
    trackingResult.hidden = false;
}

lookupForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    trackingError.hidden = true;
    trackingResult.hidden = true;
    lookupButton.disabled = true;
    lookupButton.firstChild.textContent = "Looking up order… ";

    const formData = new FormData(lookupForm);
    const lookup = {
        reference: String(formData.get("reference") || "").trim(),
        email: String(formData.get("email") || "").trim()
    };

    try {
        const response = await fetch("/api/orders/track", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(lookup),
            cache: "no-store"
        });
        const result = await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(result?.error || "Order tracking is unavailable.");
        }
        showTracking(result?.tracking);
    } catch (error) {
        console.error("Could not load VlexMart tracking details.", error);
        trackingError.textContent = error instanceof Error
            ? error.message
            : "Could not load tracking details. Open VlexMart through its Node server or deployed website.";
        trackingError.hidden = false;
    } finally {
        lookupButton.disabled = false;
        lookupButton.firstChild.textContent = "Find my order ";
    }
});

const referenceFromUrl = new URLSearchParams(window.location.search).get("reference");
if (referenceFromUrl) lookupForm.elements.reference.value = referenceFromUrl;
