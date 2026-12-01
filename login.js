const accountForm = document.querySelector("#account-form");
const accountNameField = document.querySelector(".account-name-field");
const accountNameInput = document.querySelector("#account-name");
const accountEmailInput = document.querySelector("#account-email");
const accountPasswordInput = document.querySelector("#account-password");
const accountPasswordHint = document.querySelector(".account-password-hint");
const accountStatus = document.querySelector(".account-status");
const accountSubmit = document.querySelector(".account-submit");
const loginTitle = document.querySelector("#login-title");
const passwordToggle = document.querySelector(".password-toggle");
let accountMode = "login";

function setAccountMode(mode) {
    accountMode = mode;
    const creatingAccount = mode === "create";

    document.querySelectorAll(".login-tab").forEach((tab) => {
        const isSelected = tab.dataset.mode === mode;
        tab.classList.toggle("is-active", isSelected);
        tab.setAttribute("aria-selected", String(isSelected));
        tab.tabIndex = isSelected ? 0 : -1;
    });

    accountNameField.hidden = !creatingAccount;
    accountNameInput.required = creatingAccount;
    accountPasswordHint.hidden = !creatingAccount;
    accountPasswordInput.autocomplete = creatingAccount ? "new-password" : "current-password";
    accountPasswordInput.minLength = creatingAccount ? 8 : 1;
    accountPasswordInput.placeholder = creatingAccount ? "Create a password" : "Enter your password";
    loginTitle.textContent = creatingAccount ? "Create your account." : "Your store, your way.";
    accountSubmit.firstChild.textContent = creatingAccount ? "Create demo account " : "Continue to VlexMart ";
    accountStatus.textContent = "";
}

document.querySelectorAll(".login-tab").forEach((tab) => {
    tab.addEventListener("click", () => setAccountMode(tab.dataset.mode));
});

passwordToggle.addEventListener("click", () => {
    const shouldShow = accountPasswordInput.type === "password";
    accountPasswordInput.type = shouldShow ? "text" : "password";
    passwordToggle.textContent = shouldShow ? "Hide" : "Show";
    passwordToggle.setAttribute("aria-label", shouldShow ? "Hide password" : "Show password");
    passwordToggle.setAttribute("aria-pressed", String(shouldShow));
});

accountForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!accountForm.reportValidity()) return;

    const email = accountEmailInput.value.trim();
    const savedEmail = sessionStorage.getItem("vlexmart-demo-email");
    const savedName = sessionStorage.getItem("vlexmart-demo-name");
    const name = accountMode === "create"
        ? accountNameInput.value.trim()
        : savedEmail === email && savedName
            ? savedName
            : email.split("@")[0];

    sessionStorage.setItem("vlexmart-demo-access", "true");
    sessionStorage.setItem("vlexmart-demo-name", name);
    sessionStorage.setItem("vlexmart-demo-email", email);
    accountStatus.textContent = accountMode === "create"
        ? "Demo account preview ready. Opening the store..."
        : "Demo sign-in ready. Opening the store...";
    accountSubmit.disabled = true;

    window.setTimeout(() => {
        if (window.vlexNavigate) window.vlexNavigate("index.html");
        else window.location.replace("index.html");
    }, 500);
});
