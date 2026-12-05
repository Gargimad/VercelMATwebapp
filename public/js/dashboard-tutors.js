// ============================================================
// LOAD TUTORS
// ============================================================

async function loadTutors(subject, containerId = "tutorResults") {

    const container = document.getElementById(containerId);
    if (!container) return;


    container.innerHTML = `
        <div class="loading-state">
            <p>Finding tutors...</p>
        </div>
    `;


    try {

        const response =
            await fetch(
                `/api/tutors?subject=${encodeURIComponent(subject)}`
            );


        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Unable to find tutors."
            );
        }


        renderTutors(result, containerId);

    } catch (error) {

        console.error("Load tutors error:", error);

        container.innerHTML = `
            <div class="empty-state">
                <p>${escapeHTML(error.message)}</p>
            </div>
        `;

    }

}


function renderTutors(tutors, containerId = "tutorResults") {

    const container = document.getElementById(containerId);
    if (!container) return;


    if (!tutors || tutors.length === 0) {

        container.innerHTML = `
            <div class="empty-state">
                <p>No tutors are currently available for this subject.</p>
            </div>
        `;

        return;

    }


    container.innerHTML =
        tutors.map(tutor => {

            const fullName =
                `${tutor.first_name} ${tutor.last_name}`;


            return `
                <div class="tutor-card">

                    <div class="tutor-card-info">

                        <div class="tutor-avatar">
                            ${escapeHTML(
                                tutor.first_name?.charAt(0)?.toUpperCase() || "T"
                            )}
                        </div>

                        <div>
                            <h3>${escapeHTML(fullName)}</h3>
                            <p>${escapeHTML(tutor.subject || "Math")}</p>
                        </div>

                    </div>


                    <button
                        type="button"
                        class="btn-primary"
                        onclick="requestTutor(
                            '${escapeJS(tutor.id)}',
                            '${escapeJS(fullName)}',
                            '${escapeJS(tutor.subject_slug)}'
                        )"
                    >
                        Request Tutor
                    </button>

                </div>
            `;

        }).join("");

}


// ============================================================
// SPIN FOR ME
// ============================================================

async function spinForMe() {

    const subjectSelect =
        document.getElementById("subjectSelect");

    const subject = subjectSelect?.value;


    if (!subject) {
        showAlert(
            "Choose a subject first so we can find your match.",
            "error"
        );
        return;
    }


    try {

        const response =
            await fetch(
                `/api/tutors?subject=${encodeURIComponent(subject)}`
            );


        const tutors = await response.json();

        if (!response.ok) {
            throw new Error(
                tutors.error || "Unable to find tutors."
            );
        }


        if (!tutors.length) {
            showAlert(
                "There aren't any tutors available for that subject yet.",
                "error"
            );
            return;
        }


        const randomIndex =
            Math.floor(Math.random() * tutors.length);

        const tutor = tutors[randomIndex];


        renderTutors([tutor], "tutorResults");

        showAlert(
            `🎲 We picked ${tutor.first_name} for you!`,
            "success"
        );

    } catch (error) {

        console.error("Spin for me error:", error);
        showAlert(error.message, "error");

    }

}


// ============================================================
// REQUEST TUTOR
// ============================================================

async function requestTutor(tutorId, tutorName, subjectSlug) {

    try {

        const response =
            await fetch(
                `/api/subject/${encodeURIComponent(subjectSlug)}`
            );


        const subject = await response.json();

        if (!response.ok) {
            throw new Error(
                subject.error || "Subject not found."
            );
        }


        openRequestModal(
            tutorId,
            tutorName,
            subject.id,
            subject.name
        );

    } catch (error) {

        console.error("Request tutor error:", error);
        showAlert(error.message, "error");

    }

}


// ============================================================
// REQUEST MODAL
// ============================================================

