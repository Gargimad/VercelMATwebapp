// ============================================================
// SCHEDULING
// ============================================================

let currentScheduleRequestId = null;
let currentScheduleSessionId = null;
let currentScheduleRequestSubject = null;


async function openSchedule(requestId) {

    currentScheduleRequestId = requestId;
    currentScheduleSessionId = null;

    const modal = document.getElementById("scheduleModal");
    const requestInput = document.getElementById("scheduleRequestId");
    const partnerText = document.getElementById("schedulePartnerText");

    if (!modal) {
        console.error("Schedule modal not found.");
        return;
    }

    if (requestInput) requestInput.value = requestId;


    /*
     * Fetch the request so we can show the partner name
     * AND so we know the subject_id for session creation.
     */
    try {

        const response = await fetch(
            `/api/tutoring-requests/${encodeURIComponent(requestId)}`
        );

        if (response.ok) {

            const request = await response.json();

            currentScheduleRequestSubject =
                request.subject_slug ||
                request.subject_name ||
                null;


            if (partnerText) {

                const firstName =
                    CURRENT_USER_ROLE === "tutor"
                        ? request.tutee_first_name
                        : request.tutor_first_name;

                const lastName =
                    CURRENT_USER_ROLE === "tutor"
                        ? request.tutee_last_name
                        : request.tutor_last_name;

                partnerText.textContent =
                    `Session with ${firstName || ""} ${lastName || ""}`.trim();
            }

        }

    } catch (error) {

        console.warn("Could not load request details:", error);

    }


    const dateInput = document.getElementById("scheduleDate");

    if (dateInput) {

        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);

        dateInput.value =
            tomorrow.toISOString().split("T")[0];

        dateInput.min =
            new Date().toISOString().split("T")[0];
    }


    document.getElementById("scheduleMeetingType").value = "";
    document.getElementById("scheduleDuration").value = "1";
    document.getElementById("scheduleLocation").value = "";
    document.getElementById("scheduleNotes").value = "";
    document.getElementById("customScheduleFields").style.display = "none";


    const button =
        document.getElementById("submitScheduleBtn");

    if (button) {
        button.textContent = "Send Schedule Proposal";
        button.onclick = submitSchedule;
    }


    modal.style.display = "flex";
    modal.setAttribute("aria-hidden", "false");

}


function closeScheduleModal() {

    const modal = document.getElementById("scheduleModal");
    if (!modal) return;

    modal.style.display = "none";
    modal.setAttribute("aria-hidden", "true");

    currentScheduleRequestId = null;
    currentScheduleSessionId = null;

}


document.addEventListener("change", function(event) {

    if (event.target.id !== "scheduleMeetingType") return;

    const customFields =
        document.getElementById("customScheduleFields");

    if (!customFields) return;

    customFields.style.display =
        event.target.value === "other" ? "block" : "none";

});


function computeScheduleStartEnd(date, meetingType) {

    if (meetingType === "before_school") {

        return {
            scheduledStart: `${date}T07:45:00`,
            scheduledEnd: `${date}T08:12:00`
        };

    }

    if (meetingType === "after_school") {

        return {
            scheduledStart: `${date}T15:30:00`,
            scheduledEnd: `${date}T16:30:00`
        };

    }

    if (meetingType === "other") {

        const startTime =
            document.getElementById("scheduleStartTime").value;

        const endTime =
            document.getElementById("scheduleEndTime").value;

        if (!startTime || !endTime) {
            throw new Error(
                "Please choose both a start and end time."
            );
        }

        return {
            scheduledStart: `${date}T${startTime}:00`,
            scheduledEnd: `${date}T${endTime}:00`
        };

    }

    // flex / lunch blocks — no exact time, use the date at midday
    // so the row still sorts correctly.
    return {
        scheduledStart: `${date}T12:00:00`,
        scheduledEnd: null
    };

}


async function submitSchedule() {

    const button =
        document.getElementById("submitScheduleBtn");

    const date =
        document.getElementById("scheduleDate").value;

    const meetingType =
        document.getElementById("scheduleMeetingType").value;

    const duration =
        Number(document.getElementById("scheduleDuration").value);

    const location =
        document.getElementById("scheduleLocation").value.trim();

    const notes =
        document.getElementById("scheduleNotes").value.trim();


    if (!currentScheduleRequestId) {
        showAlert(
            "We couldn't determine which tutoring connection this session belongs to.",
            "error"
        );
        return;
    }

    if (!date) {
        showAlert("Please choose a date.", "error");
        return;
    }

    if (!meetingType) {
        showAlert("Please choose a meeting time.", "error");
        return;
    }

    if (!duration || duration <= 0) {
        showAlert("Please choose a valid duration.", "error");
        return;
    }


    let startEnd;

    try {

        startEnd =
            computeScheduleStartEnd(date, meetingType);

    } catch (error) {

        showAlert(error.message, "error");
        return;

    }


    if (button) {
        button.disabled = true;
        button.textContent = "Sending...";
    }


    try {

        const response =
            await fetch("/api/sessions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({

                    requestId: currentScheduleRequestId,

                    proposerId: CURRENT_USER_ID,

                    meetingType,

                    meetingLabel: getMeetingLabel(meetingType),

                    scheduledStart: startEnd.scheduledStart,

                    scheduledEnd: startEnd.scheduledEnd,

                    durationHours: duration,

                    location,

                    notes

                })
            });


        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Unable to schedule the session."
            );
        }


        closeScheduleModal();

        showAlert(
            "Your session proposal has been sent!",
            "success"
        );

        await loadDashboardSessionProposals();
        await loadUpcomingSessions();

        const upcomingTab =
            document.getElementById("upcoming-tab");

        if (upcomingTab &&
            !upcomingTab.classList.contains("active")) {
            switchTab("upcoming-tab");
        }

    } catch (error) {

        console.error("Schedule session error:", error);
        showAlert(
            error.message || "Unable to schedule the session.",
            "error"
        );

    } finally {

        if (button) {
            button.disabled = false;
            button.textContent = "Send Schedule Proposal";
        }

    }

}


