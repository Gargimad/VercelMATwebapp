// ============================================================
// SESSIONS
// ============================================================

let cachedSessions = [];

async function loadSessions() {

    try {

        const response =
            await fetch(
                `/api/sessions/${encodeURIComponent(CURRENT_USER_ID)}`
            );

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(
                err.error || "Unable to load sessions."
            );
        }

        cachedSessions = await response.json();

        return cachedSessions;

    } catch (error) {

        console.error("loadSessions error:", error);
        cachedSessions = [];
        return [];

    }

}


async function loadUpcomingSessions() {

    const container = document.getElementById("upcomingSessions");
    if (!container) return;


    container.innerHTML = `
        <div class="loading-state">
            <p>Loading sessions…</p>
        </div>
    `;


    const sessions = await loadSessions();

    const now = Date.now();

    const upcoming = sessions.filter(s => {

        const isPast =
            s.scheduled_start &&
            new Date(s.scheduled_start).getTime() < now &&
            (s.status === "completed" || s.verification_status === "approved");

        return !isPast;

    });


    if (upcoming.length === 0) {

        container.innerHTML = `
            <div class="empty-state">
                <p>No upcoming sessions yet.</p>
            </div>
        `;

        return;

    }


    container.innerHTML = upcoming.map(session => {

        const isPending =
            session.status === "proposed" &&
            session.proposed_by !== CURRENT_USER_ID;

        const isMine =
            session.status === "proposed" &&
            session.proposed_by === CURRENT_USER_ID;

        const partnerFirst =
            CURRENT_USER_ROLE === "tutor"
                ? session.tutee_first_name
                : session.tutor_first_name;

        const partnerLast =
            CURRENT_USER_ROLE === "tutor"
                ? session.tutee_last_name
                : session.tutor_last_name;


        let actionsHTML = "";

        if (isPending) {

            actionsHTML = `
                <div class="request-actions">
                    <button
                        type="button"
                        class="btn-primary"
                        onclick="respondToSession('${escapeJS(session.id)}', 'accept')"
                    >
                        Accept
                    </button>

                    <button
                        type="button"
                        class="btn-secondary"
                        onclick="respondToSession('${escapeJS(session.id)}', 'decline')"
                    >
                        Decline
                    </button>

                    <button
                        type="button"
                        class="btn-secondary"
                        onclick="rescheduleSession('${escapeJS(session.id)}')"
                    >
                        Suggest New Time
                    </button>
                </div>
            `;

        } else if (isMine) {

            actionsHTML = `
                <div class="request-actions">
                    <span class="status pending">
                        Awaiting response
                    </span>

                    <button
                        type="button"
                        class="btn-secondary"
                        onclick="rescheduleSession('${escapeJS(session.id)}')"
                    >
                        Change Time
                    </button>
                </div>
            `;

        } else if (session.status === "scheduled") {

            actionsHTML = `
                <div class="request-actions">
                    <span class="status accepted">
                        Scheduled
                    </span>

                    ${CURRENT_USER_ROLE === "tutor" ? `
                        <button
                            type="button"
                            class="btn-primary"
                            onclick="markSessionComplete('${escapeJS(session.id)}')"
                        >
                            Mark Complete
                        </button>
                    ` : ""}

                    ${CURRENT_USER_ROLE === "tutee" && session.tutor_completed_at ? `
                        <button
                            type="button"
                            class="btn-primary"
                            onclick="confirmSession('${escapeJS(session.id)}')"
                        >
                            Confirm Session
                        </button>
                    ` : ""}
                </div>
            `;

        }


        return `
            <article class="request-card">

                <div class="request-top">

                    <div>
                        <strong>
                            Session with
                            ${escapeHTML(
                                `${partnerFirst || ""} ${partnerLast || ""}`.trim()
                                    || "your match"
                            )}
                        </strong>

                        <p class="request-subject-line">
                            ${escapeHTML(session.subject || session.meeting_label || "Math")}
                            · ${escapeHTML(session.meeting_label || "")}
                        </p>
                    </div>

                    <span class="status ${escapeHTML(session.status || "pending")}">
                        ${escapeHTML(session.status || "pending")}
                    </span>

                </div>

                <div class="request-date">
                    ${escapeHTML(formatSessionDate(session))}
                </div>

                ${session.location ? `<p>Location: ${escapeHTML(session.location)}</p>` : ""}
                ${session.notes ? `<p>Notes: ${escapeHTML(session.notes)}</p>` : ""}

                ${actionsHTML}

            </article>
        `;

    }).join("");

}


