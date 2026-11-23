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
// MATCH REQUESTS — TUTEE SIDE
// ============================================================

app.post(
    "/api/match-requests",
    async (req, res) => {
        try {
            const { tuteeId, subjectId, message } = req.body;


            if (!tuteeId || !subjectId) {
                return res.status(400).json({
                    error:
                        "Tutee and subject are required."
                });
            }


            // Verify tutee
            const {
                data: tutee,
                error: tuteeError
            } = await supabaseAdmin
                .from("profiles")
                .select("id, role")
                .eq("id", tuteeId)
                .eq("role", "tutee")
                .maybeSingle();


            if (tuteeError || !tutee) {
                return res.status(400).json({
                    error:
                        "Tutee account could not be found."
                });
            }


            // Already has active tutor?
            const { data: currentTutor } =
                await supabaseAdmin
                    .from("tutee_tutors")
                    .select("tutor_id")
                    .eq("tutee_id", tuteeId)
                    .eq("active", true)
                    .maybeSingle();


            if (currentTutor) {
                return res.status(409).json({
                    error:
                        "You already have a current tutor."
                });
            }


            // Prevent multiple open broadcasts
            const { data: existing } =
                await supabaseAdmin
                    .from("match_requests")
                    .select("id")
                    .eq("tutee_id", tuteeId)
                    .eq("status", "open")
                    .limit(1);


            if (existing && existing.length > 0) {
                return res.status(409).json({
                    error:
                        "You already have an open tutor match request."
                });
            }


            const cleanMessage =
                typeof message === "string"
                    ? message.trim().slice(0, 500)
                    : null;


            const { data, error } = await supabaseAdmin
                .from("match_requests")
                .insert({
                    tutee_id: tuteeId,
                    subject_id: subjectId,
                    message: cleanMessage,
                    status: "open"
                })
                .select()
                .single();


            if (error) {
                console.error(
                    "Create match request error:",
                    error
                );

                return res.status(500).json({
                    error:
                        "Unable to create tutor match request."
                });
            }


            res.status(201).json({
                success: true,
                request: data
            });

        } catch (error) {
            console.error(
                "POST /api/match-requests error:",
                error
            );

            res.status(500).json({
                error:
                    "Unable to create tutor match request."
            });
        }
    }
);


// ============================================================
// MATCH REQUESTS — TUTOR SIDE (list open)
// ============================================================

app.get(
    "/api/match-requests",
    handle("GET /api/match-requests", async (req, res) => {
        const { tutorId, subject } = req.query;


        if (!tutorId) {
            return res.status(400).json({
                error: "Tutor ID is required."
            });
        }


        // Verify tutor
        const { data: tutor } = await supabaseAdmin
            .from("profiles")
            .select("id, role")
            .eq("id", tutorId)
            .eq("role", "tutor")
            .maybeSingle();


        if (!tutor) {
            return res.status(403).json({
                error:
                    "Only tutors can view available matches."
            });
        }


        // Subjects this tutor teaches
        const {
            data: tutorSubjects,
            error: tutorSubjectsError
        } = await supabaseAdmin
            .from("tutor_subjects")
            .select("subject_id")
            .eq("tutor_id", tutorId);


        if (tutorSubjectsError) {
            console.error(tutorSubjectsError);

            return res.status(500).json({
                error:
                    "Unable to determine tutor subjects."
            });
        }


        const subjectIds = (tutorSubjects || [])
            .map(row => row.subject_id);


        if (subjectIds.length === 0) {
            return res.json([]);
        }


        let query = supabaseAdmin
            .from("match_requests")
            .select(`
                id,
                tutee_id,
                subject_id,
                message,
                status,
                created_at
            `)
            .eq("status", "open")
            .in("subject_id", subjectIds)
            .order("created_at", { ascending: true });


        if (subject) {
            const { data: subjectRow } =
                await supabaseAdmin
                    .from("subjects")
                    .select("id")
                    .eq("slug", subject)
                    .maybeSingle();


            if (subjectRow) {
                query = query.eq("subject_id", subjectRow.id);
            }
        }


        const { data: requests, error } = await query;


        if (error) {
            console.error(
                "Get match requests error:",
                error
            );

            return res.status(500).json({
                error:
                    "Unable to load available students."
            });
        }


        res.json(await enrichMatchRequests(requests || []));
    })
);


// ============================================================
// MATCH REQUESTS — TUTOR ACCEPTS
// ============================================================

