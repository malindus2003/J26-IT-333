import os
from pathlib import Path
import sys

import uvicorn


def _use_project_interpreter() -> None:
    """Restart with the backend virtual environment when run globally."""
    backend_dir = Path(__file__).resolve().parent
    if os.name == "nt":
        project_python = backend_dir / ".venv" / "Scripts" / "python.exe"
    else:
        project_python = backend_dir / ".venv" / "bin" / "python"

    current_python = Path(sys.executable).resolve()
    if project_python.exists() and current_python != project_python.resolve():
        os.execv(str(project_python), [str(project_python), *sys.argv])


if __name__ == "__main__":
    _use_project_interpreter()
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