async function loadPastSessions() {

    const container = document.getElementById("pastSessions");
    if (!container) return;


    container.innerHTML = `
        <div class="loading-state">
            <p>Loading sessions…</p>
        </div>
    `;


    const sessions = await loadSessions();

    const past = sessions.filter(s =>
        s.status === "verified" ||
        s.status === "completed" ||
        s.status === "verification_denied" ||
        s.status === "cancelled"
    );


    if (past.length === 0) {

        container.innerHTML = `
            <div class="empty-state">
                <p>Your completed sessions will appear here.</p>
            </div>
        `;

        return;

    }


    container.innerHTML = past.map(session => {

        const partnerFirst =
            CURRENT_USER_ROLE === "tutor"
                ? session.tutee_first_name
                : session.tutor_first_name;

        const partnerLast =
            CURRENT_USER_ROLE === "tutor"
                ? session.tutee_last_name
                : session.tutor_last_name;


        return `
            <article class="request-card">

                <div class="request-top">

                    <div>
                        <strong>
                            Session with
                            ${escapeHTML(
                                `${partnerFirst || ""} ${partnerLast || ""}`.trim()
                                    || "your match"
                            )}
                        </strong>

                        <p class="request-subject-line">
                            ${escapeHTML(session.subject || "Math")}
                        </p>
                    </div>

                    <span class="status ${escapeHTML(session.status || "past")}">
                        ${escapeHTML(session.status || "past")}
                    </span>

                </div>

                <div class="request-date">
                    ${escapeHTML(formatSessionDate(session))}
                </div>

            </article>
        `;

    }).join("");

}


function formatSessionDate(session) {

    const value =
        session.scheduled_start ||
        session.scheduled_time;

    if (!value) {
        return session.meeting_label || "Date TBD";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
    });

}


// ============================================================
// COMPLETE / CONFIRM SESSION
// ============================================================

async function markSessionComplete(sessionId) {

    if (!confirm("Mark this session as complete?")) return;

    try {

        const response =
            await fetch(
                `/api/sessions/${encodeURIComponent(sessionId)}/complete`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ tutorId: CURRENT_USER_ID })
                }
            );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Unable to mark session complete."
            );
        }

        showAlert("Session marked complete. Waiting on tutee.", "success");

        await loadUpcomingSessions();

    } catch (error) {

        console.error("markSessionComplete error:", error);
        showAlert(error.message, "error");

    }

}


async function confirmSession(sessionId) {

    if (!confirm(
        "Confirm this session so your teacher can verify it?"
    )) return;

    try {

        const response =
            await fetch(
                `/api/sessions/${encodeURIComponent(sessionId)}/confirm`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ tuteeId: CURRENT_USER_ID })
                }
            );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Unable to confirm session."
            );
        }

        showAlert(
            "Your teacher has been emailed to verify the session.",
            "success"
        );

        await loadUpcomingSessions();

    } catch (error) {

        console.error("confirmSession error:", error);
        showAlert(error.message, "error");

    }

}


// ============================================================
// VOLUNTEER HOURS
// ============================================================

async function loadVolunteerHours() {

    if (CURRENT_USER_ROLE !== "tutor") return;

    const numberEl =
        document.getElementById("volunteerHoursNumber");

    if (!numberEl) return;

    try {

        const response =
            await fetch(
                `/api/volunteer-hours/${encodeURIComponent(CURRENT_USER_ID)}`
            );

        if (!response.ok) return;

        const data = await response.json();

        numberEl.textContent =
            Number(data.totalHours || 0).toFixed(2).replace(/\.?0+$/, "");

    } catch (error) {

        console.warn("loadVolunteerHours error:", error);

    }

}
