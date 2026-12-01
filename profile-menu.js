const profileToggle = document.querySelector(".profile-toggle");
const profileDropdown = document.querySelector(".profile-dropdown");
const profileName = sessionStorage.getItem("vlexmart-demo-name") || "VlexMart member";
const profileEmail = sessionStorage.getItem("vlexmart-demo-email") || "";
const profileInitials = profileName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toLocaleUpperCase())
    .join("") || "V";

document.querySelector(".profile-avatar").textContent = profileInitials;
document.querySelector(".profile-dropdown-avatar").textContent = profileInitials;
document.querySelector(".profile-dropdown-name").textContent = profileName;
document.querySelector(".profile-dropdown-email").textContent = profileEmail;
profileToggle.setAttribute("aria-label", `Open profile menu for ${profileName}`);

function closeProfileMenu() {
    profileDropdown.hidden = true;
    profileToggle.setAttribute("aria-expanded", "false");
}

profileToggle.addEventListener("click", () => {
    const isOpen = !profileDropdown.hidden;
    profileDropdown.hidden = isOpen;
    profileToggle.setAttribute("aria-expanded", String(!isOpen));
});

document.addEventListener("click", (event) => {
    if (!event.target.closest(".profile-menu")) closeProfileMenu();
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !profileDropdown.hidden) {
        closeProfileMenu();
        profileToggle.focus();
    }
});
