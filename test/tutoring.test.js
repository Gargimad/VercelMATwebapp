const assert = require("node:assert/strict");
const test = require("node:test");
const registerTutoringRoutes = require("../routes/tutoring");

test("accepting a tutoring request creates the active tutor relationship", async () => {
    const request = {
        id: "request-id",
        tutor_id: "tutor-id",
        tutee_id: "tutee-id",
        subject_id: "subject-id",
        status: "accepted"
    };
    const upsertCalls = [];
    const supabaseAdmin = {
        from(table) {
            const query = {
                insert() {
                    return query;
                },
                update() {
                    return query;
                },
                eq() {
                    return query;
                },
                select() {
                    return query;
                },
                limit() {
                    return Promise.resolve({ data: [], error: null });
                },
                maybeSingle() {
                    return Promise.resolve({
                        data: request.status === "accepted"
                            ? { ...request, status: "pending" }
                            : request,
                        error: null
                    });
                },
                single() {
                    return Promise.resolve({ data: request, error: null });
                },
                upsert(values, options) {
                    upsertCalls.push({ table, values, options });
                    return Promise.resolve({ error: null });
                },
                then(resolve, reject) {
                    return Promise.resolve({ error: null }).then(resolve, reject);
                }
            };
            return query;
        }
    };
    const handlers = new Map();
    const app = {};

    for (const method of ["get", "post", "patch"]) {
        app[method] = (route, ...args) => {
            handlers.set(`${method.toUpperCase()} ${route}`, args[args.length - 1]);
        };
    }

    registerTutoringRoutes({
        app,
        supabaseAdmin,
        handle: (_label, handler) => handler
    });

    const handler = handlers.get("PATCH /api/tutoring-requests/:id");
    const response = {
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

    await handler({
        params: { id: "request-id" },
        body: { status: "accepted", userId: "tutor-id" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(upsertCalls.length, 1);
    assert.equal(upsertCalls[0].table, "tutee_tutors");
    const { started_at: startedAt, ...relationship } = upsertCalls[0].values;
    assert.ok(Number.isFinite(Date.parse(startedAt)));
    assert.deepEqual(relationship, {
        tutee_id: "tutee-id",
        tutor_id: "tutor-id",
        subject_id: "subject-id",
        active: true
    });
    assert.deepEqual(upsertCalls[0].options, { onConflict: "tutee_id" });
});
