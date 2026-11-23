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
// SIGNUP
// ============================================================

app.post(
    "/api/signup",
    async (req, res) => {
        try {
            const {
                firstName,
                lastName,
                studentId,
                role,
                tuteeSubject,
                tutorSubjects,
                availability
            } = req.body;


            if (
                !firstName ||
                !lastName ||
                !studentId ||
                !role
            ) {
                return res.status(400).json({
                    error:
                        "Please complete all required fields."
                });
            }


            if (role !== "tutor" && role !== "tutee") {
                return res.status(400).json({
                    error: "Invalid role."
                });
            }


            // ------------------------------------------------
            // Check existing student ID
            // ------------------------------------------------

            const {
                data: existingProfile,
                error: existingError
            } = await supabaseAdmin
                .from("profiles")
                .select("id")
                .eq("student_id", studentId.trim())
                .maybeSingle();


            if (existingError) {
                console.error(
                    "Existing profile lookup error:",
                    existingError
                );

                return res.status(500).json({
                    error:
                        "Unable to check existing account."
                });
            }


            if (existingProfile) {
                return res.status(409).json({
                    error:
                        "An account with this Student ID already exists."
                });
            }


            // ------------------------------------------------
            // Create auth user
            // ------------------------------------------------

            const internalEmail =
                `${studentId.trim()}@jchs-math.local`;

            const temporaryPassword =
                `${studentId.trim()}-JCHS-TutorConnect!`;


            const {
                data: authData,
                error: authError
            } = await supabaseAdmin
                .auth
                .admin
                .createUser({
                    email: internalEmail,
                    password: temporaryPassword,
                    email_confirm: true,
                    user_metadata: {
                        first_name: firstName.trim(),
                        last_name: lastName.trim(),
                        student_id: studentId.trim(),
                        role
                    }
                });


            if (authError) {
                console.error(
                    "Auth creation error:",
                    authError
                );

                return res.status(500).json({
                    error:
                        authError.message ||
                        "Unable to create account."
                });
            }


            const userId = authData.user.id;


            // ------------------------------------------------
            // Create profile
            // ------------------------------------------------

            const {
                data: profile,
                error: profileError
            } = await supabaseAdmin
                .from("profiles")
                .insert({
                    id: userId,
                    first_name: firstName.trim(),
                    last_name: lastName.trim(),
                    student_id: studentId.trim(),
                    role
                })
                .select()
                .single();


            if (profileError) {
                console.error(
                    "Profile creation error:",
                    profileError
                );

                await supabaseAdmin
                    .auth
                    .admin
                    .deleteUser(userId);

                return res.status(500).json({
                    error: "Unable to create profile."
                });
            }


            // =================================================
            // TUTEE PROFILE
            // =================================================

            if (role === "tutee") {
                const {
                    data: tuteeProfile,
                    error: tuteeError
                } = await supabaseAdmin
                    .from("tutee_profiles")
                    .insert({ profile_id: userId })
                    .select()
                    .single();


                if (tuteeError) {
                    console.error(
                        "Tutee profile error:",
                        tuteeError
                    );

                    return res.status(500).json({
                        error:
                            "Account created, but tutee profile could not be created."
                    });
                }


                if (tuteeSubject) {
                    const {
                        data: subject,
                        error: subjectError
                    } = await supabaseAdmin
                        .from("subjects")
                        .select("id")
                        .eq("slug", tuteeSubject)
                        .maybeSingle();


                    if (subjectError) {
                        console.error(
                            "Tutee subject lookup error:",
                            subjectError
                        );
                    } else if (subject) {
                        const {
                            error: tuteeSubjectError
                        } = await supabaseAdmin
                            .from("tutee_subjects")
                            .insert({
                                tutee_id: tuteeProfile.profile_id,
                                subject_id: subject.id
                            });

                        if (tuteeSubjectError) {
                            console.error(
                                "Tutee subject creation error:",
                                tuteeSubjectError
                            );
                        }
                    }
                }
            }


            // =================================================
            // TUTOR PROFILE
            // =================================================

            if (role === "tutor") {
                const {
                    data: tutorProfile,
                    error: tutorError
                } = await supabaseAdmin
                    .from("tutor_profiles")
                    .insert({ profile_id: userId })
                    .select()
                    .single();


                if (tutorError) {
                    console.error(
                        "Tutor profile error:",
                        tutorError
                    );

                    return res.status(500).json({
                        error:
                            "Account created, but tutor profile could not be created."
                    });
                }


                // ------------------------------------------------
                // Tutor subjects
                // ------------------------------------------------

                if (
                    Array.isArray(tutorSubjects) &&
                    tutorSubjects.length > 0
                ) {
                    const {
                        data: subjects,
                        error: subjectsError
                    } = await supabaseAdmin
                        .from("subjects")
                        .select("id, slug")
                        .in("slug", tutorSubjects);


                    if (subjectsError) {
                        console.error(
                            "Tutor subjects lookup error:",
                            subjectsError
                        );
                    } else {
                        const rows = subjects.map(subject => ({
                            tutor_id: tutorProfile.profile_id,
                            subject_id: subject.id
                        }));


                        if (rows.length > 0) {
                            const {
                                error: tutorSubjectsError
                            } = await supabaseAdmin
                                .from("tutor_subjects")
                                .insert(rows);

                            if (tutorSubjectsError) {
                                console.error(
                                    "Tutor subject insertion error:",
                                    tutorSubjectsError
                                );
                            }
                        }
                    }
                }


                // ------------------------------------------------
                // Availability
                // ------------------------------------------------

                if (
                    Array.isArray(availability) &&
                    availability.length > 0
                ) {
                    const dayMap = {
                        mon: 1,
                        tue: 2,
                        wed: 3,
                        thu: 4,
                        fri: 5
                    };


                    const availabilityRows = availability
                        .map(slot => {
                            const parts = slot.split("-");
                            const day = parts[0];
                            const hour = parts[1];

                            const dayOfWeek = dayMap[day];
                            const startHour = parseInt(hour, 10);

                            return {
                                tutor_id: tutorProfile.profile_id,
                                day_of_week: dayOfWeek,
                                start_time:
                                    `${String(startHour).padStart(2, "0")}:00:00`,
                                end_time:
                                    `${String(startHour + 1).padStart(2, "0")}:00:00`
                            };
                        })
                        .filter(row => row.day_of_week);


                    if (availabilityRows.length > 0) {
                        const {
                            error: availabilityError
                        } = await supabaseAdmin
                            .from("availability")
                            .insert(availabilityRows);

                        if (availabilityError) {
                            console.error(
                                "Availability error:",
                                availabilityError
                            );
                        }
                    }
                }
            }


            res.status(201).json({
                message:
                    "Account created successfully.",
                profile
            });

        } catch (error) {
            console.error("Signup error:", error);

            res.status(500).json({
                error:
                    "Something went wrong while creating your account."
            });
        }
    }
);


