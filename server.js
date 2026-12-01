import { createReadStream, existsSync, mkdirSync, readFileSync } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import {
    buildCheckoutOrder,
    HttpError,
    isVerifiedPaystackPayment,
    toPublicOrder,
    verifyPaystackSignature
} from "./payment-domain.js";

const WEB_ROOT = dirname(fileURLToPath(import.meta.url));
const PAYSTACK_API_URL = "https://api.paystack.co";
const MAX_JSON_BYTES = 64 * 1024;
const MAX_WEBHOOK_BYTES = 256 * 1024;
const TRACKING_STATUSES = new Set([
    "processing",
    "dispatched",
    "in_transit",
    "out_for_delivery",
    "delivered",
    "delivery_issue"
]);
const CONTENT_TYPES = new Map([
    [".avif", "image/avif"],
    [".css", "text/css; charset=utf-8"],
    [".gif", "image/gif"],
    [".html", "text/html; charset=utf-8"],
    [".jpeg", "image/jpeg"],
    [".jpg", "image/jpeg"],
    [".js", "text/javascript; charset=utf-8"],
    [".png", "image/png"],
    [".svg", "image/svg+xml"],
    [".webp", "image/webp"]
]);

function loadEnvironmentFile() {
    const envPath = join(WEB_ROOT, ".env");
    if (!existsSync(envPath)) return;

    const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
    lines.forEach((line) => {
        const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
        if (!match || process.env[match[1]] !== undefined) return;
        const value = match[2].replace(/^(['"])(.*)\1$/, "$2");
        process.env[match[1]] = value;
    });
}

function sendJson(response, statusCode, payload) {
    response.writeHead(statusCode, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
    });
    response.end(JSON.stringify(payload));
}

async function readRequestBody(request, maximumBytes) {
    const chunks = [];
    let length = 0;
    for await (const chunk of request) {
        length += chunk.length;
        if (length > maximumBytes) throw new HttpError(413, "Request body is too large.");
        chunks.push(chunk);
    }
    return Buffer.concat(chunks);
}

async function readJsonRequest(request, maximumBytes = MAX_JSON_BYTES) {
    if (!String(request.headers["content-type"] || "").toLowerCase().includes("application/json")) {
        throw new HttpError(415, "Send checkout details as JSON.");
    }

    const rawBody = await readRequestBody(request, maximumBytes);
    try {
        return JSON.parse(rawBody.toString("utf8"));
    } catch {
        throw new HttpError(400, "Request body contains invalid JSON.");
    }
}

function createDatabase(databasePath) {
    if (databasePath !== ":memory:") mkdirSync(dirname(databasePath), { recursive: true });
    const database = new DatabaseSync(databasePath);
    database.exec(`
        PRAGMA foreign_keys = ON;
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS orders (
            reference TEXT PRIMARY KEY,
            email TEXT NOT NULL,
            phone TEXT NOT NULL,
            delivery_json TEXT NOT NULL,
            payment_method TEXT NOT NULL DEFAULT 'paystack',
            currency TEXT NOT NULL CHECK (currency = 'NGN'),
            amount_kobo INTEGER NOT NULL CHECK (amount_kobo > 0),
            payment_status TEXT NOT NULL,
            placed_at TEXT NOT NULL,
            paid_at TEXT
        );
        CREATE TABLE IF NOT EXISTS order_items (
            reference TEXT NOT NULL REFERENCES orders(reference) ON DELETE CASCADE,
            position INTEGER NOT NULL,
            name TEXT NOT NULL,
            price_ngn INTEGER NOT NULL CHECK (price_ngn >= 0),
            PRIMARY KEY (reference, position)
        );
        CREATE TABLE IF NOT EXISTS tracking_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reference TEXT NOT NULL REFERENCES orders(reference) ON DELETE CASCADE,
            status TEXT NOT NULL CHECK (status IN (
                'processing', 'dispatched', 'in_transit',
                'out_for_delivery', 'delivered', 'delivery_issue'
            )),
            note TEXT NOT NULL,
            location TEXT NOT NULL,
            carrier TEXT NOT NULL,
            tracking_number TEXT NOT NULL,
            tracking_url TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS tracking_events_reference_id
            ON tracking_events(reference, id);
    `);
    const orderColumns = database.prepare("PRAGMA table_info(orders)").all();
    if (!orderColumns.some((column) => column.name === "payment_method")) {
        database.exec("ALTER TABLE orders ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'paystack'");
    }
    return database;
}

function configuredDatabasePath() {
    const configuredPath = process.env.DATABASE_PATH;
    if (!configuredPath) return resolve(WEB_ROOT, "data", "vlexmart.sqlite");
    if (configuredPath === ":memory:") return configuredPath;
    return resolve(WEB_ROOT, configuredPath);
}

function configuredBankTransferDetails() {
    const bankName = process.env.BANK_TRANSFER_BANK_NAME?.trim();
    const accountName = process.env.BANK_TRANSFER_ACCOUNT_NAME?.trim();
    const accountNumber = process.env.BANK_TRANSFER_ACCOUNT_NUMBER?.trim();
    if (
        !bankName ||
        bankName.length > 100 ||
        !accountName ||
        accountName.length > 100 ||
        !accountNumber ||
        accountNumber.length > 34 ||
        !/^(?=.*\d)[A-Za-z0-9 -]{6,34}$/.test(accountNumber)
    ) {
        return null;
    }

    return { bankName, accountName, accountNumber };
}

function getTrackingEvents(database, reference) {
    return database.prepare(`
        SELECT id, status, note, location, carrier, tracking_number, tracking_url, updated_at
        FROM tracking_events
        WHERE reference = ?
        ORDER BY id
    `).all(reference).map((event) => ({
        id: event.id,
        status: event.status,
        note: event.note,
        location: event.location,
        carrier: event.carrier,
        trackingNumber: event.tracking_number,
        trackingUrl: event.tracking_url,
        updatedAt: event.updated_at
    }));
}

function currentTrackingStatus(order, events) {
    if (events.length) return events[events.length - 1].status;
    if (order.paymentStatus === "awaiting_transfer") return "awaiting_transfer";
    if (order.paymentMethod === "cash_on_delivery" && order.paymentStatus === "awaiting_confirmation") {
        return "awaiting_confirmation";
    }
    if (order.paymentStatus !== "paid") return "awaiting_payment";
    return "order_received";
}

function validateTrackingUpdate(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new HttpError(400, "Tracking update details are missing or invalid.");
    }

    const requiredText = (value, label, maxLength) => {
        if (typeof value !== "string") throw new HttpError(400, `Enter a valid ${label}.`);
        const text = value.trim();
        if (!text || text.length > maxLength || /[\u0000-\u001f\u007f]/.test(text)) {
            throw new HttpError(400, `Enter a valid ${label}.`);
        }
        return text;
    };
    const optionalText = (value, label, maxLength) => {
        if (value === undefined || value === null || value === "") return "";
        return requiredText(value, label, maxLength);
    };

    if (typeof payload.status !== "string" || !TRACKING_STATUSES.has(payload.status)) {
        throw new HttpError(400, "Choose a valid shipment status.");
    }

    const trackingUrl = optionalText(payload.trackingUrl, "tracking link", 500);
    if (trackingUrl) {
        let parsedUrl;
        try {
            parsedUrl = new URL(trackingUrl);
        } catch {
            throw new HttpError(400, "Enter a valid HTTPS tracking link.");
        }
        if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password) {
            throw new HttpError(400, "Enter a valid HTTPS tracking link.");
        }
    }

    return {
        status: payload.status,
        note: requiredText(payload.note, "tracking update", 500),
        location: optionalText(payload.location, "location", 120),
        carrier: optionalText(payload.carrier, "courier name", 100),
        trackingNumber: optionalText(payload.trackingNumber, "tracking number", 100),
        trackingUrl
    };
}

