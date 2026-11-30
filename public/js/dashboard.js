let currentUser = null;
let currentRole = null;

let matchPollTimer = null;
let activeMatchRequestId = null;


// ============================================================
// INITIALIZE
// ============================================================

document.addEventListener("DOMContentLoaded", async () => {

    try {

        const response = await fetch(
            `/api/profile/${encodeURIComponent(CURRENT_USER_ID)}`
        );

        if (!response.ok) {
            throw new Error("Unable to load your profile.");
        }

        currentUser = await response.json();

        currentRole = currentUser.role;

        setupNavigation();

        if (currentRole === "tutee") {
            setupTutee();
        }

        if (currentRole === "tutor") {
            setupTutor();
        }

        loadDashboardSessionProposals();

    } catch (error) {

        console.error("Dashboard initialization error:", error);

        showAlert(
            error.message || "Unable to load dashboard.",
            "error"
        );

    }

});


// ============================================================
// NAVIGATION
// ============================================================

function setupNavigation() {

    const tabButtons =
        document.querySelectorAll("[data-tab]");

    const findNewTutorLink =
        document.getElementById("findNewTutorNav");

    const sidebar = document.querySelector(".sidebar");
    const backdrop = document.querySelector(".sidebar-backdrop");
    const hamburgerButton = document.querySelector(".hamburger-btn");

    function closeMobileNavigation() {
        const wasOpen = sidebar?.classList.contains("mobile-open");
        sidebar?.classList.remove("mobile-open");
        backdrop?.classList.remove("visible");
        hamburgerButton?.setAttribute("aria-expanded", "false");
        document.body.classList.remove("navigation-open");
        if (wasOpen && window.innerWidth <= 700) hamburgerButton?.focus();
    }

    function toggleMobileNavigation() {
        if (!sidebar || !backdrop || !hamburgerButton) return;

        const isOpen = sidebar.classList.toggle("mobile-open");
        backdrop.classList.toggle("visible", isOpen);
        hamburgerButton.setAttribute("aria-expanded", String(isOpen));
        document.body.classList.toggle("navigation-open", isOpen);
        if (isOpen) sidebar.querySelector(".nav-link")?.focus();
    }

    hamburgerButton?.addEventListener("click", toggleMobileNavigation);
    backdrop?.addEventListener("click", closeMobileNavigation);
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") closeMobileNavigation();
    });
    window.addEventListener("resize", () => {
        if (window.innerWidth > 700) closeMobileNavigation();
    });

    findNewTutorLink?.addEventListener("click", navigateToTutorMatching);

    tabButtons.forEach(button => {

        button.addEventListener("click", () => {

            const tabId = button.dataset.tab;
            if (!tabId) return;

            switchTab(tabId);
            closeMobileNavigation();

        });

    });


}


function switchTab(tabId) {

    const target = document.getElementById(tabId);
    if (!target) return;

    document
        .querySelectorAll(".dashboard-tab")
        .forEach(tab => tab.classList.remove("active"));


    target.classList.add("active");


    document
        .querySelectorAll(".nav-link")
        .forEach(link => {

            link.classList.toggle(
                "active",
                link.dataset.tab === tabId
            );

        });


    if (tabId === "requests-tab") {
        loadRequestsPage();
    }

    if (tabId === "profile-tab" && CURRENT_USER_ROLE === "tutee") {
        loadCurrentTutor();
    }

    if (tabId === "upcoming-tab") {
        loadUpcomingSessions();
    }

    if (tabId === "past-tab") {
        loadPastSessions();
    }

    if (tabId === "students-tab") {
        loadOpenMatches();
    }

    if (tabId === "match-tab") {
        checkActiveBroadcast();
    }

    if (tabId === "hours-tab") {
        loadVolunteerHours();
    }

}


function navigateToTutorMatching() {
    window.location.href =
        `/tutor-match?id=${encodeURIComponent(CURRENT_USER_ID)}&mode=change`;
}


// ============================================================
// TUTEE SETUP
// ============================================================

