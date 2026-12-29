-- Written by hand: Drizzle Kit does not generate exclusion constraints (ERD §4).
-- Two phases can never overlap; a null end_date means "open".
ALTER TABLE "phases" ADD CONSTRAINT "phases_no_overlap"
  EXCLUDE USING gist (daterange("start_date", "end_date", '[]') WITH &&);
