# We Feel Fine — Then and Now (Reimagined on Snowflake)

*Prepared 2026-12-14*

## 1. What it was (2005–2006)

**We Feel Fine** was an interactive website, artwork, and later a book by **Jonathan Harris** and **Sep Kamvar**. They started it in August 2005 and launched it on **May 8, 2006**.

- **The engine:** Every 10 minutes a crawler searched blogs for the phrases **"I feel"** and **"I am feeling."** It saved each matching sentence and checked it against a list of about **5,000 pre-identified feelings**.
- **Metadata:** When it was available, each feeling was tagged with the author's **age, gender, and location**, plus the **local weather** when it was posted. Images from the post were captured too.
- **Scale:** The site collected about 15,000–20,000 feelings a day. By 2009 it had about 12 million feelings (Wikipedia); MIT Docubase gives about 9 million from 2.3 million blogs.
- **Six "movements"** (views in a Processing/Java applet):
  1. **Madness:** a swarm of colored particles, one per feeling, that you can click.
  2. **Murmurs:** sentences scrolling past like ticker tape.
  3. **Montage:** the photos people posted alongside their feelings.
  4. **Mobs:** demographic breakdowns of a feeling, for example "who feels lonely?"
  5. **Metrics:** statistical comparisons, for example feelings by age, weather, or city.
  6. **Mounds:** a mountain range of the most common feelings.
- **Other forms:** It had a public API for other artists, toured galleries and festivals (V&A *Decode*, Sundance, MFAH, Fabrica), and was published as a book: ***We Feel Fine: An Almanac of Human Emotion*** (Scribner, Dec 1, 2009).
- **Reception:** Fast Company named it one of the decade's 14 biggest design moments. NPR said it "takes the cloud of feeling humans have always unconsciously moved through and makes it explicit, dynamic and global."
- **Original stack:** Perl, MySQL, Apache, Processing, and JavaScript.

Sep Kamvar summed up the idea: *"There are thousands of stories waiting to be told collaboratively by millions of people who don't know each other."*

## 2. What changes 20 years later

| 2006 limitation | 2026 capability |
| --- | --- |
| Regex on "I feel ___" and a 5,000-word lexicon | An LLM understands feelings that are implied, negated, sarcastic, or in another language |
| One word per sentence | Feeling, intensity, cause, life domain, and emotion family in one pass |
| Blogs only | Bluesky/Mastodon firehoses, Reddit, podcasts (audio), images, and opt-in "drop a feeling" submissions |
| Demographic guesses from profile fields | A privacy-first design that aggregates and doesn't infer protected traits |
| A static almanac printed in 2009 | A living almanac written each day by the LLM |
| Processing applet | A WebGL/React app with a conversational agent ("How does Ohio feel tonight?") |

## 3. Reference architecture on Snowflake

```
 Sources                      Ingest                   Enrich (Cortex AI SQL)                 Serve
 ───────                      ──────                   ──────────────────────                 ─────
 Bluesky/Mastodon firehose ─► Openflow / Snowpipe ─►  RAW_POSTS                               
 Reddit / RSS / blogs      ─►   Streaming          │   │ AI_FILTER  ("expresses a feeling?")  
 Podcasts (audio)          ─► Stage ─► AI_TRANSCRIBE   │ AI_REDACT  (strip PII)               
 Images from posts         ─► Stage                    │ AI_COMPLETE / AI_EXTRACT → feeling,  
 Opt-in web submissions    ─► SPCS app / API           │      intensity, cause                 
 Weather (Marketplace)     ─► Data share               │ AI_CLASSIFY → emotion family, domain 
                                                       │ AI_SENTIMENT, AI_TRANSLATE           
                                                       │ AI_EMBED → vector for similarity     
                                                       ▼                                      
                                         Dynamic Tables (FEELINGS, HOURLY_MOOD, CITY_MOOD)    
                                                       │                                       
          ┌────────────────────────────┬───────────────┼──────────────────┬────────────────────┐
          ▼                            ▼               ▼                  ▼                    ▼
   React/WebGL app on SPCS   Cortex Search over   Semantic View +    AI_AGG daily        Marketplace
   (the six movements)       sentences (Murmurs)  Cortex Agent ("ask  "Almanac" pages    listing / API
                                                  the world")                            for artists
```