function setupTutee() {

    document
        .getElementById("findNewTutorBtn")
        ?.addEventListener("click", navigateToTutorMatching);

    // ---- Broadcast match buttons ----

    const broadcastBtn =
        document.getElementById("broadcastMatchBtn");

    if (broadcastBtn) {
        broadcastBtn.addEventListener("click", () => {
            // Pull subject from either the dashboard select
            // or the match-tab select
            const subj =
                document.getElementById("matchSubject")?.value
                || document.getElementById("subjectSelect")?.value;

            const msg =
                document.getElementById("matchMessage")?.value || "";

            if (!subj) {
                showAlert("Please choose a subject first.", "error");
                return;
            }

            createBroadcastMatch(subj, msg);
        });
    }


    const matchSubmitBtn =
        document.getElementById("matchSubmitBtn");

    if (matchSubmitBtn) {
        matchSubmitBtn.addEventListener("click", () => {

            const subj =
                document.getElementById("matchSubject")?.value;

            const msg =
                document.getElementById("matchMessage")?.value || "";

            if (!subj) {
                showAlert("Please choose a subject first.", "error");
                return;
            }

            createBroadcastMatch(subj, msg);

        });
    }


    const cancelBroadcastBtn =
        document.getElementById("cancelBroadcastBtn");

    if (cancelBroadcastBtn) {
        cancelBroadcastBtn.addEventListener(
            "click",
            cancelActiveBroadcast
        );
    }


    loadTuteeRequests();
    loadCurrentTutor();

    checkActiveBroadcast();

    startMatchPolling();

}


// ============================================================
// TUTOR SETUP
// ============================================================

function setupTutor() {

    loadTutorRequests();
    loadVolunteerHours();
    loadTutorTutees();

    const refreshBtn =
        document.getElementById("refreshStudentsBtn");

    if (refreshBtn) {
        refreshBtn.addEventListener("click", loadOpenMatches);
    }

    const filter =
        document.getElementById("studentSubjectFilter");

    if (filter) {
        filter.addEventListener("change", loadOpenMatches);
    }

    loadOpenMatches();

}


async function loadTutorTutees() {

    const container = document.getElementById("tutorTutees");
    const count = document.getElementById("tutorTuteeCount");
    if (!container || !count) return;

    try {
        const response = await fetch(
            `/api/tutor-tutees/${encodeURIComponent(CURRENT_USER_ID)}`
        );
        const tutees = await response.json();

        if (!response.ok) {
            throw new Error(tutees.error || "Unable to load your tutees.");
        }

        count.textContent = String(tutees.length);
        container.replaceChildren();

        if (tutees.length === 0) {
            const empty = document.createElement("p");
            empty.className = "tutor-tutees-empty";
            empty.textContent = "Your active tutoring relationships will show here.";
            container.append(empty);
            return;
        }

        tutees.forEach(tutee => {
            const item = document.createElement("span");
            item.className = "tutor-tutee-chip";
            item.textContent =
                `${tutee.first_name || ""} ${tutee.last_name || ""}`.trim()
                || "Tutee";
            if (tutee.student_id) {
                item.title = `Student ID: ${tutee.student_id}`;
            }
            container.append(item);
        });
    } catch (error) {
        console.error("loadTutorTutees error:", error);
        count.textContent = "—";
        container.replaceChildren();
        const message = document.createElement("p");
        message.className = "tutor-tutees-empty";
        message.textContent = error.message || "Unable to load your tutees.";
        container.append(message);
    }

}


async function loadCurrentTutor() {

    const name = document.getElementById("currentTutorName");
    const studentId = document.getElementById("currentTutorStudentId");
    if (!name || !studentId) return;

    try {
        const response = await fetch(
            `/api/current-tutor/${encodeURIComponent(CURRENT_USER_ID)}`
        );
        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Unable to load your tutor.");
        }

        if (!result.tutor) {
            name.textContent = "No tutor assigned yet";
            studentId.textContent = "—";
            return;
        }

        name.textContent =
            `${result.tutor.first_name || ""} ${result.tutor.last_name || ""}`.trim()
            || "Tutor";
        studentId.textContent = result.tutor.student_id || "—";
    } catch (error) {
        console.error("loadCurrentTutor error:", error);
        name.textContent = error.message || "Unable to load your tutor.";
        studentId.textContent = "—";
    }

}