function getMeetingLabel(meetingType) {

    const labels = {
        flex: "Flex",
        "3rd_lunch": "3rd Lunch",
        "4th_lunch": "4th Lunch",
        "5th_lunch": "5th Lunch",
        before_school: "Before School — 7:45–8:12 AM",
        after_school: "After School — 3:30–4:30 PM",
        other: "Other"
    };

    return labels[meetingType] || meetingType;

}


// ============================================================
// SESSION RESPONSE ACTIONS
// ============================================================

async function respondToSession(sessionId, action) {

    const actionNames = {
        accept: "accept this session proposal",
        decline: "decline this session proposal"
    };


    if (!confirm(
        `Are you sure you want to ${actionNames[action]}?`
    )) {
        return;
    }


    try {

        const response =
            await fetch(
                `/api/sessions/${encodeURIComponent(sessionId)}/${action}`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ userId: CURRENT_USER_ID })
                }
            );


        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || `Unable to ${action} session.`
            );
        }


        showAlert(
            action === "accept"
                ? "Session accepted!"
                : "Session declined.",
            action === "accept" ? "success" : "info"
        );


        await loadUpcomingSessions();
        await loadDashboardSessionProposals();

    } catch (error) {

        console.error("Session response error:", error);
        showAlert(
            error.message || "Unable to update the session.",
            "error"
        );

    }

}


async function rescheduleSession(sessionId) {

    currentScheduleSessionId = sessionId;
    currentScheduleRequestId = null;


    const modal = document.getElementById("scheduleModal");
    if (!modal) return;


    const response =
        await fetch(
            `/api/sessions/${encodeURIComponent(sessionId)}`
        );


    if (!response.ok) {
        showAlert("Unable to load this session.", "error");
        return;
    }


    const session = await response.json();


    document.getElementById("scheduleMeetingType").value =
        session.meeting_type || "";

    document.getElementById("scheduleDuration").value =
        session.duration_hours || "1";

    document.getElementById("scheduleLocation").value =
        session.location || "";

    document.getElementById("scheduleNotes").value =
        session.notes || "";


    if (session.scheduled_start) {

        const date = new Date(session.scheduled_start);

        document.getElementById("scheduleDate").value =
            date.toISOString().split("T")[0];

    }


    modal.style.display = "flex";
    modal.setAttribute("aria-hidden", "false");


    const button = document.getElementById("submitScheduleBtn");

    button.textContent = "Send New Proposal";
    button.onclick = submitReschedule;

}


async function submitReschedule() {

    if (!currentScheduleSessionId) return;


    const date =
        document.getElementById("scheduleDate").value;

    const meetingType =
        document.getElementById("scheduleMeetingType").value;

    const duration =
        Number(document.getElementById("scheduleDuration").value);

    const location =
        document.getElementById("scheduleLocation").value.trim();

    const notes =
        document.getElementById("scheduleNotes").value.trim();


    if (!date || !meetingType) {
        showAlert("Please choose a date and time.", "error");
        return;
    }


    let startEnd;

    try {

        startEnd =
            computeScheduleStartEnd(date, meetingType);

    } catch (error) {

        showAlert(error.message, "error");
        return;

    }


    try {

        const response =
            await fetch(
                `/api/sessions/${encodeURIComponent(currentScheduleSessionId)}/reschedule`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({

                        userId: CURRENT_USER_ID,

                        meetingType,

                        meetingLabel: getMeetingLabel(meetingType),

                        scheduledStart: startEnd.scheduledStart,

                        scheduledEnd: startEnd.scheduledEnd,

                        durationHours: duration,

                        location,

                        notes

                    })
                }
            );


        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Unable to reschedule."
            );
        }


        closeScheduleModal();

        currentScheduleSessionId = null;

        showAlert(
            "Your new schedule proposal has been sent.",
            "success"
        );

        await loadUpcomingSessions();

    } catch (error) {

        console.error("Reschedule error:", error);
        showAlert(
            error.message || "Unable to reschedule.",
            "error"
        );

    }

}
