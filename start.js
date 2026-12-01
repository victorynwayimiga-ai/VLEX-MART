const startForm = document.querySelector(".start-form");
const startSuccess = document.querySelector(".start-success");
const startSuccessMessage = document.querySelector(".start-success-message");

startForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!startForm.reportValidity()) return;

    const formData = new FormData(startForm);
    const name = formData.get("name");
    const storeName = formData.get("storeName");
    startSuccessMessage.textContent = `Thanks, ${name}. Your setup preview for ${storeName} is ready. This demo does not create a live store.`;
    startForm.hidden = true;
    startSuccess.hidden = false;
});
