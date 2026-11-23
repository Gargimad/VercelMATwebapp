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
// CREATE SESSION PROPOSAL
// ============================================================

app.post(
    "/api/sessions",
    async (req, res) => {
        try {
            const {
                requestId,
                proposerId,
                meetingType,
                meetingLabel,
                scheduledStart,
                scheduledEnd,
                durationHours,
                location,
                notes
            } = req.body;


            if (!requestId || !proposerId || !meetingType) {
                return res.status(400).json({
                    error:
                        "Missing required session information."
                });
            }


            // ------------------------------------------------
            // Load tutoring request (source of truth)
            // ------------------------------------------------

            const {
                data: tutoringRequest,
                error: requestError
            } = await supabaseAdmin
                .from("tutoring_requests")
                .select(`
                    id,
                    tutor_id,
                    tutee_id,
                    subject_id,
                    status
                `)
                .eq("id", requestId)
                .maybeSingle();


            if (requestError || !tutoringRequest) {
                return res.status(404).json({
                    error: "Tutoring request not found."
                });
            }


            if (tutoringRequest.status !== "accepted") {
                return res.status(400).json({
                    error:
                        "This tutoring request must be accepted before scheduling."
                });
            }


            const tutorId = tutoringRequest.tutor_id;
            const tuteeId = tutoringRequest.tutee_id;


            if (
                proposerId !== tutorId &&
                proposerId !== tuteeId
            ) {
                return res.status(403).json({
                    error:
                        "You are not part of this tutoring relationship."
                });
            }


            // ------------------------------------------------
            // Subject name
            // ------------------------------------------------

            const { data: subjectRow } =
                await supabaseAdmin
                    .from("subjects")
                    .select("name")
                    .eq("id", tutoringRequest.subject_id)
                    .maybeSingle();


            const subjectName = subjectRow?.name || "Math";


            // ------------------------------------------------
            // Time math
            // ------------------------------------------------

            const start = new Date(scheduledStart);

            if (Number.isNaN(start.getTime())) {
                return res.status(400).json({
                    error: "Invalid session date or time."
                });
            }


            let end = null;

            if (scheduledEnd) {
                end = new Date(scheduledEnd);
            }


            let hours =
                durationHours ? Number(durationHours) : null;

            if (!hours && end && end > start) {
                hours =
                    (end.getTime() - start.getTime()) /
                    (1000 * 60 * 60);
            }

            if (!hours || hours <= 0) {
                hours = 1;
            }


            // ------------------------------------------------
            // Insert
            // ------------------------------------------------

            const { data: session, error } =
                await supabaseAdmin
                    .from("sessions")
                    .insert({
                        tutor_id: tutorId,
                        tutee_id: tuteeId,
                        requester_id: proposerId,
                        proposed_by: proposerId,
                        subject: subjectName,
                        status: "proposed",
                        response_status: "pending",
                        meeting_type: meetingType,
                        meeting_label: meetingLabel || null,
                        scheduled_time: start.toISOString(),
                        scheduled_start: start.toISOString(),
                        scheduled_end:
                            end ? end.toISOString() : null,
                        duration_hours: hours,
                        location: location || null,
                        notes: notes || null,
                        updated_at: new Date().toISOString()
                    })
                    .select()
                    .single();


            if (error) {
                console.error(
                    "Create session error:",
                    error
                );

                return res.status(500).json({
                    error:
                        error.message ||
                        "Unable to create session proposal."
                });
            }


            res.status(201).json({
                success: true,
                session
            });

        } catch (error) {
            console.error("POST /api/sessions error:", error);

            res.status(500).json({
                error: "Unable to create session."
            });
        }
    }
);

};
