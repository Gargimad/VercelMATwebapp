// ============================================================
// ALERT
// ============================================================

function showAlert(message, type = "success") {

    const alert = document.getElementById("dashboard-alert");
    if (!alert) return;

    alert.textContent = message;
    alert.className = `dashboard-alert ${type} show`;

    setTimeout(() => alert.classList.remove("show"), 4000);

}


// ============================================================
// DATE FORMATTER
// ============================================================

function formatDate(dateString) {

    if (!dateString) return "";

    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric"
    });

}


// ============================================================
// ESCAPING
// ============================================================

function escapeHTML(value) {

    if (value === null || value === undefined) return "";

    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");

}


function escapeJS(value) {

    if (value === null || value === undefined) return "";

    return String(value)
        .replaceAll("\\", "\\\\")
        .replaceAll("'", "\\'")
        .replaceAll("\n", "\\n")
        .replaceAll("\r", "\\r");

}
