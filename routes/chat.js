
module.exports = function registerChatRoutes(context) {
    const { app, supabaseAdmin, handle } = context;

    // Get conversations for a user, including the other participant's name.
    app.get("/api/conversations/:userId", handle("GET /api/conversations", async (req, res) => {
        const { userId } = req.params;

        const { data: profile, error: profileError } =
            await supabaseAdmin
                .from("profiles")
                .select("id, role")
                .eq("id", userId)
                .maybeSingle();

        if (profileError || !profile) {
            return res.status(403).json({ error: "Unauthorized access." });
        }

        let query = supabaseAdmin
            .from("conversations")
            .select("*")
            .order("updated_at", { ascending: false });

        query = profile.role === "tutor"
            ? query.eq("tutor_id", userId)
            : query.eq("tutee_id", userId);

        const { data: conversations, error } = await query;

        if (error) {
            console.error("Conversation list error:", error);
            return res.status(500).json({
                error: "Unable to load conversations."
            });
        }

<<<<<<< HEAD
        const otherParticipantIds = [
            ...new Set((conversations || []).map(conversation =>
                profile.role === "tutor"
                    ? conversation.tutee_id
                    : conversation.tutor_id
            ))
        ];

        const { data: participants, error: participantsError } =
            otherParticipantIds.length
                ? await supabaseAdmin
                    .from("profiles")
                    .select("id, first_name, last_name")
                    .in("id", otherParticipantIds)
                : { data: [], error: null };

        if (participantsError) {
            console.error("Conversation participant lookup error:", participantsError);
            return res.status(500).json({
                error: "Unable to load conversation participants."
            });
        }

        const participantsById = new Map(
            (participants || []).map(participant => [
                participant.id,
                participant
            ])
        );

        res.json(
            (conversations || []).map(conversation => ({
                ...conversation,
                other_participant: participantsById.get(
                    profile.role === "tutor"
                        ? conversation.tutee_id
                        : conversation.tutor_id
                ) || null
            }))
        );
=======
        const otherParticipantIds = [...new Set((conversations || []).map(conversation =>
            profile.role === "tutor" ? conversation.tutee_id : conversation.tutor_id
        ))];

        const { data: participants, error: participantsError } = otherParticipantIds.length
            ? await supabaseAdmin
                .from("profiles")
                .select("id, first_name, last_name")
                .in("id", otherParticipantIds)
            : { data: [], error: null };

        if (participantsError) {
            console.error("Conversation participant lookup error:", participantsError);
            return res.status(500).json({ error: "Unable to load conversation participants." });
        }

        const participantsById = new Map(
            (participants || []).map(participant => [participant.id, participant])
        );

        res.json((conversations || []).map(conversation => ({
            ...conversation,
            other_participant: participantsById.get(
                profile.role === "tutor" ? conversation.tutee_id : conversation.tutor_id
            ) || null
        })));
>>>>>>> 7550b2fa86d3a767dd7b3a027486919eab722afd
    }));

    // Load messages from a conversation.
    app.get("/api/conversations/:conversationId/messages", handle("GET conversation messages", async (req, res) => {
        const { conversationId } = req.params;
        const userId = req.query.userId;

        const { data: conversation } =
            await supabaseAdmin
                .from("conversations")
                .select("id, tutor_id, tutee_id")
                .eq("id", conversationId)
                .maybeSingle();

        if (!conversation) {
            return res.status(404).json({
                error: "Conversation not found."
            });
        }

        if (
            userId !== conversation.tutor_id &&
            userId !== conversation.tutee_id
        ) {
            return res.status(403).json({
                error: "You cannot access this conversation."
            });
        }

        const { data: messages, error } =
            await supabaseAdmin
                .from("messages")
                .select("id, conversation_id, sender_id, body, read_at, created_at")
                .eq("conversation_id", conversationId)
                .order("created_at", { ascending: true });

        if (error) {
            console.error("Message load error:", error);
            return res.status(500).json({
                error: "Unable to load messages."
            });
        }

        await supabaseAdmin
            .from("messages")
            .update({ read_at: new Date().toISOString() })
            .eq("conversation_id", conversationId)
            .neq("sender_id", userId)
            .is("read_at", null);

        res.json(messages || []);
    }));

    // Send a message.
    app.post("/api/conversations/:conversationId/messages", async (req, res) => {
        try {
            const { conversationId } = req.params;
            const { senderId, body } = req.body;

            if (!senderId || typeof body !== "string" || !body.trim()) {
                return res.status(400).json({
                    error: "A message is required."
                });
            }

            const { data: conversation } =
                await supabaseAdmin
                    .from("conversations")
                    .select("id, tutor_id, tutee_id")
                    .eq("id", conversationId)
                    .maybeSingle();

            if (!conversation) {
                return res.status(404).json({
                    error: "Conversation not found."
                });
            }

            if (
                senderId !== conversation.tutor_id &&
                senderId !== conversation.tutee_id
            ) {
                return res.status(403).json({
                    error: "You cannot send messages in this conversation."
                });
            }

            const cleanBody = body.trim().slice(0, 2000);

            const { data: message, error } =
                await supabaseAdmin
                    .from("messages")
                    .insert({
                        conversation_id: conversationId,
                        sender_id: senderId,
                        body: cleanBody
                    })
                    .select()
                    .single();

            if (error) {
                console.error("Message send error:", error);
                return res.status(500).json({
                    error: "Unable to send your message."
                });
            }

            const { error: updateError } =
                await supabaseAdmin
                    .from("conversations")
                    .update({
                        updated_at: new Date().toISOString()
                    })
                    .eq("id", conversationId);

            if (updateError) {
                console.error("Conversation timestamp update error:", updateError);
            }

            res.status(201).json(message);

        } catch (error) {
            console.error("POST conversation message error:", error);
            res.status(500).json({
                error: "Unable to send your message."
            });
        }
    });
};
