"""We Feel Fine, reimagined on Snowflake.

A tribute to Jonathan Harris & Sep Kamvar's 2006 artwork. Feelings live in
WE_FEEL_FINE.CORE.FEELINGS_WFF; the six movements render in one canvas component.
"""

from pathlib import Path

import pandas as pd
import streamlit as st

st.set_page_config(page_title="We Feel Fine — reimagined on Snowflake", layout="wide")

TABLE = "WE_FEEL_FINE.CORE.FEELINGS_WFF"
MOVEMENTS = {
    "madness": ":material/scatter_plot: Madness",
    "murmurs": ":material/notes: Murmurs",
    "montage": ":material/grid_view: Montage",
    "mobs": ":material/groups: Mobs",
    "metrics": ":material/insights: Metrics",
    "mounds": ":material/landscape: Mounds",
}
MOBS = {"feeling": "Feeling", "gender": "Gender", "age": "Age", "weather": "Weather", "location": "Location"}

_MOVEMENTS = st.components.v2.component(
    "we_feel_fine_movements",
    html="<div class='wff' style='width:100%'><canvas style='display:block;cursor:crosshair;border-radius:4px'></canvas></div>",
    js=(Path(__file__).parent / "movements.js").read_text(),
)

DATA_CSV = Path(__file__).parent / "data" / "feelings.csv"


@st.cache_resource
def get_conn():
    """Snowflake connection, or None when running without credentials (e.g. Community Cloud demo)."""
    try:
        c = st.connection("snowflake")
        c.query("SELECT 1", ttl=0)
        return c
    except Exception:
        return None


conn = get_conn()


@st.cache_data(ttl="1h")
def load_feelings() -> pd.DataFrame:
    if conn is None:
        df = pd.read_csv(DATA_CSV)
        df["POSTED_AT"] = pd.to_datetime(df["POSTED_AT"])
        return df
    df = conn.query(
        f"SELECT ID, FEELING, TONE, COLOR, SENTENCE, SENT_LEN, AGE_BAND, GENDER, WEATHER, "
        f"CITY, COUNTRY, LAT, LON, POSTED_AT FROM {TABLE} ORDER BY POSTED_AT DESC",
        ttl=0,
    )
    df.columns = [c.upper() for c in df.columns]
    df["POSTED_AT"] = pd.to_datetime(df["POSTED_AT"])
    return df


@st.cache_data(ttl="1h", max_entries=64)
def almanac(ids: tuple[int, ...]) -> str:
    sql = (
        "SELECT AI_AGG('i feel ' || FEELING || ' (' || CITY || ', ' || WEATHER || '): ' || SENTENCE, "
        "'You are writing a page of We Feel Fine: An Almanac of Human Emotion. In 3 short, lyrical but "
        "factual sentences, describe the collective emotional weather of these people, naming the "
        "dominant feelings and any pattern by place or weather.') AS A "
        f"FROM {TABLE} WHERE ARRAY_CONTAINS(ID::VARIANT, PARSE_JSON(?))"
    )
    assert conn is not None
    return str(conn.query(sql, params=[str(list(ids))], ttl=0).iloc[0, 0])


df = load_feelings()

# ---- header -------------------------------------------------------------------
with st.container(horizontal=True, vertical_alignment="bottom"):
    st.markdown("# :red[we feel fine]")
    st.caption(
        "An exploration of human emotion, after Jonathan Harris & Sep Kamvar (2006). "
        "Feelings extracted, colored and summarized with Snowflake Cortex AI."
    )

