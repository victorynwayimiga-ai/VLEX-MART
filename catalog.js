export const USD_TO_NGN_RATE = 1500;

export const PRODUCTS = Object.freeze([
    { name: "Wireless Headphones", priceUsd: 200, image: "img/Sleek Black Wireless Headphones.png" },
    { name: "Stainless Steel Watch", priceUsd: 240, image: "img/OLEVS Black Dial Stainless Steel Watch.png" },
    { name: "Street Trainers", priceUsd: 150, image: "img/White, Black and Red Trainer Pair.png" },
    { name: "Tech Backpack", priceUsd: 350, image: "img/Sleek Black Nike Laptop Backpack.png" },
    { name: "Power Bank", priceUsd: 200, image: "img/Sleek Black 20,000mAh Power Bank.png" },
    { name: "Triple-Fan Gadget", priceUsd: 180, image: "img/Rechargeable Triple-Fan Gadget Display.png" },
    { name: "Windows Laptop", priceUsd: 1500, image: "img/HP Laptop with Windows 11 Start Menu.png" },
    { name: "4K Smart TV", priceUsd: 3500, image: "img/Vivid 4K Smart TV Home Screen.png" },
    { name: "Everyday Smartphone", priceUsd: 620, image: "img/Samsung Galaxy S25 Ultra Showcase.png" },
    { name: "Modern Refrigerator", priceUsd: 1250, image: "img/Fully Stocked Samsung Fridge Advertisement.png" },
    { name: "Steam Iron", priceUsd: 85, image: "img/Philips Blue Steam Iron in Action.png" },
    { name: "Modern Coffee Table", priceUsd: 390, image: "img/coffe table.avif" },
    { name: "Digital Air Fryer", priceUsd: 160, image: "img/digital-air fryer.avif" },
    { name: "Glass Jug Blender", priceUsd: 120, image: "img/glass-jug.jpg" },
    { name: "Dual-Band Wi-Fi Router", priceUsd: 95, image: "img/dual wifi.avif" },
    { name: "Mesh Wi-Fi Extender", priceUsd: 65, image: "img/wifi-extender.jpg" },
    { name: "Wireless Earbuds", priceUsd: 75, image: "img/ear-pod.jpg" },
    { name: "Smart Speaker", priceUsd: 110, image: "img/smart speaker.webp" },
    { name: "Indoor Security Camera", priceUsd: 85, image: "img/indoor camera.avif" },
    { name: "Portable SSD", priceUsd: 130, image: "img/portable ssd.jpg" },
    { name: "Modern 2-Slice Toaster", priceUsd: 60, compareAtUsd: 80, image: "img/2slice toaster.webp" },
    { name: "Cotton Roller Blinds", priceUsd: 84, compareAtUsd: 120, image: "img/cotten blind.avif" },
    { name: "Rechargeable LED Bulbs", priceUsd: 36, compareAtUsd: 48, image: "img/rechargeable bulb.jpg" },
    { name: "Modern Accent Chair", priceUsd: 315, compareAtUsd: 420, image: "img/modern chair.webp" },
    { name: "Custom-Finish Cupboard", priceUsd: 735, compareAtUsd: 980, image: "img/customized cupboard.jfif" },
    { name: "Modern Door & Window Set", priceUsd: 900, compareAtUsd: 1200, image: "img/modern doors.jfif" },
    { name: "Ceramic Dinnerware Set", priceUsd: 72, compareAtUsd: 96, image: "img/ceramic set.webp" },
    { name: "Modern Ceiling Fan", priceUsd: 180, compareAtUsd: 240, image: "img/modern celing fan.webp" }
].map((product) => Object.freeze(product)));

export const PRODUCT_BY_NAME = new Map(PRODUCTS.map((product) => [product.name, product]));

export function getNgnPrice(product) {
    return Math.round(product.priceUsd * USD_TO_NGN_RATE);
}

export function toKobo(amountNgn) {
    if (!Number.isSafeInteger(amountNgn) || amountNgn < 0) {
        throw new RangeError("NGN amounts must be non-negative whole numbers.");
    }
    return amountNgn * 100;
}

export function formatNaira(amountNgn) {
    return `₦${new Intl.NumberFormat("en-NG", {
        maximumFractionDigits: 0
    }).format(amountNgn)}`;
}
