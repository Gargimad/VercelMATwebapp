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
// FIND TUTORS
// ============================================================

app.get(
    "/api/tutors",
    handle("GET /api/tutors", async (req, res) => {
        const { subject } = req.query;

        if (!subject) {
            return res.status(400).json({
                error: "Subject is required."
            });
        }


        const {
            data: subjectRow,
            error: subjectError
        } = await supabaseAdmin
            .from("subjects")
            .select("id, name, slug")
            .eq("slug", subject)
            .maybeSingle();


        if (subjectError) {
            console.error("Subject error:", subjectError);

            return res.status(500).json({
                error: "Unable to find subject."
            });
        }


        if (!subjectRow) {
            return res.json([]);
        }


        const {
            data: tutorRows,
            error: tutorRowsError
        } = await supabaseAdmin
            .from("tutor_subjects")
            .select("tutor_id")
            .eq("subject_id", subjectRow.id);


        if (tutorRowsError) {
            console.error(
                "Tutor subjects error:",
                tutorRowsError
            );

            return res.status(500).json({
                error: "Unable to find tutors."
            });
        }


        if (!tutorRows || tutorRows.length === 0) {
            return res.json([]);
        }


        const tutorIds = tutorRows.map(row => row.tutor_id);


        const { data: tutors, error: tutorsError } =
            await supabaseAdmin
                .from("profiles")
                .select(`
                    id,
                    first_name,
                    last_name,
                    student_id,
                    role
                `)
                .in("id", tutorIds)
                .eq("role", "tutor");


        if (tutorsError) {
            console.error(
                "Tutor profiles error:",
                tutorsError
            );

            return res.status(500).json({
                error: "Unable to load tutors."
            });
        }


        const result = (tutors || []).map(tutor => ({
            id: tutor.id,
            first_name: tutor.first_name,
            last_name: tutor.last_name,
            student_id: tutor.student_id,
            role: tutor.role,
            subject: subjectRow.name,
            subject_slug: subjectRow.slug
        }));


        res.json(result);
    })
);


// ============================================================
// CREATE TUTORING REQUEST
// ============================================================

app.post(
    "/api/tutoring-requests",
    async (req, res) => {
        try {
            const {
                tutorId,
                tuteeId,
                subjectId,
                message
            } = req.body;


            if (!tutorId || !tuteeId || !subjectId) {
                return res.status(400).json({
                    error:
                        "Missing required request information."
                });
            }


            // ------------------------------------------------
            // Verify tutor
            // ------------------------------------------------

            const {
                data: tutor,
                error: tutorError
            } = await supabaseAdmin
                .from("profiles")
                .select("id, role")
                .eq("id", tutorId)
                .eq("role", "tutor")
                .maybeSingle();


            if (tutorError || !tutor) {
                return res.status(400).json({
                    error:
                        "That tutor could not be found."
                });
            }


            // ------------------------------------------------
            // Verify tutee
            // ------------------------------------------------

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
                        "The tutee account could not be found."
                });
            }


            // ------------------------------------------------
            // Prevent duplicate pending request
            // ------------------------------------------------

            const {
                data: existing,
                error: existingError
            } = await supabaseAdmin
                .from("tutoring_requests")
                .select("id")
                .eq("tutor_id", tutorId)
                .eq("tutee_id", tuteeId)
                .eq("subject_id", subjectId)
                .eq("status", "pending")
                .limit(1);


            if (existingError) {
                console.error(
                    "Existing request error:",
                    existingError
                );

                return res.status(500).json({
                    error:
                        "Unable to check existing requests."
                });
            }


            if (existing && existing.length > 0) {
                return res.status(409).json({
                    error:
                        "You already have a pending request with this tutor."
                });
            }


            // ------------------------------------------------
            // Create request
            // ------------------------------------------------

            const cleanMessage =
                typeof message === "string"
                    ? message.trim().slice(0, 500)
                    : null;


            const { data, error } = await supabaseAdmin
                .from("tutoring_requests")
                .insert({
                    tutor_id: tutorId,
                    tutee_id: tuteeId,
                    subject_id: subjectId,
                    message: cleanMessage || null,
                    status: "pending"
                })
                .select()
                .single();


            if (error) {
                console.error(
                    "Create request error:",
                    error
                );

                return res.status(500).json({
                    error:
                        "Unable to send tutoring request."
                });
            }


            res.status(201).json(data);

        } catch (error) {
            console.error(
                "Request creation error:",
                error
            );

            res.status(500).json({
                error:
                    "Unable to send tutoring request."
            });
        }
    }
);


