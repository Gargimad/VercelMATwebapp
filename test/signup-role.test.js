const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const signupScript = path.join(__dirname, "..", "public", "js", "login.js");
const signupHtml = path.join(__dirname, "..", "public", "signup.html");
const landingHtml = path.join(__dirname, "..", "public", "index.html");

function createClassList() {
    const values = new Set();

    return {
        toggle(name, force) {
            if (force) {
                values.add(name);
            } else {
                values.delete(name);
            }
        },
        contains(name) {
            return values.has(name);
        }
    };
}

function loadSignupForRole(role) {
    const elements = new Map();
    const ids = [
        "auth-form",
        "alert-container",
        "submit-btn",
        "tutor-btn",
        "tutee-btn",
        "role",
        "role-selector",
        "title",
        "signup-subtitle",
        "tutor-section",
        "tutee-section"
    ];

    for (const id of ids) {
        elements.set(id, {
            classList: createClassList(),
            style: {},
            addEventListener() {},
            textContent: ""
        });
    }

    const document = {
        getElementById(id) {
            return elements.get(id) || null;
        }
    };

    const context = vm.createContext({
        document,
        window: { location: { search: `?role=${role}` } },
        URLSearchParams
    });

    vm.runInContext(
        fs.readFileSync(signupScript, "utf8"),
        context,
        { filename: signupScript }
    );

    return elements;
}

test("landing page opens the matching role-specific signup form", () => {
    const landing = fs.readFileSync(landingHtml, "utf8");

    assert.match(landing, /href="\/signup\?role=tutee"[^>]*>\s*Find a Tutor/);
    assert.match(landing, /href="\/signup\?role=tutor"[^>]*>\s*Become a Tutor/);
});

test("role-specific signup hides role selection and shows the matching form", async t => {
    for (const [role, heading, shownSection, hiddenSection] of [
        ["tutee", "Find a Tutor!", "tutee-section", "tutor-section"],
        ["tutor", "Become a Tutor!", "tutor-section", "tutee-section"]
    ]) {
        await t.test(role, () => {
            const elements = loadSignupForRole(role);

            assert.equal(elements.get("role").value, role);
            assert.equal(elements.get("role-selector").style.display, "none");
            assert.equal(elements.get("title").textContent, heading);
            assert.equal(
                elements.get("signup-subtitle").textContent,
                "Fill out this information to get you all set up."
            );
            assert.equal(
                elements.get(shownSection).classList.contains("active"),
                true
            );
            assert.equal(
                elements.get(hiddenSection).classList.contains("active"),
                false
            );
        });
    }
});

test("signup form includes the onboarding explanation", () => {
    const signup = fs.readFileSync(signupHtml, "utf8");

    assert.match(signup, /id="signup-subtitle"/);
    assert.match(signup, /Fill out this information to get you all set up\./);
});
