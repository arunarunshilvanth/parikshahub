-- Every statistic comes from this revision's complete set of raw scores.
WITH inputs AS (
 SELECT * FROM jsonb_to_recordset($3::jsonb) AS t(
   id uuid, candidate text, shift int, object_key text, digest text, answers text,
   raw numeric, wrong int, changes jsonb)
), population AS (
 SELECT *, avg(raw) OVER (PARTITION BY shift) AS sm,
   stddev_pop(raw) OVER (PARTITION BY shift) AS ss,
   avg(raw) OVER () AS om, stddev_pop(raw) OVER () AS os
 FROM inputs
)
INSERT INTO results.score
 (exam,version,sheet_id,candidate,shift,image_key,image_digest,answers,
 raw,normalised,wrong,stats,changes)
SELECT $1,$2,id,candidate,shift,object_key,digest,answers,raw,
 round(CASE WHEN ss=0 THEN om ELSE ((raw-sm)/ss)*os+om END,2),
 wrong,jsonb_build_object('shiftMean',sm,'shiftSD',ss,'overallMean',om,'overallSD',os),changes
FROM population;