function assertTrackingAdmin(request, configuredToken) {
    if (typeof configuredToken !== "string" || configuredToken.length < 32) {
        throw new HttpError(503, "Store tracking updates are not configured.");
    }

    const match = /^Bearer ([^\s]+)$/i.exec(String(request.headers.authorization || ""));
    if (!match) throw new HttpError(401, "Store authentication is required.");

    const expectedDigest = createHash("sha256").update(configuredToken).digest();
    const providedDigest = createHash("sha256").update(match[1]).digest();
    if (!timingSafeEqual(expectedDigest, providedDigest)) {
        throw new HttpError(401, "Store authentication failed.");
    }
}

function isValidOrderReference(reference) {
    return typeof reference === "string" && /^VLX-[0-9a-f-]{36}$/i.test(reference);
}

function normalizeOrderReference(reference) {
    return `VLX-${reference.slice(4).toLowerCase()}`;
}

function assertPaymentConfiguration(secretKey, baseUrl, environment) {
    if (!isValidSecretKey(secretKey)) {
        throw new HttpError(503, "Paystack is not configured for this store yet. Use manual bank transfer or cash on delivery.");
    }

    let base;
    try {
        base = new URL(baseUrl);
    } catch {
        throw new HttpError(503, "The payment return address is not configured correctly.");
    }
    if (
        !["http:", "https:"].includes(base.protocol) ||
        !base.hostname ||
        base.username ||
        base.password
    ) {
        throw new HttpError(503, "The payment return address is not configured correctly.");
    }

    if (secretKey.startsWith("sk_live_") && base.protocol !== "https:") {
        throw new HttpError(503, "Live payments require an HTTPS website address.");
    }
    if (environment === "production" && (!secretKey.startsWith("sk_live_") || base.protocol !== "https:")) {
        throw new HttpError(503, "Live payments require a live Paystack key and an HTTPS website address.");
    }

    return base;
}

