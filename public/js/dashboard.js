let currentUser = null;
let currentRole = null;
let selectedSubject = null;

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


    tabButtons.forEach(button => {

        button.addEventListener("click", () => {

            const tabId = button.dataset.tab;
            if (!tabId) return;

            switchTab(tabId);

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


// ============================================================
// TUTEE SETUP
// ============================================================

function setupTutee() {

    const subjectSelect =
        document.getElementById("subjectSelect");

    const findTutorsButton =
        document.getElementById("findTutorsBtn");

    const spinButton =
        document.getElementById("spinForMeBtn");

    const findTutorPageButton =
        document.getElementById("findTutorPageBtn");


    if (subjectSelect) {

        subjectSelect.addEventListener("change", () => {
            selectedSubject = subjectSelect.value;
        });

    }


    if (findTutorsButton) {

        findTutorsButton.addEventListener("click", () => {

            const subject = subjectSelect?.value;

            if (!subject) {
                showAlert("Please choose a subject first.", "error");
                return;
            }

            selectedSubject = subject;
            loadTutors(subject, "tutorResults");

        });

    }


    if (spinButton) {

        spinButton.addEventListener("click", spinForMe);

    }


    if (findTutorPageButton) {

        findTutorPageButton.addEventListener("click", () => {

            const subject =
                document.getElementById("findTutorSubject")?.value;

            if (!subject) {
                showAlert("Please choose a subject first.", "error");
                return;
            }

            loadTutors(subject, "findTutorResults");

        });

    }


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

    checkActiveBroadcast();

    startMatchPolling();

}


// ============================================================
// TUTOR SETUP
// ============================================================

function setupTutor() {

    loadTutorRequests();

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