**Governance:** Aggregation policies set a minimum group size for the "Mobs" and "Metrics" views. Masking hides raw handles. AI_REDACT removes names and contact details. Retention policies age out raw text. Any source has to permit the use (API terms, opt-in), and protected attributes such as age, gender, or health are never inferred.

### The six movements, rebuilt

| Movement | 2026 version |
| --- | --- |
| Madness | A WebGL particle field, one particle per feeling, colored by emotion family. Positions come from projecting `AI_EMBED` vectors, so similar feelings cluster together. |
| Murmurs | A live stream from the Dynamic Table. Clicking a sentence uses Cortex Search to show "people who feel like this." |
| Montage | Images classified with `AI_CLASSIFY` (image), plus optional AI-generated abstract art per city per day |
| Mobs | Aggregate breakdowns protected by aggregation policies (by region, hour, weather, life domain) |
| Metrics | A semantic view and Cortex Analyst for questions like "Does rain make people sadder in Seattle than in Austin?" |
| Mounds | Live ranking of the top feelings, with trend arrows against the 30-day baseline |
| **New: Almanac** | Daily or weekly narrative from `AI_AGG`, continuing the 2009 book |
| **New: Ask** | A Cortex Agent combining Search and Analyst: "How is the world feeling about the holidays?" |

## 4. Working prototype (built today)

Built in a Snowflake demo account, database **`WE_FEEL_FINE.CORE`**.

- `RAW_POSTS`: 12 sample "I feel" posts (synthetic) with city and date
- `FEELINGS`: the same posts enriched by Cortex:

```sql
CREATE OR REPLACE TABLE WE_FEEL_FINE.CORE.FEELINGS AS
SELECT POST_TEXT, CITY, POSTED_ON,
  AI_COMPLETE('claude-haiku-4-5', 'Return ONLY the single lowercase feeling word following "I feel"/"I am feeling" in: ' || POST_TEXT)::STRING AS FEELING,
  AI_CLASSIFY(POST_TEXT, ['joy','sadness','fear','anger','love','surprise','calm']):labels[0]::STRING AS EMOTION_FAMILY,
  AI_SENTIMENT(POST_TEXT):categories[0]:sentiment::STRING AS SENTIMENT,
  AI_CLASSIFY(POST_TEXT, ['work','family','health','weather','achievement','holidays']):labels[0]::STRING AS LIFE_DOMAIN
FROM WE_FEEL_FINE.CORE.RAW_POSTS;
```

Results (excerpt):

| Feeling | Family | Sentiment | Domain | City |
| --- | --- | --- | --- | --- |
| relieved | joy | positive | achievement | Boston |
| lonely | sadness | negative | family | Denver |
| anxious | fear | negative | work | San Francisco |
| invisible | sadness | negative | work | New York |
| lucky | joy | positive | family | Bozeman |
| proud | joy | neutral | achievement | Portland |

All 12 feeling words were extracted correctly. One sentiment label is questionable: "proud and very sore" came back neutral.

**AI_AGG "Almanac" output:**
> *This week, the collective emotional weather is a mix of calm and turmoil, with pockets of relief and pride punctuating the landscape, yet overshadowed by a prevailing sense of unease, as anxiety, overwhelm, and loneliness seep into the hearts of many. Meanwhile, glimmers of hope and gratitude flicker like beacons...*

## 5. Suggested next steps

1. **Data source decision:** choose a public firehose with permissive terms (for example Bluesky Jetstream) and/or an opt-in submission site. Ingest it with Openflow or Snowpipe Streaming.
2. **Turn the CTAS into Dynamic Tables:** put `AI_FILTER` first, before the more expensive calls, to control cost. Use a warehouse no larger than MEDIUM.
3. **Add weather:** join a Marketplace weather share on city and hour. This restores the original "Metrics" dimension.
4. **Build the experience:** a React and three.js app on SPCS for the six movements, plus a Cortex Agent for "Ask."
5. **Publish:** offer it as a Marketplace listing or API, continuing the original's open API for artists.

## Sources
- [We Feel Fine — Wikipedia](https://en.wikipedia.org/wiki/We_Feel_Fine)
- [We Feel Fine — MIT Docubase](https://docubase.mit.edu/project/we-feel-fine/)
- [Snowflake Cortex AI Functions](https://docs.snowflake.com/en/user-guide/snowflake-cortex/aisql)