// ============================================================
// LOGIN
// ============================================================

app.post(
    "/api/login",
    async (req, res) => {
        try {
            const { studentId } = req.body;

            if (!studentId) {
                return res.status(400).json({
                    error: "Student ID is required."
                });
            }


            const {
                data: profile,
                error
            } = await supabaseAdmin
                .from("profiles")
                .select(`
                    id,
                    first_name,
                    last_name,
                    student_id,
                    role
                `)
                .eq("student_id", studentId.trim())
                .maybeSingle();


            if (error) {
                console.error(
                    "Login profile error:",
                    error
                );

                return res.status(500).json({
                    error: "Unable to log in."
                });
            }


            if (!profile) {
                return res.status(401).json({
                    error:
                        "No account was found with that Student ID."
                });
            }


            res.json({ profile });

        } catch (error) {
            console.error("Login error:", error);

            res.status(500).json({
                error: "Unable to log in."
            });
        }
    }
);


// ============================================================
// GET PROFILE
// ============================================================

app.get(
    "/api/profile/:id",
    handle("GET /api/profile", async (req, res) => {
        const profile = await getProfile(req.params.id);

        if (!profile) {
            return res.status(404).json({
                error: "Profile not found."
            });
        }

        res.json(profile);
    })
);


// ============================================================
// GET SUBJECT
// ============================================================

app.get(
    "/api/subject/:slug",
    handle("GET /api/subject", async (req, res) => {
        const { data, error } = await supabaseAdmin
            .from("subjects")
            .select("id, name, slug")
            .eq("slug", req.params.slug)
            .maybeSingle();


        if (error) {
            console.error("Subject lookup error:", error);

            return res.status(500).json({
                error: "Unable to find subject."
            });
        }


        if (!data) {
            return res.status(404).json({
                error: "Subject not found."
            });
        }


        res.json(data);
    })
);

};
