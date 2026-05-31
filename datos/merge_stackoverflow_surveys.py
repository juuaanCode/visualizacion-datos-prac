from __future__ import annotations

"""Combina las encuestas anuales de Stack Overflow en CSV unificados.

Por qué existe este script
--------------------------
Cada edición anual tiene su propia evolución de esquema: muchas preguntas se
comparten, pero algunas columnas se renombran, añaden o eliminan entre años.
Este script realiza una unión robusta para preservar todas las columnas
disponibles y registrar el año original de cada respuesta.

Entradas esperadas por directorio anual
---------------------------------------
- stack-overflow-developer-survey-YYYY/survey_results_public.csv
- stack-overflow-developer-survey-YYYY/survey_results_schema.csv (opcional)

Salidas generadas en el mismo directorio que este script
--------------------------------------------------------
- survey_results_public_combined.csv
    Unión de todas las respuestas y columnas, más SurveyYear.
- survey_results_schema_combined.csv
    Tabla de metadatos normalizada con SurveyYear, Variable, QuestionText.
- survey_columns_presence_by_year.csv
    Matriz tipo diccionario que indica si cada columna existe por año.

Uso
---
python3 merge_stackoverflow_surveys.py
"""

from pathlib import Path
import re

import pandas as pd


YEAR_DIR_PATTERN = re.compile(r"stack-overflow-developer-survey-(\d{4})$")

# Posibles armonizaciones entre nombres antiguos (principalmente 2020) y nuevos.
# Solo aplicamos aliases presentes en los datos observados.
CANDIDATE_COLUMN_ALIASES: dict[str, str] = {
    "LanguageWorkedWith": "LanguageHaveWorkedWith",
    "LanguageDesireNextYear": "LanguageWantToWorkWith",
    "DatabaseWorkedWith": "DatabaseHaveWorkedWith",
    "DatabaseDesireNextYear": "DatabaseWantToWorkWith",
    "PlatformWorkedWith": "PlatformHaveWorkedWith",
    "PlatformDesireNextYear": "PlatformWantToWorkWith",
    "WebframeWorkedWith": "WebframeHaveWorkedWith",
    "WebframeDesireNextYear": "WebframeWantToWorkWith",
    "MiscTechWorkedWith": "MiscTechHaveWorkedWith",
    "MiscTechDesireNextYear": "MiscTechWantToWorkWith",
    "NEWCollabToolsWorkedWith": "NEWCollabToolsHaveWorkedWith",
    "NEWCollabToolsDesireNextYear": "NEWCollabToolsWantToWorkWith",
}


def find_survey_directories(base_dir: Path) -> list[tuple[int, Path]]:
    """Devuelve las carpetas de encuesta stack-overflow-developer-survey-YYYY.

    El resultado se ordena por año para mantener un procesamiento determinista.
    """
    found: list[tuple[int, Path]] = []
    for child in base_dir.iterdir():
        if not child.is_dir():
            continue
        match = YEAR_DIR_PATTERN.match(child.name)
        if match:
            found.append((int(match.group(1)), child))
    return sorted(found, key=lambda x: x[0])


def detect_valid_aliases(surveys: list[tuple[int, Path]]) -> dict[str, str]:
    """Devuelve solo los aliases que existen en los CSV públicos observados.

    Exigimos que ambas columnas aparezcan en algún año antes de aplicar el alias.
    """
    observed_columns: set[str] = set()
    for _, folder in surveys:
        public_csv = folder / "survey_results_public.csv"
        if not public_csv.exists():
            continue
        header_df = pd.read_csv(public_csv, nrows=0)
        observed_columns.update(header_df.columns)

    valid_aliases: dict[str, str] = {}
    for old_name, new_name in CANDIDATE_COLUMN_ALIASES.items():
        if old_name in observed_columns and new_name in observed_columns:
            valid_aliases[old_name] = new_name

    return valid_aliases


def read_public_results(csv_path: Path, year: int, column_aliases: dict[str, str]) -> pd.DataFrame:
    """Lee un CSV público y etiqueta cada fila con el año de encuesta.

    Notas:
    - `dtype="string"` mantiene consistencia entre tipos mixtos.
    - SurveyYear se inserta como primera columna para facilitar filtros.
    """
    df = pd.read_csv(csv_path, dtype="string", low_memory=False)

    for old_name, new_name in column_aliases.items():
        if old_name not in df.columns:
            continue

        if new_name in df.columns:
            df[new_name] = df[new_name].fillna(df[old_name])
        else:
            df[new_name] = df[old_name]

        df = df.drop(columns=[old_name])

    df.insert(0, "SurveyYear", year)
    return df


