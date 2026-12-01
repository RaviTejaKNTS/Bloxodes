-- search_site scored every match with trigram similarity against search_text
-- (about 2,000 characters a row, up to 4,000). A broad word such as "roblox"
-- matches about half the index, so that scoring alone took about 1.3 s of a
-- 1.4 s call and some calls hit the 8 s statement timeout. Score similarity
-- against the title instead: the same "roblox" call takes about 0.1 s. Matching
-- (full-text plus substring on search_text) is unchanged, and the API route
-- re-ranks the returned rows by title anyway.
CREATE OR REPLACE FUNCTION public.search_site(p_query text, p_limit integer DEFAULT 120, p_offset integer DEFAULT 0)
 RETURNS TABLE(entity_type text, entity_id text, slug text, title text, subtitle text, url text, updated_at timestamp with time zone, active_code_count bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
  v_query text := trim(coalesce(p_query, ''));
  v_limit integer := greatest(1, least(coalesce(p_limit, 120), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if v_query = '' then
    return;
  end if;

  return query
  with q as (
    select websearch_to_tsquery('english', v_query) as tsq
  )
  select
    si.entity_type,
    si.entity_id,
    si.slug,
    si.title,
    si.subtitle,
    si.url,
    coalesce(cp.content_updated_at, si.updated_at) as updated_at,
    case when si.entity_type = 'code' then cp.active_code_count else null end as active_code_count
  from public.search_index si
  cross join q
  left join public.code_pages_index_view cp
    on si.entity_type = 'code'
    and cp.id::text = si.entity_id
  where si.is_published = true
    and (
      si.search_vector @@ q.tsq
      or si.search_text ilike '%' || v_query || '%'
    )
  order by
    greatest(
      ts_rank_cd(si.search_vector, q.tsq),
      extensions.similarity(si.title, v_query)
    ) desc,
    updated_at desc nulls last
  limit v_limit
  offset v_offset;
end;
$function$;
