module.exports = function registerRoutes(context) {
const {
    app,
    supabaseAdmin,
    PORT,
    path,
    rootDir: __dirname,
    resend,
    handle,
    getProfile,
    generateVerificationToken,
    getAppUrl,
    getSessionHours,
    formatSessionDateTime,
    escapeHtml,
    enrichTutoringRequests,
    enrichMatchRequests,
    enrichSessions,
    sendTeacherVerificationEmail
} = context;

// ============================================================
// TEACHER VERIFICATION LINK
// ============================================================

app.get(
    "/verify-session/:token",
    async (req, res) => {
        try {
            const { token } = req.params;
            const decision = req.query.decision;


            const {
                data: session,
                error
            } = await supabaseAdmin
                .from("sessions")
                .select("*")
                .eq("verification_token", token)
                .maybeSingle();


            if (error) {
                console.error(
                    "Verification lookup error:",
                    error
                );

                return res.status(500).send(
                    "Something went wrong."
                );
            }


            if (!session) {
                return res.status(404).send(`
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <title>Session Not Found</title>
                    </head>
                    <body style="
                        font-family: Arial;
                        text-align: center;
                        padding: 60px;
                    ">
                        <h2>Session not found.</h2>
                        <p>
                            This verification link may be invalid.
                        </p>
                    </body>
                    </html>
                `);
            }


            if (
                session.verification_token_expires_at &&
                new Date(
                    session.verification_token_expires_at
                ) < new Date()
            ) {
                return res.status(410).send(`
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <title>Link Expired</title>
                    </head>
                    <body style="
                        font-family: Arial;
                        text-align: center;
                        padding: 60px;
                    ">
                        <h2>This verification link has expired.</h2>
                        <p>
                            Please contact JCHS Math Tutoring
                            if you need a new verification link.
                        </p>
                    </body>
                    </html>
                `);
            }


            if (
                session.verification_status === "approved" ||
                session.verification_status === "denied"
            ) {
                return res.send(`
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <title>Already Verified</title>
                    </head>
                    <body style="
                        font-family: Arial;
                        text-align: center;
                        padding: 60px;
                    ">
                        <h2>
                            This session has already been reviewed.
                        </h2>

                        <p>
                            Status:
                            <strong>
                                ${escapeHtml(
                                    session.verification_status
                                )}
                            </strong>
                        </p>
                    </body>
                    </html>
                `);
            }

            if (decision !== "approved" && decision !== "denied") {
                const [{ data: tutor }, { data: tutee }] =
                    await Promise.all([
                        supabaseAdmin.from("profiles").select("first_name,last_name").eq("id", session.tutor_id).maybeSingle(),
                        supabaseAdmin.from("profiles").select("first_name,last_name").eq("id", session.tutee_id).maybeSingle()
                    ]);

                const tutorName = `${tutor?.first_name || ""} ${tutor?.last_name || ""}`.trim();
                const tuteeName = `${tutee?.first_name || ""} ${tutee?.last_name || ""}`.trim();
                const start = session.scheduled_start || session.scheduled_time;
                const dateText = start
                    ? new Date(start).toLocaleString("en-US", { dateStyle: "full", timeStyle: "short" })
                    : "Date not available";

                return res.send(`
                    <!DOCTYPE html>
                    <html lang="en">
                    <head>
                        <meta charset="UTF-8">
                        <meta name="viewport" content="width=device-width, initial-scale=1.0">
                        <title>Session Verification</title>
                        <style>
                            body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#f5f1e8; font-family:Arial,sans-serif; color:#222; }
                            .card { width:min(90%,600px); background:#fff; padding:28px; border-radius:12px; box-shadow:0 10px 35px rgba(0,0,0,.12); }
                            h1 { color:#153F78; }
                            .row { margin:10px 0; }
                            .actions { display:flex; gap:12px; margin-top:24px; }
                            a { flex:1; text-align:center; text-decoration:none; padding:14px 10px; border-radius:6px; font-weight:bold; }
                            .yes { background:#2071A7; color:white; }
                            .no { background:#777; color:white; }
                            @media(max-width:480px){ .actions{flex-direction:column;} }
                        </style>
                    </head>
                    <body>
                        <div class="card">
                            <p>JCHS Math Tutoring</p>
                            <h1>Session Verification</h1>
                            <p class="row"><strong>Tutor:</strong> ${escapeHtml(tutorName)}</p>
                            <p class="row"><strong>Tutee:</strong> ${escapeHtml(tuteeName)}</p>
                            <p class="row"><strong>Subject:</strong> ${escapeHtml(session.subject || "Math")}</p>
                            <p class="row"><strong>Time:</strong> ${escapeHtml(dateText)}</p>
                            ${session.location ? `<p class="row"><strong>Location:</strong> ${escapeHtml(session.location)}</p>` : ""}
                            <p><strong>Did this tutoring session take place?</strong></p>
                            <div class="actions">
                                <a class="yes" href="?decision=approved">Yes, Verify Session</a>
                                <a class="no" href="?decision=denied">No</a>
                            </div>
                        </div>
                    </body>
                    </html>
                `);
            }


            const newStatus =
                decision === "approved"
                    ? "approved"
                    : "denied";

            const sessionStatus =
                decision === "approved"
                    ? "verified"
                    : "verification_denied";


            const { error: updateError } =
                await supabaseAdmin
                    .from("sessions")
                    .update({
                        verification_status: newStatus,
                        status: sessionStatus,
                        verified_at:
                            decision === "approved"
                                ? new Date().toISOString()
                                : null,
                        verification_notes:
                            decision === "approved"
                                ? "Approved by teacher."
                                : "Denied by teacher.",
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", session.id);


            if (updateError) {
                console.error(
                    "Verification update error:",
                    updateError
                );

                return res.status(500).send(
                    "Could not update the session."
                );
            }


            const title =
                decision === "approved"
                    ? "Session Approved ✓"
                    : "Session Denied";

            const message =
                decision === "approved"
                    ? "The tutoring session has been verified. The tutor's volunteer hours will now count."
                    : "The tutoring session has been marked as denied. The volunteer hours will not count.";


            res.send(`
                <!DOCTYPE html>
                <html lang="en">
                <head>
                    <meta charset="UTF-8">

                    <meta
                        name="viewport"
                        content="width=device-width, initial-scale=1.0"
                    >

                    <title>
                        ${title}
                    </title>

                    <style>
                        body {
                            margin: 0;
                            min-height: 100vh;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            background: #f5f1e8;
                            font-family: Arial, sans-serif;
                        }

                        .card {
                            width: min(90%, 600px);
                            background: white;
                            padding: 40px;
                            border-radius: 12px;
                            text-align: center;
                            box-shadow:
                                0 10px 35px
                                rgba(0,0,0,0.12);
                        }

                        h1 {
                            color: #153F78;
                        }

                        p {
                            color: #444;
                            line-height: 1.6;
                        }
                    </style>
                </head>

                <body>

                    <div class="card">

                        <h1>
                            ${title}
                        </h1>

                        <p>
                            ${message}
                        </p>

                    </div>

                </body>
                </html>
            `);

        } catch (error) {
            console.error(
                "GET /verify-session error:",
                error
            );

            res.status(500).send("Something went wrong.");
        }
    }
);


// ============================================================
// TUTOR VOLUNTEER HOURS
// ============================================================

app.get(
    "/api/volunteer-hours/:tutorId",
    handle("GET /api/volunteer-hours", async (req, res) => {
        const { tutorId } = req.params;


        const { data: sessions, error } =
            await supabaseAdmin
                .from("sessions")
                .select(`
                    id,
                    tutor_id,
                    tutee_id,
                    subject,
                    scheduled_start,
                    scheduled_end,
                    scheduled_time,
                    duration_hours,
                    status,
                    verification_status,
                    verified_at
                `)
                .eq("tutor_id", tutorId)
                .eq("verification_status", "approved")
                .order("scheduled_start", {
                    ascending: false
                });


        if (error) {
            console.error("Volunteer hours error:", error);

            return res.status(500).json({
                error: error.message
            });
        }


        const approvedSessions = sessions || [];

        const totalHours = approvedSessions.reduce(
            (total, session) =>
                total + getSessionHours(session),
            0
        );


        res.json({
            totalHours,
            sessions: approvedSessions
        });
    })
);

};
