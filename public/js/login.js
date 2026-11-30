const form =
    document.getElementById(
        "auth-form"
    );

const alertContainer =
    document.getElementById(
        "alert-container"
    );

const submitButton =
    document.getElementById(
        "submit-btn"
    );


// ============================================================
// SIGNUP ROLE UI
// ============================================================

const tutorButton =
    document.getElementById(
        "tutor-btn"
    );

const tuteeButton =
    document.getElementById(
        "tutee-btn"
    );

const roleInput =
    document.getElementById(
        "role"
    );

const signupFields =
    document.getElementById(
        "signup-fields"
    );

const roleSelector =
    document.getElementById(
        "role-selector"
    );

const signupTitle =
    document.getElementById(
        "title"
    );

const signupSubtitle =
    document.getElementById(
        "signup-subtitle"
    );

const tutorSection =
    document.getElementById(
        "tutor-section"
    );

const tuteeSection =
    document.getElementById(
        "tutee-section"
    );

const loginRoleInput =
    document.getElementById(
        "login-role"
    );

const loginTutorButton =
    document.getElementById(
        "login-tutor-btn"
    );

const loginTuteeButton =
    document.getElementById(
        "login-tutee-btn"
    );

const loginFields =
    document.getElementById(
        "login-fields"
    );

const loginSignupLink =
    document.getElementById(
        "login-signup-link"
    );

const signupBackLoginLink =
    document.getElementById(
        "signup-back-login"
    );

const signupAccountLoginLink =
    document.getElementById(
        "signup-account-login"
    );


function selectRole(
    role
) {

    const selectedRoleInput =
        roleInput || loginRoleInput;

    if (!selectedRoleInput) {
        return;
    }


    selectedRoleInput.value =
        role;


    if (tutorButton) {

        tutorButton.classList.toggle(
            "active",
            role === "tutor"
        );
        tutorButton.setAttribute(
            "aria-pressed",
            String(role === "tutor")
        );

    }


    if (tuteeButton) {

        tuteeButton.classList.toggle(
            "active",
            role === "tutee"
        );
        tuteeButton.setAttribute(
            "aria-pressed",
            String(role === "tutee")
        );

    }

    if (loginTutorButton) {
        loginTutorButton.classList.toggle(
            "active",
            role === "tutor"
        );
        loginTutorButton.setAttribute(
            "aria-pressed",
            String(role === "tutor")
        );
    }

    if (loginTuteeButton) {
        loginTuteeButton.classList.toggle(
            "active",
            role === "tutee"
        );
        loginTuteeButton.setAttribute(
            "aria-pressed",
            String(role === "tutee")
        );
    }


    if (tutorSection) {

        tutorSection.classList.toggle(
            "active",
            role === "tutor"
        );

    }


    if (tuteeSection) {

        tuteeSection.classList.toggle(
            "active",
            role === "tutee"
        );

    }

    if (signupFields) {
        signupFields.hidden = false;
    }

    if (signupTitle) {
        signupTitle.textContent =
            role === "tutee"
                ? "Let's find you a tutor"
                : "Become a Tutor!";
    }

    if (loginFields) {
        loginFields.hidden = false;
    }

    if (loginRoleInput) {
        signupTitle.textContent =
            role === "tutee"
                ? "Tutee Log In"
                : "Tutor Log In";
    }

    if (submitButton && signupFields) {
        submitButton.textContent =
            role === "tutee"
                ? "Find a Tutor"
                : "Create Account";
    }

    const roleQuery =
        `?role=${encodeURIComponent(role)}`;

    if (loginSignupLink) {
        loginSignupLink.href =
            `/signup${roleQuery}`;
    }

    if (signupBackLoginLink) {
        signupBackLoginLink.href =
            `/login${roleQuery}`;
    }

    if (signupAccountLoginLink) {
        signupAccountLoginLink.href =
            `/login${roleQuery}`;
    }

}


if (tutorButton) {

    tutorButton.addEventListener(
        "click",
        () => {

            selectRole(
                "tutor"
            );

        }
    );

}


if (tuteeButton) {

    tuteeButton.addEventListener(
        "click",
        () => {

            selectRole(
                "tutee"
            );

        }
    );

}

if (loginTutorButton) {
    loginTutorButton.addEventListener(
        "click",
        () => selectRole("tutor")
    );
}

if (loginTuteeButton) {
    loginTuteeButton.addEventListener(
        "click",
        () => selectRole("tutee")
    );
}

if (roleInput && roleSelector) {
    const requestedRole =
        new URLSearchParams(window.location.search).get("role");

    if (requestedRole === "tutee" || requestedRole === "tutor") {
        roleSelector.style.display = "none";
        selectRole(requestedRole);

        if (signupTitle) {
            signupTitle.textContent =
                requestedRole === "tutee"
                    ? "Let's find you a tutor"
                    : "Become a Tutor!";
        }

        if (signupSubtitle) {
            signupSubtitle.textContent =
                "Fill out this information to get you all set up.";
        }
    }
}