function isValidSecretKey(secretKey) {
    return typeof secretKey === "string" && /^sk_(test|live)_[A-Za-z0-9]+$/.test(secretKey);
}

function parseProviderResponse(response, text) {
    let payload;
    try {
        payload = JSON.parse(text);
    } catch {
        throw new HttpError(502, "Paystack returned an unreadable response. Please try again.");
    }

    if (!response.ok || payload.status !== true) {
        throw new HttpError(502, "Paystack could not process this request. Please try again.");
    }
    return payload;
}

async function callPaystack(fetchImpl, secretKey, endpoint, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
        const response = await fetchImpl(`${PAYSTACK_API_URL}${endpoint}`, {
            ...options,
            signal: controller.signal,
            headers: {
                Authorization: `Bearer ${secretKey}`,
                "Content-Type": "application/json",
                ...options.headers
            }
        });
        const text = await response.text();
        return parseProviderResponse(response, text);
    } catch (error) {
        if (error instanceof HttpError) throw error;
        throw new HttpError(502, "Could not connect to Paystack. Please try again.");
    } finally {
        clearTimeout(timeout);
    }
}

function orderFromDatabase(database, reference) {
    const row = database.prepare(`
        SELECT reference, email, phone, delivery_json, payment_method, amount_kobo, currency,
               payment_status, placed_at, paid_at
        FROM orders
        WHERE reference = ?
    `).get(reference);
    if (!row) return null;

    const items = database.prepare(`
        SELECT name, price_ngn
        FROM order_items
        WHERE reference = ?
        ORDER BY position
    `).all(reference).map((item) => ({ name: item.name, priceNgn: item.price_ngn }));

    return {
        reference: row.reference,
        email: row.email,
        phone: row.phone,
        delivery: JSON.parse(row.delivery_json),
        paymentMethod: row.payment_method,
        amountKobo: row.amount_kobo,
        currency: row.currency,
        paymentStatus: row.payment_status,
        placedAt: row.placed_at,
        paidAt: row.paid_at,
        items
    };
}

function persistOrder(database, order, reference, placedAt, paymentMethod, paymentStatus) {
    database.exec("BEGIN IMMEDIATE");
    try {
        database.prepare(`
            INSERT INTO orders
                (reference, email, phone, delivery_json, payment_method, currency, amount_kobo, payment_status, placed_at)
            VALUES (?, ?, ?, ?, ?, 'NGN', ?, ?, ?)
        `).run(
            reference,
            order.email,
            order.phone,
            JSON.stringify(order.delivery),
            paymentMethod,
            order.amountKobo,
            paymentStatus,
            placedAt
        );

        const insertItem = database.prepare(`
            INSERT INTO order_items (reference, position, name, price_ngn)
            VALUES (?, ?, ?, ?)
        `);
        order.items.forEach((item, position) => {
            insertItem.run(reference, position, item.name, item.priceNgn);
        });
        database.exec("COMMIT");
    } catch (error) {
        database.exec("ROLLBACK");
        throw error;
    }
}

