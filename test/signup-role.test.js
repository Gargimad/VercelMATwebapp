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
        "signup-fields",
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
            setAttribute() {},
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

function loadLogin() {
    const elements = new Map();
    const ids = [
        "auth-form",
        "alert-container",
        "submit-btn",
        "title",
        "login-role",
        "login-tutor-btn",
        "login-tutee-btn",
        "login-fields",
        "login-signup-link"
    ];

    for (const id of ids) {
        elements.set(id, {
            classList: createClassList(),
            style: {},
            hidden: id === "login-fields",
            listeners: {},
            addEventListener(event, callback) {
                this.listeners[event] = callback;
            },
            setAttribute() {},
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
        window: { location: { search: "" } },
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
        ["tutee", "Let's find you a tutor", "tutee-section", "tutor-section"],
        ["tutor", "Become a Tutor!", "tutor-section", "tutee-section"]
    ]) {
        await t.test(role, () => {
            const elements = loadSignupForRole(role);

            assert.equal(elements.get("role").value, role);
            assert.equal(elements.get("role-selector").style.display, "none");
            assert.equal(elements.get("title").textContent, heading);
            assert.equal(
                elements.get("submit-btn").textContent,
                role === "tutee" ? "Find a Tutor" : "Create Account"
            );
            assert.equal(elements.get("signup-fields").hidden, false);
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

test("tutee signup opens tutor matching before dashboard but login remains direct", () => {
    const source = fs.readFileSync(signupScript, "utf8");
    const signupSource = source.slice(
        source.indexOf("async function signup()"),
        source.indexOf("// LOGIN")
    );
    const loginSource = source.slice(
        source.indexOf("async function login()"),
        source.indexOf("// ALERT")
    );

    assert.match(signupSource, /\/tutor-match\?id=/);
    assert.match(signupSource, /result\.profile\.role === "tutee"/);
    assert.match(loginSource, /\/dashboard\?id=/);
    assert.doesNotMatch(loginSource, /\/tutor-match/);
});

test("tutor matching offers automatic, chosen, and broadcast options", () => {
    const matchPage = fs.readFileSync(
        path.join(__dirname, "..", "public", "tutor-match.html"),
        "utf8"
    );

    assert.match(matchPage, /id="autoMatchBtn"[^>]*>[\s\S]*?Find Me a Tutor/);
    assert.match(matchPage, /id="chooseTutorBtn"[^>]*>[\s\S]*?Choose a Tutor/);
    assert.match(matchPage, /id="broadcastBtn"[^>]*>[\s\S]*?Tutor can pick me/);
});

test("login asks for a role before showing the Student ID form", () => {
    const login = fs.readFileSync(
        path.join(__dirname, "..", "public", "login.html"),
        "utf8"
    );

    assert.match(login, /id="login-role-selector"/);
    assert.match(login, /id="login-role" name="role"/);
    assert.match(login, /id="login-fields" hidden/);
    assert.ok(
        login.indexOf('id="login-role-selector"') <
        login.indexOf('id="login-fields"')
    );
});

test("choosing a login role reveals the form and keeps signup role-specific", () => {
    const elements = loadLogin();

    elements.get("login-tutee-btn").listeners.click();

    assert.equal(elements.get("login-role").value, "tutee");
    assert.equal(elements.get("login-fields").hidden, false);
    assert.equal(elements.get("title").textContent, "Tutee Log In");
    assert.equal(
        elements.get("login-signup-link").href,
        "/signup?role=tutee"
    );
});
