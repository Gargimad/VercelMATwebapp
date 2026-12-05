const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const ejs = require("ejs");

const dashboardView = path.join(__dirname, "..", "views", "dashboard.ejs");
const publicScripts = path.join(__dirname, "..", "public", "js");
const clientScripts = [
    "/js/dashboard.js",
    "/js/dashboard-matches.js",
    "/js/dashboard-tutors.js",
    "/js/dashboard-requests.js",
    "/js/dashboard-sessions.js",
    "/js/dashboard-scheduling.js",
    "/js/dashboard-utils.js"
];
const sessionsScript = path.join(publicScripts, "dashboard-sessions.js");
const requestsScript = path.join(publicScripts, "dashboard-requests.js");
const dashboardScript = path.join(publicScripts, "dashboard.js");

async function renderDashboard(role) {
    const profile = {
        id: "00000000-0000-0000-0000-000000000001",
        first_name: "Test",
        last_name: "User",
        student_id: "12345",
        role
    };

    return ejs.renderFile(dashboardView, { profile, user: profile });
}

test("tutee dashboard renders tutor search and broadcast matching", async () => {
    const html = await renderDashboard("tutee");

    assert.match(html, /<!DOCTYPE html>/i);
    assert.match(html, /id="findNewTutorBtn"[^>]*>[\s\S]*?Find New Tutor/);
    assert.doesNotMatch(html, /Let's make math/);
    assert.doesNotMatch(html, /id="find-tutor-tab"/);
    assert.match(html, /id="match-tab"/);
    assert.match(html, /id="matchSubject"/);
    assert.match(html, /id="matchSubmitBtn"/);
    assert.match(html, /id="matchStatus"/);
    assert.match(html, /id="currentTutorName"/);
    assert.match(html, /id="currentTutorStudentId"/);
    assert.doesNotMatch(html, /id="students-tab"/);
});

test("Find New Tutor opens the replacement matching flow", () => {
    const context = vm.createContext({
        CURRENT_USER_ID: "tutee-id",
        document: { addEventListener() {} },
        window: { location: { href: "" } }
    });

    vm.runInContext(
        fs.readFileSync(dashboardScript, "utf8"),
        context,
        { filename: "dashboard.js" }
    );
    vm.runInContext("navigateToTutorMatching()", context);

    assert.equal(
        context.window.location.href,
        "/tutor-match?id=tutee-id&mode=change"
    );
});

test("dashboard opens the request scheduler for the saved tutor after matching", async () => {
    const elements = {
        currentTutorName: { textContent: "" },
        currentTutorStudentId: { textContent: "" }
    };
    let schedulingArgs = null;
    const context = vm.createContext({
        CURRENT_USER_ID: "tutee-id",
        document: {
            addEventListener() {},
            getElementById: id => elements[id] || null
        },
        fetch: async () => ({
            ok: true,
            json: async () => ({
                tutor: {
                    id: "tutor-id",
                    first_name: "Alex",
                    last_name: "Johnson",
                    student_id: "54321"
                },
                subjectId: "geometry-id",
                subjectName: "Geometry"
            })
        }),
        openRequestModal: (...args) => {
            schedulingArgs = args;
        },
        console
    });

    vm.runInContext(
        fs.readFileSync(dashboardScript, "utf8"),
        context,
        { filename: "dashboard.js" }
    );
    await vm.runInContext("loadCurrentTutor({ openScheduling: true })", context);

    assert.deepEqual(schedulingArgs, [
        "tutor-id",
        "Alex Johnson",
        "geometry-id",
        "Geometry"
    ]);
});

test("tutor dashboard renders open matches and volunteer hours", async () => {
    const html = await renderDashboard("tutor");

    assert.match(html, /id="students-tab"/);
    assert.match(html, /id="openMatches"/);
    assert.match(html, /id="studentSubjectFilter"/);
    assert.match(html, /id="volunteerHoursNumber"/);
    assert.match(html, /id="tutorTuteeCount"/);
    assert.match(html, /id="tutorTutees"/);
    assert.match(html, /Take up a request/);
    assert.match(html, /Review requests/);
    assert.doesNotMatch(html, /id="match-tab"/);
});

test("dashboard navigation renders an accessible mobile menu trigger", async () => {
    const html = await renderDashboard("tutee");

    assert.match(html, /class="hamburger-btn"/);
    assert.match(html, /aria-controls="dashboard-navigation"/);
    assert.match(html, /class="sidebar-backdrop"/);
});

test("session proposals appear on the dashboard with a response action", async () => {
    const container = { innerHTML: "" };
    const badge = {
        textContent: "",
        hidden: true,
        setAttribute(name, value) {
            this[name] = value;
        }
    };
    const context = vm.createContext({
        CURRENT_USER_ID: "tutee-id",
        CURRENT_USER_ROLE: "tutee",
        document: {
            getElementById: id =>
                id === "scheduleProposalCount" ? badge : container
        },
        fetch: async () => ({
            ok: true,
            json: async () => [{
                id: "session-id",
                tutor_id: "tutor-id",
                tutee_id: "tutee-id",
                tutor_first_name: "Tutor",
                tutor_last_name: "One",
                proposed_by: "tutor-id",
                status: "proposed",
                scheduled_start: "2030-01-01T10:00:00.000Z",
                subject: "Algebra",
                notes: "Please bring my worksheet."
            }]
        }),
        escapeHTML: value => String(value),
        escapeJS: value => String(value),
        console
    });

    vm.runInContext(
        fs.readFileSync(sessionsScript, "utf8"),
        context,
        { filename: "dashboard-sessions.js" }
    );
    await vm.runInContext("loadDashboardSessionProposals()", context);

    assert.match(container.innerHTML, /Session with\s+Tutor One/);
    assert.match(container.innerHTML, /Accept/);
    assert.match(container.innerHTML, /class="request-card request-card-compact"/);
    assert.doesNotMatch(container.innerHTML, /Please bring my worksheet/);
    assert.equal(badge.textContent, "1");
    assert.equal(badge.hidden, false);
    assert.equal(badge["aria-label"], "1 schedule request");
});

test("tutor request cards show the student's note and proposed time", () => {
    const container = { innerHTML: "" };
    const context = vm.createContext({
        document: { getElementById: () => container },
        escapeHTML: value => String(value),
        escapeJS: value => String(value),
        formatDate: () => "Today"
    });

    vm.runInContext(
        fs.readFileSync(requestsScript, "utf8"),
        context,
        { filename: "dashboard-requests.js" }
    );
    vm.runInContext(`renderRequests([{
        id: "request-id",
        status: "pending",
        message: "Please help with homework.",
        proposed_start: "2030-01-01T10:00:00.000Z",
        tutee_first_name: "Student",
        subject_name: "Algebra"
    }], true, "tutorRequests")`, context);

    assert.match(container.innerHTML, /Student requests your help/);
    assert.match(container.innerHTML, /class="request-card request-card-compact"/);
    assert.match(container.innerHTML, /Please help with homework/);
    assert.match(container.innerHTML, /Student's note/);
    assert.match(container.innerHTML, /Proposed:/);
});

test("dashboard profile lists active tutor and tutee profiles", async () => {
    const elements = {
        tutorTutees: {
            children: [],
            replaceChildren() {
                this.children = [];
            },
            append(child) {
                this.children.push(child);
            }
        },
        tutorTuteeCount: { textContent: "" },
        currentTutorName: { textContent: "" },
        currentTutorStudentId: { textContent: "" }
    };
    const context = vm.createContext({
        CURRENT_USER_ID: "user-id",
        document: {
            addEventListener() {},
            getElementById: id => elements[id] || null,
            createElement: () => ({})
        },
        fetch: async url => ({
            ok: true,
            json: async () => url.startsWith("/api/tutor-tutees/")
                ? [{
                    id: "tutee-id",
                    first_name: "Tutee",
                    last_name: "One",
                    student_id: "54321"
                }]
                : {
                    tutor: {
                        first_name: "Tutor",
                        last_name: "One",
                        student_id: "12345"
                    }
                }
        }),
        console
    });

    vm.runInContext(
        fs.readFileSync(dashboardScript, "utf8"),
        context,
        { filename: "dashboard.js" }
    );
    await vm.runInContext("loadTutorTutees()", context);
    await vm.runInContext("loadCurrentTutor()", context);

    assert.equal(elements.tutorTuteeCount.textContent, "1");
    assert.equal(elements.tutorTutees.children[0].textContent, "Tutee One");
    assert.equal(elements.currentTutorName.textContent, "Tutor One");
    assert.equal(elements.currentTutorStudentId.textContent, "12345");
});

test("tutee can confirm a session after the tutor marks it complete", async () => {
    const container = { innerHTML: "" };
    const context = vm.createContext({
        CURRENT_USER_ID: "tutee-id",
        CURRENT_USER_ROLE: "tutee",
        document: { getElementById: () => container },
        fetch: async () => ({
            ok: true,
            json: async () => [{
                id: "session-id",
                tutor_id: "tutor-id",
                tutee_id: "tutee-id",
                tutor_first_name: "Tutor",
                tutor_last_name: "One",
                status: "tutor_completed",
                tutor_completed_at: "2026-11-27T10:00:00.000Z",
                scheduled_start: "2026-11-27T09:00:00.000Z",
                subject: "Algebra"
            }]
        }),
        escapeHTML: value => String(value),
        escapeJS: value => String(value),
        console
    });

    vm.runInContext(
        fs.readFileSync(sessionsScript, "utf8"),
        context,
        { filename: "dashboard-sessions.js" }
    );
    await vm.runInContext("loadUpcomingSessions()", context);

    assert.match(container.innerHTML, /Confirm Session/);
});

test("dashboard loads client modules in dependency order", async () => {
    const html = await renderDashboard("tutee");
    const positions = clientScripts.map(script => html.indexOf(script));

    assert.ok(positions.every(position => position >= 0));
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test("dashboard client modules load together as classic scripts", () => {
    const listeners = [];
    const context = vm.createContext({
        document: {
            addEventListener: (...args) => listeners.push(args)
        },
        CURRENT_USER_ID: "00000000-0000-0000-0000-000000000001",
        CURRENT_USER_ROLE: "tutee",
        console
    });

    for (const script of clientScripts) {
        const fileName = path.basename(script);
        const source = fs.readFileSync(path.join(publicScripts, fileName), "utf8");
        vm.runInContext(source, context, { filename: fileName });
    }

    assert.ok(listeners.length > 0);
    assert.equal(vm.runInContext("typeof createBroadcastMatch", context), "function");
    assert.equal(vm.runInContext("typeof submitTutorRequest", context), "function");
    assert.equal(vm.runInContext("typeof submitSchedule", context), "function");
});