function openRequestModal(tutorId, tutorName, subjectId, subjectName) {

    const modal = document.getElementById("requestModal");
    if (!modal) {
        console.error("Request modal not found.");
        return;
    }


    const tutorNameElement =
        document.getElementById("requestTutorName");

    const subjectNameElement =
        document.getElementById("requestSubjectName");

    const note =
        document.getElementById("requestNote");
    const dateInput = document.getElementById("requestDate");
    const timeInput = document.getElementById("requestTime");
    const durationInput = document.getElementById("requestDuration");
    const locationInput = document.getElementById("requestLocation");


    if (tutorNameElement) tutorNameElement.textContent = tutorName;
    if (subjectNameElement) subjectNameElement.textContent = subjectName;
    if (note) note.value = "";
    if (dateInput) {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        dateInput.min = new Date().toISOString().split("T")[0];
        dateInput.value = tomorrow.toISOString().split("T")[0];
    }
    if (timeInput) timeInput.value = "15:30";
    if (durationInput) durationInput.value = "1";
    if (locationInput) locationInput.value = "";


    modal.dataset.tutorId = tutorId;
    modal.dataset.subjectId = subjectId;

    modal.classList.add("active");
    modal.setAttribute("aria-hidden", "false");

    setTimeout(() => note?.focus(), 100);

}


function closeRequestModal() {

    const modal = document.getElementById("requestModal");
    if (!modal) return;

    modal.classList.remove("active");
    modal.setAttribute("aria-hidden", "true");

    delete modal.dataset.tutorId;
    delete modal.dataset.subjectId;

}


document.addEventListener("click", event => {

    const modal = document.getElementById("requestModal");

    if (modal && event.target === modal) {
        closeRequestModal();
    }

});


document.addEventListener("keydown", event => {

    if (event.key !== "Escape") return;

    const modal = document.getElementById("requestModal");

    if (modal && modal.classList.contains("active")) {
        closeRequestModal();
    }

});


// ============================================================
// SUBMIT TUTOR REQUEST
// ============================================================

async function submitTutorRequest() {

    const modal = document.getElementById("requestModal");
    if (!modal) return;


    const tutorId = modal.dataset.tutorId;
    const subjectId = modal.dataset.subjectId;

    const noteElement = document.getElementById("requestNote");
    const sendButton = document.getElementById("sendRequestBtn");


    if (!tutorId || !subjectId) {
        showAlert("Something went wrong. Please try again.", "error");
        return;
    }


    const message = noteElement?.value.trim() || null;
    const date = document.getElementById("requestDate")?.value;
    const time = document.getElementById("requestTime")?.value;
    const duration = Number(document.getElementById("requestDuration")?.value);
    const location = document.getElementById("requestLocation")?.value.trim() || null;

    if (!date || !time) {
        showAlert("Please choose a proposed date and time.", "error");
        return;
    }

    const proposedStart = new Date(`${date}T${time}:00`);
    if (Number.isNaN(proposedStart.getTime())) {
        showAlert("Please choose a valid proposed session date and time.", "error");
        return;
    }
    const proposedEnd = new Date(proposedStart.getTime() + duration * 60 * 60 * 1000);


    if (sendButton) {
        sendButton.disabled = true;
        sendButton.textContent = "Sending...";
    }


    try {

        const response =
            await fetch("/api/tutoring-requests", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tutorId,
                    tuteeId: CURRENT_USER_ID,
                    subjectId,
                    message,
                    proposedStart: proposedStart.toISOString(),
                    proposedEnd: proposedEnd.toISOString(),
                    proposedDurationHours: duration,
                    proposedLocation: location
                })
            });


        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                result.error || "Unable to send tutoring request."
            );
        }


        closeRequestModal();

        showAlert("Your tutoring request was sent!", "success");

        loadTuteeRequests();

    } catch (error) {

        console.error("Submit request error:", error);
        showAlert(error.message, "error");

    } finally {

        if (sendButton) {
            sendButton.disabled = false;
            sendButton.textContent = "Send Request";
        }

    }

}
