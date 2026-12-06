
let activeConversationId = null;

async function loadConversations() {
    const container = document.getElementById("conversationList");
    if (!container) return;

    container.innerHTML =
        '<div class="loading-state"><p>Loading conversations…</p></div>';

    try {
        const response = await fetch(
            `/api/conversations/${encodeURIComponent(CURRENT_USER_ID)}`
        );

        const conversations = await response.json();

        if (!response.ok) {
            throw new Error(
                conversations.error || "Unable to load conversations."
            );
        }

        if (!conversations.length) {
            container.innerHTML =
                '<div class="empty-state"><p>Accepted tutoring requests will create a chat here.</p></div>';
            return;
        }

        container.innerHTML = conversations.map(conversation => {
            const participant = conversation.other_participant;

            const participantName = participant
                ? [
                    participant.first_name,
                    participant.last_name
                ].filter(Boolean).join(" ")
                : "Tutoring partner";

            return `
                <button
                    type="button"
                    class="request-card"
                    onclick="openConversation('${escapeJS(conversation.id)}')"
                >
                    <strong>${escapeHTML(participantName)}</strong>
                    <span class="request-summary-meta">
                        Open conversation
                    </span>
                </button>
            `;
        }).join("");

    } catch (error) {
        container.innerHTML =
            `<div class="empty-state"><p>${escapeHTML(error.message)}</p></div>`;
    }
}

async function openConversation(conversationId) {
    activeConversationId = conversationId;

    const container = document.getElementById("chatConversation");
    if (!container) return;

    container.innerHTML =
        '<div class="loading-state"><p>Loading messages…</p></div>';

    try {
        const response = await fetch(
            `/api/conversations/${encodeURIComponent(conversationId)}/messages?userId=${encodeURIComponent(CURRENT_USER_ID)}`
        );

        const messages = await response.json();

        if (!response.ok) {
            throw new Error(
                messages.error || "Unable to load messages."
            );
        }

        container.innerHTML = `
            <div id="chatMessages" class="chat-messages">
                ${
                    messages.length
                        ? messages.map(message => `
                            <div class="chat-message ${
                                message.sender_id === CURRENT_USER_ID ? "own" : ""
                            }">
                                <span>${escapeHTML(message.body)}</span>
                                <small>${escapeHTML(formatDate(message.created_at))}</small>
                            </div>
                        `).join("")
                        : '<div class="empty-state"><p>No messages yet.</p></div>'
                }
            </div>

            <form id="chatForm" class="chat-form">
                <label
                    for="chatMessageInput"
                    class="request-note-label"
                >
                    Message
                </label>

                <textarea
                    id="chatMessageInput"
                    class="request-note"
                    maxlength="2000"
                    required
                ></textarea>

                <button
                    id="sendChatMessageBtn"
                    type="submit"
                    class="btn-primary"
                >
                    Send
                </button>
            </form>
        `;

        document
            .getElementById("chatForm")
            .addEventListener("submit", sendChatMessage);

        container
            .querySelector("#chatMessages")
            ?.lastElementChild
            ?.scrollIntoView();

    } catch (error) {
        container.innerHTML =
            `<div class="empty-state"><p>${escapeHTML(error.message)}</p></div>`;
    }
}

async function sendChatMessage(event) {
    event.preventDefault();

    if (!activeConversationId) return;

    const input = document.getElementById("chatMessageInput");
    const button = document.getElementById("sendChatMessageBtn");

    const body = input?.value.trim();
    if (!body) return;

    if (button) {
        button.disabled = true;
        button.textContent = "Sending...";
    }

    try {
        const response = await fetch(
            `/api/conversations/${encodeURIComponent(activeConversationId)}/messages`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    senderId: CURRENT_USER_ID,
                    body
                })
            }
        );

        const message = await response.json();

        if (!response.ok) {
            throw new Error(
                message.error || "Unable to send message."
            );
        }

        if (input) input.value = "";

        await openConversation(activeConversationId);

    } catch (error) {
        showAlert(
            error.message || "Unable to send message.",
            "error"
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = "Send";
        }
    }
}