// ============================================================
// GET TUTORING REQUESTS (list)
// ============================================================

app.get(
    "/api/tutoring-requests",
    handle("GET /api/tutoring-requests", async (req, res) => {
        const { userId, role } = req.query;


        if (!userId || !role) {
            return res.status(400).json({
                error:
                    "User ID and role are required."
            });
        }


        if (role !== "tutor" && role !== "tutee") {
            return res.status(400).json({
                error: "Invalid role."
            });
        }


        let requestQuery = supabaseAdmin
            .from("tutoring_requests")
            .select(`
                id,
                tutor_id,
                tutee_id,
                subject_id,
                message,
                status,
                created_at,
                updated_at
            `)
            .order("created_at", { ascending: false });


        if (role === "tutor") {
            requestQuery = requestQuery.eq("tutor_id", userId);
        } else {
            requestQuery = requestQuery.eq("tutee_id", userId);
        }


        const {
            data: requests,
            error: requestError
        } = await requestQuery;


        if (requestError) {
            console.error(
                "Get requests error:",
                requestError
            );

            return res.status(500).json({
                error:
                    "Unable to load tutoring requests."
            });
        }


        res.json(
            await enrichTutoringRequests(requests || [])
        );
    })
);


// ============================================================
// GET TUTORING REQUEST (single)
// ============================================================

app.get(
    "/api/tutoring-requests/:id",
    handle("GET /api/tutoring-requests/:id", async (req, res) => {
        const { data: request, error } =
            await supabaseAdmin
                .from("tutoring_requests")
                .select(`
                    id,
                    tutor_id,
                    tutee_id,
                    subject_id,
                    message,
                    status,
                    created_at
                `)
                .eq("id", req.params.id)
                .maybeSingle();


        if (error) {
            console.error(
                "Get single request error:",
                error
            );

            return res.status(500).json({
                error: "Unable to load request."
            });
        }


        if (!request) {
            return res.status(404).json({
                error: "Request not found."
            });
        }


        const [enriched] =
            await enrichTutoringRequests([request]);

        res.json(enriched);
    })
);


// ============================================================
// UPDATE TUTORING REQUEST
// ============================================================

app.patch(
    "/api/tutoring-requests/:id",
    async (req, res) => {
        try {
            const { status } = req.body;


            const allowedStatuses = [
                "pending",
                "accepted",
                "declined",
                "cancelled"
            ];


            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    error: "Invalid request status."
                });
            }


            const { data, error } = await supabaseAdmin
                .from("tutoring_requests")
                .update({
                    status,
                    updated_at: new Date().toISOString()
                })
                .eq("id", req.params.id)
                .select()
                .single();


            if (error) {
                console.error(
                    "Update request error:",
                    error
                );

                return res.status(500).json({
                    error: "Unable to update request."
                });
            }


            res.json(data);

        } catch (error) {
            console.error(
                "Update request error:",
                error
            );

            res.status(500).json({
                error: "Unable to update request."
            });
        }
    }
);


// ============================================================
// OLD COMPATIBILITY ENDPOINT
// ============================================================

app.get(
    "/available-peers",
    async (req, res) => {
        try {
            const { role, subject } = req.query;

            if (!role) {
                return res.status(400).json({
                    error: "Role is required."
                });
            }


            if (role === "tutor" && subject) {
                const response = await fetch(
                    `http://localhost:${PORT}/api/tutors?subject=${encodeURIComponent(subject)}`
                );

                if (response.ok) {
                    return res.json(await response.json());
                }
            }


            res.json([]);

        } catch (error) {
            console.error(
                "Available peers error:",
                error
            );

            res.status(500).json({
                error: "Unable to load peers."
            });
        }
    }
);

};
