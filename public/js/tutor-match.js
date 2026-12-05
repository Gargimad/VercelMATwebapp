const query = new URLSearchParams(window.location.search);
const tuteeId = query.get("id");
const subjectSlug = query.get("subject") || "";
const mode = query.get("mode") || "signup";

const pageLoading = document.getElementById("pageLoading");
const choiceView = document.getElementById("choiceView");
const waitingView = document.getElementById("waitingView");
const chooseView = document.getElementById("chooseView");
const flowHeading = document.getElementById("flowHeading");
const subjectLabel = document.getElementById("subjectLabel");
const matchError = document.getElementById("matchError");
const candidateMessage = document.getElementById("candidateMessage");
const tutorCandidates = document.getElementById("tutorCandidates");
const choiceButtons = [
    document.getElementById("autoMatchBtn"),
    document.getElementById("chooseTutorBtn"),
    document.getElementById("broadcastBtn")
];

let matchingOptions = null;

document.addEventListener("DOMContentLoaded", initializeTutorMatching);

async function initializeTutorMatching() {
    if (!tuteeId) {
        showError("We couldn't identify your tutee profile.");
        pageLoading.hidden = true;
        return;
    }

    if (mode === "change") {
        const dashboardLink = document.getElementById("dashboardLink");
        dashboardLink.href = `/dashboard?id=${encodeURIComponent(tuteeId)}`;
        dashboardLink.hidden = false;
    }

    try {
        const subjectQuery = subjectSlug
            ? `?subject=${encodeURIComponent(subjectSlug)}`
            : "";
        const response = await fetch(
            `/api/tutor-matching/options/${encodeURIComponent(tuteeId)}${subjectQuery}`
        );
        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Unable to load tutor options.");
        }

        matchingOptions = result;
        subjectLabel.textContent = `Tutoring subject: ${result.subject.name}`;
        pageLoading.hidden = true;
        choiceView.hidden = false;
    } catch (error) {
        pageLoading.hidden = true;
        showError(error.message || "Unable to load tutor options.");
    }
}

document.getElementById("autoMatchBtn").addEventListener("click", findTutorForMe);
document.getElementById("chooseTutorBtn").addEventListener("click", showTutorChoices);
document.getElementById("broadcastBtn").addEventListener("click", broadcastForTutor);
document.getElementById("backToChoicesBtn").addEventListener("click", () => {
    chooseView.hidden = true;
    choiceView.hidden = false;
    flowHeading.textContent = "Choose an Option";
    clearError();
});

async function findTutorForMe() {
    setBusy(true);
    choiceView.hidden = true;
    waitingView.hidden = false;
    flowHeading.textContent = "Please wait as we pair you";
    clearError();

    try {
        const result = await postJSON(
            `/api/tutor-matching/${encodeURIComponent(tuteeId)}/auto`,
            { subjectSlug: matchingOptions.subject.slug }
        );
        const fallbackMessage = result.usedFallback
            ? " There were no tutors with 0-3 verified hours, so we selected one with the fewest hours."
            : "";
        showSuccessAndReturn(
            `You're paired with ${result.tutor.first_name} ${result.tutor.last_name}. Next, choose a first session time for your tutor to confirm.${fallbackMessage}`,
            true
        );
    } catch (error) {
        waitingView.hidden = true;
        choiceView.hidden = false;
        flowHeading.textContent = "Choose an Option";
        showError(error.message || "Unable to find a tutor.");
    } finally {
        setBusy(false);
    }
}

function showTutorChoices() {
    clearError();
    choiceView.hidden = true;
    chooseView.hidden = false;
    flowHeading.textContent = "Choose a tutor below";
    tutorCandidates.replaceChildren();

    const tutors = [...matchingOptions.tutors].sort((a, b) =>
        a.volunteerHours - b.volunteerHours ||
        a.first_name.localeCompare(b.first_name)
    );

    if (tutors.length === 0) {
        candidateMessage.textContent =
            "No tutors currently teach this subject. Try automatic matching or let a tutor pick you.";
        return;
    }

    candidateMessage.textContent = "";
    tutors.forEach(tutor => {
        const card = document.createElement("article");
        card.className = "tutor-candidate";

        const avatar = document.createElement("div");
        avatar.className = "tutor-avatar";
        avatar.setAttribute("aria-hidden", "true");
        avatar.textContent = tutor.first_name?.charAt(0)?.toUpperCase() || "T";

        const name = document.createElement("h3");
        name.textContent =
            `${tutor.first_name || ""} ${tutor.last_name || ""}`.trim();

        const studentId = document.createElement("p");
        studentId.textContent = tutor.student_id
            ? `Student ID: ${tutor.student_id}`
            : "JCHS tutor";

        const hours = document.createElement("p");
        hours.textContent =
            `Verified hours: ${Number(tutor.volunteerHours).toFixed(1)}`;

        const chooseButton = document.createElement("button");
        chooseButton.type = "button";
        chooseButton.className = "choose-candidate-btn";
        chooseButton.textContent = "Choose";
        chooseButton.addEventListener("click", () => chooseTutor(tutor));

        card.append(avatar, name, studentId, hours, chooseButton);
        tutorCandidates.append(card);
    });
}

async function chooseTutor(tutor) {
    setBusy(true);
    clearError();

    try {
        const result = await postJSON(
            `/api/tutor-matching/${encodeURIComponent(tuteeId)}/choose`,
            {
                tutorId: tutor.id,
                subjectSlug: matchingOptions.subject.slug
            }
        );
        showSuccessAndReturn(
            `You're paired with ${result.tutor.first_name} ${result.tutor.last_name}. Next, choose a first session time for your tutor to confirm.`,
            true
        );
    } catch (error) {
        showError(error.message || "Unable to choose this tutor.");
    } finally {
        setBusy(false);
    }
}

async function broadcastForTutor() {
    setBusy(true);
    clearError();

    try {
        await postJSON("/api/match-requests", {
            tuteeId,
            subjectId: matchingOptions.subject.id
        });
        showSuccessAndReturn(
            "Your request is open. A tutor who teaches this subject can choose you."
        );
    } catch (error) {
        showError(error.message || "Unable to send your tutor request.");
    } finally {
        setBusy(false);
    }
}

async function postJSON(url, body) {
    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });
    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.error || "Unable to complete tutor matching.");
    }

    return result;
}

function setBusy(isBusy) {
    choiceButtons.forEach(button => {
        button.disabled = isBusy;
    });
    tutorCandidates
        .querySelectorAll("button")
        .forEach(button => {
            button.disabled = isBusy;
        });
}

function showSuccessAndReturn(message, openScheduling = false) {
    choiceView.hidden = true;
    chooseView.hidden = true;
    waitingView.hidden = false;
    waitingView.querySelector(".match-spinner").hidden = true;
    document.getElementById("waitingMessage").textContent = message;
    flowHeading.textContent = "Tutor match complete";
    setTimeout(() => {
        const scheduleQuery = openScheduling ? "&schedule=1" : "";
        window.location.href =
            `/dashboard?id=${encodeURIComponent(tuteeId)}${scheduleQuery}`;
    }, 900);
}

function showError(message) {
    matchError.textContent = message;
    matchError.hidden = false;
}

function clearError() {
    matchError.textContent = "";
    matchError.hidden = true;
}
