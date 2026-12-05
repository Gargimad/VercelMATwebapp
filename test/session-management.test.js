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

test("tutee confirmation prepares verification without requiring teacher email", async () => {
    const handlers = new Map();
    const session = {
        id: "session-id",
        tutor_id: "tutor-id",
        tutee_id: "tutee-id",
        tutor_completed_at: "2026-11-29T18:00:00.000Z",
        status: "tutor_completed",
        verification_token: null,
        verification_token_expires_at: null
    };
    let updateValues;
    let teacherEmailCalled = false;
    const supabaseAdmin = {
        from() {
            const query = {
                select() {
                    return query;
                },
                eq() {
                    return query;
                },
                update(values) {
                    updateValues = values;
                    return query;
                },
                single() {
                    return Promise.resolve({
                        data: updateValues
                            ? { ...session, ...updateValues }
                            : session,
                        error: null
                    });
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
        handle: (_label, handler) => handler,
        generateVerificationToken: () => "secure-token",
        sendTeacherVerificationEmail: async () => {
            teacherEmailCalled = true;
        }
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

    await handlers.get("PATCH /api/sessions/:id/confirm")({
        params: { id: "session-id" },
        body: { tuteeId: "tutee-id" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.session.status, "awaiting_teacher_verification");
    assert.equal(updateValues.verification_token, "secure-token");
    assert.equal(teacherEmailCalled, false);
});
