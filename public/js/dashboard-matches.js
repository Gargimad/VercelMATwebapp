// ============================================================
// BROADCAST MATCH: TUTEE SIDE
// ============================================================

async function createBroadcastMatch(subjectSlug, message) {

    try {

        // Look up the subject row to get its numeric id
        const subjResponse =
            await fetch(
                `/api/subject/${encodeURIComponent(subjectSlug)}`
            );

        const subjectRow =
            await subjResponse.json();

        if (!subjResponse.ok) {
            throw new Error(
                subjectRow.error || "Subject not found."
            );
        }


        const response =
            await fetch("/api/match-requests", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tuteeId: CURRENT_USER_ID,
                    subjectId: subjectRow.id,
                    message: message || null
                })
            });


        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Unable to create match request."
            );
        }


        activeMatchRequestId = result.request.id;

        showAlert(
            "Your request is now visible to all available tutors!",
            "success"
        );

        renderBroadcastStatus(
            "open",
            subjectRow.name
        );

        startMatchPolling();

    } catch (error) {

        console.error("Create broadcast match error:", error);
        showAlert(error.message, "error");

    }

}


async function cancelActiveBroadcast() {

    if (!activeMatchRequestId) {
        showAlert("You have no active match request.", "info");
        return;
    }

    if (!confirm("Cancel your open tutor match request?")) {
        return;
    }

    try {

        const response =
            await fetch(
                `/api/match-requests/${encodeURIComponent(activeMatchRequestId)}/cancel`,
                { method: "POST" }
            );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Unable to cancel request."
            );
        }

        activeMatchRequestId = null;
        stopMatchPolling();
        renderBroadcastStatus("cancelled");
        showAlert("Your match request was cancelled.", "info");

    } catch (error) {

        console.error("Cancel broadcast error:", error);
        showAlert(error.message, "error");

    }

}


async function checkActiveBroadcast() {

    try {

        const response =
            await fetch(
                `/api/match-requests/status/${encodeURIComponent(CURRENT_USER_ID)}`
            );

        if (!response.ok) return;

        const data = await response.json();

        if (data && data.matchRequest) {

            const mr = data.matchRequest;

            activeMatchRequestId = mr.id;

            if (mr.status === "open") {

                renderBroadcastStatus("open", mr.subject_name);

            } else if (mr.status === "accepted") {

                const tutorName =
                    `${mr.tutor_first_name || ""} ${mr.tutor_last_name || ""}`.trim();

                renderBroadcastStatus(
                    "matched",
                    mr.subject_name,
                    tutorName
                );

                activeMatchRequestId = null;
                stopMatchPolling();

            } else {

                renderBroadcastStatus(mr.status);
                activeMatchRequestId = null;
                stopMatchPolling();

            }

        } else {

            activeMatchRequestId = null;
            renderBroadcastStatus("none");

        }

    } catch (error) {

        console.warn("checkActiveBroadcast error:", error);

    }

}


function renderBroadcastStatus(status, subjectName, tutorName) {

    const el =
        document.getElementById("broadcastStatus")
        || document.getElementById("matchStatus");

    const cancelBtn =
        document.getElementById("cancelBroadcastBtn");


    if (el) {

        if (status === "open") {

            el.textContent =
                `Looking for a tutor in ${subjectName || "your subject"}… ` +
                `Tutors can see your request. First to accept wins.`;

        } else if (status === "matched") {

            el.textContent =
                `🎉 ${tutorName || "A tutor"} matched with you` +
                (subjectName ? ` for ${subjectName}` : "") +
                `! They will send you a request.`;

        } else if (status === "cancelled") {

            el.textContent = "Your previous match request was cancelled.";

        } else if (status === "accepted") {

            el.textContent = "You've been matched with a tutor!";

        } else {

            el.textContent = "";

        }

    }


    if (cancelBtn) {
        cancelBtn.style.display =
            status === "open" ? "inline-block" : "none";
    }

}


