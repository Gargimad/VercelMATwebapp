// ============================================================
// LOAD TUTEE REQUESTS
// ============================================================

async function loadTuteeRequests() {

    const container = document.getElementById("tuteeRequests");
    if (!container) return;


    try {

        const response =
            await fetch(
                `/api/tutoring-requests?userId=${encodeURIComponent(
                    CURRENT_USER_ID
                )}&role=tutee`
            );


        const requests = await response.json();

        if (!response.ok) {
            throw new Error(
                requests.error || "Unable to load requests."
            );
        }


        renderRequests(requests, false, "tuteeRequests");

    } catch (error) {

        console.error("Load tutee requests error:", error);

        container.innerHTML = `
            <div class="empty-state">
                <p>${escapeHTML(error.message)}</p>
            </div>
        `;

    }

}


// ============================================================
// LOAD TUTOR REQUESTS
// ============================================================

async function loadTutorRequests() {

    const container = document.getElementById("tutorRequests");
    if (!container) return;


    try {

        const response =
            await fetch(
                `/api/tutoring-requests?userId=${encodeURIComponent(
                    CURRENT_USER_ID
                )}&role=tutor`
            );


        const requests = await response.json();

        if (!response.ok) {
            throw new Error(
                requests.error || "Unable to load requests."
            );
        }


        renderRequests(requests, true, "tutorRequests");

    } catch (error) {

        console.error("Load tutor requests error:", error);

        container.innerHTML = `
            <div class="empty-state">
                <p>${escapeHTML(error.message)}</p>
            </div>
        `;

    }

}


// ============================================================
// LOAD REQUESTS PAGE
// ============================================================

async function loadRequestsPage() {

    const container = document.getElementById("requestsPage");
    if (!container) return;


    container.innerHTML = `
        <div class="loading-state">
            <p>Loading requests...</p>
        </div>
    `;


    try {

        const role = CURRENT_USER_ROLE;


        const response =
            await fetch(
                `/api/tutoring-requests?userId=${encodeURIComponent(
                    CURRENT_USER_ID
                )}&role=${encodeURIComponent(role)}`
            );


        const requests = await response.json();

        if (!response.ok) {
            throw new Error(
                requests.error || "Unable to load requests."
            );
        }


        renderRequests(requests, role === "tutor", "requestsPage");

    } catch (error) {

        console.error("Load requests page error:", error);

        container.innerHTML = `
            <div class="empty-state">
                <p>${escapeHTML(error.message)}</p>
            </div>
        `;

    }

}


// ============================================================
// RENDER REQUESTS
// ============================================================

function renderRequests(requests, tutorView, containerId) {

    const container = document.getElementById(containerId);
    if (!container) return;


    if (!requests || requests.length === 0) {

        container.innerHTML = `
            <div class="empty-state">
                <p>
                    ${
                        tutorView
                            ? "You don't have any tutoring requests yet."
                            : "You haven't sent any tutoring requests yet."
                    }
                </p>
            </div>
        `;

        return;

    }


    container.innerHTML =
        requests.map(request => {

            const status = request.status || "pending";

            let heading;

            if (tutorView) {
                heading =
                    `${request.tutee_first_name || "A student"} requests your help`;
            } else {
                heading =
                    `Request to ${request.tutor_first_name || "your tutor"}`;
            }


            let actionsHTML = "";
            let proposalHTML = "";
            const studentNoteHTML = tutorView && request.message
                ? `
                    <p class="request-note-display">
                        <span class="request-note-label-small">Student's note</span>
                        ${escapeHTML(request.message)}
                    </p>
                `
                : "";

            if (request.proposed_start) {
                const start = new Date(request.proposed_start);
                const proposedText = Number.isNaN(start.getTime())
                    ? ""
                    : `${start.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · ${start.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}${request.proposed_location ? ` · ${request.proposed_location}` : ""}`;
                proposalHTML = proposedText
                    ? `<span class="request-summary-meta">${status === "accepted" ? "Confirmed" : request.proposed_by && request.proposed_by !== request.tutee_id ? "Tutor suggested" : "Proposed"}: ${escapeHTML(proposedText)}</span>`
                    : "";
            }


            if (tutorView && status === "pending") {

                actionsHTML = `
                    <div class="request-actions">
                        <button
                            type="button"
                            class="btn-primary"
                            onclick="updateRequest('${escapeJS(request.id)}', 'accepted')"
                        >
                            Accept &amp; Confirm
                        </button>

                        <button
                            type="button"
                            class="btn-secondary"
                            onclick="suggestRequestTime('${escapeJS(request.id)}')"
                        >
                            Suggest Another Time
                        </button>

                        <button
                            type="button"
                            class="btn-secondary"
                            onclick="updateRequest('${escapeJS(request.id)}', 'declined')"
                        >
                            Decline
                        </button>
                    </div>
                `;

            }


            if (status === "accepted") {
                actionsHTML = request.proposed_start
                    ? `
                        <div class="request-actions">
                            <span class="status accepted">Session confirmed</span>
                            <button
                                type="button"
                                class="btn-primary"
                                onclick="switchTab('chat-tab')"
                            >
                                Open Chat
                            </button>
                        </div>
                    `
                    : `
                        <div class="request-actions">
                            <button
                                type="button"
                                class="btn-primary"
                                onclick="openSchedule('${escapeJS(request.id)}')"
                            >
                                Schedule Session
                            </button>
                        </div>
                    `;

            }


            if (!tutorView && status === "pending") {

                actionsHTML = `
                    <div class="request-actions">
                        ${request.proposed_by && request.proposed_by !== CURRENT_USER_ID ? `
                            <button
                                type="button"
                                class="btn-primary"
                                onclick="updateRequest('${escapeJS(request.id)}', 'accepted')"
                            >
                                Accept Suggested Time
                            </button>
                        ` : ""}
                        <button
                            type="button"
                            class="btn-secondary"
                            onclick="updateRequest('${escapeJS(request.id)}', 'cancelled')"
                        >
                            Cancel Request
                        </button>
                    </div>
                `;

            }


            return `
                <article class="request-card request-card-compact">
                    <div class="request-summary">
                        <strong>${escapeHTML(heading)}</strong>
                        <span class="request-subject-line">
                            · ${escapeHTML(request.subject_name || "Math")}
                        </span>
                        <span class="status ${escapeHTML(status)}">
                            ${escapeHTML(status)}
                        </span>
                    </div>
                    <div class="request-date">
                        ${formatDate(request.created_at)}
                    </div>
                    ${proposalHTML}
                    ${studentNoteHTML}
                    ${actionsHTML}
                </article>
            `;

        }).join("");

}