# ---- the panel (population controls, as in the original's red bar) ---------------
with st.container(horizontal=True, vertical_alignment="bottom"):
    with st.popover(":material/tune: The panel", help="Constrain the population on screen"):
        feelings_sel = st.multiselect("Feeling", sorted(df["FEELING"].unique()), key="f_feel")
        tone_sel = st.pills("Tone", sorted(df["TONE"].unique()), selection_mode="multi", key="f_tone")
        age_sel = st.pills("Age", ["10s", "20s", "30s", "40s", "50s", "60s"], selection_mode="multi", key="f_age")
        gender_sel = st.pills("Gender", ["female", "male"], selection_mode="multi", key="f_gender")
        weather_sel = st.pills("Weather", ["sunny", "cloudy", "rainy", "snowy"], selection_mode="multi", key="f_weather")
        country_sel = st.multiselect("Location", sorted(df["COUNTRY"].unique()), key="f_country")
        days = st.slider("Posted in the last … days", 1, 30, 30, key="f_days")
    movement = st.segmented_control(
        "Movement", list(MOVEMENTS), format_func=MOVEMENTS.get, default="madness",
        required=True, key="movement", label_visibility="collapsed",
    )
    mob = "feeling"
    if movement == "mobs":
        mob = st.segmented_control(
            "Mob", list(MOBS), format_func=MOBS.get, default="feeling", required=True,
            key="mob", label_visibility="collapsed",
        )

# ---- filter the population (cheap, outside the cache) ---------------------------
pop = df
if feelings_sel:
    pop = pop[pop["FEELING"].isin(feelings_sel)]
if tone_sel:
    pop = pop[pop["TONE"].isin(tone_sel)]
if age_sel:
    pop = pop[pop["AGE_BAND"].isin(age_sel)]
if gender_sel:
    pop = pop[pop["GENDER"].isin(gender_sel)]
if weather_sel:
    pop = pop[pop["WEATHER"].isin(weather_sel)]
if country_sel:
    pop = pop[pop["COUNTRY"].isin(country_sel)]
pop = pop[pop["POSTED_AT"] >= df["POSTED_AT"].max() - pd.Timedelta(days=days)]

parts = [
    ", ".join(feelings_sel) if feelings_sel else None,
    ", ".join(tone_sel) if tone_sel else None,
    "ages " + ", ".join(age_sel) if age_sel else None,
    " & ".join(gender_sel) if gender_sel else None,
    "when " + " or ".join(weather_sel) if weather_sel else None,
    "in " + ", ".join(country_sel) if country_sel else None,
]
desc = " · ".join(p for p in parts if p) or "everyone"
summary = f"{len(pop):,} feelings from {desc} · last {days} days"

payload = pop.copy()
payload["POSTED_AT"] = payload["POSTED_AT"].dt.strftime("%b %d %Y, %-I%p").str.lower()
payload = payload.astype(object).where(payload.notna(), None)

_MOVEMENTS(
    data={
        "feelings": payload.to_dict("records"),
        "globalCounts": df["FEELING"].value_counts().to_dict(),
        "colors": df.drop_duplicates("FEELING").set_index("FEELING")["COLOR"].to_dict(),
        "movement": movement,
        "mob": mob,
        "summary": summary,
    },
    key="canvas",
    height=640,
)

# ---- metrics + almanac ----------------------------------------------------------
with st.container(horizontal=True):
    top = pop["FEELING"].value_counts()
    st.metric("Feelings in view", f"{len(pop):,}", border=True)
    st.metric("Most common", top.index[0] if len(top) else "—", border=True)
    st.metric("Share positive", f"{(pop['TONE'].isin(['happy', 'love', 'calm']).mean() * 100 if len(pop) else 0):.0f}%", border=True)
    st.metric("Cities", pop["CITY"].nunique(), border=True)

with st.container(border=True):
    st.subheader(":material/menu_book: The almanac")
    st.caption("Cortex AI_AGG reads up to 300 feelings in the current population and writes this page of the almanac.")
    if conn is None:
        st.info("Connect to Snowflake to have Cortex write the almanac. This demo is using the bundled sample data.", icon=":material/cloud_off:")
    elif st.button("Write today's page", icon=":material/auto_awesome:", disabled=pop.empty, key="almanac_btn"):
        with st.spinner("Listening to everyone…"):
            ids = tuple(int(i) for i in pop["ID"].head(300))
            st.markdown(f"> *{almanac(ids)}*")

# ---- footer ---------------------------------------------------------------------
st.divider()
st.caption(
    f"© {pd.Timestamp.now().year} Snowflake Inc. All rights reserved. · "
    "Built with Snowflake Cortex Code (CoCo) and Streamlit. · "
    "Inspired by *We Feel Fine* by Jonathan Harris & Sep Kamvar (2006)."
)