function startMatchPolling() {

    if (matchPollTimer) return;

    matchPollTimer = setInterval(() => {

        if (CURRENT_USER_ROLE !== "tutee") return;

        if (!activeMatchRequestId) {

            // Still re-check: a match could have happened
            // between page loads even if we didn't set it locally.
            checkActiveBroadcast();
            return;

        }

        checkActiveBroadcast();

    }, 8000);

}


function stopMatchPolling() {

    if (matchPollTimer) {
        clearInterval(matchPollTimer);
        matchPollTimer = null;
    }

}


// ============================================================
// BROADCAST MATCH: TUTOR SIDE
// ============================================================

async function loadOpenMatches() {

    const container =
        document.getElementById("openMatches");

    if (!container) return;


    container.innerHTML = `
        <div class="loading-state">
            <p>Loading students…</p>
        </div>
    `;


    try {

        const filterEl =
            document.getElementById("studentSubjectFilter");

        const subjectFilter =
            filterEl ? filterEl.value : "";


        let url =
            `/api/match-requests?tutorId=${encodeURIComponent(CURRENT_USER_ID)}`;

        if (subjectFilter) {
            url += `&subject=${encodeURIComponent(subjectFilter)}`;
        }


        const response = await fetch(url);
        const requests = await response.json();

        if (!response.ok) {
            throw new Error(
                requests.error || "Unable to load open matches."
            );
        }


        renderOpenMatches(requests);

    } catch (error) {

        console.error("Load open matches error:", error);

        container.innerHTML = `
            <div class="empty-state">
                <p>${escapeHTML(error.message)}</p>
            </div>
        `;

    }

}


function renderOpenMatches(requests) {

    const container =
        document.getElementById("openMatches");

    if (!container) return;


    if (!requests || requests.length === 0) {

        container.innerHTML = `
            <div class="empty-state">
                <p>
                    No students are currently looking for help
                    in the subjects you teach.
                </p>
            </div>
        `;

        return;

    }


    container.innerHTML =
        requests.map(req => {

            const name =
                `${req.tutee_first_name || ""} ${req.tutee_last_name || ""}`
                    .trim() || "A student";

            const noteHTML = req.message
                ? `
                    <div class="request-note-display">
                        <span class="request-note-label-small">
                            Student's note
                        </span>
                        <p>${escapeHTML(req.message)}</p>
                    </div>
                `
                : "";

            return `
                <article class="request-card">

                    <div class="request-top">
                        <div>
                            <strong>
                                ${escapeHTML(name)} needs help with
                                ${escapeHTML(req.subject_name || "Math")}
                            </strong>

                            <p class="request-subject-line">
                                Student ID:
                                ${escapeHTML(req.tutee_student_id || "—")}
                            </p>
                        </div>

                        <span class="status open">
                            open
                        </span>
                    </div>

                    ${noteHTML}

                    <div class="request-date">
                        Posted ${formatDate(req.created_at)}
                    </div>

                    <div class="request-actions">
                        <button
                            type="button"
                            class="btn-primary"
                            onclick="acceptOpenMatch('${escapeJS(req.id)}')"
                        >
                            Match with this student
                        </button>
                    </div>

                </article>
            `;

        }).join("");

}


async function acceptOpenMatch(requestId) {

    if (!confirm(
        "Match with this student? If you're first, they become your tutee."
    )) {
        return;
    }


    try {

        const response =
            await fetch(
                `/api/match-requests/${encodeURIComponent(requestId)}/accept`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ tutorId: CURRENT_USER_ID })
                }
            );


        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error ||
                "Unable to accept this match. Another tutor may have beaten you to it."
            );
        }


        showAlert(
            "You've been matched! Check your Requests tab for their contact info.",
            "success"
        );

        await loadOpenMatches();
        await loadTutorRequests();

    } catch (error) {

        console.error("Accept open match error:", error);
        showAlert(error.message, "error");
        await loadOpenMatches();

    }

}
