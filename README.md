# We Feel Fine — reimagined on Snowflake

An interactive tribute to **[We Feel Fine](https://en.wikipedia.org/wiki/We_Feel_Fine)** (Jonathan Harris & Sep Kamvar, 2006). The original searched blogs every 10 minutes for "I feel…" sentences and showed them in six animated "movements."

This version rebuilds all six movements in **Streamlit**. The data and AI run on **Snowflake Cortex**: AI_COMPLETE, AI_CLASSIFY, AI_SENTIMENT, and AI_AGG.

> Built with Snowflake Cortex Code (CoCo) and Streamlit.

## The movements

| Movement | What you see |
|---|---|
| **Madness** | A swarm of 1,500 particles, one per feeling. Color shows tone (yellow = happy, blue = sad, red = angry, green = calm, purple = fear, pink = love). Size shows sentence length. Particles slow down near the cursor so you can click one and read it. |
| **Murmurs** | Sentences type themselves out, newest at the top, then fade away. |
| **Montage** | A grid of generated "photographs," one per feeling. Click a tile to zoom in. |
| **Mobs** | Particles arrange themselves by feeling, gender, age, weather, or location. In the weather view, sunny swirls, cloudy drifts, rainy falls, and snowy tumbles. |
| **Metrics** | The most *salient* feelings: how much more often each feeling appears in the selected group than in everyone. |
| **Mounds** | Every feeling as a jiggling mound, sized by frequency. Hover near the edges to scroll; click to shake them. |
| **The panel** | Filters the population by feeling, tone, age, gender, weather, location, and date. A summary shows in the red bar at the top. |
| **The almanac** | Cortex `AI_AGG` writes a page about the current population, in the spirit of the 2009 book. Needs Snowflake. |

## Run modes

The app picks its data source automatically:

1. **Snowflake connected.** It reads `WE_FEEL_FINE.CORE.FEELINGS_WFF` and turns on the Cortex almanac.
2. **No Snowflake credentials** (for example, a public Community Cloud demo). It falls back to the bundled synthetic dataset `data/feelings.csv` and turns the almanac off.

All feelings are **synthetic**. Cortex generated them from a 40-word feeling lexicon, and demographics, weather, and location are randomized. No real people's posts are included.

## Quick start (local)

```bash
uv sync
uv run streamlit run streamlit_app.py
```

To use live Snowflake data, either:

- copy `.streamlit/secrets.toml.example` to `.streamlit/secrets.toml` and fill it in, or
- set `SNOWFLAKE_DEFAULT_CONNECTION_NAME=<your snow CLI connection>`.

To build the data in your own account, run `sql/setup.sql`. It creates the lexicon, uses Cortex to generate sentences, and builds the 1,500-row feelings table.

## Deploy

### Streamlit Community Cloud (planned public demo)

1. Go to [share.streamlit.io](https://share.streamlit.io) → **Create app**, then pick this repo, branch `main`, file `streamlit_app.py`.
2. Python 3.11. Dependencies come from `requirements.txt`.
3. Optional: under **Advanced settings → Secrets**, paste a `[connections.snowflake]` block (see `.streamlit/secrets.toml.example`). This turns on live data and the Cortex almanac. Use a least-privilege role with `USAGE` on a small warehouse and `SELECT` on the feelings table only.

Without secrets, the app runs entirely on the bundled CSV.

### Streamlit in Snowflake

```bash
snow streamlit deploy --replace -c <connection>
```

`snowflake.yml` targets the container runtime (`SYSTEM$ST_CONTAINER_RUNTIME_PY3_11`) on `SYSTEM_COMPUTE_POOL_CPU`. It uses `PYPI_ACCESS_INTEGRATION` so the container installs the latest Streamlit, which the canvas component needs (`st.components.v2`, Streamlit ≥ 1.50). Change the database, warehouse, pool, and integration names to match your account.

## Project layout

```
streamlit_app.py        Streamlit UI: panel filters, movement selector, metrics, almanac, footer
movements.js            Canvas renderer for the six movements (Streamlit Custom Components v2)
data/feelings.csv       Synthetic dataset used when Snowflake isn't connected
sql/setup.sql           Recreates the Snowflake objects and data
docs/CONCEPT.md         Research on the original, and how it could be rebuilt on Snowflake
snowflake.yml           Streamlit-in-Snowflake deployment manifest
pyproject.toml          Dependencies (uv / SiS)
requirements.txt        Dependencies (Community Cloud)
.streamlit/config.toml  Dark theme in the original's black-and-pink style
```

## Credits

The original *We Feel Fine* concept, the six movements, and the visual language are by **Jonathan Harris and Sep Kamvar** (wefeelfine.org, 2006). This project is an homage made for demonstration and education. It is not affiliated with or endorsed by the original creators.

© 2026 Snowflake Inc. All rights reserved. Code released under the Apache 2.0 license (see `LICENSE`).
