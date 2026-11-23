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
    assert.match(html, /id="match-tab"/);
    assert.match(html, /id="matchSubject"/);
    assert.match(html, /id="matchSubmitBtn"/);
    assert.match(html, /id="matchStatus"/);
    assert.doesNotMatch(html, /id="students-tab"/);
});

test("tutor dashboard renders open matches and volunteer hours", async () => {
    const html = await renderDashboard("tutor");

    assert.match(html, /id="students-tab"/);
    assert.match(html, /id="openMatches"/);
    assert.match(html, /id="studentSubjectFilter"/);
    assert.match(html, /id="volunteerHoursNumber"/);
    assert.doesNotMatch(html, /id="match-tab"/);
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