app.post(
    "/api/match-requests/:id/accept",
    async (req, res) => {
        try {
            const { tutorId } = req.body;
            const requestId = req.params.id;


            if (!tutorId) {
                return res.status(400).json({
                    error: "Tutor ID is required."
                });
            }


            // Verify tutor
            const { data: tutor } = await supabaseAdmin
                .from("profiles")
                .select("id, role")
                .eq("id", tutorId)
                .eq("role", "tutor")
                .maybeSingle();


            if (!tutor) {
                return res.status(403).json({
                    error:
                        "Only tutors can accept matches."
                });
            }


            // ------------------------------------------------
            // Atomic claim: only one tutor can flip open → accepted
            // ------------------------------------------------

            const {
                data: claimedRequest,
                error: claimError
            } = await supabaseAdmin
                .from("match_requests")
                .update({
                    status: "accepted",
                    matched_tutor_id: tutorId,
                    updated_at: new Date().toISOString()
                })
                .eq("id", requestId)
                .eq("status", "open")
                .select()
                .maybeSingle();


            if (claimError) {
                console.error(
                    "Claim match error:",
                    claimError
                );

                return res.status(500).json({
                    error: "Unable to claim this student."
                });
            }


            if (!claimedRequest) {
                return res.status(409).json({
                    error:
                        "This student has already been matched with another tutor."
                });
            }


            // ------------------------------------------------
            // Save relationship
            // ------------------------------------------------

            // Deactivate any old relationship
            await supabaseAdmin
                .from("tutee_tutors")
                .update({ active: false })
                .eq("tutee_id", claimedRequest.tutee_id);


            const { error: relationshipError } =
                await supabaseAdmin
                    .from("tutee_tutors")
                    .upsert({
                        tutee_id: claimedRequest.tutee_id,
                        tutor_id: tutorId,
                        subject_id: claimedRequest.subject_id,
                        started_at: new Date().toISOString(),
                        active: true
                    }, {
                        onConflict: "tutee_id"
                    });


            if (relationshipError) {
                console.error(
                    "Relationship creation error:",
                    relationshipError
                );

                return res.status(500).json({
                    error:
                        "The match was claimed, but the tutor relationship could not be saved."
                });
            }


            res.json({
                success: true,
                request: claimedRequest
            });

        } catch (error) {
            console.error(
                "POST /api/match-requests/:id/accept error:",
                error
            );

            res.status(500).json({
                error: "Unable to accept this match."
            });
        }
    }
);


// ============================================================
// MATCH REQUESTS — TUTEE STATUS (polling)
// ============================================================

app.get(
    "/api/match-requests/status/:tuteeId",
    handle("GET /api/match-requests/status", async (req, res) => {
        const { tuteeId } = req.params;


        const {
            data: matchRequest,
            error
        } = await supabaseAdmin
            .from("match_requests")
            .select(`
                id,
                tutee_id,
                subject_id,
                message,
                status,
                matched_tutor_id,
                created_at,
                updated_at
            `)
            .eq("tutee_id", tuteeId)
            .in("status", ["open", "accepted"])
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();


        if (error) {
            console.error(
                "Match request status error:",
                error
            );

            return res.status(500).json({
                error:
                    "Unable to load match request status."
            });
        }


        if (!matchRequest) {
            return res.json({ matchRequest: null });
        }


        // Enrich
        const [enriched] =
            await enrichMatchRequests([matchRequest]);


        // Attach matched tutor name if accepted
        if (matchRequest.matched_tutor_id) {
            const { data: tutorRow } =
                await supabaseAdmin
                    .from("profiles")
                    .select("first_name, last_name")
                    .eq("id", matchRequest.matched_tutor_id)
                    .maybeSingle();


            enriched.tutor_first_name =
                tutorRow?.first_name || "";

            enriched.tutor_last_name =
                tutorRow?.last_name || "";
        }


        res.json({ matchRequest: enriched });
    })
);


// ============================================================
// MATCH REQUESTS — TUTEE CANCELS
// ============================================================

app.post(
    "/api/match-requests/:id/cancel",
    async (req, res) => {
        try {
            const requestId = req.params.id;


            const { data: updated, error } =
                await supabaseAdmin
                    .from("match_requests")
                    .update({
                        status: "cancelled",
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", requestId)
                    .eq("status", "open")
                    .select()
                    .maybeSingle();


            if (error) {
                console.error(
                    "Cancel match request error:",
                    error
                );

                return res.status(500).json({
                    error: "Unable to cancel request."
                });
            }


            if (!updated) {
                return res.status(409).json({
                    error:
                        "This request is no longer open (a tutor may have already matched)."
                });
            }


            res.json({ success: true, request: updated });

        } catch (error) {
            console.error(
                "POST /api/match-requests/:id/cancel error:",
                error
            );

            res.status(500).json({
                error: "Unable to cancel request."
            });
        }
    }
);

};
