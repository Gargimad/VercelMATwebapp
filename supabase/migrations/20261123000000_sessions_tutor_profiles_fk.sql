ALTER TABLE public.sessions
    DROP CONSTRAINT IF EXISTS sessions_tutor_id_fkey;

ALTER TABLE public.sessions
    ADD CONSTRAINT sessions_tutor_id_fkey
    FOREIGN KEY (tutor_id)
    REFERENCES public.profiles (id)
    NOT VALID;
