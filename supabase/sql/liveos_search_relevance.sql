-- LiveOS Search relevance tuning.
-- Keep this function in sync with public.search_liveos_documents in Supabase.

create or replace function public.search_liveos_documents(
  p_query text,
  p_limit integer default 8,
  p_language text default null,
  p_category text default null
)
returns table (
  id uuid,
  title text,
  url text,
  summary text,
  source_name text,
  published_at timestamptz,
  language text,
  category text,
  rank real
)
language sql
stable
set search_path = public, pg_temp
as $$
  with normalized as (
    select left(trim(coalesce(p_query, '')), 200) as value
  ),
  tokenized as (
    select
      n.value,
      array(
        select distinct token.term
        from unnest(tsvector_to_array(to_tsvector('simple'::regconfig, n.value))) as token(term)
        where char_length(token.term) >= 2
          and token.term not in (
            'a','an','and','are','as','at','be','been','but','by','can','could','did','do','does',
            'for','from','had','has','have','he','her','here','hers','him','his','how','i','if','in',
            'into','is','it','its','may','me','might','more','most','must','my','no','not','of','on',
            'or','our','ours','she','should','so','some','such','than','that','the','their','them',
            'then','there','these','they','this','those','to','too','up','us','was','we','were','what',
            'when','where','which','who','why','will','with','would','you','your',
            'aber','alle','als','also','am','an','ander','andere','auch','auf','aus','bei','bin','bis',
            'bist','da','damit','danach','dann','das','dass','dein','deine','dem','den','der','des',
            'die','dies','diese','diesem','diesen','dieser','dieses','doch','dort','du','durch','ein',
            'eine','einem','einen','einer','eines','er','es','etwas','euch','euer','für','gegen','hat',
            'hatte','hier','ich','ihm','ihn','ihr','ihre','im','in','ist','ja','kein','keine','keinem',
            'keinen','keiner','keines','können','man','mehr','mein','meine','mit','muss','nach','nicht',
            'noch','nun','nur','oder','sehr','sein','seine','sich','sie','sind','so','über','um','und',
            'uns','unter','vom','von','vor','war','waren','was','weil','welche','welchem','welchen',
            'welcher','welches','wenn','wer','wie','wir','wird','wo','zu','zum','zur'
          )
        order by token.term
      ) as terms
    from normalized n
  ),
  input as (
    select
      websearch_to_tsquery('simple'::regconfig, value) as strict_query,
      case
        when cardinality(terms) > 0
        then to_tsquery('simple'::regconfig, array_to_string(terms, ' | '))
        else null::tsquery
      end as relaxed_query,
      terms
    from tokenized
  )
  select
    d.id,
    d.title,
    d.canonical_url as url,
    d.summary,
    s.name as source_name,
    d.published_at,
    d.language,
    d.category,
    (
      case
        when d.search_vector @@ input.strict_query
          then 1.0 + ts_rank_cd(d.search_vector, input.strict_query)
        else ts_rank_cd(d.search_vector, input.relaxed_query)
      end
      + s.trust_score::real * 0.01
    ) as rank
  from public.liveos_search_documents d
  join public.liveos_search_sources s on s.id = d.source_id
  cross join input
  where char_length(trim(coalesce(p_query, ''))) >= 2
    and cardinality(input.terms) > 0
    and s.enabled = true
    and (p_language is null or d.language = p_language)
    and (p_category is null or d.category = p_category)
    and (
      d.search_vector @@ input.strict_query
      or (
        input.relaxed_query is not null
        and d.search_vector @@ input.relaxed_query
        and (
          select count(*)
          from unnest(input.terms) as query_term(term)
          where query_term.term = any(tsvector_to_array(d.search_vector))
        ) >= least(2, cardinality(input.terms))
      )
    )
  order by rank desc, d.published_at desc nulls last, d.fetched_at desc
  limit least(greatest(coalesce(p_limit, 8), 1), 15);
$$;

revoke all on function public.search_liveos_documents(text, integer, text, text) from public, anon, authenticated;
grant execute on function public.search_liveos_documents(text, integer, text, text) to service_role;