if (loginRoleInput) {
    const requestedRole =
        new URLSearchParams(window.location.search).get("role");

    if (requestedRole === "tutee" || requestedRole === "tutor") {
        selectRole(requestedRole);
    }
}


// ============================================================
// FORM SUBMISSION
// ============================================================

if (form) {

    form.addEventListener(
        "submit",
        async event => {

            event.preventDefault();


            clearAlert();


            const isSignup =
                Boolean(
                    document.getElementById(
                        "first-name"
                    )
                );


            submitButton.disabled =
                true;


            submitButton.textContent =
                isSignup
                    ? "Creating Account..."
                    : "Logging In...";


            try {

                if (isSignup) {

                    await signup();

                } else {

                    await login();

                }

            } catch (error) {

                console.error(
                    error
                );

                showAlert(
                    error.message ||
                    "Something went wrong.",
                    "error"
                );

            } finally {

                submitButton.disabled =
                    false;

                submitButton.textContent =
                    isSignup
                        ? document.getElementById("role")?.value === "tutee"
                            ? "Find a Tutor"
                            : "Create Account"
                        : "Log In";

            }

        }
    );

}


// ============================================================
// SIGNUP
// ============================================================

async function signup() {

    const firstName =
        document.getElementById(
            "first-name"
        ).value.trim();


    const lastName =
        document.getElementById(
            "last-name"
        ).value.trim();


    const studentId =
        document.getElementById(
            "student-id"
        ).value.trim();


    const role =
        document.getElementById(
            "role"
        ).value;


    if (!role) {

        throw new Error(
            "Please choose whether you are signing up as a tutor or tutee."
        );

    }


    let tuteeSubject =
        null;


    let tutorSubjects = [];


    let availability = [];


    if (role === "tutee") {

        tuteeSubject =
            document.getElementById(
                "tutee-subject"
            )?.value;


        if (!tuteeSubject) {

            throw new Error(
                "Please choose the subject you need help with."
            );

        }

    }


    if (role === "tutor") {

        tutorSubjects =
            Array.from(
                document.querySelectorAll(
                    'input[name="tutor-subject"]:checked'
                )
            ).map(
                checkbox =>
                    checkbox.value
            );


        availability =
            Array.from(
                document.querySelectorAll(
                    'input[name="availability"]:checked'
                )
            ).map(
                checkbox =>
                    checkbox.value
            );


        if (
            tutorSubjects.length === 0
        ) {

            throw new Error(
                "Please choose at least one subject you can tutor."
            );

        }


        if (
            availability.length === 0
        ) {

            throw new Error(
                "Please choose at least one availability time."
            );

        }

    }


    const response =
        await fetch(
            "/api/signup",
            {

                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: JSON.stringify({

                    firstName,

                    lastName,

                    studentId,

                    role,

                    tuteeSubject,

                    tutorSubjects,

                    availability

                })

            }
        );


    const result =
        await response.json();


    if (!response.ok) {

        throw new Error(
            result.error ||
            "Unable to create account."
        );

    }


    showAlert(
        "Account created! Redirecting...",
        "success"
    );


    setTimeout(
        () => {

            window.location.href =
                result.profile.role === "tutee"
                    ? `/tutor-match?id=${encodeURIComponent(result.profile.id)}&subject=${encodeURIComponent(tuteeSubject)}&mode=signup`
                    : `/dashboard?id=${encodeURIComponent(result.profile.id)}`;

        },
        700
    );

}


// ============================================================
// LOGIN
// ============================================================

async function login() {

    const role =
        document.getElementById(
            "login-role"
        )?.value;

    if (role !== "tutor" && role !== "tutee") {
        throw new Error(
            "Please choose whether you are logging in as a tutor or tutee."
        );
    }


    const studentId =
        document.getElementById(
            "student-id"
        ).value.trim();


    if (!studentId) {

        throw new Error(
            "Please enter your Student ID."
        );

    }


    const response =
        await fetch(
            "/api/login",
            {

                method: "POST",

                headers: {
                    "Content-Type":
                        "application/json"
                },

                body: JSON.stringify({
                    studentId
                })

            }
        );


    const result =
        await response.json();


    if (!response.ok) {

        throw new Error(
            result.error ||
            "Unable to log in."
        );

    }

    if (!result.profile || result.profile.role !== role) {
        throw new Error(
            result.profile?.role
                ? `This Student ID is registered as a ${result.profile.role}. Please choose the matching role.`
                : "Unable to identify this account's role."
        );
    }


    showAlert(
        "Login successful! Redirecting...",
        "success"
    );


    setTimeout(
        () => {

            window.location.href =
                `/dashboard?id=${result.profile.id}`;

        },
        500
    );

}


// ============================================================
// ALERT
// ============================================================

function showAlert(
    message,
    type
) {

    if (!alertContainer) {
        return;
    }


    alertContainer.innerHTML = "";


    const alert =
        document.createElement(
            "div"
        );


    alert.className =
        `alert ${type}`;


    alert.textContent =
        message;


    alertContainer.appendChild(
        alert
    );

}


function clearAlert() {

    if (alertContainer) {

        alertContainer.innerHTML =
            "";

    }

}