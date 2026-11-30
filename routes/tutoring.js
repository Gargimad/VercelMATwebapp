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

function matchingError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

async function loadTutorMatchingOptions(tuteeId, subjectSlug) {
    const { data: tutee, error: tuteeError } = await supabaseAdmin
        .from("profiles")
        .select("id, role")
        .eq("id", tuteeId)
        .eq("role", "tutee")
        .maybeSingle();

    if (tuteeError) {
        console.error("Tutor matching tutee lookup error:", tuteeError);
        throw matchingError(500, "Unable to load your tutee profile.");
    }
    if (!tutee) {
        throw matchingError(404, "Tutee profile not found.");
    }

    const {
        data: currentRelationship,
        error: relationshipError
    } = await supabaseAdmin
        .from("tutee_tutors")
        .select("tutor_id, subject_id")
        .eq("tutee_id", tuteeId)
        .eq("active", true)
        .maybeSingle();

    if (relationshipError) {
        console.error("Tutor matching relationship lookup error:", relationshipError);
        throw matchingError(500, "Unable to load your current tutor.");
    }

    let subjectQuery = supabaseAdmin
        .from("subjects")
        .select("id, name, slug");

    if (subjectSlug) {
        subjectQuery = subjectQuery.eq("slug", subjectSlug);
    } else if (currentRelationship?.subject_id) {
        subjectQuery = subjectQuery.eq("id", currentRelationship.subject_id);
    } else {
        const {
            data: tuteeSubject,
            error: tuteeSubjectError
        } = await supabaseAdmin
            .from("tutee_subjects")
            .select("subject_id")
            .eq("tutee_id", tuteeId)
            .limit(1)
            .maybeSingle();

        if (tuteeSubjectError) {
            console.error("Tutee subject lookup error:", tuteeSubjectError);
            throw matchingError(500, "Unable to load your tutoring subject.");
        }
        if (!tuteeSubject) {
            throw matchingError(400, "No tutoring subject is set for this profile.");
        }

        subjectQuery = subjectQuery.eq("id", tuteeSubject.subject_id);
    }

    const { data: subject, error: subjectError } = await subjectQuery.maybeSingle();
    if (subjectError) {
        console.error("Tutor matching subject lookup error:", subjectError);
        throw matchingError(500, "Unable to load the tutoring subject.");
    }
    if (!subject) {
        throw matchingError(404, "The tutoring subject could not be found.");
    }

    const { data: tutorRows, error: tutorRowsError } = await supabaseAdmin
        .from("tutor_subjects")
        .select("tutor_id")
        .eq("subject_id", subject.id);

    if (tutorRowsError) {
        console.error("Tutor matching subjects error:", tutorRowsError);
        throw matchingError(500, "Unable to find tutors for this subject.");
    }

    const tutorIds = [...new Set((tutorRows || [])
        .map(row => row.tutor_id)
        .filter(id => id !== currentRelationship?.tutor_id))];

    if (tutorIds.length === 0) {
        return {
            subject,
            currentTutorId: currentRelationship?.tutor_id || null,
            tutors: []
        };
    }

    const { data: tutors, error: tutorsError } = await supabaseAdmin
        .from("profiles")
        .select("id, first_name, last_name, student_id")
        .in("id", tutorIds)
        .eq("role", "tutor");

    if (tutorsError) {
        console.error("Tutor matching profiles error:", tutorsError);
        throw matchingError(500, "Unable to load tutor profiles.");
    }

    const { data: verifiedSessions, error: sessionsError } = await supabaseAdmin
        .from("sessions")
        .select("tutor_id, duration_hours, scheduled_start, scheduled_end")
        .in("tutor_id", tutorIds)
        .eq("verification_status", "approved");

    if (sessionsError) {
        console.error("Tutor matching hours error:", sessionsError);
        throw matchingError(500, "Unable to compare tutor availability.");
    }

    const hoursByTutor = new Map();
    (verifiedSessions || []).forEach(session => {
        const hours = getSessionHours(session);
        hoursByTutor.set(
            session.tutor_id,
            (hoursByTutor.get(session.tutor_id) || 0) + hours
        );
    });

    return {
        subject,
        currentTutorId: currentRelationship?.tutor_id || null,
        tutors: (tutors || []).map(tutor => ({
            ...tutor,
            volunteerHours: hoursByTutor.get(tutor.id) || 0
        }))
    };
}

