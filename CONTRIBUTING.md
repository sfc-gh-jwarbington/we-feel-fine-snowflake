# Contributing

Thanks for your interest. This is a demonstration project, maintained by the owners listed in `.github/CODEOWNERS`.

1. Fork the repo and create a branch.
2. Run the app locally with `uv sync && uv run streamlit run streamlit_app.py`. It works without Snowflake, using `data/feelings.csv`.
3. Keep the visuals true to the original's six movements. Put rendering code in `movements.js` and UI and data code in `streamlit_app.py`.
4. Never commit credentials or `.streamlit/secrets.toml`. Only add data that is synthetic or that you have the right to publish.
5. Open a pull request. A code owner's review is required before merging.

Report security issues privately to the code owners. Do not open a public issue for them.
