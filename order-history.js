export const ORDER_HISTORY_KEY = "vlexmart-orders";

export function saveOrderToSession(order) {
    const savedOrders = JSON.parse(sessionStorage.getItem(ORDER_HISTORY_KEY) || "[]");
    if (!Array.isArray(savedOrders)) {
        throw new TypeError("Saved order history is not a list.");
    }

    const updatedOrders = [
        order,
        ...savedOrders.filter((savedOrder) => savedOrder?.reference !== order.reference)
    ].slice(0, 20);
    sessionStorage.setItem(ORDER_HISTORY_KEY, JSON.stringify(updatedOrders));
}
