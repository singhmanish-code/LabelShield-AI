CREATE TABLE public.label_scans (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid(), product_name text NOT NULL, profiles text[] NOT NULL DEFAULT '{}', analysis jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, DELETE ON public.label_scans TO authenticated;
GRANT ALL ON public.label_scans TO service_role;
ALTER TABLE public.label_scans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own scans" ON public.label_scans FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Save own scans" ON public.label_scans FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Delete own scans" ON public.label_scans FOR DELETE TO authenticated USING (auth.uid() = user_id);