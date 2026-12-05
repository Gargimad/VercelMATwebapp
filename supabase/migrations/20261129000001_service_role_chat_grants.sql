GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE
    ON TABLE public.conversations, public.messages
    TO service_role;
