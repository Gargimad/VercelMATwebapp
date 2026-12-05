ALTER TABLE public.tutoring_requests
    ADD COLUMN IF NOT EXISTS proposed_start timestamptz,
    ADD COLUMN IF NOT EXISTS proposed_end timestamptz,
    ADD COLUMN IF NOT EXISTS proposed_duration_hours numeric,
    ADD COLUMN IF NOT EXISTS proposed_location text,
    ADD COLUMN IF NOT EXISTS proposed_notes text,
    ADD COLUMN IF NOT EXISTS proposed_by uuid REFERENCES public.profiles(id);

ALTER TABLE public.sessions
    ADD COLUMN IF NOT EXISTS tutoring_request_id bigint,
    ADD COLUMN IF NOT EXISTS tutor_completed_at timestamptz,
    ADD COLUMN IF NOT EXISTS verification_token text,
    ADD COLUMN IF NOT EXISTS verification_token_expires_at timestamptz,
    ADD COLUMN IF NOT EXISTS verification_status text,
    ADD COLUMN IF NOT EXISTS verified_at timestamptz,
    ADD COLUMN IF NOT EXISTS verification_notes text;

CREATE UNIQUE INDEX IF NOT EXISTS sessions_one_session_per_request_idx
    ON public.sessions (tutoring_request_id)
    WHERE tutoring_request_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS tutoring_requests_pending_duplicate_idx
    ON public.tutoring_requests (tutee_id, tutor_id, subject_id)
    WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.conversations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tutoring_request_id bigint NOT NULL REFERENCES public.tutoring_requests(id) ON DELETE CASCADE,
    tutor_id uuid NOT NULL REFERENCES public.profiles(id),
    tutee_id uuid NOT NULL REFERENCES public.profiles(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tutoring_request_id)
);

CREATE TABLE IF NOT EXISTS public.messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
    sender_id uuid NOT NULL REFERENCES public.profiles(id),
    body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
    read_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_conversation_created_idx
    ON public.messages (conversation_id, created_at);

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE
    ON TABLE public.conversations, public.messages
    TO service_role;