async function verifyAndMarkPaid(database, fetchImpl, secretKey, reference) {
    const order = orderFromDatabase(database, reference);
    if (!order) throw new HttpError(404, "This payment reference was not found.");
    if (order.paymentMethod !== "paystack") {
        throw new HttpError(400, "This order does not have a Paystack payment.");
    }
    if (order.paymentStatus === "paid") return order;

    const response = await callPaystack(
        fetchImpl,
        secretKey,
        `/transaction/verify/${encodeURIComponent(reference)}`
    );
    if (!isVerifiedPaystackPayment(response.data, order)) {
        throw new HttpError(409, "Payment is not confirmed yet. If you were charged, keep your reference and contact the store.");
    }

    const paidAt = new Date().toISOString();
    database.prepare(`
        UPDATE orders
        SET payment_status = 'paid', paid_at = COALESCE(paid_at, ?)
        WHERE reference = ?
    `).run(paidAt, reference);
    return orderFromDatabase(database, reference);
}

function staticFilePath(pathname) {
    let decodedPath;
    try {
        decodedPath = decodeURIComponent(pathname);
    } catch {
        return null;
    }

    const relativePath = decodedPath === "/" ? "index.html" : decodedPath.replace(/^[/\\]+/, "");
    const filePath = resolve(WEB_ROOT, relativePath);
    const relativePathFromRoot = relative(WEB_ROOT, filePath);
    if (
        !relativePathFromRoot ||
        relativePathFromRoot === ".." ||
        relativePathFromRoot.startsWith(`..${sep}`) ||
        isAbsolute(relativePathFromRoot) ||
        relativePathFromRoot.split(sep).some((part) => part.startsWith(".") || part === "data" || part === "tests") ||
        ["server.js", "package.json", "package-lock.json"].includes(basename(filePath).toLowerCase())
    ) {
        return null;
    }

    return CONTENT_TYPES.has(extname(filePath).toLowerCase()) ? filePath : null;
}

async function serveStatic(request, response, pathname) {
    const filePath = staticFilePath(pathname);
    if (!filePath) {
        sendJson(response, 404, { error: "Page not found." });
        return;
    }

    try {
        const { size } = await stat(filePath);
        response.writeHead(200, {
            "Content-Type": CONTENT_TYPES.get(extname(filePath).toLowerCase()),
            "Content-Length": size,
            "Cache-Control": "no-cache",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "strict-origin-when-cross-origin",
            "X-Frame-Options": "DENY"
        });
        if (request.method === "HEAD") {
            response.end();
            return;
        }

        const stream = createReadStream(filePath);
        stream.on("error", (error) => {
            if (!response.headersSent) sendJson(response, 404, { error: "Page not found." });
            else response.destroy(error);
        });
        stream.pipe(response);
    } catch (error) {
        if (error.code === "ENOENT" || error.code === "ENOTDIR") {
            sendJson(response, 404, { error: "Page not found." });
            return;
        }
        throw error;
    }
}

