const chatParams = new URLSearchParams(window.location.search);
const chatProduct = chatParams.get("product")?.trim() || "VlexMart product";
const chatDetails = chatParams.get("details")?.trim() || "A product from the VlexMart collection.";
const chatPrice = chatParams.get("price")?.trim() || "";
const chatImage = chatParams.get("image")?.trim() || "";
const chatImageDescription = chatParams.get("imageDescription")?.trim() || "";
const chatFreeDelivery = chatParams.get("delivery") === "true";
const chatMessages = document.querySelector(".chat-messages");
const chatForm = document.querySelector(".chat-compose");
const chatInput = document.querySelector("#chat-message");

document.title = `${chatProduct} Chat | VlexMart`;
document.querySelector(".chat-product-name").textContent = chatProduct;
document.querySelector(".chat-product-details").textContent = chatDetails;
document.querySelector(".chat-product-price").textContent = chatPrice;

if (chatImage) {
    const imageUrl = new URL(chatImage, window.location.href);
    if (imageUrl.origin === window.location.origin) {
        const image = document.querySelector(".chat-product-image");
        image.src = imageUrl.href;
        image.alt = chatImageDescription || chatProduct;
    }
}

document.querySelector(".chat-welcome").textContent =
    `Hi! I can help you with ${chatProduct}${chatPrice ? `, listed at ${chatPrice}` : ""}. What would you like to know?`;

function addMessage(text, sender) {
    const message = document.createElement("article");
    message.className = `chat-message chat-message-${sender}`;

    if (sender === "assistant") {
        const avatar = document.createElement("span");
        avatar.className = "chat-message-avatar";
        avatar.setAttribute("aria-hidden", "true");
        avatar.textContent = "V";
        message.append(avatar);
    }

    const content = document.createElement("div");
    const author = document.createElement("p");
    author.className = "chat-message-author";
    author.textContent = sender === "assistant" ? "VlexMart assistant" : "You";

    const bubble = document.createElement("p");
    bubble.className = "chat-bubble";
    bubble.textContent = text;

    content.append(author, bubble);
    message.append(content);
    chatMessages.append(message);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function getAssistantReply(message) {
    const question = message.toLocaleLowerCase();
    const listingFacts = [chatDetails, chatImageDescription].filter(Boolean).join(". ");

    if (/\b(thank\s+you|thanks|thx|appreciate(?:\s+it)?)\b/.test(question)) {
        return "You are warmly welcome for using VlexMart!";
    }

    if (/\b(hello|hi|hey|good morning|good afternoon|good evening)\b/.test(question)) {
        return `Hello! I'm happy to help with ${chatProduct}. You can ask me about its listed details, price, or delivery.`;
    }

    if (/\b(price|cost|how much|pricing)\b/.test(question)) {
        return chatPrice
            ? `${chatProduct} is currently listed at ${chatPrice}.`
            : `I don't have a price listed for ${chatProduct} on this page. Please check the product listing for the latest price.`;
    }

    if (/\b(delivery|deliver|shipping|ship|arrive)\b/.test(question)) {
        return chatFreeDelivery
            ? `Free delivery is included with this featured deal.`
            : `Delivery options and any charges are confirmed during checkout for ${chatProduct}.`;
    }

    if (/\b(return|refund|exchange|warranty|guarantee)\b/.test(question)) {
        return `I can't confirm return, refund, or warranty terms in this preview. Please check with the store before placing an order.`;
    }

    if (/\b(available|availability|in stock|stock|quantity)\b/.test(question)) {
        return `I don't have live stock information for ${chatProduct}. Please check the store listing before ordering.`;
    }

    if (/\b(human|person|agent|someone|support|contact)\b/.test(question)) {
        return `This is a local assistant preview, so it isn't connected to a live person. You can still ask me about the product, its listed price, or delivery information shown here.`;
    }

    if (/\b(color|colour)\b/.test(question)) {
        const colors = listingFacts.match(/\b(black|white|red|blue|teal|green|silver|stainless steel|gold|brown|wooden|cream|gray|grey)\b/gi);
        return colors
            ? `The listing describes ${chatProduct} as ${[...new Set(colors.map((color) => color.toLocaleLowerCase()))].join(", ")}.`
            : `The listing doesn't specify the color of ${chatProduct}, so I don't want to guess.`;
    }

    if (/\b(size|dimension|width|height|length|weight|material|made of|capacity|mah|storage|connectivity|wifi|wi-fi|bluetooth|compatib|battery|power|watt|resolution|speed|range|screen|voltage|port)\b/.test(question)) {
        const detailTerms = question
            .replace(/wi[\s-]?fi/g, "wifi")
            .split(/\W+/)
            .filter((term) => term.length > 2 && !["does", "have", "what", "which", "with", "from", "about", "product"].includes(term));
        const relevantFacts = [chatProduct, ...listingFacts.split(/[.;,]/)]
            .map((fact) => fact.trim())
            .filter((fact) => {
                const normalizedFact = fact.toLocaleLowerCase().replace(/wi[\s-]?fi/g, "wifi");
                return fact && detailTerms.length > 0 && detailTerms.every((term) => normalizedFact.includes(term));
            });
        return relevantFacts.length
            ? `The product listing says: ${relevantFacts.join(". ")}.`
            : `The listing doesn't provide that specification for ${chatProduct}, so I can't confirm it accurately.`;
    }

    if (/\b(detail|about|what|feature|describe|tell me|product|it)\b/.test(question)) {
        return listingFacts
            ? `${chatProduct}: ${listingFacts}. That's the information available in the product listing; specifications not shown there aren't confirmed.`
            : `I don't have further listing details for ${chatProduct} beyond its name${chatPrice ? ` and price of ${chatPrice}` : ""}.`;
    }

    return `I want to give you accurate information. I can confirm ${chatProduct}${chatDetails ? ` is listed as ${chatDetails}` : ""}${chatPrice ? ` at ${chatPrice}` : ""}${chatFreeDelivery ? " with free delivery" : ""}. I don't have additional specifications in this listing.`;
}

function sendMessage(text) {
    const trimmedMessage = text.trim();
    if (!trimmedMessage) return;

    addMessage(trimmedMessage, "user");
    addMessage(getAssistantReply(trimmedMessage), "assistant");
}

chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    sendMessage(chatInput.value);
    chatInput.value = "";
    chatInput.focus();
});

document.querySelectorAll("[data-prompt]").forEach((button) => {
    button.addEventListener("click", () => sendMessage(button.dataset.prompt));
});
