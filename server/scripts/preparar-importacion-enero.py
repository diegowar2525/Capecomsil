"""Entrada compatible del perfil histórico de enero de 2026."""
import runpy
from pathlib import Path
globals().update(runpy.run_path(str(Path(__file__).parent / "migracion/perfiles/enero-2026/preparar-importacion-enero.py"), run_name=__name__))
