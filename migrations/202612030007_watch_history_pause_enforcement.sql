-- AniGlass Part 6: Enforce history_paused at Database RLS Level

DROP POLICY IF EXISTS "Users manage own watch history" ON public.watch_history;

CREATE POLICY "Users can read own watch history"
  ON public.watch_history FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own watch history"
  ON public.watch_history FOR DELETE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert watch history when not paused"
  ON public.watch_history FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.history_paused = false
    )
  );

CREATE POLICY "Users can update watch history when not paused"
  ON public.watch_history FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.history_paused = false
    )
  );
