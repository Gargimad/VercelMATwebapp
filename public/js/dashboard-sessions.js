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


async function loadDashboardSessionProposals() {
    await loadUpcomingSessions("dashboardSessionProposals", true);
}


async function loadUpcomingSessions(containerId = "upcomingSessions", proposalsOnly = false) {

    const container = document.getElementById(containerId);
    if (!container) return;


    container.innerHTML = `
        <div class="loading-state">
            <p>Loading sessions…</p>
        </div>
    `;


    const sessions = await loadSessions();

    const now = Date.now();

    const upcoming = sessions.filter(s => {
        if (proposalsOnly) {
            return s.status === "proposed";
        }

        const isPast =
            s.scheduled_start &&
            new Date(s.scheduled_start).getTime() < now &&
            (s.status === "verified" || s.status === "completed" ||
                s.verification_status === "approved");

        return !isPast;

    });

    if (proposalsOnly) {
        const badge = document.getElementById("scheduleProposalCount");
        if (badge) {
            badge.textContent = String(upcoming.length);
            badge.hidden = upcoming.length === 0;
            badge.setAttribute(
                "aria-label",
                `${upcoming.length} schedule ${upcoming.length === 1 ? "request" : "requests"}`
            );
        }
    }


    if (upcoming.length === 0) {

        container.innerHTML = `
            <div class="empty-state">
                <p>${proposalsOnly ? "No new session proposals." : "No upcoming sessions yet."}</p>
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

        } else if (session.status === "tutor_completed") {

            actionsHTML = CURRENT_USER_ROLE === "tutee"
                ? `
                    <div class="request-actions">
                        <span class="status pending">Completed by tutor</span>
                        <button
                            type="button"
                            class="btn-primary"
                            onclick="confirmSession('${escapeJS(session.id)}')"
                        >
                            Confirm Session
                        </button>
                    </div>
                `
                : `
                    <div class="request-actions">
                        <span class="status pending">Waiting for tutee confirmation</span>
                        <button
                            type="button"
                            class="btn-primary"
                            onclick="generateVerificationQR('${escapeJS(session.id)}')"
                        >
                            Generate Verification QR
                        </button>
                    </div>
                `;

        } else if (session.status === "awaiting_teacher_verification") {

            actionsHTML = `
                <div class="request-actions">
                    <span class="status pending">
                        ${CURRENT_USER_ROLE === "tutor"
                            ? "Student confirmed. Show the QR to an adult facilitator."
                            : "Thank you for your confirmation!"}
                    </span>
                    ${CURRENT_USER_ROLE === "tutor" ? `
                        <button
                            type="button"
                            class="btn-primary"
                            onclick="generateVerificationQR('${escapeJS(session.id)}')"
                        >
                            Generate Verification QR
                        </button>
                    ` : ""}
                </div>
            `;

        }

        if (proposalsOnly) {
            const details = [
                session.subject || session.meeting_label || "Math",
                formatSessionDate(session),
                session.location
            ].filter(Boolean).join(" · ");

            return `
                <article class="request-card request-card-compact">
                    <div class="request-summary">
                        <strong>
                            Session with
                            ${escapeHTML(
                                `${partnerFirst || ""} ${partnerLast || ""}`.trim()
                                    || "your match"
                            )}
                        </strong>
                        <span
                            class="request-summary-meta"
                            title="${escapeHTML(details)}"
                        >${escapeHTML(details)}</span>
                    </div>
                    ${actionsHTML}
                </article>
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
                        ${escapeHTML(sessionStatusLabel(session.status))}
                    </span>

                </div>

                <div class="request-date">
                    ${escapeHTML(formatSessionDate(session))}
                </div>

                ${session.location ? `<p>Location: ${escapeHTML(session.location)}</p>` : ""}

                ${actionsHTML}

            </article>
        `;

    }).join("");

}


function sessionStatusLabel(status) {
    const labels = {
        proposed: "Proposal",
        scheduled: "Scheduled",
        tutor_completed: "Tutor marked complete",
        awaiting_teacher_verification: "Awaiting verification",
        verified: "Verified",
        verification_denied: "Verification denied",
        cancelled: "Cancelled"
    };

    return labels[status] || status || "Pending";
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


async function generateVerificationQR(sessionId) {
    // Open the tab immediately during the button click.
    // Browsers may block it if we wait until after fetch().
    const verificationWindow = window.open("", "_blank");

    if (!verificationWindow) {
        showAlert(
            "Your browser blocked the QR window. Please allow pop-ups for this site and try again.",
            "error"
        );
        return;
    }

    verificationWindow.document.write(`
        <!doctype html>
        <html>
        <head>
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>Session Verification QR</title>
        </head>
        <body style="
            margin: 0;
            min-height: 100vh;
            display: grid;
            place-content: center;
            text-align: center;
            font-family: Arial, sans-serif;
            background: #f5f1e8;
            color: #333;
        ">
            <p>Generating your verification QR code...</p>
        </body>
        </html>
    `);

    try {
        showAlert("Generating verification QR...", "info");

        const response = await fetch(
            `/api/sessions/${encodeURIComponent(sessionId)}/generate-verification`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tutorId: CURRENT_USER_ID })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Unable to generate verification."
            );
        }

        if (!result.qrDataUrl) {
            throw new Error("The server did not return a QR code.");
        }

        verificationWindow.document.open();
        verificationWindow.document.write(`
            <!doctype html>
            <html>
            <head>
                <meta name="viewport" content="width=device-width, initial-scale=1">
                <title>Session Verification QR</title>
            </head>
            <body style="
                margin: 0;
                min-height: 100vh;
                display: grid;
                place-content: center;
                justify-items: center;
                gap: 16px;
                text-align: center;
                font-family: Arial, sans-serif;
                background: #f5f1e8;
                color: #333;
                padding: 20px;
                box-sizing: border-box;
            ">
                <h2>Session Verification</h2>
                <img
                    src="${result.qrDataUrl}"
                    alt="Session verification QR code"
                    style="width: min(320px, 80vw); height: auto;"
                >
                <p>Ask an adult facilitator to scan this QR code.</p>
            </body>
            </html>
        `);
        verificationWindow.document.close();

        showAlert("Verification QR generated!", "success");

    } catch (error) {
        console.error("Generate verification QR error:", error);

        verificationWindow.close();

        showAlert(
            error.message || "Unable to generate verification.",
            "error"
        );
    }
}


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
            "Session confirmed. Your tutor can now show the verification QR to an adult.",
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

    const overviewNumberEl =
        document.getElementById("volunteerHoursNumber");
    const pageNumberEl =
        document.getElementById("volunteerHoursPageNumber");

    if (!overviewNumberEl && !pageNumberEl) return;

    try {

        const response =
            await fetch(
                `/api/volunteer-hours/${encodeURIComponent(CURRENT_USER_ID)}`
            );

        if (!response.ok) {
            throw new Error("Unable to load volunteer hours.");
        }
        const data = await response.json();

        const hours =
            Number(data.totalHours || 0).toFixed(2).replace(/\.?0+$/, "");

        if (overviewNumberEl) overviewNumberEl.textContent = hours;
        if (pageNumberEl) pageNumberEl.textContent = hours;

    } catch (error) {

        console.warn("loadVolunteerHours error:", error);

    }

}
