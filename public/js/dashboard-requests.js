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
                    `${request.tutee_first_name || "A student"} requests your help with ${request.subject_name || "Math"}.`;
            } else {
                heading =
                    `Request to ${request.tutor_first_name || "your tutor"}`;
            }


            let noteHTML = "";

            if (request.message) {

                noteHTML = `
                    <div class="request-note-display">
                        <span class="request-note-label-small">
                            Note from ${tutorView ? "the tutee" : "you"}
                        </span>
                        <p>${escapeHTML(request.message)}</p>
                    </div>
                `;

            }


            let actionsHTML = "";


            if (tutorView && status === "pending") {

                actionsHTML = `
                    <div class="request-actions">
                        <button
                            type="button"
                            class="btn-primary"
                            onclick="updateRequest('${escapeJS(request.id)}', 'accepted')"
                        >
                            Accept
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

                actionsHTML = `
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
                <article class="request-card">

                    <div class="request-top">

                        <div>
                            <strong>${escapeHTML(heading)}</strong>

                            <p class="request-subject-line">
                                ${escapeHTML(request.subject_name || "Math")}
                            </p>
                        </div>

                        <span class="status ${escapeHTML(status)}">
                            ${escapeHTML(status)}
                        </span>

                    </div>

                    ${noteHTML}

                    <div class="request-date">
                        ${formatDate(request.created_at)}
                    </div>

                    ${actionsHTML}

                </article>
            `;

        }).join("");

}


// ============================================================
// UPDATE REQUEST
// ============================================================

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
                    body: JSON.stringify({ status })
                }
            );


        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Unable to update request."
            );
        }


        showAlert(`Request ${status}.`, "success");


        if (CURRENT_USER_ROLE === "tutor") {
            await loadTutorRequests();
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
