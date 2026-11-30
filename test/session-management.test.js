const assert = require("node:assert/strict");
const test = require("node:test");
const registerSessionManagementRoutes = require("../routes/session-management");

test("tutor tutee endpoint returns profiles from active relationships", async () => {
    const handlers = new Map();
    const profiles = [{
        id: "tutee-id",
        first_name: "Student",
        last_name: "One",
        student_id: "54321"
    }];
    const supabaseAdmin = {
        from(table) {
            const query = {
                select() {
                    return query;
                },
                eq() {
                    return query;
                },
                in() {
                    return query;
                },
                order() {
                    return query;
                },
                then(resolve, reject) {
                    const data = table === "tutee_tutors"
                        ? [{ tutee_id: "tutee-id" }]
                        : profiles;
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

    registerSessionManagementRoutes({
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

    await handlers.get("GET /api/tutor-tutees/:tutorId")({
        params: { tutorId: "tutor-id" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, profiles);
});