def normalize_schema(schema_path: Path, year: int, column_aliases: dict[str, str]) -> pd.DataFrame:
    """Normaliza variantes del esquema a una estructura común de 3 columnas.

    Diferentes años usan formatos distintos:
    - estilo 2020: Column, QuestionText
    - estilo 2021+: qname, question
    - respaldo: primeras dos columnas disponibles si el formato es inesperado

    Devuelve un DataFrame con columnas: SurveyYear, Variable, QuestionText.
    """
    schema_df = pd.read_csv(schema_path, dtype="string", low_memory=False)

    if {"Column", "QuestionText"}.issubset(schema_df.columns):
        variable_col = "Column"
        text_col = "QuestionText"
    elif {"qname", "question"}.issubset(schema_df.columns):
        variable_col = "qname"
        text_col = "question"
    else:
        columns = list(schema_df.columns)
        variable_col = columns[0] if columns else "Variable"
        text_col = columns[1] if len(columns) > 1 else columns[0]

    normalized = pd.DataFrame(
        {
            "SurveyYear": year,
            "Variable": schema_df[variable_col],
            "QuestionText": schema_df[text_col],
        }
    )

    normalized["Variable"] = normalized["Variable"].replace(column_aliases)

    normalized = normalized.dropna(subset=["Variable"]).drop_duplicates()
    return normalized


def build_column_presence(public_by_year: dict[int, pd.DataFrame]) -> pd.DataFrame:
    """Construye una matriz de disponibilidad de columnas por año.

    Formato de salida:
    - Una fila por variable (excluyendo SurveyYear)
    - Una columna por año, con valores "yes" o "no"
    """
    years = sorted(public_by_year)
    all_columns = sorted({col for df in public_by_year.values() for col in df.columns if col != "SurveyYear"})

    presence = pd.DataFrame({"Column": all_columns})
    for year in years:
        year_columns = set(public_by_year[year].columns)
        presence[str(year)] = ["yes" if col in year_columns else "no" for col in all_columns]

    return presence


def main() -> None:
    """Ejecuta la combinación completa y escribe los CSV consolidados."""
    base_dir = Path(__file__).resolve().parent
    surveys = find_survey_directories(base_dir)

    if not surveys:
        raise FileNotFoundError("No se encontraron carpetas stack-overflow-developer-survey-YYYY.")

    valid_aliases = detect_valid_aliases(surveys)

    public_frames: list[pd.DataFrame] = []
    schema_frames: list[pd.DataFrame] = []
    public_by_year: dict[int, pd.DataFrame] = {}

    for year, folder in surveys:
        public_csv = folder / "survey_results_public.csv"
        schema_csv = folder / "survey_results_schema.csv"

        if not public_csv.exists():
            print(f"[AVISO] {year}: falta survey_results_public.csv, se omite este año.")
            continue

        public_df = read_public_results(public_csv, year, valid_aliases)
        public_frames.append(public_df)
        public_by_year[year] = public_df

        if schema_csv.exists():
            schema_frames.append(normalize_schema(schema_csv, year, valid_aliases))
        else:
            print(f"[AVISO] {year}: falta survey_results_schema.csv.")

    if not public_frames:
        raise RuntimeError("No se pudieron cargar resultados públicos de ninguna edición.")

    # La concatenación tipo unión preserva toda columna observada en algún año.
    combined_public = pd.concat(public_frames, ignore_index=True, sort=False)
    public_output = base_dir / "survey_results_public_combined.csv"
    combined_public.to_csv(public_output, index=False)

    if schema_frames:
        combined_schema = pd.concat(schema_frames, ignore_index=True, sort=False)
        schema_output = base_dir / "survey_results_schema_combined.csv"
        combined_schema.to_csv(schema_output, index=False)

    presence = build_column_presence(public_by_year)
    presence_output = base_dir / "survey_columns_presence_by_year.csv"
    presence.to_csv(presence_output, index=False)

    print(f"Ediciones detectadas: {[year for year, _ in surveys]}")
    if valid_aliases:
        print(f"Aliases aplicados ({len(valid_aliases)}): {sorted(valid_aliases.items())}")
    else:
        print("Aliases aplicados (0): no se detectaron pares equivalentes presentes en los datos.")
    print(f"Filas totales combinadas: {len(combined_public):,}")
    print(f"Columnas totales combinadas: {combined_public.shape[1]}")
    print(f"Archivo generado: {public_output.name}")
    if schema_frames:
        print("Archivo generado: survey_results_schema_combined.csv")
    print("Archivo generado: survey_columns_presence_by_year.csv")


if __name__ == "__main__":
    main()