// ============================================================
// UPDATE REQUEST
// ============================================================

async function suggestRequestTime(requestId) {
    const date = prompt("Suggested date (YYYY-MM-DD):");
    if (!date) return;
    const time = prompt("Suggested start time (HH:MM):");
    if (!time) return;
    const location = prompt("Location:", "Library") || "";
    const duration = prompt("Duration in hours (0.5, 0.75, or 1):", "1") || "1";
    const note = prompt("Optional note:", "") || "";

    const proposedStart = new Date(`${date}T${time}:00`);
    if (Number.isNaN(proposedStart.getTime())) {
        showAlert("Please enter a valid date and time.", "error");
        return;
    }
    const proposedEnd = new Date(proposedStart.getTime() + Number(duration) * 60 * 60 * 1000);

    try {
        const response = await fetch(
            `/api/tutoring-requests/${encodeURIComponent(requestId)}`,
            {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    status: "pending",
                    action: "suggest-time",
                    userId: CURRENT_USER_ID,
                    proposedStart: proposedStart.toISOString(),
                    proposedEnd: proposedEnd.toISOString(),
                    proposedDurationHours: Number(duration),
                    proposedLocation: location,
                    proposedNotes: note
                })
            }
        );
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Unable to suggest another time.");
        showAlert("Alternative time suggested.", "success");
        await loadRequestsPage();
        await loadTutorRequests();
    } catch (error) {
        showAlert(error.message || "Unable to suggest another time.", "error");
    }
}

async function updateRequest(requestId, status) {

    const actionText = {
        accepted: "accept this request",
        declined: "decline this request",
        cancelled: "cancel this request"
    };


    if (!confirm(
        `Are you sure you want to ${actionText[status] || "update this request"}?`
    )) {
        return;
    }


    try {

        const response =
            await fetch(
                `/api/tutoring-requests/${encodeURIComponent(requestId)}`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ status, userId: CURRENT_USER_ID })
                }
            );


        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Unable to update request."
            );
        }


        showAlert(
            status === "accepted"
                ? "Session confirmed. It will appear under Sessions, and chat is ready."
                : `Request ${status}.`,
            "success"
        );


        if (CURRENT_USER_ROLE === "tutor") {
            await loadTutorRequests();
            if (status === "accepted") {
                await loadTutorTutees();
            }
        } else {
            await loadTuteeRequests();
        }


        const requestsTab = document.getElementById("requests-tab");

        if (requestsTab && requestsTab.classList.contains("active")) {
            await loadRequestsPage();
        }

    } catch (error) {

        console.error("Update request error:", error);
        showAlert(error.message, "error");

    }

}
