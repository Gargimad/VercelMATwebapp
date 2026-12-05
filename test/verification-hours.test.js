const assert = require("node:assert/strict");
const test = require("node:test");
const registerVerificationRoutes = require("../routes/verification-hours");

function createVerificationHandler(query) {
    const handlers = new Map();
    const session = {
        id: "session-id",
        tutor_id: "tutor-id",
        tutee_id: "tutee-id",
        subject: "Geometry",
        scheduled_start: "2026-12-03T15:30:00.000Z",
        location: "Library",
        verification_token: "qr-token",
        verification_token_expires_at: "2027-01-01T00:00:00.000Z",
        verification_status: "pending"
    };
    const profiles = {
        "tutor-id": { first_name: "Alex", last_name: "Tutor" },
        "tutee-id": { first_name: "Sam", last_name: "Student" }
    };
    const supabaseAdmin = {
        from(table) {
            const filters = {};
            const queryBuilder = {
                select() {
                    return queryBuilder;
                },
                eq(column, value) {
                    filters[column] = value;
                    return queryBuilder;
                },
                maybeSingle() {
                    const data = table === "sessions"
                        ? session
                        : profiles[filters.id];
                    return Promise.resolve({ data: data || null, error: null });
                }
            };
            return queryBuilder;
        }
    };
    const app = {
        get(route, ...args) {
            handlers.set(route, args[args.length - 1]);
        }
    };

    registerVerificationRoutes({
        app,
        supabaseAdmin,
        handle: (_label, handler) => handler,
        escapeHtml: value => String(value)
    });

    return {
        handler: handlers.get("/verify-session/:token"),
        request: {
            params: { token: "qr-token" },
            query
        }
    };
}

for (const [description, query] of [
    ["without a decision parameter", {}],
    ["with an unexpected decision parameter", { decision: "invalid" }]
]) {
    test(`QR verification opens the review page ${description}`, async () => {
        const { handler, request } = createVerificationHandler(query);
        const response = {
            statusCode: 200,
            body: "",
            status(code) {
                this.statusCode = code;
                return this;
            },
            send(body) {
                this.body = body;
                return this;
            }
        };

        await handler(request, response);

        assert.equal(response.statusCode, 200);
        assert.match(response.body, /Session Verification/);
        assert.match(response.body, /Alex Tutor/);
        assert.match(response.body, /Yes, Verify Session/);
        assert.doesNotMatch(response.body, /Invalid verification link/i);
    });
}
