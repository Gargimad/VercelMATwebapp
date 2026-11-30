const assert = require("node:assert/strict");
const test = require("node:test");
const registerTutoringRoutes = require("../routes/tutoring");

function createHarness(tutors, sessions) {
    const handlers = new Map();
    const upsertCalls = [];
    const supabaseAdmin = {
        from(table) {
            const filters = {};
            const query = {
                select() {
                    return query;
                },
                eq(column, value) {
                    filters[column] = value;
                    return query;
                },
                in(column, values) {
                    filters[column] = values;
                    return query;
                },
                limit() {
                    return query;
                },
                maybeSingle() {
                    let data = null;
                    if (table === "profiles" && filters.role === "tutee") {
                        data = { id: filters.id, role: "tutee" };
                    } else if (table === "subjects") {
                        data = {
                            id: "subject-id",
                            name: "Algebra I",
                            slug: filters.slug || "algebra-1"
                        };
                    }
                    return Promise.resolve({ data, error: null });
                },
                update() {
                    return query;
                },
                upsert(values, options) {
                    upsertCalls.push({ table, values, options });
                    return Promise.resolve({ error: null });
                },
                then(resolve, reject) {
                    let data = [];
                    if (table === "tutor_subjects") {
                        data = tutors.map(tutor => ({ tutor_id: tutor.id }));
                    } else if (
                        table === "profiles" &&
                        filters.role === "tutor"
                    ) {
                        data = tutors.filter(tutor =>
                            filters.id.includes(tutor.id)
                        );
                    } else if (table === "sessions") {
                        data = sessions.filter(session =>
                            filters.tutor_id.includes(session.tutor_id)
                        );
                    }
                    return Promise.resolve({ data, error: null }).then(resolve, reject);
                }
            };
            return query;
        }
    };
    const app = {};

    for (const method of ["get", "post", "patch"]) {
        app[method] = (route, ...args) => {
            handlers.set(`${method.toUpperCase()} ${route}`, args[args.length - 1]);
        };
    }

    registerTutoringRoutes({
        app,
        supabaseAdmin,
        getSessionHours: session => session.hours,
        handle: (_label, handler) => handler
    });

    return { handlers, upsertCalls };
}

function createResponse() {
    return {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

async function automaticMatch(tutors, sessions) {
    const { handlers, upsertCalls } = createHarness(tutors, sessions);
    const response = createResponse();
    await handlers.get("POST /api/tutor-matching/:tuteeId/auto")({
        params: { tuteeId: "tutee-id" },
        body: { subjectSlug: "algebra-1" }
    }, response);
    return { response, upsertCalls };
}

test("automatic tutor matching randomly selects from tutors with up to 3 hours", async () => {
    const tutors = [
        { id: "new-tutor", first_name: "New", last_name: "Tutor", role: "tutor" },
        { id: "three-hour-tutor", first_name: "Three", last_name: "Hours", role: "tutor" },
        { id: "experienced-tutor", first_name: "Experienced", last_name: "Tutor", role: "tutor" }
    ];
    const { response, upsertCalls } = await automaticMatch(tutors, [
        { tutor_id: "three-hour-tutor", hours: 3 },
        { tutor_id: "experienced-tutor", hours: 8 }
    ]);

    assert.equal(response.statusCode, 200);
    assert.ok(["new-tutor", "three-hour-tutor"].includes(response.body.tutor.id));
    assert.equal(response.body.usedFallback, false);
    assert.equal(upsertCalls.length, 1);
    assert.equal(upsertCalls[0].table, "tutee_tutors");
    assert.equal(upsertCalls[0].values.tutee_id, "tutee-id");
    assert.equal(upsertCalls[0].values.active, true);
    assert.deepEqual(upsertCalls[0].options, { onConflict: "tutee_id" });
});

test("automatic tutor matching falls back to the least-hours subject tutor", async () => {
    const tutors = [
        { id: "four-hour-tutor", first_name: "Four", last_name: "Hours", role: "tutor" },
        { id: "six-hour-tutor", first_name: "Six", last_name: "Hours", role: "tutor" }
    ];
    const { response } = await automaticMatch(tutors, [
        { tutor_id: "four-hour-tutor", hours: 4 },
        { tutor_id: "six-hour-tutor", hours: 6 }
    ]);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.tutor.id, "four-hour-tutor");
    assert.equal(response.body.usedFallback, true);
});