function sendMatchingError(res, error) {
    if (!error.statusCode || error.statusCode >= 500) {
        console.error("Tutor matching error:", error);
    }

    return res.status(error.statusCode || 500).json({
        error: error.message || "Unable to complete tutor matching."
    });
}

async function saveTutorAssignment(tuteeId, tutorId, subjectId) {
    const { error: cancelError } = await supabaseAdmin
        .from("match_requests")
        .update({
            status: "cancelled",
            updated_at: new Date().toISOString()
        })
        .eq("tutee_id", tuteeId)
        .eq("status", "open");

    if (cancelError) {
        console.error("Cancel open match before assignment error:", cancelError);
        throw matchingError(500, "Unable to finish your current tutor request.");
    }

    const { error: relationshipError } = await supabaseAdmin
        .from("tutee_tutors")
        .upsert({
            tutee_id: tuteeId,
            tutor_id: tutorId,
            subject_id: subjectId,
            started_at: new Date().toISOString(),
            active: true
        }, { onConflict: "tutee_id" });

    if (relationshipError) {
        console.error("Tutor assignment save error:", relationshipError);
        throw matchingError(500, "Unable to save your tutor assignment.");
    }
}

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
// FIRST SIGNUP AND TUTOR CHANGE MATCHING
// ============================================================

app.get(
    "/api/tutor-matching/options/:tuteeId",
    async (req, res) => {
        try {
            const options = await loadTutorMatchingOptions(
                req.params.tuteeId,
                req.query.subject
            );
            res.json(options);
        } catch (error) {
            sendMatchingError(res, error);
        }
    }
);

app.post(
    "/api/tutor-matching/:tuteeId/auto",
    async (req, res) => {
        try {
            const options = await loadTutorMatchingOptions(
                req.params.tuteeId,
                req.body?.subjectSlug
            );

            if (options.tutors.length === 0) {
                throw matchingError(404, "No other tutors teach this subject yet.");
            }

            const lowHourTutors = options.tutors.filter(
                tutor => tutor.volunteerHours >= 0 && tutor.volunteerHours <= 3
            );
            let pool = lowHourTutors;
            let usedFallback = false;

            if (pool.length === 0) {
                const lowestHours = Math.min(
                    ...options.tutors.map(tutor => tutor.volunteerHours)
                );
                pool = options.tutors.filter(
                    tutor => tutor.volunteerHours === lowestHours
                );
                usedFallback = true;
            }

            const tutor = pool[Math.floor(Math.random() * pool.length)];
            await saveTutorAssignment(
                req.params.tuteeId,
                tutor.id,
                options.subject.id
            );

            res.json({ success: true, tutor, usedFallback });
        } catch (error) {
            sendMatchingError(res, error);
        }
    }
);

app.post(
    "/api/tutor-matching/:tuteeId/choose",
    async (req, res) => {
        try {
            const { tutorId, subjectSlug } = req.body || {};
            if (!tutorId) {
                throw matchingError(400, "Choose a tutor first.");
            }

            const options = await loadTutorMatchingOptions(
                req.params.tuteeId,
                subjectSlug
            );
            const tutor = options.tutors.find(option => option.id === tutorId);

            if (!tutor) {
                throw matchingError(
                    400,
                    "That tutor does not teach the selected subject or is already assigned."
                );
            }

            await saveTutorAssignment(
                req.params.tuteeId,
                tutor.id,
                options.subject.id
            );

            res.json({ success: true, tutor });
        } catch (error) {
            sendMatchingError(res, error);
        }
    }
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

            if (status === "accepted") {
                const { error: deactivateError } =
                    await supabaseAdmin
                    .from("tutee_tutors")
                    .update({ active: false })
                    .eq("tutee_id", data.tutee_id);

                if (deactivateError) {
                    console.error(
                        "Existing tutoring relationship update error:",
                        deactivateError
                    );

                    return res.status(500).json({
                        error:
                            "The request was accepted, but the previous tutor relationship could not be updated."
                    });
                }

                const { error: relationshipError } =
                    await supabaseAdmin
                        .from("tutee_tutors")
                        .upsert({
                            tutee_id: data.tutee_id,
                            tutor_id: data.tutor_id,
                            subject_id: data.subject_id,
                            started_at: new Date().toISOString(),
                            active: true
                        }, {
                            onConflict: "tutee_id"
                        });

                if (relationshipError) {
                    console.error(
                        "Tutoring relationship creation error:",
                        relationshipError
                    );

                    return res.status(500).json({
                        error:
                            "The request was accepted, but the tutor relationship could not be saved."
                    });
                }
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
