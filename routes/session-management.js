module.exports = function registerRoutes(context) {
const QRCode = require("qrcode");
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
// CURRENT TUTOR
// ============================================================

app.get(
    "/api/current-tutor/:tuteeId",
    handle("GET /api/current-tutor", async (req, res) => {
        const { tuteeId } = req.params;


        const {
            data: relationship,
            error
        } = await supabaseAdmin
            .from("tutee_tutors")
            .select(`
                tutee_id,
                tutor_id,
                subject_id,
                started_at,
                active
            `)
            .eq("tutee_id", tuteeId)
            .eq("active", true)
            .maybeSingle();


        if (error) {
            return res.status(500).json({
                error: "Unable to load current tutor."
            });
        }


        if (!relationship) {
            return res.json({ tutor: null });
        }


        const { data: tutor } = await supabaseAdmin
            .from("profiles")
            .select(`
                id,
                first_name,
                last_name,
                student_id
            `)
            .eq("id", relationship.tutor_id)
            .maybeSingle();

        const { data: subject, error: subjectError } =
            await supabaseAdmin
                .from("subjects")
                .select("id, name, slug")
                .eq("id", relationship.subject_id)
                .maybeSingle();

        if (subjectError) {
            console.error("Current tutor subject lookup error:", subjectError);
            return res.status(500).json({
                error: "Unable to load your tutor's subject."
            });
        }

        res.json({
            tutor,
            subjectId: relationship.subject_id,
            subjectName: subject?.name || "Math",
            subjectSlug: subject?.slug || "",
            startedAt: relationship.started_at
        });
    })
);

app.get(
    "/api/tutor-tutees/:tutorId",
    handle("GET /api/tutor-tutees", async (req, res) => {
        const { tutorId } = req.params;
        const { data: relationships, error: relationshipError } =
            await supabaseAdmin
                .from("tutee_tutors")
                .select("tutee_id")
                .eq("tutor_id", tutorId)
                .eq("active", true);

        if (relationshipError) {
            console.error("Get tutor tutees error:", relationshipError);
            return res.status(500).json({
                error: "Unable to load your tutees."
            });
        }

        const tuteeIds = (relationships || []).map(row => row.tutee_id);
        if (tuteeIds.length === 0) {
            return res.json([]);
        }

        const { data: tutees, error: tuteesError } =
            await supabaseAdmin
                .from("profiles")
                .select("id, first_name, last_name, student_id")
                .in("id", tuteeIds)
                .eq("role", "tutee")
                .order("first_name", { ascending: true });

        if (tuteesError) {
            console.error("Get tutee profiles error:", tuteesError);
            return res.status(500).json({
                error: "Unable to load your tutees."
            });
        }

        res.json(tutees || []);
    })
);


// ============================================================
// GET USER SESSIONS
// ============================================================

app.get(
    "/api/sessions/:userId",
    handle("GET /api/sessions", async (req, res) => {
        const { userId } = req.params;


        const { data: sessions, error } =
            await supabaseAdmin
                .from("sessions")
                .select("*")
                .or(`tutor_id.eq.${userId},tutee_id.eq.${userId}`)
                .order("scheduled_start", { ascending: true });


        if (error) {
            console.error("Get sessions error:", error);

            return res.status(500).json({
                error: error.message
            });
        }


        res.json(await enrichSessions(sessions || []));
    })
);


// ============================================================
// SESSION RESPONSE — ACCEPT
// ============================================================

app.patch(
    "/api/sessions/:id/accept",
    async (req, res) => {
        try {
            const { userId } = req.body;


            const {
                data: session,
                error: findError
            } = await supabaseAdmin
                .from("sessions")
                .select("*")
                .eq("id", req.params.id)
                .single();


            if (findError || !session) {
                return res.status(404).json({
                    error: "Session not found."
                });
            }


            if (
                session.tutor_id !== userId &&
                session.tutee_id !== userId
            ) {
                return res.status(403).json({
                    error:
                        "You are not part of this session."
                });
            }


            if (session.proposed_by === userId) {
                return res.status(400).json({
                    error:
                        "You cannot accept your own session proposal."
                });
            }


            if (session.status !== "proposed") {
                return res.status(400).json({
                    error:
                        "This session is no longer awaiting a response."
                });
            }


            const { data: updated, error } =
                await supabaseAdmin
                    .from("sessions")
                    .update({
                        status: "scheduled",
                        response_status: "accepted",
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", req.params.id)
                    .eq("status", "proposed")
                    .select()
                    .single();


            if (error) {
                return res.status(500).json({
                    error: error.message
                });
            }


            res.json({ success: true, session: updated });

        } catch (error) {
            console.error("Accept session error:", error);

            res.status(500).json({
                error: "Unable to accept session."
            });
        }
    }
);


// ============================================================
// SESSION RESPONSE — DECLINE
// ============================================================

app.patch(
    "/api/sessions/:id/decline",
    async (req, res) => {
        try {
            const { userId } = req.body;


            const { data: session } = await supabaseAdmin
                .from("sessions")
                .select("*")
                .eq("id", req.params.id)
                .single();


            if (!session) {
                return res.status(404).json({
                    error: "Session not found."
                });
            }


            if (
                session.tutor_id !== userId &&
                session.tutee_id !== userId
            ) {
                return res.status(403).json({
                    error:
                        "You are not part of this session."
                });
            }


            const { data: updated, error } =
                await supabaseAdmin
                    .from("sessions")
                    .update({
                        status: "cancelled",
                        response_status: "declined",
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", session.id)
                    .select()
                    .single();


            if (error) {
                return res.status(500).json({
                    error: error.message
                });
            }


            res.json({ success: true, session: updated });

        } catch (error) {
            console.error("Decline session error:", error);

            res.status(500).json({
                error: "Unable to decline session."
            });
        }
    }
);


// ============================================================
// SESSION RESCHEDULE
// ============================================================

app.patch(
    "/api/sessions/:id/reschedule",
    async (req, res) => {
        try {
            const {
                userId,
                meetingType,
                meetingLabel,
                scheduledStart,
                scheduledEnd,
                durationHours,
                location,
                notes
            } = req.body;


            const { data: session } = await supabaseAdmin
                .from("sessions")
                .select("*")
                .eq("id", req.params.id)
                .single();


            if (!session) {
                return res.status(404).json({
                    error: "Session not found."
                });
            }


            if (
                session.tutor_id !== userId &&
                session.tutee_id !== userId
            ) {
                return res.status(403).json({
                    error:
                        "You are not part of this session."
                });
            }


            const start = new Date(scheduledStart);

            if (Number.isNaN(start.getTime())) {
                return res.status(400).json({
                    error: "Invalid new date or time."
                });
            }


            let end = null;

            if (scheduledEnd) {
                end = new Date(scheduledEnd);
            }


            const { data: updated, error } =
                await supabaseAdmin
                    .from("sessions")
                    .update({
                        proposed_by: userId,
                        status: "proposed",
                        response_status: "pending",
                        meeting_type: meetingType,
                        meeting_label: meetingLabel || null,
                        scheduled_time: start.toISOString(),
                        scheduled_start: start.toISOString(),
                        scheduled_end:
                            end ? end.toISOString() : null,
                        duration_hours: durationHours
                            ? Number(durationHours)
                            : session.duration_hours,
                        location: location || null,
                        notes: notes || null,
                        reschedule_requested_by: userId,
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", session.id)
                    .select()
                    .single();


            if (error) {
                return res.status(500).json({
                    error: error.message
                });
            }


            res.json({ success: true, session: updated });

        } catch (error) {
            console.error("Reschedule session error:", error);

            res.status(500).json({
                error: "Unable to reschedule session."
            });
        }
    }
);


// ============================================================
// TUTOR MARKS SESSION COMPLETE
// ============================================================

app.post(
    "/api/sessions/:id/generate-verification",
    async (req, res) => {
        try {
            const { tutorId } = req.body;
            const { data: session, error } =
                await supabaseAdmin
                    .from("sessions")
                    .select("*")
                    .eq("id", req.params.id)
                    .maybeSingle();

            if (error || !session) {
                return res.status(404).json({ error: "Session not found." });
            }
            if (session.tutor_id !== tutorId) {
                return res.status(403).json({ error: "Only the assigned tutor can generate verification." });
            }
            if (!session.tutor_completed_at) {
                return res.status(400).json({ error: "Mark the session complete before generating verification." });
            }
            if (session.verification_status === "approved") {
                return res.status(409).json({ error: "This session has already been verified." });
            }

            const currentExpiry = session.verification_token_expires_at
                ? new Date(session.verification_token_expires_at)
                : null;
            const needsNewToken = !session.verification_token
                || !currentExpiry
                || currentExpiry <= new Date();
            const token = needsNewToken
                ? generateVerificationToken()
                : session.verification_token;
            const expiresAt = needsNewToken
                ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
                : currentExpiry;

            if (needsNewToken) {
                const { error: tokenError } = await supabaseAdmin
                    .from("sessions")
                    .update({
                        verification_token: token,
                        verification_token_expires_at: expiresAt.toISOString(),
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", session.id);

                if (tokenError) {
                    console.error("Save verification token error:", tokenError);
                    return res.status(500).json({ error: "Unable to prepare session verification." });
                }
            }

            const verificationUrl =
                `${getAppUrl()}/verify-session/${encodeURIComponent(token)}`;
            const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
                width: 320,
                margin: 2
            });

            res.json({
                success: true,
                verificationUrl,
                qrDataUrl
            });
        } catch (error) {
            console.error("Generate verification QR error:", error);
            res.status(500).json({ error: "Unable to generate verification." });
        }
    }
);

app.patch(
    "/api/sessions/:id/complete",
    async (req, res) => {
        try {
            const { id } = req.params;
            const { tutorId } = req.body;


            const {
                data: session,
                error: findError
            } = await supabaseAdmin
                .from("sessions")
                .select("*")
                .eq("id", id)
                .single();


            if (findError || !session) {
                return res.status(404).json({
                    error: "Session not found."
                });
            }


            if (
                tutorId &&
                session.tutor_id !== tutorId
            ) {
                return res.status(403).json({
                    error:
                        "Only the assigned tutor can complete this session."
                });
            }


            if (session.tutor_completed_at) {
                return res.json({
                    success: true,
                    session
                });
            }


            const {
                data: updatedSession,
                error
            } = await supabaseAdmin
                .from("sessions")
                .update({
                    tutor_completed_at:
                        new Date().toISOString(),
                    status: "tutor_completed",
                    updated_at: new Date().toISOString()
                })
                .eq("id", id)
                .select("*")
                .single();


            if (error) {
                console.error(
                    "Complete session error:",
                    error
                );

                return res.status(500).json({
                    error: error.message
                });
            }


            res.json({
                success: true,
                session: updatedSession
            });

        } catch (error) {
            console.error(
                "PATCH /sessions/:id/complete error:",
                error
            );

            res.status(500).json({
                error: "Failed to mark session complete."
            });
        }
    }
);


// ============================================================
// TUTEE CONFIRMS SESSION → PREPARES ADULT VERIFICATION
// ============================================================

app.patch(
    "/api/sessions/:id/confirm",
    async (req, res) => {
        try {
            const { id } = req.params;
            const { tuteeId } = req.body;


            const {
                data: session,
                error: findError
            } = await supabaseAdmin
                .from("sessions")
                .select("*")
                .eq("id", id)
                .single();


            if (findError || !session) {
                return res.status(404).json({
                    error: "Session not found."
                });
            }


            if (
                tuteeId &&
                session.tutee_id !== tuteeId
            ) {
                return res.status(403).json({
                    error:
                        "Only the assigned tutee can confirm this session."
                });
            }


            if (!session.tutor_completed_at) {
                return res.status(400).json({
                    error:
                        "The tutor must mark the session complete first."
                });
            }


            if (
                session.tutee_confirmed_at &&
                session.verification_sent_at
            ) {
                return res.json({
                    success: true,
                    alreadyConfirmed: true,
                    session
                });
            }


            let token = session.verification_token;
            let tokenExpires =
                session.verification_token_expires_at;


            if (!token) {
                token = generateVerificationToken();

                tokenExpires = new Date(
                    Date.now() + 30 * 24 * 60 * 60 * 1000
                ).toISOString();
            }


            const {
                data: updatedSession,
                error
            } = await supabaseAdmin
                .from("sessions")
                .update({
                    tutee_confirmed_at:
                        new Date().toISOString(),
                    verification_token: token,
                    verification_token_expires_at:
                        tokenExpires,
                    verification_status: "pending",
                    verification_sent_at:
                        new Date().toISOString(),
                    status:
                        "awaiting_teacher_verification",
                    updated_at: new Date().toISOString()
                })
                .eq("id", id)
                .select("*")
                .single();


            if (error) {
                console.error(
                    "Confirm session update error:",
                    error
                );

                return res.status(500).json({
                    error: error.message
                });
            }


            res.json({
                success: true,
                message: "Session confirmed. The tutor can now show the QR code to an adult facilitator.",
                session: updatedSession
            });

        } catch (error) {
            console.error(
                "PATCH /sessions/:id/confirm error:",
                error
            );

            res.status(500).json({
                error: "Failed to confirm session."
            });
        }
    }
);

};
