const assert = require("node:assert/strict");
const test = require("node:test");
const registerMatchRoutes = require("../routes/matches");

test("tutees with a current tutor can open a broadcast for a replacement", async () => {
    const handlers = new Map();
    const tablesQueried = [];
    const request = {
        id: "match-request-id",
        tutee_id: "tutee-id",
        subject_id: "subject-id",
        status: "open"
    };
    const supabaseAdmin = {
        from(table) {
            tablesQueried.push(table);
            const query = {
                select() {
                    return query;
                },
                eq() {
                    return query;
                },
                limit() {
                    return query;
                },
                maybeSingle() {
                    return Promise.resolve({
                        data: { id: "tutee-id", role: "tutee" },
                        error: null
                    });
                },
                insert() {
                    return query;
                },
                single() {
                    return Promise.resolve({ data: request, error: null });
                },
                then(resolve, reject) {
                    return Promise.resolve({ data: [], error: null }).then(resolve, reject);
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

    registerMatchRoutes({
        app,
        supabaseAdmin,
        handle: (_label, handler) => handler
    });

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

    await handlers.get("POST /api/match-requests")({
        body: { tuteeId: "tutee-id", subjectId: "subject-id" }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.request.id, "match-request-id");
    assert.ok(!tablesQueried.includes("tutee_tutors"));
});