export function createApp({
    paystackSecretKey = process.env.PAYSTACK_SECRET_KEY,
    baseUrl = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`,
    databasePath = configuredDatabasePath(),
    environment = process.env.NODE_ENV || "development",
    bankTransferDetails = configuredBankTransferDetails(),
    trackingAdminToken = process.env.TRACKING_ADMIN_TOKEN,
    fetchImpl = globalThis.fetch
} = {}) {
    const database = createDatabase(databasePath);
    const server = createHttpServer(async (request, response) => {
        try {
            const requestUrl = new URL(request.url || "/", baseUrl);
            const pathname = requestUrl.pathname;

            if (request.method === "GET" && pathname === "/api/health") {
                const paymentMode = isValidSecretKey(paystackSecretKey)
                    ? paystackSecretKey.startsWith("sk_live_") ? "live" : "test"
                    : "unconfigured";
                sendJson(response, 200, {
                    status: "ok",
                    paymentsConfigured: paymentMode !== "unconfigured",
                    paymentMode,
                    trackingConfigured: typeof trackingAdminToken === "string" && trackingAdminToken.length >= 32
                });
                return;
            }

            if (request.method === "POST" && pathname === "/api/orders/track") {
                const payload = await readJsonRequest(request);
                const reference = typeof payload?.reference === "string" ? payload.reference.trim() : "";
                const email = typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";
                if (!isValidOrderReference(reference)) {
                    throw new HttpError(400, "Enter a valid order reference.");
                }
                if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                    throw new HttpError(400, "Enter a valid email address.");
                }

                const order = orderFromDatabase(database, normalizeOrderReference(reference));
                if (!order || order.email !== email) {
                    throw new HttpError(404, "No order was found for that reference and email.");
                }

                const events = getTrackingEvents(database, order.reference);
                sendJson(response, 200, {
                    tracking: {
                        reference: order.reference,
                        placedAt: order.placedAt,
                        paymentMethod: order.paymentMethod,
                        paymentStatus: order.paymentStatus,
                        currentStatus: currentTrackingStatus(order, events),
                        events
                    }
                });
                return;
            }

            if (request.method === "GET" && pathname === "/api/orders/bank-transfer-details") {
                if (!bankTransferDetails) {
                    throw new HttpError(503, "Manual bank transfer is not configured. Please contact the store.");
                }
                sendJson(response, 200, { bankAccount: bankTransferDetails });
                return;
            }

            if (request.method === "GET" && pathname === "/api/admin/orders") {
                assertTrackingAdmin(request, trackingAdminToken);
                const rows = database.prepare(`
                    SELECT reference, email, phone, delivery_json, payment_method, amount_kobo,
                           payment_status, placed_at
                    FROM orders
                    ORDER BY placed_at DESC
                    LIMIT 100
                `).all();
                const orders = rows.map((row) => {
                    const order = {
                        reference: row.reference,
                        email: row.email,
                        paymentMethod: row.payment_method,
                        paymentStatus: row.payment_status,
                        placedAt: row.placed_at
                    };
                    const events = getTrackingEvents(database, row.reference);
                    const delivery = JSON.parse(row.delivery_json);
                    return {
                        reference: row.reference,
                        customerName: `${delivery.firstName} ${delivery.lastName}`,
                        email: row.email,
                        phone: row.phone,
                        delivery: {
                            address: delivery.address,
                            city: delivery.city,
                            region: delivery.region,
                            postalCode: delivery.postalCode,
                            country: delivery.country
                        },
                        items: database.prepare(`
                            SELECT name FROM order_items WHERE reference = ? ORDER BY position
                        `).all(row.reference).map((item) => item.name),
                        paymentMethod: row.payment_method,
                        paymentStatus: row.payment_status,
                        total: row.amount_kobo / 100,
                        placedAt: row.placed_at,
                        currentStatus: currentTrackingStatus(order, events),
                        latestEvent: events[events.length - 1] || null
                    };
                });
                sendJson(response, 200, { orders });
                return;
            }

            const confirmTransferMatch = pathname.match(
                /^\/api\/admin\/orders\/(VLX-[0-9a-f-]{36})\/confirm-bank-transfer$/i
            );
            if (request.method === "POST" && confirmTransferMatch) {
                assertTrackingAdmin(request, trackingAdminToken);
                const reference = normalizeOrderReference(confirmTransferMatch[1]);
                const order = orderFromDatabase(database, reference);
                if (!order) throw new HttpError(404, "Order not found.");
                if (order.paymentMethod !== "bank_transfer") {
                    throw new HttpError(409, "This order is not a manual bank transfer.");
                }
                if (order.paymentStatus !== "paid") {
                    if (order.paymentStatus !== "awaiting_transfer") {
                        throw new HttpError(409, "This bank transfer is not awaiting confirmation.");
                    }
                    const hasTrackingEvents = getTrackingEvents(database, reference).length > 0;
                    if (hasTrackingEvents) {
                        throw new HttpError(409, "A shipment update already exists for this unpaid order.");
                    }
                    database.prepare(`
                        UPDATE orders
                        SET payment_status = 'paid', paid_at = COALESCE(paid_at, ?)
                        WHERE reference = ?
                    `).run(new Date().toISOString(), reference);
                }
                sendJson(response, 200, { order: toPublicOrder(orderFromDatabase(database, reference)) });
                return;
            }

            const trackingUpdateMatch = pathname.match(
                /^\/api\/admin\/orders\/(VLX-[0-9a-f-]{36})\/tracking$/i
            );
            if (request.method === "POST" && trackingUpdateMatch) {
                assertTrackingAdmin(request, trackingAdminToken);
                const reference = normalizeOrderReference(trackingUpdateMatch[1]);
                const order = orderFromDatabase(database, reference);
                if (!order) throw new HttpError(404, "Order not found.");
                if (
                    order.paymentMethod !== "cash_on_delivery" &&
                    order.paymentStatus !== "paid"
                ) {
                    throw new HttpError(409, "Confirm payment before adding a shipment update.");
                }
                const events = getTrackingEvents(database, reference);
                if (events[events.length - 1]?.status === "delivered") {
                    throw new HttpError(409, "A delivered order cannot receive more shipment updates.");
                }
                const update = validateTrackingUpdate(await readJsonRequest(request));
                if (
                    order.paymentMethod === "cash_on_delivery" &&
                    order.paymentStatus === "awaiting_confirmation" &&
                    events.length === 0 &&
                    update.status !== "processing"
                ) {
                    throw new HttpError(409, "Accept the cash-on-delivery order with a processing update first.");
                }
                const updatedAt = new Date().toISOString();
                const result = database.prepare(`
                    INSERT INTO tracking_events
                        (reference, status, note, location, carrier, tracking_number, tracking_url, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                `).run(
                    reference,
                    update.status,
                    update.note,
                    update.location,
                    update.carrier,
                    update.trackingNumber,
                    update.trackingUrl,
                    updatedAt
                );
                const event = getTrackingEvents(database, reference).find(
                    (entry) => entry.id === Number(result.lastInsertRowid)
                );
                sendJson(response, 201, { event, eventId: Number(result.lastInsertRowid) });
                return;
            }

            if (request.method === "POST" && pathname === "/api/payments/initialize") {
                const base = assertPaymentConfiguration(paystackSecretKey, baseUrl, environment);
                const checkoutOrder = buildCheckoutOrder(await readJsonRequest(request));
                const reference = `VLX-${randomUUID()}`;
                const placedAt = new Date().toISOString();
                persistOrder(database, checkoutOrder, reference, placedAt, "paystack", "pending");

                let authorizationUrl;
                try {
                    const paystackResponse = await callPaystack(fetchImpl, paystackSecretKey, "/transaction/initialize", {
                        method: "POST",
                        body: JSON.stringify({
                            email: checkoutOrder.email,
                            amount: checkoutOrder.amountKobo,
                            currency: "NGN",
                            reference,
                            callback_url: new URL("/payment-return.html", base).href,
                            metadata: { order_reference: reference }
                        })
                    });
                    try {
                        authorizationUrl = new URL(paystackResponse.data.authorization_url);
                    } catch {
                        throw new HttpError(502, "Paystack did not provide a valid checkout link.");
                    }
                    if (
                        authorizationUrl.protocol !== "https:" ||
                        authorizationUrl.hostname !== "checkout.paystack.com" ||
                        authorizationUrl.username ||
                        authorizationUrl.password ||
                        (authorizationUrl.port && authorizationUrl.port !== "443")
                    ) {
                        throw new HttpError(502, "Paystack did not provide a trusted checkout link.");
                    }
                } catch (error) {
                    database.prepare(`
                        UPDATE orders SET payment_status = 'initialization_failed'
                        WHERE reference = ? AND payment_status = 'pending'
                    `).run(reference);
                    throw error;
                }

                sendJson(response, 201, { authorizationUrl: authorizationUrl.href, reference });
                return;
            }

            if (request.method === "POST" && pathname === "/api/orders/cash-on-delivery") {
                const checkoutOrder = buildCheckoutOrder(await readJsonRequest(request));
                const reference = `VLX-${randomUUID()}`;
                const placedAt = new Date().toISOString();
                persistOrder(
                    database,
                    checkoutOrder,
                    reference,
                    placedAt,
                    "cash_on_delivery",
                    "awaiting_confirmation"
                );
                const order = orderFromDatabase(database, reference);
                sendJson(response, 201, { order: toPublicOrder(order) });
                return;
            }

            if (request.method === "POST" && pathname === "/api/orders/bank-transfer") {
                if (!bankTransferDetails) {
                    throw new HttpError(503, "Manual bank transfer is not configured. Please contact the store.");
                }

                const checkoutOrder = buildCheckoutOrder(await readJsonRequest(request));
                const reference = `VLX-${randomUUID()}`;
                const placedAt = new Date().toISOString();
                persistOrder(
                    database,
                    checkoutOrder,
                    reference,
                    placedAt,
                    "bank_transfer",
                    "awaiting_transfer"
                );
                const order = orderFromDatabase(database, reference);
                sendJson(response, 201, {
                    order: toPublicOrder(order),
                    bankAccount: bankTransferDetails
                });
                return;
            }

            if (request.method === "GET" && pathname === "/api/payments/verify") {
                assertPaymentConfiguration(paystackSecretKey, baseUrl, environment);
                const reference = requestUrl.searchParams.get("reference") || "";
                if (!/^VLX-[0-9a-f-]{36}$/i.test(reference)) {
                    throw new HttpError(400, "A valid payment reference is required.");
                }

                const order = await verifyAndMarkPaid(database, fetchImpl, paystackSecretKey, reference);
                sendJson(response, 200, { order: toPublicOrder(order) });
                return;
            }

            if (request.method === "POST" && pathname === "/api/payments/webhook") {
                assertPaymentConfiguration(paystackSecretKey, baseUrl, environment);
                const rawBody = await readRequestBody(request, MAX_WEBHOOK_BYTES);
                const signature = request.headers["x-paystack-signature"];
                if (!verifyPaystackSignature(rawBody, signature, paystackSecretKey)) {
                    throw new HttpError(401, "Webhook signature is invalid.");
                }

                let event;
                try {
                    event = JSON.parse(rawBody.toString("utf8"));
                } catch {
                    throw new HttpError(400, "Webhook body contains invalid JSON.");
                }
                if (event.event === "charge.success" && typeof event.data?.reference === "string") {
                    const order = orderFromDatabase(database, event.data.reference);
                    if (order && order.paymentMethod === "paystack" && order.paymentStatus !== "paid") {
                        try {
                            await verifyAndMarkPaid(database, fetchImpl, paystackSecretKey, event.data.reference);
                        } catch (error) {
                            if (error instanceof HttpError && error.statusCode === 409) {
                                throw new HttpError(502, "Paystack payment could not be confirmed. The webhook can be retried.");
                            }
                            throw error;
                        }
                    }
                }
                sendJson(response, 200, { status: "ok" });
                return;
            }

            if (request.method === "GET" || request.method === "HEAD") {
                await serveStatic(request, response, pathname);
                return;
            }

            sendJson(response, 404, { error: "Endpoint not found." });
        } catch (error) {
            if (error instanceof HttpError) {
                sendJson(response, error.statusCode, { error: error.message });
                return;
            }
            console.error("VlexMart request failed.", error);
            sendJson(response, 500, { error: "The request could not be completed. Please try again." });
        }
    });

    return {
        server,
        close() {
            return new Promise((resolveClose, rejectClose) => {
                if (!server.listening) {
                    database.close();
                    resolveClose();
                    return;
                }
                server.close((error) => {
                    if (error) {
                        rejectClose(error);
                        return;
                    }
                    database.close();
                    resolveClose();
                });
            });
        }
    };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    loadEnvironmentFile();
    const port = Number(process.env.PORT || 3000);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("PORT must be a whole number between 1 and 65535.");
    }

    const app = createApp();
    app.server.listen(port, "0.0.0.0", () => {
        const mode = typeof process.env.PAYSTACK_SECRET_KEY === "string" &&
            /^sk_(test|live)_/.test(process.env.PAYSTACK_SECRET_KEY)
            ? process.env.PAYSTACK_SECRET_KEY.startsWith("sk_live_") ? "live" : "test"
            : "disabled";
        console.log(`VlexMart listening on port ${port}; Paystack mode: ${mode}.`);
    });

    const shutdown = () => {
        app.close().then(() => process.exit(0)).catch((error) => {
            console.error("VlexMart shutdown failed.", error);
            process.exitCode = 1;
        });
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
}
